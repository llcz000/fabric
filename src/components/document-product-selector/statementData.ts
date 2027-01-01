import type {CompanyProfile} from '../../types';
import {emptyStatement,summarize,type Statement,type StatementLine} from '../../lib/statement';
import {mapV2Company} from '../product-master-v2/v2AppModel';
import {documentSearchParams,type DocumentSearchFilters} from './documentSearchModel';

export function statementData(s:Statement,company:CompanyProfile,images:Map<string,string>){
 const config={...emptyStatement,...company.statement};
 const totals=summarize(s),loss=totals.loss>0;
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
 const labels=['开单日期','类型','单据编号','花型','货号','色号','品名','匹数','米数（米）',...(loss?['扣损（米）']:[]),'单价','金额','合计金额','预收订金','应收金额'];
 const detail=(l:StatementLine)=>[l.product,l.color,l.name,l.pieces,l.meters,...(loss?[l.loss||'—']:[]),l.price,l.amount];
 const title=config.title||company.name+'对账单';
 const account=config.accountName||(config.account?company.name:'');
 const pay=[account&&'收款户名　'+account,config.bank&&'开户银行　'+config.bank,config.account&&'对公账号　'+config.account].filter(Boolean);
 const contact=[config.contact&&'联系人　'+config.contact,config.mobile&&'手机　'+config.mobile].filter(Boolean);
 const widths=[64,39,113,53,54,36,81,36,68,...(loss?[68]:[]),52,73,78,72,78];
 return {s,company,images,config,totals,loss,date,labels,detail,title,pay,contact,widths,
  file:[s.customer,s.from,s.to,'对账单'].join('_').replace(/[\\/:*?"<>|]/g,'-')};
}
export type Data=ReturnType<typeof statementData>;

// Fetch only authenticated thumbnails. Convert to portable PNGs for offline Excel and PDF.
async function thumbnail(api:typeof fetch,id:string,signal:AbortSignal){
 const response=await api('/api/image-assets/'+encodeURIComponent(id)+'/content?variant=thumbnail',{signal});
 if(!response.ok)return;
 const bitmap=await createImageBitmap(await response.blob());
 try{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=144;
  const ctx=canvas.getContext('2d')!;
  const scale=144/Math.max(bitmap.width,bitmap.height),w=bitmap.width*scale,h=bitmap.height*scale;
  ctx.drawImage(bitmap,(144-w)/2,(144-h)/2,w,h);
  return canvas.toDataURL('image/png');
 }finally{bitmap.close();}
}
export async function loadStatement(api:typeof fetch,f:DocumentSearchFilters,signal:AbortSignal){
 if(!f.customer.trim())throw Error('请先填写对账客户。');
 if(f.type==='deposit'||f.settled!=='false')throw Error('请选择未结清状态，仅支持样布和大货码单。');
 const params=documentSearchParams(f);
 params.delete('offset');params.delete('limit');
 const [response,profile]=await Promise.all(['/api/v2/documents/statement?'+params,'/api/company'].map(url=>api(url,{signal,cache:'no-store'})));
 if(!response.ok){
  if([400,422].includes(response.status))throw Error((await response.json()).error);
  throw Error('无法读取对账单，请检查登录状态及查看权限。');
 }
 if(!profile.ok)throw Error('无法读取最新开单设置。');
 const company=mapV2Company(await profile.json());
 const s:Statement=await response.json();
 if(!Array.isArray(s.orders))throw Error('对账单数据不完整，请重试。');
 if(!s.orders.length)throw Error('没有符合条件的未结清单据。');
 const images=new Map<string,string>();
 const queue=[...new Set(s.orders.flatMap(o=>o.lines.map(l=>l.asset).filter(Boolean)))];
 await Promise.all(Array.from({length:Math.min(6,queue.length)},async()=>{
  while(queue.length){
   signal.throwIfAborted();
   const id=queue.pop()!;
   const png=await thumbnail(api,id,signal).catch(()=>undefined);
   if(png)images.set(id,png);
  }
 }));
 signal.throwIfAborted();
 return statementData(s,company,images);
}
