import StatementView from './StatementView';
import {loadStatement,type Data} from './statementData';
import {Button,SearchInput,Select} from '../ui/fabric';
import {useDesktopControls,DataTable,DetailDrawer,FilterBar} from '../ui/fabric/Workspace';
import {LibraryPagination} from '../product-master-v2/LibraryPagination';
import {ActionIcon} from '../product-master-v2/ActionIcon';
import React,{useEffect,useRef,useState} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight,Plus,Info,X,Search} from 'lucide-react';
import {RowActions} from '../ui/fabric/RowActions';
import {resolveImageUrls} from '../product-master-v2/catalogModel';
import {resolveSelectionThumbnails} from '../product-master-v2/selectedCardModel';
import type {DocumentSummary} from './documentSearchModel';
import type {CompanyProfile} from '../../types';
import V2DocumentWorkspace from './V2DocumentWorkspace';
import V2DocumentPrintView from './V2DocumentPrintView';
import {documentResourceUrl,createDocumentSearchController,emptySearchFilters,loadMatchingItems,DocumentQueryError,
 type DocumentSearchFilters,type DocumentSearchState,type MatchingPage} from './documentSearchModel';

const names={sample:'样布码单',bulk:'大货码单',deposit:'定金单'};
const decimal=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=(n:number)=>decimal.format(n);
const hasLines=(f:DocumentSearchFilters)=>!!(f.productNo.trim()||f.productName.trim()||f.colorNo.trim()||f.productId);
const labels={customer:'客户',productNo:'货号',productName:'品名',from:'起始日期',to:'截止日期'};
const periods=['全部日期','今天','昨天','近7天','本月','上月'];
function dateRange(period:string){
 if(period==='全部日期')return {from:'',to:''};
 const now=new Date(),year=now.getFullYear(),month=now.getMonth(),day=now.getDate();
 const date=(m:number,d:number)=>new Date(Date.UTC(year,m,d)).toISOString().slice(0,10);
 if(period==='上月')return {from:date(month-1,1),to:date(month,0)};
 if(period==='本月')return {from:date(month,1),to:date(month+1,0)};
 const to=date(month,period==='昨天'?day-1:day);
 return {from:period==='近7天'?date(month,day-6):to,to};
}
const searchKeys=['customer','productNo','productName'] as const;
type SearchKey=typeof searchKeys[number];
function QuerySearch({field,value,update}:{field:SearchKey;value:string;update:(key:SearchKey,value:string)=>void}){
 return <label className="dq-search"><Search size={16} aria-hidden="true"/>
  <SearchInput embedded name={field} autoComplete="off" spellCheck={false} maxLength={100} value={value}
   aria-label={labels[field]} placeholder={'搜索'+labels[field]} onChange={text=>update(field,text)}/>
 </label>;
}
type DateSpan=Pick<DocumentSearchFilters,'from'|'to'>;
function rangeText({from,to}:DateSpan){
 if(!from&&!to)return '全部日期';
 if(from===to)return from;
 return (from||'不限')+' 至 '+(to||'不限');
}
function QueryDates({value,onApply}:{value:DateSpan;onApply:(range:DateSpan)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const today=dateRange('今天').from;
 const [month,setMonth]=useState(today.slice(0,7));
 const [{from,to},setDraft]=useState<DateSpan>({from:'',to:''});
 const [year,m]=month.split('-').map(Number);
 const first=new Date(Date.UTC(year,m-1,1));
 const days=new Date(Date.UTC(year,m,0)).getUTCDate();
 const move=(step:number)=>setMonth(new Date(Date.UTC(year,m-1+step,1)).toISOString().slice(0,7));
 const commit=(span:DateSpan)=>{dialog.current?.close();onApply(span);};
 const preset=periods.find(p=>{const r=dateRange(p);return r.from===value.from&&r.to===value.to;});
 return <>
  <button type="button" className="dq-date-trigger" aria-label="日期范围" aria-haspopup="dialog" title={rangeText(value)}
   onClick={()=>{setMonth((value.from||value.to||today).slice(0,7));setDraft({from:value.from,to:value.to});dialog.current?.showModal();}}>
   <CalendarDays size={16}/>{preset||'自定义日期'}
  </button>
  <dialog ref={dialog} className="dq-calendar" aria-label="选择日期范围" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
   <div>
    <header><strong>开单日期</strong><button type="button" aria-label="关闭日期选择器" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
    <div className="dq-presets">{periods.map(p=><button type="button" key={p} aria-pressed={p===preset} onClick={()=>commit(dateRange(p))}>{p}</button>)}</div>
    <header>
     <button type="button" aria-label="前一个月" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
     <input aria-label="显示月份" type="month" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/>
     <button type="button" aria-label="后一个月" onClick={()=>move(1)}><ChevronRight size={18}/></button>
    </header>
    <div className="dq-days">
     {[...'一二三四五六日'].map(day=><span key={day}>{day}</span>)}
     {Array.from({length:days},(_,i)=>{
      const date=month+'-'+String(i+1).padStart(2,'0');
      return <button key={date} type="button" aria-label={date} aria-current={today===date?'date':undefined}
       aria-pressed={date===from||date===to} className={date>from&&date<to?'dq-between':''}
       style={i===0?{gridColumnStart:(first.getUTCDay()+6)%7+1}:undefined}
       onClick={()=>setDraft(!from||to?{from:date,to:''}:date<from?{from:date,to:from}:{from,to:date})}>{i+1}</button>;
     })}
    </div>
    <footer><span aria-live="polite">{!from?'选择起始日期':!to?from+' 起，选择截止日期':rangeText({from,to})}</span>
     <button type="button" className="dq-primary" disabled={!from||!to} onClick={()=>commit({from,to})}>确定</button>
    </footer>
   </div>
  </dialog>
 </>;
}
const input='mt-1 w-full rounded-lg border border-[#c3c6d7] bg-white px-3 py-2 text-sm text-[#191b24] focus:outline-[#346ef6]';
const button='min-h-10 rounded-lg border border-[#c3c6d7] px-3 py-2 text-sm disabled:opacity-40 max-md:min-h-11';
function DocumentTypeLabel({type}:{type:DocumentSummary['type']}){
 return <span className={'dq-type dq-type-'+type}>{names[type]}</span>;
}
type SettlementEdit={busy:string|null;save:(item:DocumentSummary,value:boolean)=>void};
function Settlement({item,edit}:{item:DocumentSummary;edit?:SettlementEdit}){
 if(item.type==='deposit')return <span className="text-slate-500">不适用</span>;
 if(edit)return <select className={'dq-status dq-settlement '+(item.settled?'dq-paid':'')}
  aria-label={item.orderNo+' 结清状态'} value={String(item.settled)} disabled={!!edit.busy}
  aria-busy={edit.busy===item.id} onChange={event=>edit.save(item,event.target.value==='true')}>
  <option value="false">未结清</option><option value="true">已结清</option>
 </select>;
 return <span className={'dq-status '+(item.settled?'dq-paid':'')}>{item.settled?'已结清':'未结清'}</span>;
}
function Stats({state}:{state:DocumentSearchState}){
 const [tips,setTips]=useState(false);
 const t=state.totals;
 return <section aria-label="命中明细合计" className="dq-stats">
  <div><span>单据数量</span><strong>{state.page?.total??'—'}</strong><small>{t?.matchingLineCount??'—'} 条命中明细</small></div>
  <div><span>命中米数</span><strong>{t?money(t.metersTotal):'—'}</strong> m</div>
  <div><span>命中匹数</span><strong>{t?.piecesTotal??'—'}</strong> 匹</div>
  <div><span>命中金额
   <button type="button" className="dq-help" aria-label="统计口径" aria-expanded={tips}
    onClick={()=>setTips(v=>!v)} onBlur={()=>setTips(false)} onKeyDown={e=>{if(e.key==='Escape')setTips(false);}}><Info size={16}/></button>
   {tips&&<span role="tooltip">单据数包含全部符合条件的单据。明细行数、米数、匹数与金额只汇总所有页中同时满足条件的样布和大货明细，不计定金单、定金及预收。整单数值含未命中行。</span>}
  </span><strong>{t?'¥ '+money(t.amountTotal):'—'}</strong></div>
 </section>;
}
function Figure({item,field}:{item:DocumentSummary;field:'meters'|'amount'|'pieces'}){
 const format=(n:number)=>field==='amount'?'¥ '+money(n):field==='meters'?money(n):String(n);
 const total=field==='amount'?item.totalAmount:field==='meters'?item.totalMeters:item.totalPieces;
 if(item.type==='deposit'&&field==='pieces')return <>—</>;
 const label=item.type==='deposit'&&field==='amount'?'整单合同':'整单';
 return <>{item.matched?<><b>{format(item.matched[field])}</b><small>{label} {format(total)}</small></>:<>
  {format(total)}{label==='整单合同'&&<small>合同金额</small>}</>}
  {field==='meters'&&item.type==='bulk'&&!!item.deductionMeters&&<small>扣损 {money(item.deductionMeters)} 米</small>}</>;
}
export function DocumentSearchResults({state,settlement,expanded,onToggle,onEdit,onPreview,onCopy,onDelete,renderDetails,filtered=false,reset}: {
 settlement?:SettlementEdit;state:DocumentSearchState;expanded:string|null;onToggle(id:string):void;onEdit(id:string):void;onPreview(id:string):void;
 onCopy?:(id:string,no:string)=>void;onDelete?:(id:string,no:string)=>void;
 renderDetails?:(id:string)=>React.ReactNode;filtered?:boolean;reset?:()=>void;
}){
 if(state.loading)return <p role="status" className="dq-loading">正在查询单据…</p>;
 if(state.error)return <p role="alert" className="p-4 text-rose-800">{state.error}</p>;
 if(!state.page||!state.totals)return null;
 if(!state.page.items.length)return <div className="py-12 text-center text-sm">没有符合条件的单据 {reset&&<button className="text-blue-700" onClick={reset}>重置筛选</button>}</div>;
 const current=state.page.items.find(i=>i.id===expanded);
 return <div className="dq-results">
  <div className="dq-scroll" role="region" aria-label="单据列表" tabIndex={0}><DataTable>
   <thead><tr>{['开单日期','单据编号','类型','客户',...(filtered?['命中米数','命中匹数','命中金额']:['整单米数','整单匹数','整单金额']),'结清状态','操作'].map(label=><th key={label}>{label}</th>)}</tr></thead>
   <tbody>{state.page.items.map(item=><tr key={item.id} className={expanded===item.id?'dq-active':''}
    onClick={e=>{if(!(e.target as Element).closest('button, select, .dq-actions')&&!window.getSelection()?.toString()){
     e.currentTarget.querySelector<HTMLButtonElement>('.dq-no')?.focus({preventScroll:true});onToggle(item.id);
    }}}>
    <td>{item.date}</td>
    <td><button className="dq-no" aria-label={'查看单据 '+item.orderNo} onClick={()=>onToggle(item.id)}>{item.orderNo}</button></td>
    <td><DocumentTypeLabel type={item.type}/></td><td>{item.receivingUnit||'—'}</td>
    <td data-label={filtered?'命中米数':'米数'}><Figure item={item} field="meters"/></td>
    <td data-label={filtered?'命中匹数':'匹数'}><Figure item={item} field="pieces"/></td>
    <td data-label={filtered?'命中金额':'金额'}><Figure item={item} field="amount"/></td>
    <td><Settlement item={item} edit={settlement}/></td>
    <td className="dq-actions"><RowActions label={'单据操作 '+item.orderNo} moreLabel="更多操作" actions={[
     {label:'预览',ariaLabel:'预览 / Excel',tooltip:'预览 / Excel',onSelect:()=>onPreview(item.id)},
     {label:'编辑',ariaLabel:'编辑单据',tooltip:'编辑单据',onSelect:()=>onEdit(item.id)}
    ]} more={[
     ...(onCopy?[{label:'复制为新单',icon:'复制为新单' as const,onSelect:()=>onCopy(item.id,item.orderNo)}]:[]),
     ...(onDelete?[{label:'删除',icon:'删除' as const,ariaLabel:'确认删除',danger:true,onSelect:()=>onDelete(item.id,item.orderNo)}]:[])
    ]}/></td>
   </tr>)}</tbody>
  </DataTable></div>
  {current&&renderDetails?.(current.id)}
 </div>;
}
function Drawer({item,apiFetch,filters,onDenied,close,edit,preview}:{
 item:DocumentSummary;apiFetch:typeof fetch;filters:DocumentSearchFilters;onDenied(message:string):void;
 close():void;edit():void;preview():void;
}){
 const ref=useRef<HTMLDialogElement>(null);
 const [all,setAll]=useState(false);
 const whole=React.useMemo(()=>emptySearchFilters(),[]);
 const scoped=hasLines(filters);
 React.useLayoutEffect(()=>{
  const before=document.activeElement;
  const dialog=ref.current!;
  const old=document.body.style.overflow;
  document.body.style.overflow='hidden';dialog.showModal();
  return ()=>{dialog.close();document.body.style.overflow=old;
   if(before instanceof HTMLElement&&before.isConnected)before.focus({preventScroll:true});};
 },[]);
 return <DetailDrawer ref={ref} className="dq-drawer" aria-label="单据详情" onCancel={e=>{e.preventDefault();close();}}
  onClick={e=>{if(e.target===e.currentTarget&&e.clientX<e.currentTarget.getBoundingClientRect().left)close();}}>
  <header><div className="flex items-center gap-3"><DocumentTypeLabel type={item.type}/><Settlement item={item}/></div>
   <button className="p-2" aria-label="关闭详情" onClick={close}><X size={20}/></button></header>
  <div className="dq-body">
   <h2 className="text-lg font-semibold">{item.receivingUnit||'—'}</h2>
   <p className="mt-1 text-sm text-slate-500">{item.orderNo} · {item.date}</p>
   <div className="my-5 rounded-xl bg-slate-50 p-4 text-sm">
    <span>{item.type==='deposit'?'整单合同金额':'整单金额'}</span>
    <strong className="my-1 block text-2xl">¥ {money(item.totalAmount)}</strong>
    {money(item.totalMeters)} 米 {item.type!=='deposit'&&<> · {item.totalPieces} 匹</>}
    {!!item.deductionMeters&&<> · 扣损 {money(item.deductionMeters)} 米</>}
    {item.matched&&<p className="mt-2 text-blue-800">命中 {money(item.matched.meters)} 米 · ¥ {money(item.matched.amount)}</p>}
   </div>
   {scoped?<div className="dq-tabs"><button aria-pressed={!all} onClick={()=>setAll(false)}>命中明细</button>
    <button aria-pressed={all} onClick={()=>setAll(true)}>整单明细</button></div>:<strong>整单明细</strong>}
   <MatchingDetails key={String(all)} apiFetch={apiFetch} orderId={item.id} filters={all?whole:filters} onDenied={onDenied}/>
  </div>
  <footer><button className={button} onClick={edit}>编辑单据</button><button className="dq-primary" onClick={preview}>预览 / Excel</button></footer>
 </DetailDrawer>;
}
function Lines({page,apiFetch}:{page:MatchingPage;apiFetch:typeof fetch}){
 const [urls,setUrls]=useState(new Map<string,string>());
 useEffect(()=>{
  const controller=new AbortController();
  const ids=page.items.flatMap(i=>typeof i.patternAssetId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(i.patternAssetId)?[i.patternAssetId]:[]);
  if(ids.length)void resolveSelectionThumbnails(ids,(batch,signal)=>resolveImageUrls(apiFetch,batch,'thumbnail',signal),controller.signal)
   .then(result=>{if(!controller.signal.aborted)setUrls(result.urls);}).catch(()=>{ /* Keep saved details readable without images. */ });
  return ()=>controller.abort();
 },[page,apiFetch]);
 return <>{page.items.map(i=>{
  const url=urls.get(i.patternAssetId??'');
  return <div key={i.id} className="dq-line">
   <div className="dq-thumb">{url?<img alt={'花型 '+i.productNo+' '+i.colorNo} src={url} loading="lazy"
    onError={()=>setUrls(old=>{const next=new Map(old);next.delete(i.patternAssetId!);return next;})}/>:i.patternAssetId?'暂不可用':'暂无图片'}</div>
   <div><b>{i.productNo||'—'}</b> {i.colorNo&&' / '+i.colorNo}<p>{i.productName||'—'}</p></div>
   <div className="text-right"><b>¥ {money(i.amount)}</b><p>{money(i.meters)} 米 {!!i.pieces&&'· '+i.pieces+' 匹'}</p></div>
  </div>;
 })}</>;
}
function MatchingDetails({apiFetch,orderId,filters,onDenied}:{apiFetch:typeof fetch;orderId:string;filters:DocumentSearchFilters;onDenied(message:string):void}){
 const [page,setPage]=useState<MatchingPage|null>(null),[offset,setOffset]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(true),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const abort=new AbortController();setBusy(true);setError('');setPage(null);
  loadMatchingItems(apiFetch,orderId,filters,offset,abort.signal).then(result=>{
   if(!abort.signal.aborted)setPage(result);
  }).catch(error=>{
   if(abort.signal.aborted)return;
   if(error instanceof DocumentQueryError&&[401,403].includes(error.status))onDenied(error.message);
   else setError(error instanceof Error?error.message:'命中明细读取失败');
  }).finally(()=>{if(!abort.signal.aborted)setBusy(false);});
  return ()=>abort.abort();
 },[apiFetch,orderId,filters,offset,retry,onDenied]);
 if(busy)return <p role="status" className="text-sm">正在读取命中明细…</p>;
 if(error)return <div role="alert" className="text-sm text-rose-800">{error} <button type="button" className={button} onClick={()=>setRetry(v=>v+1)}><ActionIcon name="refresh"/>重试明细</button></div>;
 if(!page)return null;
 return <section aria-label={hasLines(filters)?'命中明细':'整单明细'}>
  <Lines page={page} apiFetch={apiFetch}/>
  {page.total>20&&<div className="mt-3 flex items-center gap-3 text-xs"><button className={button} disabled={offset===0} onClick={()=>setOffset(v=>v-20)}><ActionIcon name="back"/>上一页明细</button><span>第 {offset/20+1} 页</span><button className={button} disabled={offset+20>=page.total} onClick={()=>setOffset(v=>v+20)}><ActionIcon name="next"/>下一页明细</button></div>}
 </section>;
}
export function V2DocumentBrowser({apiFetch,role,companyProfile,initialFilters,referenceNo,onCreate}:{apiFetch:typeof fetch;role:'admin'|'sales';companyProfile:CompanyProfile;initialFilters?:Partial<DocumentSearchFilters>;referenceNo?:string;onCreate?:()=>void}){
 const [filters,setFilters]=useState<DocumentSearchFilters>(()=>({...emptySearchFilters(),...initialFilters})),[applied,setApplied]=useState<DocumentSearchFilters>(()=>({...emptySearchFilters(),...initialFilters}));
 const [state,setState]=useState<DocumentSearchState>({loading:true,error:'',page:null,totals:null});
 const desktop=useDesktopControls();
 const [expanded,setExpanded]=useState<string|null>(null),[limit,setLimit]=useState(20),[offset,setOffset]=useState(0);
 const [selected,setSelected]=useState<{id:string;mode:'edit'|'preview'}|null>(null);
 const [action,setAction]=useState<{id:string;orderNo:string;kind:'copy'|'delete'}|null>(null);
 const [newOrderNo,setNewOrderNo]=useState('');
 const [copyDate,setCopyDate]=useState(new Date().toISOString().slice(0,10));
 const actionDialog=useRef<HTMLDialogElement|null>(null);

 React.useLayoutEffect(()=>{
  if(!action)return;
  const node=actionDialog.current,before=typeof document==='undefined'?null:document.activeElement;
  node?.showModal();
  node?.querySelector<HTMLButtonElement>('[data-delete-cancel]')?.focus();
  return ()=>{node?.close();if(typeof HTMLElement!=='undefined'&&before instanceof HTMLElement&&before.isConnected)before.focus();};
 },[action]);
 const [saving,setSaving]=useState<string|null>(null),[settleError,setSettleError]=useState('');
 const settlementRequest=useRef<AbortController|null>(null);
 const query=useRef({applied,offset,limit,total:0});
 query.current={applied,offset,limit,total:state.page?.total??0};
 const saveSettlement=async(item:DocumentSummary,value:boolean)=>{
  if(settlementRequest.current||item.type==='deposit'||item.settled===value)return;
  const request=new AbortController(),{signal}=request;
  settlementRequest.current=request;setSaving(item.id);setSettleError('');
  const refresh=(saved:boolean)=>{
   const q=query.current;
   const leavesPage=saved&&q.applied.settled===String(item.settled)&&q.total===q.offset+1;
   search(q.applied,leavesPage?Math.max(0,q.offset-q.limit):q.offset,q.limit);
  };
  try{
   const url=documentResourceUrl(item.id);
   const response=await apiFetch(url,{signal});
   if(!response.ok)throw new DocumentQueryError('',response.status);
   const doc=await response.json();
   if(signal.aborted)return;
   if(doc.id!==item.id||doc.type!==item.type||doc.settled!==item.settled||!doc.revision)
    throw new DocumentQueryError('',409);
   const result=await apiFetch(url,{method:'PATCH',signal,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({expectedRevision:doc.revision,settled:value,items:doc.items.map(({id}:{id:string})=>({id,fields:{}})),removeIds:[]})});
   if(!result.ok)throw new DocumentQueryError('',result.status);
   if(signal.aborted)return;
   if(!query.current.applied.settled&&query.current.applied===applied&&query.current.offset===offset&&query.current.limit===limit){
    setState(current=>current.page?{...current,page:{...current.page,items:current.page.items.map(row=>row.id===item.id?{...row,settled:value}:row)}}:current);
   }else refresh(true);
  }catch(error){
   if(signal.aborted)return;
   const status=error instanceof DocumentQueryError?error.status:0;
   if([401,403,404].includes(status)){onDenied('单据不存在或无权修改，请重新查询');return;}
   setSettleError(item.orderNo+' · '+(status===409?'单据已变更，请核对后重试':'结清状态保存失败，请核对后重试'));
   refresh(false);
  }finally{
   if(settlementRequest.current===request){settlementRequest.current=null;setSaving(null);}
  }
 };
 const [actionBusy,setActionBusy]=useState(false);
 const [actionError,setActionError]=useState('');
 const activeAction=useRef<AbortController|null>(null),[exporting,setExporting]=useState(false);
 const act=async()=>{
  if(!action||actionBusy||activeAction.current)return;
  if(action.kind==='copy'&&(!newOrderNo.trim()||newOrderNo===action.orderNo)){setActionError('请输入不同于原单号的新编号');return;}
  setActionBusy(true);setActionError('');
  const current=new AbortController();activeAction.current=current;
  try{
   const response=await apiFetch('/api/v2/documents/'+encodeURIComponent(action.id)+(action.kind==='copy'?'/copy':''),
    {method:action.kind==='copy'?'POST':'DELETE',signal:current.signal,headers:{'Content-Type':'application/json'},
     body:JSON.stringify(action.kind==='copy'?{orderNo:newOrderNo.trim(),date:copyDate}:{confirm:true})});
   if(!response.ok)throw Error(response.status===404?'单据不存在或无权限':response.status===422?'原单含未关联、手工或已停用产品，请新增单据后重新选品':response.status===409?'单号重复或业务状态变化，请重新检查':'保存失败，请重试');
   if(current.signal.aborted)return;
   if(action.kind==='copy'){
    const result=await response.json() as {id:string};
    setAction(null);setSelected({id:result.id,mode:'edit'});
   }else{setAction(null);search(applied,state.page?.items.length===1?Math.max(0,offset-limit):offset);}
  }catch(e){if(!current.signal.aborted)setActionError(e instanceof Error?e.message:'操作失败');}
  finally{if(activeAction.current===current)activeAction.current=null;if(!current.signal.aborted)setActionBusy(false);}
 };
 const exportDocuments=async()=>{
  if(activeAction.current)return;const current=new AbortController();activeAction.current=current;setExporting(true);setActionError('');
  try{const response=await apiFetch('/api/v2/documents/export.json',{signal:current.signal});if(!response.ok)throw Error('单据快照导出失败');const snapshot=await response.json();if(snapshot.format!=='fabric-v2-documents-export-v1'||!Array.isArray(snapshot.documents))throw Error('单据快照不完整');if(current.signal.aborted)return;
   const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='Fabric-单据快照.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(!current.signal.aborted)setActionError(e instanceof Error?e.message:'单据快照导出失败');}finally{if(activeAction.current===current)activeAction.current=null;if(!current.signal.aborted)setExporting(false);}
 };

 const [statement,setStatement]=useState<Data|null>(null);
 const [generating,setGenerating]=useState(false);
 const [statementError,setStatementError]=useState('');
 useEffect(()=>{
  if(!generating)return;
  const request=activeAction.current;
  return ()=>{
   if(request&&activeAction.current===request){request.abort();activeAction.current=null;setGenerating(false);}
  };
 },[filters,generating]);
 const generate=async()=>{
  if(activeAction.current)return;
  const request=new AbortController();activeAction.current=request;
  setGenerating(true);setStatementError('');
  try{
   const data=await loadStatement(apiFetch,filters,request.signal);
   if(!request.signal.aborted)setStatement(data);
  }catch(e){if(!request.signal.aborted)setStatementError(e instanceof Error?e.message:'生成对账单失败');}
  finally{if(activeAction.current===request){activeAction.current=null;setGenerating(false);}}
 };
 const controller=useRef<ReturnType<typeof createDocumentSearchController>|null>(null);
 useEffect(()=>{
  const next=createDocumentSearchController(apiFetch,setState);controller.current=next;
  const initial={...emptySearchFilters(),...initialFilters};setFilters(initial);setApplied(initial);setOffset(0);setLimit(20);setExpanded(null);setSelected(null);
  setGenerating(false);setStatement(null);setStatementError('');setAction(null);setActionError('');setActionBusy(false);setExporting(false);activeAction.current?.abort();activeAction.current=null;
  setSaving(null);setSettleError('');void next.search(initial);return ()=>{settlementRequest.current?.abort();settlementRequest.current=null;next.dispose();activeAction.current?.abort();};
 },[apiFetch,role,initialFilters?.customer,initialFilters?.productName,initialFilters?.productNo,initialFilters?.productId,initialFilters?.colorNo,initialFilters?.type,initialFilters?.from,initialFilters?.to,initialFilters?.settled]);
 const search=(next:DocumentSearchFilters,nextOffset=0,nextLimit=limit)=>{
  setApplied(next);setOffset(nextOffset);setLimit(nextLimit);setExpanded(null);void controller.current?.search(next,nextOffset,nextLimit);
 };
 // Stable callback: detail effects must not restart when unrelated state changes.
 const onDenied=React.useCallback((message:string)=>{controller.current?.revoke(message);setExpanded(null);},[]);
 if(statement)return <StatementView data={statement} back={()=>setStatement(null)}/>;
 if(selected?.mode==='edit')return <V2DocumentWorkspace apiFetch={apiFetch} role={role} companyProfile={companyProfile} documentId={selected.id}
  onCancel={()=>setSelected(null)} onSaved={()=>{setSelected(null);search(applied,offset);}}/>;
 if(selected?.mode==='preview')return <V2DocumentPrintView apiFetch={apiFetch} documentId={selected.id} onBack={()=>setSelected(null)} backLabel="返回查询"/>;
 const apply=(next:DocumentSearchFilters)=>{setStatementError('');setFilters(next);search(next);};
 const reset=()=>apply({...emptySearchFilters(),productId:initialFilters?.productId});
 const update=(key:keyof DocumentSearchFilters,value:string)=>{setStatementError('');setFilters({...filters,[key]:value});};
 const open=(id:string,mode:'edit'|'preview')=>{setExpanded(null);setSelected({id,mode});};
 const PageSize=desktop?Select:'select';
 const pager=(label:string,className?:string)=>state.page&&(
   <LibraryPagination label={label} className={className} page={{offset,limit,total:state.page.total}} disabled={state.loading}
    summary={<span className="flex items-center gap-3">共 {state.page.total} 张单据 <label className={desktop?'inline-flex items-center gap-2 whitespace-nowrap':undefined}>每页 <PageSize
     aria-label="每页单据数" className={desktop?'!w-auto':'rounded border bg-white p-2'} value={limit}
     onChange={e=>search(applied,0,Number(e.target.value))}>
     <option value={20}>20 张</option><option value={50}>50 张</option>
    </PageSize></label></span>}
    onPage={next=>search(applied,next)}/>
 );
 return <section aria-label="V2单据查询工作区" className="dq">
  <header className="flex flex-wrap items-center justify-between gap-2">
   <div className="flex items-baseline gap-3"><h2 className="text-lg font-semibold">单据查询</h2>
    <span className="text-xs text-slate-500">{role==='admin'?'查看全公司单据':'仅查看本人单据'}</span></div>
   <div className="flex items-center gap-3">
    <button className="text-xs text-slate-600" disabled={exporting} onClick={()=>void exportDocuments()}><ActionIcon name="download"/>{exporting?'正在导出…':role==='admin'?'导出全公司单据 JSON':'导出全部本人单据 JSON'}</button>
    <Button variant="secondary" disabled={generating||exporting||!!saving||state.loading||actionBusy} aria-busy={generating} onClick={generate}>{generating?'正在生成…':'生成对账单'}</Button>
    {onCreate&&<button className="dq-primary" onClick={onCreate}><Plus size={16}/>新增单据</button>}
   </div>
  </header>
  {statementError&&<p role="alert" className="text-sm text-rose-800">{statementError}</p>}
  {applied.productId&&<strong className="text-sm">关联单据{referenceNo?' · '+referenceNo:''}</strong>}
  <Stats state={state}/>
  <FilterBar as="form" autoComplete="off" onSubmit={e=>{e.preventDefault();apply(filters);}}>
   <div className="dq-tabs" role="group" aria-label="单据类型">
    {(['','sample','bulk','deposit'] as const).map(type=><button key={type} type="button" aria-pressed={filters.type===type}
     onClick={()=>apply({...filters,type,settled:type==='deposit'?'':filters.settled})}>{type?names[type]:'全部单据'}</button>)}
   </div>
   <div className="dq-tools">
    {searchKeys.map(key=><QuerySearch key={key} field={key} value={filters[key]} update={update}/>)}
    <select name="settled" aria-label="结清状态" disabled={filters.type==='deposit'} value={filters.settled}
     onChange={e=>apply({...filters,settled:e.target.value as DocumentSearchFilters['settled']})}>
     <option value="">全部状态</option><option value="false">未结清</option><option value="true">已结清</option></select>
    <QueryDates value={filters} onApply={range=>apply({...filters,...range})}/>
    <button type="submit" className="dq-primary">查询</button>
    <button type="button" onClick={reset}>清除筛选</button>
   </div>
   <div className="dq-chips">
    {(applied.from||applied.to)&&<button type="button" onClick={()=>{
     const cleared={from:'',to:''};setFilters({...filters,...cleared});search({...applied,...cleared});
    }}>{rangeText(applied)} <X size={13}/></button>}
    {searchKeys.map(key=>applied[key]&&<button type="button" key={key}
    onClick={()=>{const next={...applied,[key]:''};setFilters({...filters,[key]:''});search(next);}}>{labels[key]} · {applied[key]} <X size={13}/></button>)}</div>
  </FilterBar>
  {action&&<dialog ref={actionDialog} role="dialog" aria-modal={true} aria-label={action.kind==='copy'?'复制单据':'确认删除单据'} onCancel={event=>{event.preventDefault();if(!actionBusy){setAction(null);setActionError('');}}} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 m-auto w-[min(92vw,448px)] backdrop:bg-[#0f172a66]">
   <h3 className="break-words font-semibold">{action.kind==='copy'?'复制为新单':'删除确认'}：{action.orderNo}</h3>
   {action.kind==='copy'?<div className="flex flex-wrap gap-3">
    <label className="text-sm">新单据编号<input className={input} value={newOrderNo} maxLength={100} onChange={e=>setNewOrderNo(e.target.value)}/></label>
    <label className="text-sm">开单日期<input type="date" className={input} value={copyDate} onChange={e=>setCopyDate(e.target.value)}/></label>
    <p className="w-full text-xs">保留原单的产品资料和金额快照，生成独立新单。仅支持有效库内产品；未关联、手工或停用产品请新增单据后重新选品。</p>
   </div>:<p className="text-sm">删除后不可恢复，确认删除这张单据吗？</p>}
   {actionError&&<p role="alert" className="text-sm text-red-700">{actionError}</p>}
   <div className="flex gap-3"><button type="button" className={button} disabled={actionBusy} onClick={()=>void act()}>{actionBusy?'处理中…':action.kind==='copy'?'确认创建副本':'确认删除'}</button>
    <button className={button} type="button" data-delete-cancel={action.kind==='delete'?'':undefined} disabled={actionBusy} onClick={()=>{setAction(null);setActionError('');}}><ActionIcon name="close"/>取消</button></div>
  </dialog>}
  {settleError&&<div role="alert" className="text-sm text-rose-800">{settleError} <button type="button" onClick={()=>setSettleError('')}>关闭</button></div>}
  {desktop&&pager("单据列表顶部分页","mb-2")}
  <DocumentSearchResults settlement={{busy:saving,save:saveSettlement}} state={state} filtered={hasLines(applied)} reset={reset} expanded={expanded} onToggle={setExpanded}
   onEdit={id=>open(id,'edit')} onPreview={id=>open(id,'preview')}
   onCopy={(id,orderNo)=>{setAction({id,orderNo,kind:'copy'});setNewOrderNo('');setActionError('');}} onDelete={(id,orderNo)=>{setAction({id,orderNo,kind:'delete'});setActionError('');}}
   renderDetails={id=><Drawer key={id} item={state.page!.items.find(item=>item.id===id)!} apiFetch={apiFetch} filters={applied}
    onDenied={onDenied} close={()=>setExpanded(null)} edit={()=>open(id,'edit')} preview={()=>open(id,'preview')}/>}/>
  {!action&&actionError&&<p role="alert">{actionError}</p>}
  {state.error&&<button type="button" className={button} onClick={()=>search(applied,offset)}><ActionIcon name="refresh"/>重试查询</button>}
  {state.page&&<footer>{pager("单据分页")}</footer>}
 </section>;
}
