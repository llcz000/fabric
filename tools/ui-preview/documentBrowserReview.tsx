import {relatedProductImagesPreview} from './fixtures/relatedProducts';
import React from 'react';
import {V2DocumentBrowser} from '../../src/components/document-product-selector/V2DocumentBrowser';
import V2DocumentWorkspace from '../../src/components/document-product-selector/V2DocumentWorkspace';
import {ConfirmProvider} from '../../src/components/ui/ConfirmDialog';
import {V2DocumentStats} from '../../src/components/document-product-selector/V2DocumentStats';
import type {DocumentStatsData} from '../../src/components/document-product-selector/documentStatsModel';
import type {CompanyProfile} from '../../src/types';
import type {DocumentPrintModel} from '../../src/lib/documentPrintModel';

const qa={settled:false,deleted:false,deletes:0,fail:false,rankUrl:'',failImages:false,statementRequests:0,statementUrl:'',statementFail:false,statementEmpty:false};
const swatches=[
 new URL('./assets/miniapp/fabric-a.webp',import.meta.url).href,
 new URL('./assets/miniapp/fabric-b.webp',import.meta.url).href,
 new URL('./assets/miniapp/detail.webp',import.meta.url).href
];
(window as any).documentQa=qa;
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const documentType=new URLSearchParams(location.search).get('type');
const type=documentType==='sample'?'sample':documentType==='deposit'?'deposit':'bulk';
const stats:DocumentStatsData={
 orderCount:3,metersTotal:35,amountTotal:350,pendingAmount:250,pendingCount:2,
 byType:{sample:{count:1,meters:10,amount:100},bulk:{count:1,meters:20,amount:250},deposit:{count:1,meters:5,contractAmount:700}},
 topProducts:[{productName:'棉麻布',meters:30}],
 recentOrders:[{id:'47',orderNo:'XS20261029-047',date:'2026-10-29',receivingUnit:'测试客户',type,totalMeters:10,totalAmount:200}],compare:null
};
const printModel:DocumentPrintModel={
 type:type==='bulk'?'sales':type,title:{sample:'样布码单',bulk:'大货码单',deposit:'定金单'}[type],companyName:'示例面料公司',companyLines:['示例地址','示例电话'],
 docNo:'XS20261029-047',dateText:'2026-10-29',customerName:'测试客户',
 columns:[{key:'itemNo',label:'货号',webFraction:1,excelWidth:11}],rows:[['G0001-1-F001']],
 summaries:[{left:'合计：10.00 米'}],terms:'',signature:{issuer:'',receiver:'',phone:'',receiverAddress:''}
};
const apiFetch=(async(input,init)=>{
 const url=String(input);
 if(/\/(selector|access-urls|customers(?:\/capability)?)(?:\?|$)/.test(url))return workspaceFetch(input,init);
 if(url==='/api/v2/documents/47'&&init?.method!=='DELETE'){
  const revision=(qa.settled?'b':'a').repeat(64);
  if(init?.method==='PATCH'){
   const payload=JSON.parse(String(init.body));
   if(qa.fail||payload.expectedRevision!==revision)return json({},409);
   if(type==='deposit'||JSON.stringify(payload.items)!==JSON.stringify([{id:'51',fields:{}}])||payload.removeIds.length)return json({},400);
   qa.settled=payload.settled;
  }
  return json({id:'47',type,revision,settled:qa.settled,orderNo:'XS20261029-047',date:'2026-10-29',receivingUnit:'测试客户',
   totalMeters:10,totalPieces:1,totalAmount:200,deductionMeters:0,displaySnapshot:{terms:''},
   items:[{id:'51',source:'product',productId:'1',productNo:'G001-1-F018',productName:'轻薄雪纺',colorNo:'1',
    meters:10,pieceMeters:[10],unitPrice:20,amount:200,deductionMeters:0,remark:''}]});
 }
 if(init?.method==='DELETE'){
  qa.deletes++;
  if(JSON.stringify(JSON.parse(String(init.body)))!==JSON.stringify({confirm:true}))return json({},400);
  if(qa.fail)return json({},503);
  qa.deleted=true;return json({deleted:true});
 }
 if(url==='/api/v2/documents/47/print-model?preview=1')return json(printModel);
 if(url==='/api/company')return json({company_name:'示例面料公司'});
 if(url.startsWith('/api/v2/documents/statement?')){
  qa.statementRequests++;qa.statementUrl=url;
  if(qa.statementFail)return json({error:'无法读取对账单，请重试。'},503);
  const q=new URL(url,location.href).searchParams;
  return json({customer:q.get('customer'),from:q.get('from')??'2026-10-01',to:q.get('to')??'2026-10-29',orders:qa.statementEmpty?[]:[{type:'sample',date:q.get('from')??'2026-10-01',number:'YB20261001-001',amount:50,deposit:0,lines:[{asset:'',name:'示例面料',color:'1',product:'G002-1-F018',meters:5,pieces:1,loss:0,price:10,amount:50}]},{type:'bulk',date:q.get('to')??'2026-10-29',number:'XS20261029-047',amount:200,deposit:20,lines:[{asset:'',name:'轻薄雪纺',color:'1',product:'G001-1-F018',meters:10,pieces:1,loss:0,price:20,amount:200}]}]});
 }
 if(url.startsWith('/api/v2/documents/stats'))return json(stats);
 if(url.startsWith('/api/v2/customer-samples/selection-ranking')){
  qa.rankUrl=url;
  if(qa.fail)return json({},503);
  const query=new URL(url,location.href).searchParams;
  const length=query.has('from')?(query.has('to')?3:0):20;
  return json({items:Array.from({length},(_,i)=>({
   productNo:'G0'+(393-i)+'-'+(1+i%3)+'-F00'+(1+i%4),
   fabricName:['人丝顺纡绉','棉麻印花','轻薄雪纺','长品名测试双层印花提花面料'][i%4],
   patternImageAssetId:i===5?null:'00000000-0000-4000-8000-00000000000'+i%3,
   selectionCount:42-i*2
  }))});
 }
 if(new URLSearchParams(location.search).has('pagination')){
  const query=new URL(url,location.href).searchParams;
  const limit=Number(query.get('limit')||20),offset=Number(query.get('offset')||0);
  const rows=Array.from({length:43},(_,i)=>({
   id:String(47+i),orderNo:'XS20261029-'+String(47+i).padStart(3,'0'),date:'2026-10-29',
   receivingUnit:i%2?'示例客户':'测试客户',type,totalMeters:10,totalPieces:1,totalAmount:200,settled:qa.settled
  })).filter(row=>row.receivingUnit.includes(query.get('customer')||'')&&(!qa.deleted||row.id!=='47'));
  const total=rows.length;
  if(url.includes('matching-totals'))return json({matchingLineCount:total,metersTotal:10*total,piecesTotal:total,amountTotal:200*total});
  return json({total,limit,offset,items:rows.slice(offset,offset+limit)});
 }
 if(url.includes('matching-totals'))return json({matchingLineCount:qa.deleted?0:1,metersTotal:10,piecesTotal:1,amountTotal:200});
 return json({total:qa.deleted?0:1,limit:20,offset:0,items:qa.deleted?[]:[{id:'47',orderNo:'XS20261029-047',date:'2026-10-29',receivingUnit:'测试客户',type,totalMeters:10,totalPieces:1,totalAmount:200,settled:qa.settled}]});
}) as typeof fetch;
export function DocumentStatsReview(){return <V2DocumentStats apiFetch={apiFetch} onProduct={()=>{}} onDocument={()=>{}}
 resolveImages={async(_,ids,variant)=>{
  if(variant!=='thumbnail'||new Set(ids).size!==ids.length)throw Error('Expected unique thumbnail requests');
  return new Map(ids.filter(id=>!qa.failImages||!id.endsWith('0')).map(id=>[id,swatches[Number(id.slice(-1))]]));
 }}/>;}
export function DocumentBrowserReview(){return <V2DocumentBrowser apiFetch={apiFetch} role="admin" companyProfile={{} as CompanyProfile}/>;}
const workspaceFetch:typeof fetch=async(input,init)=>{
 const {pathname,searchParams:q}=new URL(String(input),location.href);
 if(pathname.endsWith('/customers/capability'))return Response.json({enabled:true});
 if(pathname.endsWith('/customers'))return Response.json({items:[],total:0});
 if(pathname.endsWith('/reserve-number'))return Response.json({orderNo:'XS20261202-001'});
 if(pathname.endsWith('/selector')){
  const offset=Number(q.get('offset')),limit=Number(q.get('limit')||20);
  const rows=Array.from({length:36},(_,i)=>{
   const id=String(36-i),n=id.padStart(3,'0');
   return {id,productNo:'G'+n+'-1-F018',masterNo:'G'+n,colorwayNo:1,fabricName:i%2?'高密棉麻':'轻薄雪纺',
    composition:i%2?'棉 60% · 麻 40%':'聚酯纤维 100%',weight:125,weightUnit:'gsm',widthCm:145,
    patternImageAssetId:'00000000-0000-4000-8000-000000000'+n,thumbnailUrl:null};
  }).filter(r=>r.productNo.includes(q.get('productNo')||'')&&r.fabricName.includes(q.get('fabricName')||''));
  return Response.json({items:rows.slice(offset,offset+limit),total:rows.length,offset,limit});
 }
 if(pathname.endsWith('/access-urls'))return relatedProductImagesPreview(init);
 return new Response(null,{status:403});
};
const previewFetch:typeof fetch=(input,init)=>location.search.includes('workspace=1')?workspaceFetch(input,init):fetch(String(input),init);
export function DocumentPickerReview(){
 return <ConfirmProvider><V2DocumentWorkspace apiFetch={previewFetch} role="admin"
  companyProfile={{name:'示例面料公司',address:'示例地址',phone:'',defaultTerms:''} as CompanyProfile}
  onSaved={()=>{}} onCancel={()=>{}}/></ConfirmProvider>;
}
