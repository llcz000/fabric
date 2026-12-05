import {z} from 'zod';
import type {SampleTx} from '../customer-samples/scanRepository';
import {fetchRows,publicExhibits,stableId,validVariant} from './catalog';
import {MiniappError} from './orders';

const photos=z.object({display:stableId.nullable(),detail:stableId.nullable()}).strict()
 .refine(value=>Boolean(value.display||value.detail));
const reference=z.object({productId:stableId,photos}).strict();
export const spotlightInput=z.object({
 mode:z.enum(['recommend','compare']),
 title:z.string().trim().max(80),
 note:z.string().trim().max(240),
 members:z.array(reference).min(1).max(2)
}).strict().refine(value=>{
 if(value.mode==='recommend')return value.members.length===1;
 const [first,second]=value.members;
 return Boolean(second&&first.productId!==second.productId
  &&Boolean(first.photos.display)===Boolean(second.photos.display)
  &&Boolean(first.photos.detail)===Boolean(second.photos.detail));
});
type Spotlight=z.infer<typeof spotlightInput>;
type Db=Pick<SampleTx,'query'>;
const joinedProducts=`${publicExhibits}
 JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
 JOIN v2_products p ON p.fabric_id=f.id AND p.pattern_colorway_id=cw.id AND p.is_active=1`;
const imageRoles=['display','detail'] as const;
const roleFor={display:'fabric_display',detail:'detail'};

export function createMiniappSpotlights(photoUrl:(cardId:string,imageId:string,kind?:'work'|'cover')=>string){
 async function resolve(db:Db,config:Spotlight,lock=false){
  const images=config.members.flatMap(member=>imageRoles.flatMap(role=>member.photos[role]?[member.photos[role]]:[]));
  const rows=await fetchRows(db,`SELECT CAST(p.id AS CHAR) AS product_id,p.product_no,CAST(sc.id AS CHAR) AS card_id,sc.card_no,
   CAST(cw.id AS CHAR) AS colorway_id,cw.colorway_no,m.master_no,CAST(f.id AS CHAR) AS fabric_id,f.fabric_name,
   f.composition,f.weight_value,f.weight_unit,f.width_value,p.is_available_for_sampling,
   CAST(i.id AS CHAR) AS image_id,i.role
   ${joinedProducts} JOIN v2_product_image_assets i ON i.product_id=p.id AND i.deleted_at IS NULL ${validVariant}
   WHERE i.id IN (${images.map(()=>'?').join(',')}) ORDER BY sc.id${lock?' FOR SHARE':''}`,images);
  const members=[];
  for(const source of config.members){
   const matches=rows.filter(row=>String(row.product_id)===source.productId);
   const matchFor=(role:typeof imageRoles[number])=>matches.find(row=>String(row.image_id)===source.photos[role]&&row.role===roleFor[role]);
   const display=matchFor('display'),detail=matchFor('detail');
   if((source.photos.display&&!display)||(source.photos.detail&&!detail))return null;
   const row=display??detail;
   if(!row)return null;
   const cardId=String(row.card_id);
   members.push({
    productId:source.productId,productNo:String(row.product_no),cardId,cardNo:String(row.card_no),patternNo:String(row.master_no),colorNo:Number(row.colorway_no),
    colorwayId:String(row.colorway_id),fabricId:String(row.fabric_id),fabricName:String(row.fabric_name),
    composition:row.composition,weight:row.weight_value,weightUnit:row.weight_unit,width:row.width_value,
    available:Number(row.is_available_for_sampling)===1,
    photos:{display:display?photoUrl(cardId,String(display.image_id)):null,detail:detail?photoUrl(cardId,String(detail.image_id)):null},
    covers:{display:display?photoUrl(cardId,String(display.image_id),'cover'):null,detail:detail?photoUrl(cardId,String(detail.image_id),'cover'):null}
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
   return {groups:groups.flatMap(row=>{const config=readConfig(row.config);return config?[{id:String(row.id),...config}]:[];}),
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
   const rows=await fetchRows(db,`SELECT DISTINCT CAST(p.id AS CHAR) AS id,p.product_no,f.fabric_name
    ${joinedProducts}
    WHERE (p.product_no LIKE ? ESCAPE '!' OR f.fabric_no LIKE ? ESCAPE '!' OR f.fabric_name LIKE ? ESCAPE '!')
    ${anchor?'AND cw.id=? AND p.id<>?':''}
    AND EXISTS (SELECT 1 FROM v2_product_image_assets i ${validVariant}
      WHERE i.product_id=p.id AND i.deleted_at IS NULL AND i.role IN ('fabric_display','detail'))
    ORDER BY p.product_no,id LIMIT 30`,[needle,needle,needle,...(anchor?[color,anchor]:[])]);
   return rows.map(row=>({id:String(row.id),number:String(row.product_no),fabricName:String(row.fabric_name)}));
  },
  async images(db:Db,id:string){
   const rows=await fetchRows(db,`SELECT DISTINCT CAST(i.id AS CHAR) AS id,i.asset_id,i.role,i.sort_order,p.product_no,f.fabric_name
    ${joinedProducts} JOIN v2_product_image_assets i ON i.product_id=p.id AND i.deleted_at IS NULL ${validVariant}
    WHERE p.id=? AND i.role IN ('fabric_display','detail') ORDER BY i.sort_order,id`,[id]);
   return rows.map(row=>({id:String(row.id),assetId:String(row.asset_id),kind:row.role==='detail'?'detail':'display',
    number:String(row.product_no),fabricName:String(row.fabric_name)}));
  },
  async save(tx:SampleTx,config:Spotlight,id?:string){
   if(id&&!(await fetchRows(tx,'SELECT id FROM miniapp_spotlights WHERE id=? FOR UPDATE',[id])).length)throw new MiniappError(404,'not_found');
   if(!await resolve(tx,config,true))throw new MiniappError(409,'spotlight_unavailable');
   if(id)await tx.query('UPDATE miniapp_spotlights SET config=? WHERE id=?',[JSON.stringify(config),id]);
   else await tx.query('INSERT INTO miniapp_spotlights(config) VALUES (?)',[JSON.stringify(config)]);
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
