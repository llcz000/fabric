import {patternNumberDigits} from './patternNumberOrder';
import {PRODUCT_ORDER_REFERENCE_EXISTS} from '../order-v2/lines';
import {featuredProductForMaster} from '../miniapp/catalog';

/** P4-2 read-only server-side grouped pattern matrix for ~2000 colorways.
 * No image reassignment or colorway identity mutation. Unmounted until app integration.
 */
export class PatternCatalogError extends Error{
 constructor(message:string,readonly status:400|404=400){super(message);}
}
export interface PatternCatalogQuery{
 number:string;colorwayNo:number|null;topicTagIds:string[];colorTagIds:string[];
 includeInactive:boolean;sort:'newest'|'numberAsc'|'numberDesc';limit:number;offset:number;
 exhibition?:{themeId?:string;featured?:'selected'|'unselected';featuredScope?:'colorway'};
}
export interface PatternTag{swatch?:string;id:string;name:string;isArchived:boolean}
export interface PatternVersion{
 id:string;masterId:string;colorwayNo:number;patternNo:string;
 patternImageAssetId:string|null;remark:string;isActive:boolean;colorTags:PatternTag[];
}
export interface PatternMasterPageItem{
 widthCm?:number|null;heightCm?:number|null;
 id:string;masterNo:string;isActive:boolean;nextColorwayNo:number;productCount:number;
 topicTags:PatternTag[];colorTags:PatternTag[];versions:PatternVersion[];
 exhibition?:{theme:{id:string;title:string;active:boolean}|null;featuredCount:number};
}
export interface PatternCatalogPage{items:PatternMasterPageItem[];total:number;totalColorways:number;limit:number;offset:number}
type Query={query(sql:string,params?:unknown[]):Promise<[unknown,unknown]>};
type Row=Record<string,unknown>;
const MAX=18446744073709551615n;
const id=(x:unknown):string=>{
 if(typeof x==='number'&&!Number.isSafeInteger(x))throw Error('Unsafe MySQL BIGINT');
 const v=String(x);
 if(!/^[1-9]\d{0,19}$/.test(v)||BigInt(v)>MAX)throw Error('Invalid persistent ID');
 return v;
};
const rows=(x:unknown):Row[]=>{
 if(!Array.isArray(x))throw Error('Unavailable pattern rows');
 return x as Row[];
};
const integer=(x:unknown,name:string):number=>{
 const n=Number(x);
 if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid MySQL '+name);
 return n;
};
/** Read-only summary. The delete transactions still recheck the live references. */
export async function readPatternDeletionImpact(db:Query,kind:'master'|'colorway',identity:string){
 if(!/^[1-9]\d{0,19}$/.test(identity)||BigInt(identity)>MAX)throw new PatternCatalogError('Invalid pattern identity');
 const forMaster=kind==='master';
 const [targetRows]=await db.query(forMaster?
  'SELECT (SELECT COUNT(*) FROM pattern_colorways c WHERE c.master_id=m.id) AS colorway_count,'+
  ' (SELECT COUNT(*) FROM sample_cards sc WHERE sc.master_id=m.id AND sc.deleted_at IS NULL'+
  ' AND NOT EXISTS (SELECT 1 FROM v2_products p JOIN pattern_colorways c ON c.id=p.pattern_colorway_id'+
  ' WHERE c.master_id=m.id AND p.fabric_id=sc.fabric_id)) AS independent_card_count'+
  ' FROM pattern_masters m WHERE m.id=? AND m.deleted_at IS NULL':
  'SELECT 1 AS colorway_count,0 AS independent_card_count FROM pattern_colorways c'+
  ' JOIN pattern_masters m ON m.id=c.master_id WHERE c.id=? AND m.deleted_at IS NULL',[identity]);
 const target=rows(targetRows)[0];
 if(!target)throw new PatternCatalogError('Pattern not found',404);
 const [productRows]=await db.query(
  'SELECT COUNT(*) AS product_count,COALESCE(SUM('+PRODUCT_ORDER_REFERENCE_EXISTS+'),0) AS ordered_product_count'+
  ' FROM v2_products p JOIN pattern_colorways c ON c.id=p.pattern_colorway_id WHERE '+(forMaster?'c.master_id':'c.id')+'=?',[identity]);
 const products=rows(productRows)[0];
 return {colorwayCount:integer(target.colorway_count,'colorway count'),productCount:integer(products?.product_count,'product count'),
  orderedProductCount:integer(products?.ordered_product_count,'ordered product count'),
  independentCardCount:integer(target.independent_card_count,'independent card count')};
}
const parseIntParam=(value:unknown,name:string,defaultValue:number,min:number,max:number):number=>{
 if(value===undefined)return defaultValue;
 if(typeof value!=='string'||!/^(0|[1-9]\d*)$/.test(value)||value.length>10||
  Number(value)<min||Number(value)>max)throw new PatternCatalogError('Invalid '+name);
 return Number(value);
};
const ids=(raw:unknown):string[]=>{
 if(raw===undefined||raw==='')return [];
 if(typeof raw!=='string'||raw.length>240)throw new PatternCatalogError('Invalid tag IDs');
 const values=raw.split(',');
 if(values.length>10||values.some(v=>!v||!/^[1-9]\d{0,19}$/.test(v)||BigInt(v)>MAX))
  throw new PatternCatalogError('Invalid tag IDs');
 return [...new Set(values)];
};
export function parsePatternCatalogQuery(raw:unknown,includeExhibition=false):PatternCatalogQuery{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new PatternCatalogError('Invalid filters');
 const item=raw as Record<string,unknown>;
 const fields=['number','colorwayNo','topicTagIds','colorTagIds','includeInactive','sort','limit','offset'];
 if(includeExhibition)fields.push('themeId','featured','featuredScope');
 if(Object.keys(item).some(x=>!fields.includes(x)))throw new PatternCatalogError('Unexpected filter');
 let themeId:string|undefined;
 if(item.themeId!==undefined){
  if(typeof item.themeId!=='string'||item.themeId!=='unassigned'&&(!/^[1-9]\d{0,19}$/.test(item.themeId)||BigInt(item.themeId)>MAX))
   throw new PatternCatalogError('Invalid exhibition theme');
  themeId=item.themeId;
 }
 let featured:NonNullable<PatternCatalogQuery['exhibition']>['featured'];
 if(item.featured!==undefined){
  if(item.featured!=='selected'&&item.featured!=='unselected')throw new PatternCatalogError('Invalid featured filter');
  featured=item.featured;
 }
 let featuredScope:NonNullable<PatternCatalogQuery['exhibition']>['featuredScope'];
 if(item.featuredScope!==undefined){
  if(item.featuredScope!=='colorway'||featured!=='selected')throw new PatternCatalogError('Invalid featured scope');
  featuredScope=item.featuredScope;
 }
 const q=item.number===undefined?'':item.number;
 if(typeof q!=='string'||q.length>160||/[\p{Cc}\p{Cf}]/u.test(q))
  throw new PatternCatalogError('Invalid search text');
 if(item.includeInactive!==undefined&&item.includeInactive!=='true')
  throw new PatternCatalogError('Invalid includeInactive');
 if(item.sort!==undefined&&!['newest','numberAsc','numberDesc'].includes(String(item.sort)))
  throw new PatternCatalogError('Invalid sorting');
 return {number:q.trim(),colorwayNo:item.colorwayNo===undefined?null:
  parseIntParam(item.colorwayNo,'colorwayNo',0,1,4294967295),
  topicTagIds:ids(item.topicTagIds),colorTagIds:ids(item.colorTagIds),
  includeInactive:item.includeInactive==='true',sort:item.sort===undefined?'newest':item.sort as PatternCatalogQuery['sort'],limit:parseIntParam(item.limit,'limit',20,1,50),
  offset:parseIntParam(item.offset,'offset',0,0,1000000),...(includeExhibition?{exhibition:{themeId,featured,...(featuredScope?{featuredScope}:{})}}:{})};
}
const like=(text:string)=>'%'+text.toLowerCase().replace(/[!%_]/g,x=>'!'+x)+'%';
const featuredProduct=featuredProductForMaster('m.id');
function where(input:PatternCatalogQuery):{sql:string;params:unknown[];variant:string;variantParams:unknown[]}{
 const cond:string[]=['m.deleted_at IS NULL'],params:unknown[]=[],vCond:string[]=[],vParams:unknown[]=[];
 if(!input.includeInactive){cond.push('m.is_active=1');vCond.push('c.is_active=1');}
 if(input.number){
  if(input.number.includes('-')){
   vCond.push("LOWER(CONCAT(m.master_no,'-',c.colorway_no)) LIKE ? ESCAPE '!'");
   vParams.push(like(input.number));
  }else{
   cond.push("LOWER(m.master_no) LIKE ? ESCAPE '!'");
   params.push(like(input.number));
  }
 }
 if(input.topicTagIds.length){
  cond.push('EXISTS (SELECT 1 FROM pattern_master_tag_links mt JOIN shared_tags t ON t.id=mt.tag_id '+
   "WHERE mt.master_id=m.id AND t.dimension='topic' AND mt.tag_id IN ("+
   input.topicTagIds.map(()=>'?').join(',')+'))');
  params.push(...input.topicTagIds);
 }
 if(input.colorwayNo!==null){vCond.push('c.colorway_no=?');vParams.push(input.colorwayNo);}
 if(input.colorTagIds.length){
  cond.push('EXISTS (SELECT 1 FROM pattern_master_tag_links ct JOIN shared_tags t ON t.id=ct.tag_id '+
   "WHERE ct.master_id=m.id AND t.dimension='color' AND ct.tag_id IN ("+
   input.colorTagIds.map(()=>'?').join(',')+'))');
  params.push(...input.colorTagIds);
 }
 const {themeId,featured,featuredScope}=input.exhibition??{};
 if(featuredScope==='colorway')vCond.push(`EXISTS (SELECT 1 FROM v2_products ep WHERE ep.pattern_colorway_id=c.id AND ep.id=${featuredProduct})`);
 const variant=vCond.length?' AND '+vCond.join(' AND '):'';
 if(featuredScope==='colorway'||input.number.includes('-')||input.colorwayNo!==null){
  cond.push('EXISTS (SELECT 1 FROM pattern_colorways c WHERE c.master_id=m.id'+variant+')');
  params.push(...vParams);
 }
 if(themeId==='unassigned')cond.push('NOT EXISTS (SELECT 1 FROM miniapp_pattern_themes et WHERE et.master_id=m.id)');
 else if(themeId){
  cond.push('EXISTS (SELECT 1 FROM miniapp_pattern_themes et WHERE et.master_id=m.id AND et.theme_id=?)');
  params.push(themeId);
 }
 if(featured&&!featuredScope)cond.push(featuredProduct+(featured==='unselected'?' IS NULL':' IS NOT NULL'));
 return {sql:' WHERE '+(cond.length?cond.join(' AND '):'1=1'),params,variant,variantParams:vParams};
}
async function batchTags(db:Query,dimension:'topic'|'color',values:string[]):Promise<Map<string,PatternTag[]>>{
 const result=new Map<string,PatternTag[]>();
 if(!values.length)return result;
 const table='pattern_master_tag_links',field='master_id';
 const [raw]=await db.query('SELECT l.'+field+' AS owner_id,t.id,t.name,t.is_archived,t.color_hex '+
  'FROM '+table+' l JOIN shared_tags t ON t.id=l.tag_id WHERE t.dimension='+
  "'"+dimension+"'"+' AND l.'+field+' IN ('+values.map(()=>'?').join(',')+') ORDER BY l.'+field+',t.id',
  values);
 const known=new Set(values);
 for(const row of rows(raw)){
  const owner=id(row.owner_id);
  if(!known.has(owner))throw Error('Tag owner differs from requested set');
  const arr=result.get(owner)??[];
  arr.push({...(dimension==='color'&&row.color_hex?{swatch:String(row.color_hex)}:{}),id:id(row.id),name:String(row.name),isArchived:Number(row.is_archived)===1});
  result.set(owner,arr);
 }
 return result;
}
/** Master count/paging first, all qualifying versions for each page master in one batch.
 * Limit is masters; one unusually large master may have many versions (no fixed version cap).
 * Caller should chunk at most 100 asset IDs per signing call.
 */
export async function searchPatternCatalog(db:Query,input:PatternCatalogQuery):Promise<PatternCatalogPage>{
 const filtered=where(input);
 const [countRaw]=await db.query('SELECT COUNT(*) AS total FROM pattern_masters m'+filtered.sql,filtered.params);
 const total=integer(rows(countRaw)[0]?.total,'catalog total');
 if(!total)return {items:[],total,totalColorways:0,limit:input.limit,offset:input.offset};
 const [colorwayCountRaw]=await db.query(
  'SELECT COUNT(*) AS colorway_total FROM pattern_colorways c JOIN pattern_masters m ON m.id=c.master_id'+
  filtered.sql+filtered.variant,[...filtered.params,...filtered.variantParams]);
 const totalColorways=integer(rows(colorwayCountRaw)[0]?.colorway_total,'colorway total');
 if(input.offset>=total)return {items:[],total,totalColorways,limit:input.limit,offset:input.offset};
 // Sort globally in MySQL BEFORE LIMIT/OFFSET, comparing digits instead of lexicographic numbers.
 // Avoid numeric overflow for pattern numbers with >19 digits.
 const suffix=patternNumberDigits;
 const direction=input.sort==='numberDesc'?'DESC':'ASC';
 const order=input.sort==='newest'?'m.created_at DESC,m.id DESC':
  'LENGTH('+suffix+') '+direction+','+suffix+' '+direction+',m.master_no '+direction+',m.id '+direction;
 const exhibitionColumns=input.exhibition?`,t.id AS theme_id,t.title AS theme_title,t.is_active AS theme_active,
  CASE WHEN ${featuredProduct} IS NULL THEN 0 ELSE 1 END AS featured_count`:'';
 const exhibitionJoins=input.exhibition?' LEFT JOIN miniapp_pattern_themes pt ON pt.master_id=m.id LEFT JOIN miniapp_themes t ON t.id=pt.theme_id':'';
 const [masterRaw]=await db.query(
  'SELECT m.id,m.master_no,m.is_active,m.next_colorway_no,m.width_cm,m.height_cm,'+
  '(SELECT COUNT(*) FROM v2_products p JOIN pattern_colorways pc ON pc.id=p.pattern_colorway_id WHERE pc.master_id=m.id) AS product_count'+
  exhibitionColumns+' FROM pattern_masters m'+exhibitionJoins+filtered.sql+
  ' ORDER BY '+order+' LIMIT ? OFFSET ?',
  [...filtered.params,input.limit,input.offset]);
 const data=rows(masterRaw);
 if(data.length>input.limit)throw Error('Unbounded pattern master page');
 if(!data.length)return {items:[],total,totalColorways,limit:input.limit,offset:input.offset};
 const ownerIds=data.map(row=>id(row.id));
 const condition='c.master_id IN ('+ownerIds.map(()=>'?').join(',')+')'+filtered.variant;
 const [variantRaw]=await db.query(
  'SELECT c.id,c.master_id,c.colorway_no,c.pattern_image_asset_id,c.remark,c.is_active,m.master_no '+
  'FROM pattern_colorways c JOIN pattern_masters m ON m.id=c.master_id WHERE '+condition+
  ' ORDER BY m.master_no,c.colorway_no,c.id',
  [...ownerIds,...filtered.variantParams]);
 const variants=rows(variantRaw),known=new Set(ownerIds),versionIds:string[]=[];
 const versionRows=new Map<string,Row[]>();
 for(const row of variants){
  const parent=id(row.master_id),colorId=id(row.id);
  if(!known.has(parent))throw Error('Unexpected colorway owner');
  versionIds.push(colorId);
  const arr=versionRows.get(parent)??[];arr.push(row);versionRows.set(parent,arr);
 }
 const [topicTags,colorTags]=await Promise.all([
  batchTags(db,'topic',ownerIds),batchTags(db,'color',ownerIds)
 ]);
 const items:PatternMasterPageItem[]=data.map(row=>{
  const parent=id(row.id),masterNo=String(row.master_no);
  return {id:parent,masterNo,isActive:Number(row.is_active)===1,
   widthCm:row.width_cm==null?null:Number(row.width_cm),heightCm:row.height_cm==null?null:Number(row.height_cm),
   nextColorwayNo:integer(row.next_colorway_no,'next sequence'),
   productCount:integer(row.product_count??0,'product count'),
   ...(input.exhibition?{exhibition:{theme:row.theme_id==null?null:{
    id:id(row.theme_id),title:String(row.theme_title),active:Number(row.theme_active)===1
   },featuredCount:integer(row.featured_count,'featured count')}}:{}),
   topicTags:topicTags.get(parent)??[],colorTags:colorTags.get(parent)??[],
   versions:(versionRows.get(parent)??[]).map(v=>{
    const colorwayNo=integer(v.colorway_no,'colorwayNo');
    if(!colorwayNo)throw Error('Invalid colorway number');
    const colorId=id(v.id);
    return {id:colorId,masterId:parent,colorwayNo,patternNo:masterNo+'-'+colorwayNo,
     patternImageAssetId:v.pattern_image_asset_id==null?null:String(v.pattern_image_asset_id),
     remark:String(v.remark??''),isActive:Number(v.is_active)===1,
     colorTags:colorTags.get(parent)??[]};
   })};
 });
 return {items,total,totalColorways,limit:input.limit,offset:input.offset};
}
/** Opened on demand: one master and all versions with their own color tags, no per-version HTTP requests. */
export async function loadPatternEditor(db:Query,masterId:string):Promise<{
 items:(PatternVersion&{masterNo:string})[];nextColorwayNo:number;widthCm:number|null;heightCm:number|null;
}>{
 if(!/^[1-9]\d{0,19}$/.test(masterId)||BigInt(masterId)>MAX)
  throw new PatternCatalogError('Invalid master identity');
 const [parents]=await db.query(
  'SELECT id,master_no,next_colorway_no,width_cm,height_cm FROM pattern_masters WHERE id=? AND deleted_at IS NULL',[masterId]);
 const parent=rows(parents)[0];if(!parent)throw new PatternCatalogError('Pattern master not found',404);
 const masterNo=String(parent.master_no),next=integer(parent.next_colorway_no,'next sequence');
 const [raw]=await db.query(
  'SELECT id,master_id,colorway_no,pattern_image_asset_id,remark,is_active FROM pattern_colorways '+
  'WHERE master_id=? ORDER BY colorway_no,id',[masterId]);
 const versions=rows(raw),colors=versions.length?await batchTags(db,'color',[masterId]):new Map<string,PatternTag[]>();
 return {nextColorwayNo:next,widthCm:parent.width_cm==null?null:Number(parent.width_cm),heightCm:parent.height_cm==null?null:Number(parent.height_cm),items:versions.map(row=>{
  const colorwayNo=integer(row.colorway_no,'colorwayNo'),colorId=id(row.id);
  if(!colorwayNo)throw Error('Invalid colorway identity');
  return {id:colorId,masterId,masterNo,colorwayNo,patternNo:masterNo+'-'+colorwayNo,
   remark:String(row.remark??''),isActive:Number(row.is_active)===1,
   patternImageAssetId:row.pattern_image_asset_id==null?null:String(row.pattern_image_asset_id),
   colorTags:colors.get(masterId)??[]};
 })};
}
