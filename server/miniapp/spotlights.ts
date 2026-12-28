import {z} from 'zod';
import type {SampleTx} from '../customer-samples/scanRepository';
import {fetchRows,publicExhibits,stableId,validVariant} from './catalog';
import {MiniappError} from './orders';

const photos=z.object({display:stableId.nullable(),detail:stableId.nullable()}).strict()
 .refine(value=>Boolean(value.display||value.detail));
const fabricKinds=['detail','display'] as const;
const slideKinds=[...fabricKinds,'effect'] as const;
const roleFor={display:'fabric_display',detail:'detail',effect:'ai_effect'} as const;
const slideInput=z.object({kind:z.enum(slideKinds),id:stableId}).strict();
const reference=z.union([
 z.object({productId:stableId,photos}).strict(),
 z.object({productId:stableId,slides:z.array(slideInput).min(1).max(6)
  .refine(slides=>new Set(slides.map(slide=>slide.id)).size===slides.length&&slides.some(slide=>slide.kind!=='effect'))}).strict()
]);
function selectedSlides(member:z.infer<typeof reference>){
 if('slides' in member)return member.slides;
 return fabricKinds.flatMap(kind=>member.photos[kind]?[{kind,id:member.photos[kind]}]:[]);
}
export const spotlightInput=z.object({
 mode:z.enum(['recommend','compare']),
 title:z.string().trim().max(80),
 note:z.string().trim().max(240),
 members:z.array(reference).min(1).max(2)
}).strict().refine(value=>{
 if(value.mode==='recommend')return value.members.length===1;
 const [first,second]=value.members;
 if(!second||first.productId===second.productId)return false;
 const left=selectedSlides(first),right=selectedSlides(second);
 return left.length===right.length
  &&left.every(slide=>slide.kind!=='effect')&&right.every(slide=>slide.kind!=='effect')
  &&fabricKinds.every(kind=>{
   const count=left.filter(slide=>slide.kind===kind).length;
   return count<=1&&count===right.filter(slide=>slide.kind===kind).length;
  });
});
type Spotlight=z.infer<typeof spotlightInput>;
type Db=Pick<SampleTx,'query'>;
const joinedProducts=`${publicExhibits}
 JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
 JOIN v2_products p ON p.fabric_id=f.id AND p.pattern_colorway_id=cw.id AND p.is_active=1`;

export function createMiniappSpotlights(photoUrl:(cardId:string,imageId:string,kind?:'work'|'cover')=>string){
 async function resolve(db:Db,config:Spotlight,lock=false){
  const images=config.members.flatMap(member=>selectedSlides(member).map(slide=>slide.id));
  const rows=await fetchRows(db,`SELECT CAST(p.id AS CHAR) AS product_id,p.product_no,CAST(sc.id AS CHAR) AS card_id,sc.card_no,
   CAST(cw.id AS CHAR) AS colorway_id,cw.colorway_no,m.master_no,CAST(f.id AS CHAR) AS fabric_id,f.fabric_name,
   f.composition,f.weight_value,f.weight_unit,f.width_value,p.is_available_for_sampling,
   CAST(i.id AS CHAR) AS image_id,i.role,v.width AS image_width,v.height AS image_height
   ${joinedProducts} JOIN v2_product_image_assets i ON i.product_id=p.id AND i.deleted_at IS NULL ${validVariant}
   WHERE i.id IN (${images.map(()=>'?').join(',')}) ORDER BY sc.id,i.sort_order,image_id${lock?' FOR SHARE':''}`,images);
  const members=[];
  for(const source of config.members){
   const matches=rows.filter(row=>String(row.product_id)===source.productId);
   const requested=selectedSlides(source);
   const positions=new Map(matches.map((row,index)=>[String(row.image_id),index]));
   const ordered=slideKinds.flatMap(kind=>requested.filter(slide=>slide.kind===kind)
    .sort((a,b)=>(positions.get(a.id)??-1)-(positions.get(b.id)??-1)));
   const slides=ordered.flatMap(slide=>{
    const image=matches.find(row=>String(row.image_id)===slide.id&&row.role===roleFor[slide.kind]);
    if(!image)return [];
    const cardId=String(image.card_id);
    return [{...slide,width:Number(image.image_width),height:Number(image.image_height),
     url:photoUrl(cardId,slide.id),cover:photoUrl(cardId,slide.id,'cover')}];
   });
   if(slides.length!==ordered.length||!matches.length)return null;
   const row=matches[0];
   const cardId=String(row.card_id);
   const display=slides.find(slide=>slide.kind==='display'),detail=slides.find(slide=>slide.kind==='detail');
   members.push({
    productId:source.productId,productNo:String(row.product_no),cardId,cardNo:String(row.card_no),patternNo:String(row.master_no),colorNo:Number(row.colorway_no),
    colorwayId:String(row.colorway_id),fabricId:String(row.fabric_id),fabricName:String(row.fabric_name),
    composition:row.composition,weight:row.weight_value,weightUnit:row.weight_unit,width:row.width_value,
    available:Number(row.is_available_for_sampling)===1,
    slides,photos:{display:display?.url??null,detail:detail?.url??null},
    covers:{display:display?.cover??null,detail:detail?.cover??null}
   });
  }
  const [first,second]=members;
  if(second&&(first.colorwayId!==second.colorwayId||first.fabricId===second.fabricId))return null;
  return {mode:config.mode,title:config.title||(second?'同一花型，两种底布':first.fabricName),note:config.note,
   members:members.map(({colorwayId,...member})=>member)};
 }
 return {
  async public(db:Db){
   const [row]=await fetchRows(db,`SELECT g.config FROM miniapp_spotlight_selection s
    JOIN miniapp_spotlights g ON g.id=s.spotlight_id WHERE s.id=1`);
   const config=row&&readConfig(row.config);
   return config?resolve(db,config):null;
  },
  async list(db:Db){
   const [groups,selection]=await Promise.all([
    fetchRows(db,'SELECT CAST(id AS CHAR) AS id,config FROM miniapp_spotlights ORDER BY id DESC'),
    fetchRows(db,'SELECT CAST(spotlight_id AS CHAR) AS active_id FROM miniapp_spotlight_selection WHERE id=1')
   ]);
   const entries=groups.flatMap(row=>{const config=readConfig(row.config);return config?[{id:String(row.id),...config}]:[];});
   const ids=[...new Set(entries.flatMap(group=>group.members.map(member=>member.productId)))];
   const photos=ids.length?await fetchRows(db,`SELECT CAST(p.id AS CHAR) AS productId,p.product_no AS number,f.fabric_name AS fabricName,
    CAST(i.id AS CHAR) AS id,i.asset_id AS assetId FROM v2_products p JOIN v2_fabrics f ON f.id=p.fabric_id
    LEFT JOIN v2_product_image_assets i ON i.product_id=p.id AND i.deleted_at IS NULL
    WHERE p.id IN (${ids.map(()=>'?').join(',')}) ORDER BY i.sort_order,i.id`,ids):[];
   return {groups:entries.map(group=>({...group,products:group.members.map(member=>{
    const rows=photos.filter(row=>String(row.productId)===member.productId);
    const chosen=new Set(selectedSlides(member).map(slide=>slide.id));
    return {number:rows[0]?.number,fabricName:rows[0]?.fabricName,assets:rows.filter(row=>chosen.has(String(row.id))).map(row=>row.assetId)};
   })})),
    activeId:selection[0]?.active_id?String(selection[0].active_id):null};
  },
  async search(db:Db,q:string,anchor?:string){
   let color:unknown=null;
   if(anchor){
    const [source]=await fetchRows(db,`SELECT CAST(cw.id AS CHAR) AS color_id ${joinedProducts} WHERE p.id=? LIMIT 1`,[anchor]);
    if(!source)return [];
    color=source.color_id;
   }
   const needle='%'+q.replace(/[!%_]/g,value=>'!'+value)+'%';
   const rows=await fetchRows(db,`SELECT DISTINCT CAST(p.id AS CHAR) AS id,p.product_no,f.fabric_name,
    (SELECT i.asset_id FROM v2_product_image_assets i ${validVariant} WHERE i.product_id=p.id AND i.deleted_at IS NULL
      AND i.role IN ('fabric_display','detail') ORDER BY i.sort_order,i.id LIMIT 1) AS asset_id
    ${joinedProducts}
    WHERE (p.product_no LIKE ? ESCAPE '!' OR f.fabric_no LIKE ? ESCAPE '!' OR f.fabric_name LIKE ? ESCAPE '!')
    ${anchor?'AND cw.id=? AND p.id<>?':''}
    AND EXISTS (SELECT 1 FROM v2_product_image_assets i ${validVariant}
      WHERE i.product_id=p.id AND i.deleted_at IS NULL AND i.role IN ('fabric_display','detail'))
    ORDER BY p.product_no,id LIMIT 30`,[needle,needle,needle,...(anchor?[color,anchor]:[])]);
   return rows.map(row=>({id:String(row.id),number:String(row.product_no),fabricName:String(row.fabric_name),assetId:row.asset_id}));
  },
  async images(db:Db,id:string){
   const rows=await fetchRows(db,`SELECT DISTINCT CAST(i.id AS CHAR) AS id,i.asset_id,i.role,i.sort_order,p.product_no,f.fabric_name
    ${joinedProducts} JOIN v2_product_image_assets i ON i.product_id=p.id AND i.deleted_at IS NULL ${validVariant}
    WHERE p.id=? AND i.role IN ('fabric_display','detail','ai_effect') ORDER BY i.sort_order,id`,[id]);
   return rows.map(row=>({id:String(row.id),assetId:String(row.asset_id),kind:row.role==='ai_effect'?'effect':row.role==='detail'?'detail':'display',
    number:String(row.product_no),fabricName:String(row.fabric_name)}));
  },
  async save(tx:SampleTx,config:Spotlight,id?:string){
   if(id&&!(await fetchRows(tx,'SELECT id FROM miniapp_spotlights WHERE id=? FOR UPDATE',[id])).length)throw new MiniappError(404,'not_found');
   if(!await resolve(tx,config,true))throw new MiniappError(409,'spotlight_unavailable');
   if(id)await tx.query('UPDATE miniapp_spotlights SET config=? WHERE id=?',[JSON.stringify(config),id]);
   else {
    const [result]=await tx.query('INSERT INTO miniapp_spotlights(config) VALUES (?)',[JSON.stringify(config)]);
    return String((result as {insertId:number|string}).insertId);
   }
   return id;
  },
  async activate(tx:SampleTx,id:string|null){
   if(id){
    const [row]=await fetchRows(tx,'SELECT config FROM miniapp_spotlights WHERE id=? FOR UPDATE',[id]);
    const config=row&&readConfig(row.config);
    if(!config||!await resolve(tx,config,true))throw new MiniappError(409,'spotlight_unavailable');
   }
   await tx.query('INSERT INTO miniapp_spotlight_selection(id,spotlight_id) VALUES (1,?) ON DUPLICATE KEY UPDATE spotlight_id=?',[id,id]);
  }
 };
}

function readConfig(value:unknown){
 try{
  const parsed=spotlightInput.safeParse(typeof value==='string'?JSON.parse(value):value);
  return parsed.success?parsed.data:null;
 }catch{return null;}
}
