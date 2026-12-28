import {cardProductMatch} from '../product-master/cardProductMatch';
import {miniappSigner,type MiniappSigningKeys} from './signing';
import {z} from 'zod';
import type {SampleTx} from '../customer-samples/scanRepository';

type Db = Pick<SampleTx,'query'>;
type Row = Record<string,unknown>;
export async function fetchRows(db:Db, sql:string, args:unknown[]=[]){
 const [result]=await db.query(sql,args);
 if(!Array.isArray(result)) throw Error('Invalid query result');
 return result as Row[];
}

export const stableId=z.string().regex(/^[1-9][0-9]{0,19}$/).refine(value=>BigInt(value)<=18446744073709551615n);
const idList=z.string().transform(value=>[...new Set(value.split(','))]).pipe(z.array(stableId)).optional();
export const listInput=z.object({
 q:z.string().trim().max(160).default(''),
 theme:stableId.optional(),
 tag:stableId.optional(),
 fabric:stableId.optional(),
 tags:idList,
 colors:idList,
 fabrics:idList,
 page:z.coerce.number().int().min(1).max(500).default(1)
});
export const publicExhibits=`FROM sample_cards sc
 JOIN pattern_masters m ON m.id=sc.master_id AND m.is_active=1
 JOIN miniapp_pattern_themes pt ON pt.master_id=m.id
 JOIN miniapp_themes t ON t.id=pt.theme_id AND t.is_active=1
 JOIN v2_fabrics f ON f.id=sc.fabric_id AND f.is_active=1 AND sc.deleted_at IS NULL AND sc.is_active=1`;
const eligibleProduct=`FROM v2_products p JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id AND cw.is_active=1
 WHERE cw.master_id=m.id AND p.fabric_id=f.id AND p.is_active=1`;
export const validVariant=`JOIN image_assets a ON a.id=i.asset_id AND a.status='ready'
 JOIN image_asset_variants v ON v.asset_id=a.id AND v.variant='display'
 AND v.byte_size BETWEEN 1 AND 5242880 AND v.mime IN ('image/webp','image/jpeg','image/png')`;
const comparisonRoles={display:'fabric_display',detail:'detail'} as const;
type ComparisonView=keyof typeof comparisonRoles;
const comparisonPhoto=(product:string,view:ComparisonView)=>`(SELECT i.id FROM v2_product_image_assets i ${validVariant}
 WHERE i.product_id=${product}.id AND i.deleted_at IS NULL AND i.role='${comparisonRoles[view]}'
 ORDER BY i.sort_order,i.id LIMIT 1)`;
const comparedViewAvailable=(view:ComparisonView)=>`EXISTS (SELECT 1 FROM v2_products alternative
 JOIN v2_fabrics af ON af.id=alternative.fabric_id AND af.is_active=1
 JOIN sample_cards ac ON ac.master_id=m.id AND ac.fabric_id=af.id AND ac.deleted_at IS NULL AND ac.is_active=1
 WHERE alternative.pattern_colorway_id=cw.id AND alternative.fabric_id<>f.id AND alternative.is_active=1
 AND ${comparisonPhoto('alternative',view)} IS NOT NULL)`;
const fabricCover=`(SELECT i.id FROM v2_product_image_assets i ${validVariant}
 JOIN v2_products p ON p.id=i.product_id AND p.is_active=1 AND p.fabric_id=f.id
 JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id AND cw.is_active=1 AND cw.master_id=m.id
 WHERE i.role='fabric_display' AND i.deleted_at IS NULL
 ORDER BY cw.colorway_no,i.sort_order,i.id LIMIT 1)`;
const selectWork=(coverId:string)=>`SELECT CAST(sc.id AS CHAR) AS id,CAST(t.id AS CHAR) AS theme_id,m.master_no,sc.card_no,
 CAST(f.id AS CHAR) AS fabric_id,f.fabric_no,f.fabric_name,CAST(${coverId} AS CHAR) AS cover_id`;
const select=selectWork(fabricCover);
const hasFabricCover=fabricCover+' IS NOT NULL';
export const firstEffect=(column:'id'|'asset_id')=>`(SELECT i.${column} FROM v2_product_image_assets i ${validVariant}
 WHERE i.product_id=p.id AND i.deleted_at IS NULL AND i.role='ai_effect'
 ORDER BY i.sort_order,i.id LIMIT 1)`;
const pageSize=16;

// Older data can contain several picks per master. The first saved position is the effective pick.
export const featuredProductForMaster=(masterIdSql:string)=>`(SELECT pick.product_id FROM miniapp_featured_products pick
 JOIN v2_products picked_product ON picked_product.id=pick.product_id
 JOIN pattern_colorways picked_colorway ON picked_colorway.id=picked_product.pattern_colorway_id
 WHERE picked_colorway.master_id=${masterIdSql} ORDER BY pick.featured_order,pick.product_id LIMIT 1)`;

export async function featuredRows(db:Db,limit:number){
 return fetchRows(db,`${selectWork(firstEffect('id'))},CAST(p.id AS CHAR) AS cover_product_id,p.product_no
  ${publicExhibits}
  JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
  JOIN v2_products p ON p.pattern_colorway_id=cw.id AND p.fabric_id=f.id AND p.is_active=1
  JOIN miniapp_featured_products fp ON fp.product_id=p.id
  WHERE fp.product_id=${featuredProductForMaster('m.id')}
  ORDER BY fp.featured_order,p.id LIMIT ?`,[limit]);
}

export async function featuredLimit(db:Db){
 const [settings]=await fetchRows(db,'SELECT featured_limit FROM miniapp_settings WHERE id=1');
 return Math.min(Math.max(Number(settings?.featured_limit??20),0),100);
}

export const featuredCandidateJoins=`FROM v2_products p
 JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id AND cw.is_active=1
 JOIN pattern_masters m ON m.id=cw.master_id AND m.is_active=1
 JOIN v2_fabrics f ON f.id=p.fabric_id AND f.is_active=1
 JOIN sample_cards sc ON sc.master_id=m.id AND sc.fabric_id=f.id AND sc.is_active=1 AND sc.deleted_at IS NULL`;

export async function featuredCandidates(db:Db,masterId:string,featuredProductId:string|null){
 const rows=await fetchRows(db,`SELECT CAST(p.id AS CHAR) AS id,p.product_no,f.fabric_name,
  ${firstEffect('asset_id')} AS cover_asset_id
  ${featuredCandidateJoins}
  WHERE m.id=? AND p.is_active=1 ORDER BY cw.colorway_no,f.fabric_no,p.id`,[masterId]);
 return rows.map(row=>({id:String(row.id),productNo:String(row.product_no),fabricName:String(row.fabric_name),
  featured:String(row.id)===featuredProductId,coverAssetId:row.cover_asset_id==null?null:String(row.cover_asset_id)}));
}

export type MiniappMediaKind='theme'|'work'|'cover';

export function createMiniappCatalog(db:Db, key:Buffer|MiniappSigningKeys) {
 const signer=miniappSigner('media',key);
 const mediaUrl=(kind:MiniappMediaKind,id:string,imageId?:string)=>{
  const scope=imageId ? kind+'/'+id+'/'+imageId : kind+'/'+id;
  return '/media/'+scope+'/'+signer.sign(scope);
 };
 const summaries=(values:Row[])=>values.map(row=>({
  id:String(row.id),themeId:String(row.theme_id),patternNo:String(row.master_no),cardNo:String(row.card_no),
  fabricId:String(row.fabric_id),fabricNo:String(row.fabric_no),fabricName:String(row.fabric_name),
  ...(row.matched_id!=null?{matchedProductId:String(row.matched_id),productNo:String(row.matched_no)}:{}),
  cover:row.cover_id?mediaUrl('cover',String(row.id),String(row.cover_id)):null
 }));
 async function tags(dimension:'topic'|'color'='topic'){
  const rows=await fetchRows(db,`SELECT CAST(st.id AS CHAR) AS id,st.name FROM shared_tags st
   WHERE st.dimension=? AND st.is_archived=0 AND EXISTS (
    SELECT 1 ${publicExhibits} JOIN pattern_master_tag_links l ON l.master_id=m.id
    WHERE l.tag_id=st.id AND ${hasFabricCover}
   ) ORDER BY st.name,st.id`,[dimension]);
  return rows.map(row=>({id:String(row.id),name:String(row.name)}));
 }
 return {
  workPhoto:(cardId:string,imageId:string,kind:'work'|'cover'='work')=>mediaUrl(kind,cardId,imageId),
  async selectionThumbnails(items:{productId:string;cardId:string}[]){
   const pairs=items.filter(item=>item.cardId);
   if(!pairs.length)return [];
   const rows=await fetchRows(db,`SELECT CAST(p.id AS CHAR) AS product_id,CAST(sc.id AS CHAR) AS card_id,p.product_no,
    CAST((SELECT i.id FROM v2_product_image_assets i ${validVariant}
      WHERE i.product_id=p.id AND i.deleted_at IS NULL AND i.role IN ('fabric_display','detail','ai_effect')
      ORDER BY CASE i.role WHEN 'fabric_display' THEN 0 WHEN 'detail' THEN 1 ELSE 2 END,i.sort_order,i.id LIMIT 1) AS CHAR) AS image_id
    ${publicExhibits}
    JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
    JOIN v2_products p ON p.pattern_colorway_id=cw.id AND p.fabric_id=f.id AND p.is_active=1
    WHERE (sc.id,p.id) IN (${pairs.map(()=>'(?,?)').join(',')}) ORDER BY p.id,sc.id`,pairs.flatMap(item=>[item.cardId,item.productId]));
   return rows.filter(row=>row.image_id).map(row=>({cardId:String(row.card_id),productId:String(row.product_id),
    productNo:String(row.product_no),thumbnail:mediaUrl('work',String(row.card_id),String(row.image_id))+'?size=thumb'}));
  },
  async home(){
   const [themes,limit]=await Promise.all([
    fetchRows(db,`SELECT CAST(t.id AS CHAR) AS id,t.title,tt.description,tc.background_color FROM miniapp_themes t
      LEFT JOIN miniapp_theme_colors tc ON tc.theme_id=t.id
      LEFT JOIN miniapp_theme_text tt ON tt.theme_id=t.id
      JOIN image_assets a ON a.id=t.cover_asset_id AND a.status='ready'
      JOIN image_asset_variants v ON v.asset_id=a.id AND v.variant='display'
        AND v.byte_size BETWEEN 1 AND 5242880 AND v.mime IN ('image/webp','image/jpeg','image/png')
      WHERE t.is_active=1 ORDER BY t.sort_order,t.id LIMIT 100`),
    featuredLimit(db)
   ]);
   const featured=await featuredRows(db,limit);
   return {themes:themes.map(row=>({id:String(row.id),title:String(row.title),description:String(row.description??''),backgroundColor:row.background_color??null,cover:mediaUrl('theme',String(row.id))})),
    featured:summaries(featured).map((item,index)=>({...item,productNo:String(featured[index].product_no),coverProductId:String(featured[index].cover_product_id)}))};
  },
  tags,
  async fabrics(q:string,page:number){
   const needle='%'+q.replace(/[!%_]/g,value=>'!'+value)+'%';
   const rows=await fetchRows(db,`SELECT DISTINCT CAST(f.id AS CHAR) AS id,f.fabric_name
    ${publicExhibits} WHERE ${hasFabricCover}
     AND f.fabric_name LIKE ? ESCAPE '!'
    ORDER BY f.fabric_name,id LIMIT ? OFFSET ?`,[needle,pageSize+1,(page-1)*pageSize]);
   return {items:rows.slice(0,pageSize).map(row=>({id:String(row.id),name:String(row.fabric_name)})),more:rows.length>pageSize};
  },
  async list(input:z.infer<typeof listInput>){
   const params:unknown[]=[];
   const conditions=[hasFabricCover];
   let projection=select,join='',priority='';
   if(input.q){
    join=cardProductMatch('gallery');
    projection=selectWork(`CASE WHEN hit.id IS NULL THEN ${fabricCover} ELSE ${comparisonPhoto('hit','display')} END`)+
     ',CAST(hit.id AS CHAR) AS matched_id,hit.product_no AS matched_no';
    priority='CASE WHEN hit.id IS NOT NULL THEN 0 WHEN sc.card_no=? THEN 1 ELSE 2 END,';
    params.push(input.q);
   }
   if(input.theme){conditions.push('t.id=?');params.push(input.theme);}
   const fabrics=input.fabrics??(input.fabric?[input.fabric]:[]);
   const tags=input.tags??(input.tag?[input.tag]:[]);
   if(fabrics.length){conditions.push(`f.id IN (${fabrics.map(()=>'?').join(',')})`);params.push(...fabrics);}
   for(const [dimension,ids] of [['topic',tags],['color',input.colors??[]]] as const){
    if(!ids.length)continue;
    conditions.push(`EXISTS (SELECT 1 FROM pattern_master_tag_links l JOIN shared_tags st ON st.id=l.tag_id
     WHERE l.master_id=m.id AND l.tag_id IN (${ids.map(()=>'?').join(',')}) AND st.dimension=? AND st.is_archived=0)`);
    params.push(...ids,dimension);
   }
   if(input.q){
    const needle='%'+input.q.replace(/[!%_]/g,value=>'!'+value)+'%';
    conditions.push("(hit.id IS NOT NULL OR sc.card_no LIKE ? ESCAPE '!' OR f.fabric_name LIKE ? ESCAPE '!')");
    params.push(needle,needle,input.q);
   }
   const values=await fetchRows(db,`${projection} ${publicExhibits}${join} WHERE ${conditions.join(' AND ')}
    ORDER BY ${priority} CHAR_LENGTH(m.master_no),m.master_no,m.id,sc.id LIMIT ? OFFSET ?`,[...params,pageSize+1,(input.page-1)*pageSize]);
   return {items:summaries(values.slice(0,pageSize)),more:values.length>pageSize};
  },
  async detail(cardId:string,includeFabrics=false){
   const [card]=await fetchRows(db,`${select},CAST(m.id AS CHAR) AS master_id,f.composition,f.width_value,f.weight_value,f.weight_unit
    ${publicExhibits} WHERE sc.id=? AND EXISTS (SELECT 1 ${eligibleProduct})`,[cardId]);
   if(!card)return null;
   const values=await fetchRows(db,`SELECT CAST(p.id AS CHAR) AS id,p.product_no,cw.colorway_no,p.is_available_for_sampling,
    CAST(i.id AS CHAR) AS image_id,i.role,
    ${comparedViewAvailable('display')} AS compare_display,${comparedViewAvailable('detail')} AS compare_detail
    ${publicExhibits}
    JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
    JOIN v2_products p ON p.fabric_id=f.id AND p.pattern_colorway_id=cw.id AND p.is_active=1
    LEFT JOIN (v2_product_image_assets i ${validVariant}) ON i.product_id=p.id AND i.deleted_at IS NULL
     AND i.role IN ('fabric_display','detail','ai_effect')
    WHERE sc.id=? ORDER BY cw.colorway_no,p.id,i.sort_order,i.id`,[cardId]);
   const colors=new Map<string,{id:string;productNo:string;no:number;available:boolean;comparisonViews:ComparisonView[];display:string[];detail:string[];effect:string[]}>();
   for(const value of values){
    const id=String(value.id);
    const color=colors.get(id)??{id,productNo:String(value.product_no),no:Number(value.colorway_no),available:Number(value.is_available_for_sampling)===1,
     comparisonViews:(['display','detail'] as const).filter(view=>Number(value['compare_'+view])===1),display:[],detail:[],effect:[]};
    const role=value.role==='fabric_display'?'display':value.role==='detail'?'detail':value.role==='ai_effect'?'effect':null;
    if(role&&value.image_id&&color[role].length<10)color[role].push(mediaUrl('work',cardId,String(value.image_id)));
    colors.set(id,color);
   }
   const coverProductId=values.find(value=>value.image_id!=null&&String(value.image_id)===String(card.cover_id))?.id;
   const fabrics=includeFabrics?await fetchRows(db,`SELECT CAST(sc.id AS CHAR) AS id,f.fabric_no,f.fabric_name
    ${publicExhibits} WHERE m.id=? AND EXISTS (SELECT 1 ${eligibleProduct})
    ORDER BY f.fabric_no,f.id,sc.id`,[card.master_id]):null;
   return {...summaries([card])[0],coverProductId:coverProductId==null?null:String(coverProductId),
    ...(fabrics?{fabrics:fabrics.map(fabric=>({id:String(fabric.id),fabricNo:String(fabric.fabric_no),fabricName:String(fabric.fabric_name)}))}:{}),
    composition:card.composition,width:card.width_value,weight:card.weight_value,weightUnit:card.weight_unit,
    colors:[...colors.values()].map(color=>{
     const comparisonViews=color.comparisonViews.filter(view=>color[view].length);
     return {...color,comparisonViews,otherFabrics:comparisonViews.length>0};
    })};
  },
  async otherFabrics(cardId:string,productId:string,page:number,view?:ComparisonView){
   const [source]=await fetchRows(db,`SELECT CAST(cw.id AS CHAR) AS color_id,
    CAST(${comparisonPhoto('p','display')} AS CHAR) AS display_id,CAST(${comparisonPhoto('p','detail')} AS CHAR) AS detail_id ${publicExhibits}
    JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
    JOIN v2_products p ON p.fabric_id=f.id AND p.pattern_colorway_id=cw.id AND p.is_active=1
    WHERE sc.id=? AND p.id=?`,[cardId,productId]);
   if(!source)return null;
   const views=(view?[view]:['display','detail'] as const).filter(kind=>source[kind+'_id']);
   if(!views.length)return {items:[],more:false};
   const selectPhotos=views.map(kind=>`CAST(${comparisonPhoto('p',kind)} AS CHAR) AS ${kind}_id`).join(',');
   const values=await fetchRows(db,`${select},CAST(p.id AS CHAR) AS product_id,p.product_no,p.is_available_for_sampling,cw.colorway_no,
    f.composition,f.weight_value,f.weight_unit,${selectPhotos}
    ${publicExhibits}
    JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
    JOIN v2_products p ON p.fabric_id=f.id AND p.pattern_colorway_id=cw.id AND p.is_active=1
    WHERE cw.id=? AND sc.id<>? AND (${views.map(kind=>comparisonPhoto('p',kind)+' IS NOT NULL').join(' OR ')})
    ORDER BY f.fabric_no,f.id,sc.id LIMIT ? OFFSET ?`,[source.color_id,cardId,pageSize+1,(page-1)*pageSize]);
   const pageRows=values.slice(0,pageSize);
   const items=summaries(pageRows).map((item,index)=>{
    const row=pageRows[index];
    return {...item,cardId:item.id,productId:String(row.product_id),productNo:String(row.product_no),colorNo:Number(row.colorway_no),
     composition:row.composition,weight:row.weight_value,weightUnit:row.weight_unit,available:Number(row.is_available_for_sampling)===1,
     photos:{display:row.display_id?mediaUrl('work',item.id,String(row.display_id)):null,detail:row.detail_id?mediaUrl('work',item.id,String(row.detail_id)):null}};
   });
   return {items,more:values.length>pageSize};
  },
  async media(kind:MiniappMediaKind,id:string,sig:string,imageId?:string,thumbnail=false){
   const scope=imageId?kind+'/'+id+'/'+imageId:kind+'/'+id;
   if(!signer.verify(scope,sig))return null;
   const values=kind==='theme'
    ?await fetchRows(db,`SELECT a.id AS asset_id,v.object_key AS display_key FROM miniapp_themes t JOIN image_assets a ON a.id=t.cover_asset_id AND a.status='ready'
      JOIN image_asset_variants v ON v.asset_id=a.id AND v.variant='display'
        AND v.byte_size BETWEEN 1 AND 5242880 AND v.mime IN ('image/webp','image/jpeg','image/png')
      WHERE t.id=? AND t.is_active=1`,[id])
    :await fetchRows(db,`SELECT i.asset_id,v.object_key AS display_key${thumbnail?',thumb.object_key AS thumb_key':''} ${publicExhibits}
      JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
      JOIN v2_products p ON p.fabric_id=f.id AND p.pattern_colorway_id=cw.id AND p.is_active=1
      JOIN v2_product_image_assets i ON i.product_id=p.id AND i.deleted_at IS NULL AND i.role IN ('fabric_display','detail','ai_effect')
      ${validVariant} ${thumbnail?"LEFT JOIN image_asset_variants thumb ON thumb.asset_id=a.id AND thumb.variant='thumbnail'":''}
      WHERE sc.id=? AND i.id=?`,[id,imageId]);
   const [source]=values;
   if(!source?.asset_id)return null;
   const assetId=String(source.asset_id);
   return {assetId,revision:JSON.stringify([assetId,source.display_key,source.thumb_key])};
  }
 };
}
