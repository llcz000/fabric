import {SearchInput} from '../ui/fabric';
import {DetailDrawer,FilterBar,BatchActions} from '../ui/fabric/Workspace';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {useSampleCardExport} from './useSampleCardExport';
import {MiniappTodo,useMiniappCapability} from './MiniappWorkspace';
import {SamplePreparationSummary} from './SamplePreparationSummary';
import React,{useEffect,useMemo,useRef,useState} from 'react';

import {useConfirm} from '../ui/ConfirmDialog';
import {useToast} from '../ui/Toast';
import {ActionIcon} from './ActionIcon';
import {SampleScanCustomerStep,type SampleSelectionDraft} from './SampleScanCustomerStep';
import {FocusedSampleSelection} from './FocusedSampleSelection';
import {Session,type RegisterSampleLeaveGuard} from './SampleBusinessWorkspaceV2';
import {createSampleOperationsClient,type SampleSessionSummary,type SampleSessionDirectory} from './sampleOperationsModel';
import {resolveImageUrls} from './catalogModel';
import type {SampleSessionPage} from '../../../server/customer-samples/sessionRead';
import {createSampleSelectionClient,selectionAccessRevoked} from './sampleSelectionClient';
import {downloadBatchSessionCards,formatSampleSessionDate,SampleBatchBlocked,sampleBatchLimit} from './sampleSessionExport';
import type {CatalogImageResolver} from './ProductImageTabs';
const button='v2-business-button v2-business-touch',primaryButton='v2-business-button-primary v2-business-touch';
const field='min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base';
function saveDownload({blob,filename}:{blob:Blob;filename:string}){
 const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
const touch='v2-business-button v2-business-touch';
// Only load the focused order. A keyed remount drops stale thumbnails on row changes.
function SamplePeek({id,apiFetch,resolveImages,onClose,onDetails}:{
 id:string;apiFetch:typeof fetch;resolveImages?:CatalogImageResolver;onClose():void;onDetails():void;
}){
 const [page,setPage]=useState<SampleSessionPage|null>(null),[urls,setUrls]=useState(new Map<string,string>());
 const [index,setIndex]=useState(0),[retry,setRetry]=useState(0),[error,setError]=useState('');
 const media=useMemo(()=>window.matchMedia('(max-width: 1199px)'),[]);
 const [compact,setCompact]=useState(media.matches);
 const sheet=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const update=()=>setCompact(media.matches);
  media.addEventListener('change',update);
  return()=>media.removeEventListener('change',update);
 },[media]);
 useEffect(()=>{
  const node=sheet.current;
  node?.showModal();
  return()=>node?.close();
 },[compact]);
 useEffect(()=>{
  const c=new AbortController();
  setError('');setPage(null);setUrls(new Map());setIndex(0);
  void (async()=>{
   try{
    const result=await createSampleSelectionClient(apiFetch).load(id,12,0,c.signal);
    if(c.signal.aborted)return;
    setPage(result);
    const ids=[...new Set(result.items.map(row=>row.current.patternImageAssetId).filter((v):v is string=>!!v))];
    if(!ids.length)return;
    const map=await (resolveImages?resolveImages(ids,'thumbnail',c.signal):resolveImageUrls(apiFetch,ids,'thumbnail',c.signal));
    if(!c.signal.aborted)setUrls(map);
   }catch(e){
    if(c.signal.aborted)return;
    if(selectionAccessRevoked(e)){setPage(null);setUrls(new Map());setError('此单已不可访问');}
    else setError('读取选样资料失败');
   }
  })();
  return()=>c.abort();
 },[apiFetch,id,resolveImages,retry]);
 const row=page?.items[index],product=row?.current;
 const cardNo=product?.currentCardNo||row?.sources.find(source=>!source.retired)?.cardNo;
 const body=<>
  <header><span>选样速览 · #{id}</span><DialogDismissButton label="关闭速览" onClick={onClose}/></header>
  {error?<p role="alert">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>重试</button></p>:!page&&<p role="status">正在读取…</p>}
  {page&&<>
   <h3>{page.session.customerReference}</h3>
   <p>联系人 {page.session.contactName||'未指定'} · {page.total} 款 / {page.selectedCardCount} 张色卡</p>
   {product?<><div className="sample-peek-grid">
    {page.items.map(({id:key,current:item},i)=>{
     const url=urls.get(item.patternImageAssetId??'');
     return <button type="button" className="fabric-tile-frame" key={key} aria-label={'定位配色 '+item.productNo} aria-pressed={i===index} onClick={()=>setIndex(i)}>
      {url?<img alt="" src={url} onError={()=>setUrls(old=>{const next=new Map(old);next.delete(item.patternImageAssetId!);return next;})}/>:<span>{item.patternImageAssetId?'暂无预览':'暂无图片'}</span>}
      <b>{item.colorwayNo}</b>
     </button>;
    })}
   </div>
   <div className="sample-current" aria-live="polite">
    <p>{cardNo?(product.currentCardNo?'色卡 ':'来源色卡 ')+cardNo:'当前色卡未关联'} · 色号 {product.colorwayNo}</p>
    <strong>{product.productNo}</strong>
    <div>{product.fabricName}</div>
    <p>{[product.composition,product.weightValue!=null?product.weightValue+' '+(product.weightUnit??''):'',product.widthCm!=null?product.widthCm+' cm':''].filter(Boolean).join(' · ')}</p>
   </div></>:<p>暂无已选配色</p>}
   {page.total>page.items.length&&<p>仅预览前 {page.items.length} 款，完整清单见明细。</p>}
   <button type="button" className="sample-review-button sample-review-primary" onClick={onDetails}>查看完整明细</button>
  </>}
 </>;
 return compact?<DetailDrawer ref={sheet} className="sample-peek" aria-label="选样速览" onCancel={e=>{e.preventDefault();onClose();}}>{body}</DetailDrawer>:
  <aside aria-label="选样速览" className="sample-peek">{body}</aside>;
}
export function SampleSessionDirectory({apiFetch,onRegisterLeaveGuard,resolveImages,recentlyCompletedId,onOpenSession,visible=true}:{apiFetch:typeof fetch;onRegisterLeaveGuard?:RegisterSampleLeaveGuard;resolveImages?:CatalogImageResolver;recentlyCompletedId?:string;onOpenSession?:(id:string)=>void;visible?:boolean}){
 const api=useMemo(()=>createSampleOperationsClient(apiFetch),[apiFetch]),confirm=useConfirm();
 const exporter=useSampleCardExport(apiFetch),toast=useToast();
 const [creating,setCreating]=useState(false),[enabled,setEnabled]=useState<boolean|null>(null),[legacyName,setLegacyName]=useState('');
 const [prepared,setPrepared]=useState<SampleSelectionDraft|null>(null);
 const [active,setActive]=useState<SampleSessionSummary|null>(null),[activeMode,setActiveMode]=useState<'scan'|'details'>('scan');
 const [data,setData]=useState<SampleSessionDirectory|null>(null),[draft,setDraft]=useState(''),[query,setQuery]=useState('');
 const [tab,setTab]=useState<'orders'|'todo'>('orders'),[todoCount,setTodoCount]=useState('');
 const miniapp=useMiniappCapability(apiFetch);
 const [offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [batchMode,setBatchMode]=useState(false),[batch,setBatch]=useState(new Map<string,SampleSessionSummary>()),[batchProblem,setBatchProblem]=useState<SampleBatchBlocked|null>(null);
 const [summaryIds,setSummaryIds]=useState<string[]|null>(null),summaryButton=useRef<HTMLButtonElement>(null);
 const [peekId,setPeekId]=useState<string>();
 const peekTrigger=useRef<HTMLButtonElement|null>(null);
 const peek=visible&&tab==='orders'&&!batchMode&&!loading&&!busy?data?.items.find(item=>item.id===peekId):undefined;
 const closePeek=()=>{const opener=peekTrigger.current;setPeekId(undefined);requestAnimationFrame(()=>opener?.focus({preventScroll:true}));};
 useEffect(()=>{setPeekId(undefined);},[tab,offset,query,batchMode,visible,creating,revision,active]);
 const [recentId,setRecentId]=useState(recentlyCompletedId);
 const pending=useRef(false),scope=useRef<AbortController|null>(null),start=useRef<HTMLButtonElement>(null),searchInput=useRef<HTMLInputElement>(null),batchToggle=useRef<HTMLButtonElement>(null),todoTrigger=useRef<HTMLButtonElement>(null);
 const batchExit=useRef<HTMLButtonElement>(null),batchFocus=useRef<'enter'|'exit'|null>(null);
 const returnPosition=useRef<{focus:HTMLElement|null;scrolls:{element:Element;top:number}[];windowY:number}|null>(null);
 useEffect(()=>{const c=new AbortController();void apiFetch('/api/v2/customers/capability',{cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const v=await r.json();if(!c.signal.aborted)setEnabled(v.enabled===true);}).catch(()=>{if(!c.signal.aborted)setError('客户功能读取失败，请重试');});return()=>c.abort();},[apiFetch,revision]);
 function applyQuery(value:string){if(value!==query){setData(null);setQuery(value);setOffset(0);}}
 useEffect(()=>{const timer=setTimeout(()=>applyQuery(draft.trim()),250);return()=>clearTimeout(timer);},[draft,query]);
 useEffect(()=>{
  if(batchFocus.current==='enter')batchExit.current?.focus({preventScroll:true});
  if(batchFocus.current==='exit')batchToggle.current?.focus({preventScroll:true});
  batchFocus.current=null;
 },[batchMode]);
 useEffect(()=>{
  if(!visible||active||creating||loading||!returnPosition.current)return;
  const previous=returnPosition.current;returnPosition.current=null;
  if(previous.focus?.isConnected)previous.focus.focus({preventScroll:true});
  else (tab==='todo'?todoTrigger.current:searchInput.current)?.focus({preventScroll:true});
  for(const entry of previous.scrolls)entry.element.scrollTop=entry.top;
  window.scrollTo(0,previous.windowY);
 },[visible,active,creating,loading,tab]);
 useEffect(()=>{if(!visible||active||creating&&enabled===true)return;onRegisterLeaveGuard?.(()=>!pending.current);return()=>onRegisterLeaveGuard?.(null);},[visible,active,creating,enabled,onRegisterLeaveGuard]);
 useEffect(()=>{const c=new AbortController();scope.current=c;if(!visible)setLoading(true);if(!visible||active||creating)return()=>c.abort();setLoading(true);setError('');
  void api.directory(query,offset,c.signal).then(v=>{if(c.signal.aborted)return;
   if(offset>0&&offset>=v.total){setOffset(Math.max(0,Math.ceil(v.total/20)-1)*20);return;}
   setData(v);}).catch(e=>{if(!c.signal.aborted){setData(null);if(selectionAccessRevoked(e))resetBatch();setError(selectionAccessRevoked(e)?'访问权限已失效，请重新登录':'选样单读取失败，请重试');}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();
 },[api,query,offset,revision,active,creating,visible]);
 function openDetails(id:string){
  if(!onOpenSession)return;
  const focus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const scrolls=[];
  for(let element=focus?.parentElement;element;element=element.parentElement)if(element.scrollTop)scrolls.push({element,top:element.scrollTop});
  returnPosition.current={focus,scrolls,windowY:window.scrollY};
  onOpenSession(id);
 }
 function resetBatch(){setSummaryIds(null);setBatchMode(false);setBatch(new Map());setBatchProblem(null);}
 function cancel(){setCreating(false);setLegacyName('');requestAnimationFrame(()=>start.current?.focus());}
 function selected(value:SampleSessionSummary){setCreating(false);setLegacyName('');setActiveMode('scan');setActive(value);}
 function finish(){setActive(null);if(activeMode==='scan'){setTab('orders');setRecentId(active?.id);setDraft('');applyQuery('');setOffset(0);}setRevision(n=>n+1);}
 function refresh(){setRevision(n=>n+1);}
 async function createLegacy(e:React.FormEvent){e.preventDefault();if(pending.current||!legacyName.trim())return;pending.current=true;setBusy(true);setError('');try{selected(await api.create(legacyName.trim(),scope.current?.signal));}catch{setError('新建未确认，请重试前核对客户记录');}finally{pending.current=false;setBusy(false);}}
 async function remove(item:SampleSessionSummary){
  if(pending.current||!await confirm({title:'删除选样单？',message:item.customerReference+' · '+formatSampleSessionDate(item),confirmText:'确认删除',danger:true}))return;
  pending.current=true;setBusy(true);setError('');try{await api.retire(item.id,scope.current?.signal);setBatch(before=>{const next=new Map(before);next.delete(item.id);return next;});setOffset(n=>data?.items.length===1&&n>0?Math.max(0,n-20):n);setRevision(n=>n+1);}catch{setError('删除未确认，请刷新核对后重试');}finally{pending.current=false;setBusy(false);}
 }
 async function exportCards(item:SampleSessionSummary){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{const result=await exporter.download(item,scope.current?.signal,{onUpdated:review=>{setData(before=>before?{...before,items:before.items.map(row=>row.id===item.id?{...row,selectedCardCount:review.cardCount}:row)}:before);},onDetails:()=>{if(onOpenSession)openDetails(item.id);else{setActiveMode('details');setActive(item);}}});if(!result||scope.current?.signal.aborted)return;saveDownload(result);toast.success('Excel 已导出');}
  catch(e){if(!scope.current?.signal.aborted){const status=(e as {status?:number}).status;if(selectionAccessRevoked(e)){resetBatch();setData(null);setError('访问权限已失效，请重新登录');}else setError(status===409?'暂无可导出的色卡，或部分色卡已失效，请继续选样核对后重试':'导出失败，请重试');}}
  finally{pending.current=false;setBusy(false);}
 }
 function toggleBatch(item:SampleSessionSummary){
  setBatchProblem(null);setError('');
  setBatch(before=>{const next=new Map(before);if(next.has(item.id))next.delete(item.id);else if(next.size<sampleBatchLimit)next.set(item.id,item);return next;});
 }
 async function exportBatch(){
  if(pending.current||!batch.size)return;
  pending.current=true;setBusy(true);setError('');setBatchProblem(null);
  const signal=scope.current?.signal;
  try{
   const result=await downloadBatchSessionCards(apiFetch,[...batch.keys()],signal);
   if(!signal?.aborted){saveDownload(result);toast.success('已导出 '+batch.size+' 张选样单');}
  }catch(error){
   if(signal?.aborted)return;
   if(error instanceof SampleBatchBlocked)setBatchProblem(error);
   else if(selectionAccessRevoked(error)){resetBatch();setData(null);setError('有选样单已不可访问，请重新选择');}
   else setError('批量导出失败，已保留勾选，请重试');
  }finally{pending.current=false;setBusy(false);}
 }
 async function reviewBlocked(item:SampleSessionSummary){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  const signal=scope.current?.signal;
  try{await exporter.download(item,signal,{reviewOnly:true,onDetails:()=>{if(onOpenSession)openDetails(item.id);else{setActiveMode('details');setActive(item);}}});}
  catch(error){if(!signal?.aborted){if(selectionAccessRevoked(error)){resetBatch();setData(null);setError('有选样单已不可访问，请重新选择');}else setError('读取色卡核对失败，请重试');}}
  finally{pending.current=false;setBusy(false);}
 }
 function closeSummary(){setSummaryIds(null);requestAnimationFrame(()=>summaryButton.current?.focus());}
 if(summaryIds)return <SamplePreparationSummary apiFetch={apiFetch} sessionIds={summaryIds} resolveImages={resolveImages} onClose={closeSummary}
  onBlocked={problem=>{setBatchProblem(problem);closeSummary();}}
  onAccessLost={()=>{setSummaryIds(null);resetBatch();setData(null);setError('有选样单已不可访问，请重新选择');setRevision(n=>n+1);}}/>;
 const blockedItem=batchProblem?batch.get(batchProblem.sessionId):undefined;
 if(active)return <Session key={active.id} session={active} mode={activeMode} resolveImages={resolveImages} apiFetch={apiFetch} readOnly={active.canManage===false} onStatusChanged={setActive} onBack={finish} onRegisterLeaveGuard={onRegisterLeaveGuard}/>;
 if(prepared)return <FocusedSampleSelection prepared={prepared} apiFetch={apiFetch} resolveImages={resolveImages}
  onRegisterLeaveGuard={onRegisterLeaveGuard} onFinish={session=>{setPrepared(null);cancel();if(session){setTab('orders');setRecentId(session.id);setDraft('');applyQuery('');setOffset(0);setRevision(n=>n+1);}}}/>;
 if(creating&&enabled)return <SampleScanCustomerStep apiFetch={apiFetch} onPrepared={setPrepared} onCancel={cancel} onRegisterLeaveGuard={onRegisterLeaveGuard}/>;
 if(creating)return <section className="sample-client mx-auto max-w-xl space-y-3 p-4" aria-label="新建选样单"><div className="flex items-center justify-between"><h2 className="font-semibold">选择客户</h2><button className={touch} disabled={busy} onClick={cancel}>取消</button></div><form className="space-y-3" onSubmit={createLegacy}><input autoFocus required aria-label="客户名称" placeholder="输入客户名称" className={field} disabled={busy} value={legacyName} onChange={e=>setLegacyName(e.target.value)} maxLength={160}/>{error&&<p role="alert">{error}</p>}<button className={primaryButton} disabled={busy||!legacyName.trim()}>新建选样</button></form></section>;
  return <><section aria-label="客户选样" className="sample-directory" onKeyDown={e=>{if(peek&&e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();closePeek();}}}>
   <header className="sample-directory-header">
    <div className="sample-directory-identity">
     <h2>客户选样</h2>
     <nav aria-label="客户选样列表" className="sample-directory-tabs">
      <button type="button" aria-pressed={tab==='orders'} onClick={()=>setTab('orders')}>选样单{data&&!loading&&<span aria-hidden="true" className="sample-order-count">{data.total}</span>}</button>
      <button ref={todoTrigger} type="button" aria-pressed={tab==='todo'} onClick={()=>setTab('todo')}>小程序待办{miniapp.status==='enabled'&&todoCount&&<span className="sample-directory-badge">{todoCount}</span>}</button>
     </nav>
    </div>
    <button ref={start} type="button" className={primaryButton+' sample-directory-control sample-directory-create'} disabled={busy||enabled===null} onClick={()=>{setError('');setCreating(true);}}><ActionIcon name="add"/>新建选样单</button>
   </header>
   <div className="sample-directory-tools">
     <FilterBar as="form" role="search" onSubmit={e=>{e.preventDefault();applyQuery(draft.trim());}}>
      <label className="sample-directory-search"><ActionIcon name="search"/><SearchInput embedded autoComplete="off" inputRef={searchInput} aria-label="搜索选样单客户、联系人或单号" placeholder="客户/联系人/单号" value={draft} maxLength={160} onChange={text=>setDraft(text)} onKeyDown={e=>{if(e.key==='Escape'&&draft){e.preventDefault();setDraft('');applyQuery('');}}}/></label>
     </FilterBar>
     {tab==='orders'&&(batchMode?<BatchActions className="sample-directory-batch" role="group" aria-label="批量操作">
      <span role="status" className="sample-directory-selected">已选 <strong>{batch.size}{batch.size===sampleBatchLimit&&'/'+sampleBatchLimit}</strong> 单{batch.size===sampleBatchLimit&&<span className="sr-only">，已达上限</span>}</span>
      <button ref={summaryButton} type="button" className="v2-business-button-quiet sample-directory-control" disabled={busy||!batch.size} onClick={()=>{setBatchProblem(null);setError('');setSummaryIds([...batch.keys()]);}}>查看汇总</button>
      <button type="button" className="v2-business-button sample-directory-control sample-directory-batch-export" disabled={busy||!batch.size} onClick={()=>void exportBatch()} aria-label="批量导出 Excel">导出 Excel</button>
      <button ref={batchExit} type="button" className="v2-business-button-quiet sample-directory-control sample-directory-batch-exit" title="退出批量并清除勾选" disabled={busy} onClick={()=>{batchFocus.current='exit';resetBatch();}}>退出批量</button>
     </BatchActions>:<button ref={batchToggle} className="v2-business-button sample-directory-control sample-directory-batch-start" type="button" disabled={busy} onClick={()=>{batchFocus.current='enter';setBatchMode(true);}}><ActionIcon name="checkAll"/>批量选择</button>)}
   </div>
   {miniapp.status==='enabled'?<MiniappTodo apiFetch={apiFetch} query={query} visible={tab==='todo'} onCount={setTodoCount} trigger={todoTrigger} onOpen={onOpenSession?openDetails:undefined}/>:tab==='todo'&&<div className="sample-directory-empty">
    {miniapp.status==='error'?<><p role="alert">小程序待办暂不可用</p><button className={touch+' mt-2'} type="button" onClick={()=>{todoTrigger.current?.focus();miniapp.retry();}}>重试</button></>:<p role="status">{miniapp.status==='loading'?'正在检查小程序待办…':'当前环境未启用小程序待办'}</p>}
   </div>}
   <div hidden={tab!=='orders'}>
  {blockedItem&&batchProblem&&<div role="alert" className="rounded-lg bg-amber-50 px-3 text-sm text-amber-900">
   {blockedItem.customerReference} · #{blockedItem.id}{batchProblem.reason==='empty'?' 无可导出色卡':' 的色卡需核对'}
   {batchProblem.reason==='review'&&<button type="button" disabled={busy} className={touch+' underline'} onClick={()=>void reviewBlocked(blockedItem)}>核对色卡</button>}
   <button type="button" disabled={busy} className={touch+' underline'} onClick={()=>toggleBatch(blockedItem)}>取消勾选此单</button>
  </div>}
  {error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error} <button type="button" className={touch} disabled={busy} onClick={refresh}>重试</button></p>}
  {loading&&<p role="status" className="py-3 text-sm text-slate-500">正在读取选样单…</p>}
   {data&&<div hidden={loading} className="sample-master" data-open={!!peek}><div className="min-w-0">{!!data.items.length&&<div className="sample-directory-list" data-batch={batchMode}>
    <div aria-hidden="true" className="sample-directory-row-heading">
     {batchMode&&<span/>}<span>客户</span><span>联系人</span><span>选样单号</span><span>选样日期</span><span>选样数量</span><span>操作</span>
    </div>
    {data.items.map(item=><article key={item.id} aria-label={[item.customerReference,item.contactName,formatSampleSessionDate(item)].filter(Boolean).join(' ')} data-sample-session-row className="sample-directory-row" data-peek={peek?.id===item.id} data-recent={!peek&&item.id===recentId} data-selected={batch.has(item.id)}>
   {batchMode&&<label className="inline-flex min-h-11 w-8 shrink-0 items-center justify-center"><input type="checkbox" className="size-4" aria-label={'勾选选样单 '+item.customerReference+' #'+item.id} checked={batch.has(item.id)} disabled={busy||(!batch.has(item.id)&&(item.selectedProductCount===0||batch.size>=sampleBatchLimit))} onChange={()=>toggleBatch(item)}/></label>}
    <div className="sample-directory-fields">
     <h3 className="sample-directory-customer"><button type="button" aria-label={'选样明细 '+item.customerReference+(item.contactName?' '+item.contactName:'')} title={item.customerReference} disabled={busy} onClick={()=>{if(onOpenSession)openDetails(item.id);else{setActiveMode('details');setActive(item);}}}><span>{item.customerReference}</span></button></h3>
     <p data-session-contacts className="sample-directory-contact" title={item.contactName??'未指定'}>{item.contactName??'未指定'}</p>
     <span title={'选样单号 '+item.id} className="sample-directory-number">#{item.id}</span>
     <time dateTime={item.createdAt??item.createdOn} className="sample-directory-date">{formatSampleSessionDate(item)}</time>
     <button type="button" className="sample-directory-quantity" aria-label={'速览选样单 '+item.id+' '+item.customerReference}
      title="查看配色速览" disabled={busy||batchMode} aria-expanded={peek?.id===item.id}
      onClick={event=>{peekTrigger.current=event.currentTarget;setPeekId(peek?.id===item.id?undefined:item.id);}}>{item.selectedProductCount===undefined?'—':item.selectedProductCount} 款 / {item.selectedCardCount===undefined?'—':item.selectedCardCount} 张色卡</button>
    </div>
    <div className="sample-directory-row-actions">
     <button type="button" aria-label={'导出 Excel '+item.customerReference} className="v2-business-button-quiet sample-directory-control sample-directory-row-export" disabled={busy||item.selectedProductCount===0} onClick={()=>void exportCards(item)}>导出</button>
     {(item.canDelete??(item.canManage!==false))&&
      <button type="button" aria-label={'删除选样单 '+item.customerReference} className="v2-business-icon-button sample-directory-control sample-directory-row-delete" disabled={busy} onClick={()=>void remove(item)}><ActionIcon name="delete"/></button>}
   </div>
   </article>)}</div>}{!data.items.length&&<p className="sample-directory-empty">{query?<>没有匹配的选样单 <button type="button" onClick={()=>{setDraft('');applyQuery('');searchInput.current?.focus();}}>清除搜索</button></>:'暂无选样单，点击新建开始选样'}</p>}{data.total>20&&<footer className="sample-directory-pagination">
    <span>第 {Math.floor(offset/20)+1}/{Math.ceil(data.total/20)} 页，共 {data.total} 单</span>
    <form className="sample-page-jump" key={offset} onSubmit={event=>{
     event.preventDefault();
     const page=Number(new FormData(event.currentTarget).get('page'));
     if(!busy&&Number.isInteger(page)&&page>=1&&page<=Math.ceil(data.total/20))setOffset((page-1)*20);
    }}>
     <button type="button" className={button} disabled={busy||offset===0} onClick={()=>setOffset(n=>Math.max(0,n-20))}>上一页</button>
     <button type="button" className={button} disabled={busy||offset+20>=data.total} onClick={()=>setOffset(n=>n+20)}>下一页</button>
     <input name="page" type="number" inputMode="numeric" aria-label="选样单页码" min={1} max={Math.ceil(data.total/20)} required disabled={busy} defaultValue={offset/20+1}/>
     <button className={button} disabled={busy} type="submit">跳转</button>
    </form>
   </footer>}</div>
    {peek&&<SamplePeek key={peek.id} id={peek.id} apiFetch={apiFetch} resolveImages={resolveImages} onClose={closePeek}
     onDetails={()=>{setPeekId(undefined);if(onOpenSession)openDetails(peek.id);else{setActiveMode('details');setActive(peek);}}}/>}
   </div>}
   </div>
 </section>{exporter.dialog}</>;
}
