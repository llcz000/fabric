import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createCustomerClient,type CustomerDTO} from '../customers/customerModel';

const base='/api/v2/miniapp';
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const field='w-full min-h-10 rounded-lg border border-slate-300 px-3 py-2';
const errors:Record<string,string>={
 cover_unavailable:'封面图片不可用，请重新从本地上传。',
 spotlight_unavailable:'请核对产品的上架状态、图片归属，以及对照组的花型、配色和底布。',
 featured_order_conflict:'精选清单有变更，请重新读取后再排序。',
 theme_has_patterns:'这个主题还有花型归属。可先停用，调整花型归属后再删除。',
 theme_unavailable:'主题已下架，请重新选择。',
 pattern_theme_conflict:'有花型或主题归属已变更，请取消后重新编辑。',
 featured_product_unavailable:'这个产品已不可用于精选，请刷新后重新选择。',
 customer_name_taken:'已有同名客户，请搜索并关联原客户档案。',
 selection_conflict:'选样单已更新，重新读取后请核对最新清单。',
 match_customer:'请先确认客户归属。',
 contact_unavailable:'联系人已变更，请重新选择。',
 empty_selection:'目前没有选中的配色。',
 unavailable_colors:'部分配色已下架，请在选样明细继续核对这些配色。'
};
export async function loadMiniapp<T>(fetcher:typeof fetch,path:string,body?:unknown,signal?:AbortSignal,method='PUT'):Promise<T>{
 const result=await fetcher(base+path,body===undefined?{signal}:{method,signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!result.ok){const value=await result.json().catch(()=>({}));throw Error(errors[value.error]??'操作未完成，请重试。');}
 return result.json();
}
function explain(error:unknown){return error instanceof Error?error.message:'操作未完成，请重试。';}
export function useMiniappEnabled(apiFetch:typeof fetch,check=true){
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{
  if(!check)return;
  const controller=new AbortController();
  void apiFetch('/api/v2/miniapp-capability',{signal:controller.signal}).then(async response=>response.ok?response.json():null)
   .then(value=>{if(!controller.signal.aborted)setEnabled(value?.enabled===true);}).catch(()=>{});
  return ()=>controller.abort();
 },[apiFetch,check]);
 return check&&enabled;
}
export function WorkspaceDialog({title,onClose,busy,children}:{title:string;onClose():void;busy:boolean;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const previous=document.activeElement;
  const dialog=ref.current;
  dialog?.showModal();
  return ()=>{dialog?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
 },[]);
 return <dialog ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}
  className="m-auto max-h-[88dvh] w-[min(94vw,680px)] space-y-4 overflow-auto rounded-xl border border-slate-200 bg-white p-4 backdrop:bg-black/40 sm:p-6">
  <div className="flex items-start justify-between gap-2"><h2 className="text-lg font-semibold">{title}</h2><button className={button} type="button" disabled={busy} onClick={onClose}>关闭</button></div>
  {children}
 </dialog>;
}
type Todo={id:string;date:string;profile:{company:string;contact:string;phone:string;address:string;brand:string;priceBand:string};
 items:{productId:string;patternNo:string;colorNo:number;fabricName:string}[];needsMatch:boolean;revision:number;selectionVersion:string};
type CustomerSearch={status:'loading'|'failed'}|{status:'done';items:CustomerDTO[];total:number;exactNameMatch:boolean};
export function MiniappTodo({apiFetch,onOpen}:{apiFetch:typeof fetch;onOpen?:(id:string)=>void}){
 const enabled=useMiniappEnabled(apiFetch);
 const api=useMemo(()=>createCustomerClient(apiFetch),[apiFetch]);
 const [items,setItems]=useState<Todo[]>([]),[active,setActive]=useState<Todo|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [keyword,setKeyword]=useState(''),[customerSearch,setCustomerSearch]=useState<CustomerSearch|null>(null);
 const [customer,setCustomer]=useState<CustomerDTO|null>(null),[contact,setContact]=useState('');
 const searchRequest=useRef<AbortController|null>(null);
 const [open,setOpen]=useState(false),[more,setMore]=useState(false),[page,setPage]=useState(1);
 async function refresh(requestedPage=1,signal?:AbortSignal){
  const data=await loadMiniapp<{items:Todo[];more:boolean}>(apiFetch,'/todo?page='+requestedPage,undefined,signal);
  if(!signal?.aborted){setItems(data.items);setMore(data.more);setPage(requestedPage);setActive(before=>before?data.items.find(item=>item.id===before.id)??null:null);}
 }
 useEffect(()=>{
  if(!enabled)return;
  const control=new AbortController();
  void refresh(1,control.signal).catch(error=>{if(!control.signal.aborted)setError(explain(error));});
  return ()=>control.abort();
 },[enabled,apiFetch]);
 useEffect(()=>()=>searchRequest.current?.abort(),[]);
 function resetSearch(){
  searchRequest.current?.abort();
  setCustomerSearch(null);setCustomer(null);setContact('');
 }
 function closeOrder(){resetSearch();setActive(null);setError('');}
 async function search(value:string){
  resetSearch();
  setError('');
  const query=value.trim();
  if(!query)return;
  const request=new AbortController();
  searchRequest.current=request;
  setCustomerSearch({status:'loading'});
  try{
   const data=await api.list({query,preferExactName:true,editableOnly:true},request.signal);
   if(!request.signal.aborted)setCustomerSearch({status:'done',items:data.items,total:data.total,exactNameMatch:data.exactNameMatch===true});
  }catch{
   if(!request.signal.aborted)setCustomerSearch({status:'failed'});
  }
 }
 function openOrder(order:Todo){
  resetSearch();setActive(order);setKeyword(order.profile.company);setError('');
  if(order.needsMatch)void search(order.profile.company);
 }
 async function save(operation:'customer'|'start',payload:object){
  if(!active)return;
  try{
   setBusy(true);setError('');
   await loadMiniapp(apiFetch,'/todo/'+active.id+'/'+operation,{revision:active.revision,...(operation==='start'?{selectionVersion:active.selectionVersion}:{}),...payload});
   if(operation==='start'){setActive(null);onOpen?.(active.id);}
   await refresh(page);
  }catch(error){setError(explain(error));}
  finally{setBusy(false);}
 }
 if(!enabled)return null;
 const results=customerSearch?.status==='done'?customerSearch:null;
 const searching=customerSearch?.status==='loading';
 return <>
  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
   <div className="flex flex-wrap items-center justify-between gap-2"><button className={button} aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)void refresh(1).catch(error=>setError(explain(error)));}}>小程序待办{items.length?' · '+items.length+(more?'+':''):''}</button>
    {open&&error?<button className={button} onClick={()=>void refresh(1).then(()=>setError('')).catch(error=>setError(explain(error)))}>重试读取</button>:null}</div>
   {open&&items.map(order=><button key={order.id} className={button+' w-full justify-start whitespace-normal text-left'} onClick={()=>void openOrder(order)}>{order.profile.company} · {order.profile.contact} · {order.items.length} 色{order.needsMatch?' · 待核对客户':''}</button>)}
   {open&&!items.length&&!error?<p className="text-sm text-slate-600">暂无待办</p>:null}
   {open&&(page>1||more)&&<div className="flex justify-end gap-2">
    <button className={button} disabled={page===1} onClick={()=>void refresh(page-1).catch(error=>setError(explain(error)))}>上一页</button>
    <button className={button} disabled={!more} onClick={()=>void refresh(page+1).catch(error=>setError(explain(error)))}>下一页</button>
   </div>}
   {!active&&error?<p role="alert" className="text-sm text-rose-700">{error}</p>:null}
  </div>
  {active&&<WorkspaceDialog title={'小程序选样单 '+active.id} onClose={closeOrder} busy={busy}>
   <section aria-labelledby="miniapp-submission-heading" className="space-y-2">
    <h3 id="miniapp-submission-heading" className="text-sm font-semibold text-slate-900">提交资料</h3>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-lg bg-slate-50 p-3 text-sm [&>dt]:text-slate-600 [&>dd]:[overflow-wrap:anywhere]">
     <dt>公司名称</dt><dd>{active.profile.company}</dd>
     <dt>联系人</dt><dd>{active.profile.contact}</dd>
     <dt>手机号</dt><dd>{active.profile.phone}</dd>
     <dt>收货地址</dt><dd>{active.profile.address}</dd>
     {active.profile.brand&&<><dt>品牌</dt><dd>{active.profile.brand}</dd></>}
     {active.profile.priceBand&&<><dt>偏好价格段</dt><dd>{active.profile.priceBand}</dd></>}
    </dl>
   </section>
   <section aria-labelledby="miniapp-selected-heading" className="space-y-2">
    <h3 id="miniapp-selected-heading" className="text-sm font-semibold text-slate-900">已选作品</h3>
    <ul className="max-h-36 divide-y overflow-auto rounded-lg border border-slate-200 px-3 text-sm">{active.items.map(item=><li className="break-words py-2" key={item.productId}>{item.patternNo}-{item.colorNo} · {item.fabricName}</li>)}</ul>
   </section>
   {active.needsMatch?<section aria-labelledby="miniapp-match-heading" className="space-y-3 border-t border-slate-200 pt-4 text-sm">
    <h3 id="miniapp-match-heading" className="font-semibold text-slate-900">核对客户</h3>
    <form className="space-y-1.5" onSubmit={event=>{event.preventDefault();if(!busy&&!searching)void search(keyword);}}>
     <label htmlFor="miniapp-customer-search" className="font-medium text-slate-700">搜索客户</label>
     <div className="flex items-center gap-2">
      <input id="miniapp-customer-search" type="search" className={field+' min-w-0'} value={keyword} maxLength={160} disabled={busy}
       placeholder="公司全称、简称或手机号" onChange={event=>{setKeyword(event.target.value);resetSearch();setError('');}}
       onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();closeOrder();}}}/>
      <button type="submit" className={button+' shrink-0 whitespace-nowrap'} disabled={busy||searching||!keyword.trim()}>搜索</button>
     </div>
    </form>
    {customerSearch?.status==='failed'?<p role="alert" className="text-rose-700">客户搜索失败，请重试。</p>:<p role="status" className="text-slate-600">
     {searching?'正在搜索客户…':results?results.total>0
       ?`找到 ${results.total} 家匹配客户${results.total>results.items.length?`，当前显示前 ${results.items.length} 家。请缩小搜索范围。`:'，请选择要关联的客户。'}`
       :'未找到匹配客户。可缩短公司名称再搜，或按提交资料新建。'
       :'可输入公司名称的一部分进行搜索。'}
    </p>}
    {results&&results.items.length>0&&<div className="space-y-1.5">
     <label htmlFor="miniapp-customer-match" className="font-medium text-slate-700">匹配客户</label>
     <select id="miniapp-customer-match" className={field} value={customer?.id??''} disabled={busy} onChange={event=>{setCustomer(results.items.find(item=>item.id===event.target.value)??null);setContact('');setError('');}}>
      <option value="">请选择已有客户</option>{results.items.map(item=><option key={item.id} value={item.id}>{item.profile.displayName}</option>)}
     </select>
    </div>}
    {customer&&<div className="space-y-1.5">
     <label htmlFor="miniapp-customer-contact" className="font-medium text-slate-700">关联联系人</label>
     <select id="miniapp-customer-contact" className={field} value={contact} disabled={busy} onChange={event=>setContact(event.target.value)}>
      <option value="">使用本次信息新增联系人</option>{customer.profile.contacts.map(person=><option key={person.id} value={person.id}>{person.name}{person.phone?' · '+person.phone:''}</option>)}
     </select>
    </div>}
    <div className="flex flex-wrap gap-2">
     {results&&results.total>0&&<button type="button" className={primary} disabled={busy||!customer} onClick={()=>{if(customer)void save('customer',{customerId:customer.id,...(contact?{contactId:contact}:{})});}}>确认客户归属</button>}
     {results&&!results.exactNameMatch&&<button type="button" className={results.total>0?button:primary} disabled={busy} onClick={()=>void save('customer',{})}>按提交资料新建客户</button>}
    </div>
   </section>:<button className={primary} disabled={busy} onClick={()=>void save('start',{})}>备样</button>}
   {error&&<p role="alert" className="text-sm text-rose-700">{error} {onOpen&&<button className={button} onClick={()=>onOpen(active.id)}>查看选样明细</button>}</p>}
  </WorkspaceDialog>}
 </>;
}
type Shipping={profile:Todo['profile'];revision:number;started:boolean;prepared:boolean};
export function MiniappShipping({apiFetch,id,readOnly}:{apiFetch:typeof fetch;id:string;readOnly:boolean}){
 const enabled=useMiniappEnabled(apiFetch);
 const [value,setValue]=useState<Shipping|null>(null);
 const [draft,setDraft]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();
  void loadMiniapp<Shipping|null>(apiFetch,'/order/'+id+'/shipping',undefined,controller.signal)
   .then(result=>{if(!controller.signal.aborted)setValue(result);}).catch(()=>{});
  return ()=>controller.abort();
 },[apiFetch,id,enabled]);
 if(!value)return null;
 async function save(){
  if(draft===null||!value)return;
  try{setBusy(true);setError('');setValue(await loadMiniapp(apiFetch,'/order/'+id+'/shipping',{value:draft,revision:value.revision}));setDraft(null);}
  catch(error){setError(explain(error));}finally{setBusy(false);}
 }
 return <section aria-label="小程序收货信息" className="rounded border border-slate-200 bg-white p-3 text-sm">
  <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">小程序收货信息</h3>
   {!readOnly&&draft===null&&<button className={button} onClick={()=>setDraft(value.profile.address)}>修改本单地址</button>}</div>
  <p className="mt-2 break-words">{value.profile.contact} · {value.profile.phone}</p>
  {draft===null?<p className="break-words">{value.profile.address}</p>:<form onSubmit={event=>{event.preventDefault();void save();}}>
   <textarea aria-label="本单收货地址" className={field} required maxLength={500} disabled={busy} value={draft} onChange={event=>setDraft(event.target.value)}/>
   <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy}>保存</button><button className={button} disabled={busy} type="button" onClick={()=>{setDraft(null);setError('');}}>取消</button></div>
  </form>}
  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
   <span>{value.prepared||value.started?'已备样':'已提交'}</span>
  </div>
  {error&&<p role="alert" className="text-rose-700">{error}</p>}
 </section>;
}
