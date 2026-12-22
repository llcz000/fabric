import type {SelectionCard,SelectionCardPage} from '../../../server/customer-samples/sessionCardSearch';
import {SelectionHttpError,selectionAccessRevoked,type SelectionApi} from './sampleSelectionClient';
import type {PatternNumberSort} from '../../lib/patternNumberOrder';
export type {SelectionCard,SelectionCardPage};
export interface ManualFilters{sessionId:string|null;query:string;offset:number;selected?:boolean;sort?:PatternNumberSort}
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[1-9]\d{0,19}$/.test(x)&&BigInt(x)<=18446744073709551615n;
/** Search private sample cards, with a session scope once an order exists. */
export async function searchManualCards(apiFetch:typeof fetch,filters:ManualFilters,signal?:AbortSignal):Promise<SelectionCardPage>{
 if((filters.sessionId===null?filters.selected:!validId(filters.sessionId))||!Number.isSafeInteger(filters.offset)||filters.offset<0)throw Error('Invalid card search');
 const query=new URLSearchParams({query:filters.query.trim(),limit:'20',offset:String(filters.offset)});
 if(filters.selected)query.set('selected','true');
 if(filters.sort)query.set('sort',filters.sort);
 const path=filters.sessionId===null?'/available-cards':'/sessions/'+filters.sessionId+'/cards';
 const response=await apiFetch('/api/v2/customer-samples'+path+'?'+query,{signal,cache:'no-store',headers:{Accept:'application/json'}});
 if(!response.ok)throw new SelectionHttpError(response.status);
 const raw=await response.json() as SelectionCardPage;
 if(!raw||!Array.isArray(raw.items)||!Number.isSafeInteger(raw.total)||raw.total<0||raw.limit!==20||raw.offset!==filters.offset||
  new Set(raw.items.map(c=>c?.id)).size!==raw.items.length)throw Error('Invalid card search response');
 for(const card of raw.items){
  if(!card||!validId(card.id)||typeof card.cardNo!=='string'||typeof card.fabricName!=='string'||!Array.isArray(card.products)||!card.products.length||
   new Set(card.products.map(p=>p.id)).size!==card.products.length||card.products.some(p=>!validId(p.id)||typeof p.productNo!=='string'||typeof p.patternNo!=='string'||!p.patternNo||
    !(p.patternImageAssetId===null||typeof p.patternImageAssetId==='string')||!Number.isSafeInteger(p.colorwayNo)||p.colorwayNo<1))throw Error('Invalid card candidate');
 }
 return raw;
}
// Separate SKU searches can each return a different subset of the same card.
export function groupManualChoices(choices:[string,SelectionCard][]){
 const groups=new Map<string,{card:SelectionCard;productIds:string[]}>();
 for(const [id,source] of choices){
  const product=source.products.find(p=>p.id===id);
  if(!product)throw Error('请选择该色卡中的有效配色');
  const group=groups.get(source.id)??{card:{...source,products:[]},productIds:[]};
  group.card.products.push(product);
  group.productIds.push(id);
  groups.set(source.id,group);
 }
 return groups;
}
export function createManualSelectionAction(options:{sessionId:string;addManual:SelectionApi['addManual'];reload:()=>Promise<void>}):
 (card:SelectionCard,productIds?:string[])=>ReturnType<SelectionApi['addManual']>{
 let pending=false;
 return async(card,productIds)=>{
  if(pending)throw Error('正在处理中，请稍候');
  
  if(!validId(card.id)||!card.products.length||productIds!==undefined&&(!productIds.length||new Set(productIds).size!==productIds.length||productIds.some(id=>!card.products.some(p=>p.id===id))))throw Error('请选择该色卡中的有效配色');
  pending=true;
  try{
   const result=await options.addManual(options.sessionId,card.id,productIds);
   try{await options.reload();}catch(error){
    if(selectionAccessRevoked(error))throw error;
    throw Error('补选已处理，但清单刷新失败，请刷新核对');
   }
   return result;
  }finally{pending=false;}
 };
}
