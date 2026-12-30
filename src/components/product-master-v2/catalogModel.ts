import {createImageReadCache} from '../../../server/image-assets/readCache';

/** P4-4 Fabric V2 product list API/interaction model; never use legacy product endpoints. */
export type CatalogStatus='active'|'inactive'|'all';
export type CardAssociation='all'|'linked'|'unlinked';
export interface CatalogFilters{
 productNo:string;fabricName:string;topicTagIds:string[];colorTagIds:string[];
 status:CatalogStatus;limit:number;offset:number;cardAssociation?:CardAssociation;sort?:'numberAsc'|'numberDesc';
 productId?:string;
}
export interface CatalogTag{swatch?:string;id:string;name:string;isArchived:boolean}
export interface CatalogProduct{
 id:string;productNo:string;patternColorwayId:string;fabricId:string;masterId:string;
 masterNo:string;colorwayNo:number;fabricNo:string;fabricName:string;
 composition:string|null;weightValue:number|null;weightUnit:'gsm'|'mm'|null;
 fabricRemark?:string|null;
 widthCm:number|null;remark:string;isActive:boolean;isAvailableForSampling:boolean;masterActive:boolean;
 colorwayActive:boolean;fabricActive:boolean;isSelectable:boolean;rowVersion:string;
 patternImageAssetId:string|null;topicTags:CatalogTag[];colorTags:CatalogTag[];
 imageCounts:{fabricDisplay:number;detail:number;aiEffect:number};totalImages:number;
 /** Older list responses may omit the reference status. */
 hasOrderReference?:boolean;
 /** Missing only for an older response; never interpret unread metadata as unlinked. */
 sampleCard?:{id:string;cardNo:string;isActive:boolean;needsReprint:boolean}|null;
}
export interface CatalogPage{items:CatalogProduct[];total:number;limit:number;offset:number}
export interface CatalogDeletionImpact{
 orderBlocked:boolean;sampleCount:number;sessions:{id:string;customerReference:string}[];
}
export type CatalogAction=
 |{type:'productNo'|'fabricName';value:string}
 |{type:'topic'|'color';id:string}
 |{type:'status';value:CatalogStatus}
  |{type:'cardAssociation';value:CardAssociation}
 |{type:'sort';value:CatalogFilters['sort']}
 |{type:'page';offset:number}
 |{type:'reset'};
export const emptyCatalogFilters:CatalogFilters={
 productNo:'',fabricName:'',topicTagIds:[],colorTagIds:[],status:'active',limit:50,offset:0,cardAssociation:'all'
};
export function reduceCatalogFilters(value:CatalogFilters,action:CatalogAction):CatalogFilters{
 if(action.type==='reset')return {...emptyCatalogFilters,topicTagIds:[],colorTagIds:[]};
 if(action.type==='sort')return {...value,sort:action.value,offset:0};
 if(action.type==='page')return {...value,offset:action.offset};
 if(action.type==='productNo'||action.type==='fabricName')
  return {...value,[action.type]:action.value,offset:0};
 if(action.type==='status')return {...value,status:action.value,offset:0};
 if(action.type==='cardAssociation')return {...value,cardAssociation:action.value,offset:0};
 if(action.type==='topic'||action.type==='color'){
  const key=action.type==='topic'?'topicTagIds':'colorTagIds';
  const old=value[key];
  if(!old.includes(action.id)&&old.length>=10)return value;
  const next=old.includes(action.id)?old.filter(x=>x!==action.id):[...old,action.id];
  return {...value,[key]:next,offset:0};
 }
 return value;
}
export function buildCatalogUrl(endpoint:string,value:CatalogFilters):string{
 const params=new URLSearchParams();
 if(value.productId)params.set('productId',value.productId);
 if(value.productNo.trim())params.set('productNo',value.productNo.trim());
 if(value.fabricName.trim())params.set('fabricName',value.fabricName.trim());
 if(value.topicTagIds.length)params.set('topicTagIds',value.topicTagIds.join(','));
 if(value.colorTagIds.length)params.set('colorTagIds',value.colorTagIds.join(','));
 params.set('status',value.status);
 if(value.sort)params.set('sort',value.sort);
 if(value.cardAssociation&&value.cardAssociation!=='all')params.set('cardAssociation',value.cardAssociation);
 params.set('limit',String(value.limit));params.set('offset',String(value.offset));
 return endpoint+'?'+params.toString();
}
const bigint=(s:unknown):s is string=>typeof s==='string'&&/^[1-9]\d{0,19}$/.test(s)&&BigInt(s)<=18446744073709551615n;
const safeNumber=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const counts=(raw:any):boolean=>!!raw&&typeof raw==='object'&&
 ['fabricDisplay','detail','aiEffect'].every(k=>Number.isSafeInteger(raw[k])&&raw[k]>=0&&raw[k]<=10);
export function parseCatalogPage(raw:unknown):CatalogPage{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('产品列表数据格式错误');
 const page=raw as Record<string,unknown>;
 if(!Array.isArray(page.items)||!Number.isSafeInteger(page.total)||Number(page.total)<0||
  !Number.isSafeInteger(page.limit)||Number(page.limit)<1||Number(page.limit)>100||
  !Number.isSafeInteger(page.offset)||Number(page.offset)<0||
  page.items.length>Number(page.limit))throw Error('产品分页数据格式错误');
 const isTag=(t:any):boolean=>!!t&&bigint(t.id)&&typeof t.name==='string'&&typeof t.isArchived==='boolean';
 for(const input of page.items){
  if(!input||typeof input!=='object')throw Error('产品数据错误');
  const x=input as Record<string,unknown>,images=x.imageCounts as any;
   if(x.sampleCard!==undefined&&x.sampleCard!==null){
    const card=x.sampleCard as Record<string,unknown>;
    if(typeof card!=='object'||Array.isArray(card)||!bigint(card.id)||typeof card.cardNo!=='string'||
     !card.cardNo.trim()||card.cardNo.length>129||/[\p{Cc}\p{Cf}]/u.test(card.cardNo)||
     typeof card.isActive!=='boolean'||typeof card.needsReprint!=='boolean')throw Error('产品色卡资料格式错误');
   }
  if(!bigint(x.id)||!bigint(x.patternColorwayId)||!bigint(x.fabricId)||
   !bigint(x.masterId)||!bigint(x.rowVersion)||
   !['productNo','masterNo','fabricNo','fabricName','remark'].every(k=>typeof x[k]==='string')||
   !Number.isSafeInteger(x.colorwayNo)||Number(x.colorwayNo)<1||
   !(x.composition===null||typeof x.composition==='string')||
   !(x.fabricRemark===undefined||x.fabricRemark===null||typeof x.fabricRemark==='string')||
   !(x.weightValue===null&&x.weightUnit===null||safeNumber(x.weightValue)&&['gsm','mm'].includes(String(x.weightUnit)))||
   !(x.widthCm===null||safeNumber(x.widthCm))||
   !['isActive','isAvailableForSampling','masterActive','colorwayActive','fabricActive','isSelectable'].every(k=>typeof x[k]==='boolean')||
   !(x.hasOrderReference===undefined||typeof x.hasOrderReference==='boolean')||
   !(x.patternImageAssetId===null||typeof x.patternImageAssetId==='string')||
   !Array.isArray(x.topicTags)||!(x.topicTags as unknown[]).every(isTag)||
   !Array.isArray(x.colorTags)||!(x.colorTags as unknown[]).every(isTag)||
   !counts(images)||!Number.isSafeInteger(x.totalImages)||
   Number(x.totalImages)!==images.fabricDisplay+images.detail+images.aiEffect){
    throw Error('产品行数据格式错误');
   }
 }
 return raw as CatalogPage;
}
async function json(response:Response):Promise<unknown>{
 if(!response.ok)throw Object.assign(Error('请求失败（HTTP '+response.status+'）'),{status:response.status});
 return response.json();
}
export async function fetchCatalogPage(apiFetch:typeof fetch,filter:CatalogFilters,signal?:AbortSignal,endpoint='/api/v2/products'){
 return parseCatalogPage(await json(await apiFetch(buildCatalogUrl(endpoint,filter),{signal})));
}
export async function fetchCatalogDeletionImpact(apiFetch:typeof fetch,id:string,signal:AbortSignal):Promise<CatalogDeletionImpact>{
 if(!bigint(id))throw Error('无效产品编号');
 const raw=await json(await apiFetch('/api/v2/products/'+id+'/deletion-impact',{signal})) as CatalogDeletionImpact;
 if(!raw||typeof raw.orderBlocked!=='boolean'||!Number.isSafeInteger(raw.sampleCount)||!Array.isArray(raw.sessions)||
  raw.sampleCount<raw.sessions.length||raw.sessions.some(row=>!row||!bigint(row.id)||typeof row.customerReference!=='string'))
  throw Error('删除限制数据错误');
 return raw;
}
export async function loadCatalogTags(apiFetch:typeof fetch,dimension:'topic'|'color',signal?:AbortSignal,linkedArchivedOnly=false):Promise<CatalogTag[]>{
 const suffix=linkedArchivedOnly&&dimension==='topic'?'&includeArchived=true&linkedArchivedOnly=true':'';
 const v=await json(await apiFetch('/api/v2/tags?dimension='+dimension+suffix,{signal}));
 if(!v||typeof v!=='object'||!Array.isArray((v as {items?:unknown}).items))
  throw Error('标签返回数据格式错误');
 const items=(v as {items:unknown[]}).items;
 if(!items.every(x=>!!x&&typeof x==='object'&&bigint((x as CatalogTag).id)&&
  typeof (x as CatalogTag).name==='string'&&
  typeof (x as CatalogTag).isArchived==='boolean'&&
  (x as {dimension?:unknown}).dimension===dimension))throw Error('标签行数据格式错误');
 return items.map(x=>{const t=x as CatalogTag;return {id:t.id,name:t.name,isArchived:t.isArchived,...(t.swatch?{swatch:t.swatch}:{})};});
}
/** A ref-checked revision counter; outdated completions must not overwrite newer filters. */
export function createLatestRequestGuard(){
 let epoch=0;
 return {next:()=>++epoch,isCurrent:(token:number)=>token===epoch,cancel:()=>{epoch++;}};
}
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function validAssetId(id:string):boolean{return UUID.test(id);}
type ImageVariant='thumbnail'|'display'|'original';
type ImageGrant={url:string;expires:number};
const imageSessions=new WeakMap<typeof fetch,{
 previews:ReturnType<typeof createImageReadCache<Blob>>;
 grants:Map<string,ImageGrant>;pending:Map<string,Promise<ImageGrant|undefined>>;
}>();

// Use only for a transport bound to one immutable authenticated session.
export function cacheSessionImageUrls(apiFetch:typeof fetch):typeof fetch{
 imageSessions.set(apiFetch,{previews:createImageReadCache<Blob>(8*1024*1024,60_000,blob=>blob.size),grants:new Map(),pending:new Map()});
 return apiFetch;
}

export function readSessionPreview(apiFetch:typeof fetch,path:string,load:()=>Promise<Blob>){
 const session=imageSessions.get(apiFetch);
 return session?session.previews(path,load):load();
}

async function requestImageGrants(apiFetch:typeof fetch,ids:string[],variant:ImageVariant,signal?:AbortSignal){
 const grants=new Map<string,ImageGrant>();
 const res=await json(await apiFetch('/api/image-assets/access-urls',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({requests:ids.map(assetId=>({assetId,variant}))}),signal
 }));
 if(!res||typeof res!=='object'||!Array.isArray((res as {results?:unknown}).results))throw Error('图片地址响应错误');
 for(const r of (res as {results:unknown[]}).results){
  if(!r||typeof r!=='object')throw Error('图片地址响应错误');
  const item=r as {assetId?:unknown;variant?:unknown;url?:unknown;expiresAt?:unknown};
  if(typeof item.assetId!=='string'||!ids.includes(item.assetId)||
   item.variant!==variant||typeof item.url!=='string'||
   !/^https:\/\/[^\s]+$/.test(item.url))throw Error('图片签名地址无效');
  grants.set(item.assetId,{url:item.url,expires:typeof item.expiresAt==='string'?Date.parse(item.expiresAt):0});
 }
 return grants;
}

export function cachedThumbnailUrls(apiFetch:typeof fetch,ids:string[]){
 const urls=new Map<string,string>(),session=imageSessions.get(apiFetch);
 if(!session)return urls;
 const cutoff=Date.now()+30_000;
 for(const id of ids){
  const grant=session.grants.get('thumbnail:'+id);
  if(grant&&grant.expires>cutoff)urls.set(id,grant.url);
 }
 return urls;
}

export type ImageResolveOptions={onCached?:(urls:Map<string,string>)=>void;originalPolicy?:"reuse"|"refresh"};
export async function resolveImageUrls(apiFetch:typeof fetch,ids:string[],variant:ImageVariant,signal?:AbortSignal,options?:ImageResolveOptions):Promise<Map<string,string>>{
 const unique=[...new Set(ids.filter(Boolean))];
 if(unique.some(id=>!validAssetId(id))||unique.length>100)throw Error('非法图片资产编号');
 const urls=new Map<string,string>();
 if(!unique.length)return urls;
 signal?.throwIfAborted();
 // Only viewers with explicit retry support may retain original grants across opens.
 const session=variant==='original'&&!options?.originalPolicy?undefined:imageSessions.get(apiFetch);
 if(!session){
  for(const [id,grant] of await requestImageGrants(apiFetch,unique,variant,signal))urls.set(id,grant.url);
  return urls;
 }
 const key=(id:string)=>variant+':'+id;
 const minimumExpiry=Date.now()+30_000;
 const missing=unique.filter(id=>{
  const grant=session.grants.get(key(id));
  if(options?.originalPolicy!=='refresh'&&grant&&grant.expires>minimumExpiry){
   // Keep frequently revisited thumbnails resident while browsing long galleries.
   session.grants.delete(key(id));
   session.grants.set(key(id),grant);
   urls.set(id,grant.url);
   return false;
  }
  session.grants.delete(key(id));
  return !session.pending.has(key(id));
 });
 if(urls.size&&urls.size<unique.length)options?.onCached?.(new Map(urls));
 if(missing.length){
  // One consumer's navigation must not cancel a request shared by other views.
  const batch=requestImageGrants(apiFetch,missing,variant);
  for(const id of missing){
   const entry=key(id);
   session.pending.set(entry,batch.then(grants=>{
    const grant=grants.get(id);
    if(grant&&grant.expires>Date.now()+30_000){
     session.grants.set(entry,variant==='original'?{...grant,expires:Math.min(grant.expires,Date.now()+90_000)}:grant);
     if(session.grants.size>512)session.grants.delete(session.grants.keys().next().value!);
    }
    return grant;
   }).finally(()=>session.pending.delete(entry)));
  }
 }
 await Promise.all(unique.map(async id=>{
  const grant=await session.pending.get(key(id));
  if(grant)urls.set(id,grant.url);
 }));
 signal?.throwIfAborted();
 return urls;
}
export interface CatalogProductImages{
 id:string;productNo:string;images:{fabricDisplay:string[];detail:string[];aiEffect:string[]};
}
export async function getCatalogProductImages(apiFetch:typeof fetch,id:string,signal?:AbortSignal):Promise<CatalogProductImages>{
 if(!bigint(id))throw Error('无效产品编号');
 const raw=await json(await apiFetch('/api/v2/products/'+id,{signal}));
 if(!raw||typeof raw!=='object')throw Error('产品图片数据错误');
 const x=raw as any;
 if(x.id!==id||typeof x.productNo!=='string'||!x.images||typeof x.images!=='object'||
  !['fabricDisplay','detail','aiEffect'].every(k=>Array.isArray(x.images[k])&&
   x.images[k].length<=10&&x.images[k].every((v:unknown)=>typeof v==='string'&&validAssetId(v)))){
  throw Error('产品图片数据错误');
 }
 return {id,productNo:x.productNo,images:x.images};
}
