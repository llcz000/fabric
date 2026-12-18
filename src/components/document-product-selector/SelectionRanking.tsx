import React,{useEffect,useRef,useState} from 'react';
import {SwatchBook} from 'lucide-react';
import type {SelectionRank} from '../../../server/customer-samples/sessionDirectory';
import {resolveImageUrls} from '../product-master-v2/catalogModel';
import {resolveSelectionThumbnails} from '../product-master-v2/selectedCardModel';
import {SamplePatternThumbnail} from '../product-master-v2/SamplePatternThumbnail';
import {isDateString,type DateRange} from './documentStatsTrend';

async function loadRanking(apiFetch:typeof fetch,{from,to}:DateRange,signal:AbortSignal):Promise<SelectionRank[]>{
 if((from&&!isDateString(from))||(to&&!isDateString(to))||(from&&to&&from>to))throw Error('统计日期范围不正确');
 const params=new URLSearchParams();
 if(from)params.set('from',from);
 if(to)params.set('to',to);
 const response=await apiFetch('/api/v2/customer-samples/selection-ranking'+(params.size?'?'+params:''),
  {signal,cache:'no-store',headers:{Accept:'application/json'}});
 if(!response.ok)throw Error(response.status===401?'登录已失效，请重新登录':
  response.status===403?'当前账号无权查看选样排行':'选样排行读取失败');
 const body=await response.json();
 if(!Array.isArray(body?.items)||body.items.length>20||body.items.some((row:SelectionRank)=>
  typeof row?.productNo!=='string'||!row.productNo.trim()||typeof row.fabricName!=='string'||!row.fabricName.trim()||
  !Number.isSafeInteger(row.selectionCount)||row.selectionCount<1||
  !(row.patternImageAssetId===null||typeof row.patternImageAssetId==='string')))throw Error('选样排行数据异常');
 return body.items;
}

export function SelectionRanking({apiFetch,range,resolveImages=resolveImageUrls}:{
 apiFetch:typeof fetch;range:DateRange;resolveImages?:typeof resolveImageUrls;
}){
 const [items,setItems]=useState<SelectionRank[]|null>(null);
 const [urls,setUrls]=useState<Map<string,string>|null>(null);
 const [error,setError]=useState(''),[revision,setRevision]=useState(0);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  setItems(null);setError('');setUrls(null);
  void loadRanking(apiFetch,range,signal).then(rows=>{
   if(signal.aborted)return;
   setItems(rows);
   const ids=rows.flatMap(row=>row.patternImageAssetId?[row.patternImageAssetId]:[]);
   return resolveSelectionThumbnails(ids,(batch,s)=>resolveImages(apiFetch,batch,'thumbnail',s),signal)
    .then(images=>{if(!signal.aborted)setUrls(images.urls);})
    .catch(()=>{if(!signal.aborted)setUrls(new Map());});
  }).catch(reason=>{
   if(!signal.aborted)setError(reason instanceof Error?reason.message:'选样排行读取失败');
  });
  return ()=>controller.abort();
 },[apiFetch,range,revision,resolveImages]);
 return <section aria-label="色卡花型选样排行" className="v2-stats-panel rounded-xl border bg-white p-4">
  <h3 ref={heading} tabIndex={-1} className="flex items-center gap-2 font-semibold">
   <SwatchBook size={18} aria-hidden="true" className="text-blue-600"/>色卡花型选样 Top 20
  </h3>
  <p className="mt-1 text-xs leading-5 text-slate-600">按客户选样单创建日期统计，同一货号每单计 1 次</p>
  {error?<div role="alert" className="mt-2 flex items-center gap-3 text-sm text-rose-700">
   {error}<button type="button" className="v2-business-button" onClick={()=>{heading.current?.focus();setRevision(n=>n+1);}}>重试</button>
  </div>:!items?<p role="status" className="mt-3 text-sm text-slate-600">正在读取选样排行…</p>:
   !items.length?<p role="status" className="mt-3 text-sm text-slate-600">所选时段暂无选样记录</p>:
   <ol className="mt-3 grid gap-x-8 lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-[repeat(var(--rank-rows),auto)]"
    style={{'--rank-rows':Math.ceil(items.length/2)} as React.CSSProperties}>
    {items.map(({productNo,fabricName,patternImageAssetId:id,selectionCount},index)=>
     <li key={productNo} className="flex min-w-0 items-center gap-2 border-t border-slate-100 py-2 sm:gap-3">
      <span className={'w-5 shrink-0 text-center text-sm font-semibold tabular-nums '+(index<3?'text-blue-700':'text-slate-500')}>{index+1}</span>
      <span className="v2-selected-thumb shrink-0">
       <SamplePatternThumbnail label={productNo} assetId={id} url={id?urls?.get(id):undefined}
        pending={!urls} failed={!!id&&!!urls&&!urls.has(id)}
        reload={id?async signal=>(await resolveImages(apiFetch,[id],'thumbnail',signal)).get(id):undefined}/>
      </span>
      <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
       <strong className="block font-semibold">{productNo}</strong>
       <span className="text-slate-600">{fabricName}</span>
      </span>
      <span className="shrink-0 text-sm tabular-nums text-slate-600">
       <span className="sr-only">选样次数</span><strong className="text-base font-semibold text-slate-900">{selectionCount}</strong> 次
      </span>
     </li>)}
   </ol>}
 </section>;
}
