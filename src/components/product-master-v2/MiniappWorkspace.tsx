import {Button,SearchInput,FormField,Dialog,Badge,Empty,Textarea} from '../ui/fabric';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createCustomerClient,type CustomerContact,type CustomerDTO} from '../customers/customerModel';
import './miniappCustomerReview.css';

const base='/api/v2/miniapp';
const errors:Record<string,string>={
 cover_unavailable:'封面图片不可用，请重新从本地上传。',
 spotlight_unavailable:'请核对产品的上架状态、图片归属，以及对照组的花型、配色和底布。',
 featured_order_conflict:'精选清单有变更，请重新读取后再排序。',
 theme_has_patterns:'这个主题还有花型归属。可先停用，调整花型归属后再删除。',
 theme_unavailable:'主题已下架，请重新选择。',
 pattern_theme_conflict:'有花型或主题归属已变更，请取消后重新编辑。',
 featured_product_unavailable:'这个产品已不可用于精选，请刷新后重新选择。',
 customer_name_taken:'已有同名客户档案。请重新核对，或请管理员处理。',
 selection_conflict:'选样单已更新，重新读取后请核对最新清单。',
 match_customer:'请先确认客户归属。',
 contact_unavailable:'联系人已变更，请重新选择。',
 empty_selection:'目前没有选中的配色。',
 unavailable_for_preparation:'部分货号暂不可备样，请在选样明细核对。',
 unavailable_colors:'部分配色已下架，请在选样明细继续核对这些配色。'
};
export async function loadMiniapp<T>(fetcher:typeof fetch,path:string,body?:unknown,signal?:AbortSignal,method='PUT'):Promise<T>{
 const result=await fetcher(base+path,body===undefined?{signal}:{method,signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!result.ok){
  const value=await result.json().catch(()=>({}));
  const productNos=Array.isArray(value.productNos)?value.productNos.filter((item:unknown)=>typeof item==='string'):[];
  if(value.error==='unavailable_for_preparation'&&productNos.length){
   throw Error(`货号 ${productNos.join('、')} 暂不可备样，请在选样明细核对。`);
  }
  throw Error(errors[value.error]??'操作未完成，请重试。');
 }
 return result.json();
}
function explain(error:unknown){return error instanceof Error?error.message:'操作未完成，请重试。';}
export function useMiniappCapability(apiFetch:typeof fetch,check=true){
 const [status,setStatus]=useState<'loading'|'enabled'|'disabled'|'error'>('loading');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!check)return;
  const controller=new AbortController();
  setStatus('loading');
  void apiFetch('/api/v2/miniapp-capability',{signal:controller.signal}).then(async response=>{
   if(!response.ok)throw Error();
   const value=await response.json();
   if(typeof value?.enabled!=='boolean')throw Error();
   if(!controller.signal.aborted)setStatus(value.enabled?'enabled':'disabled');
  }).catch(()=>{if(!controller.signal.aborted)setStatus('error');});
  return ()=>controller.abort();
 },[apiFetch,check,attempt]);
 return {status:check?status:'disabled',retry:()=>setAttempt(value=>value+1)};
}
export function useMiniappEnabled(apiFetch:typeof fetch,check=true){
 return useMiniappCapability(apiFetch,check).status==='enabled';
}
export function WorkspaceDialog({title,onClose,busy,children,footer,fallbackFocus}:{
 title:string;onClose():void;busy:boolean;children:React.ReactNode;footer?:React.ReactNode;fallbackFocus?:React.RefObject<HTMLButtonElement|null>;
}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const previous=document.activeElement;
  const dialog=ref.current;
  dialog?.showModal();
  return ()=>{
   dialog?.close();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();
   else fallbackFocus?.current?.focus();
  };
 },[fallbackFocus]);
 return <dialog ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}
  className={footer?'miniapp-review-frame backdrop:bg-black/40':'m-auto max-h-[88dvh] w-[min(94vw,680px)] space-y-4 overflow-auto rounded-xl border border-slate-200 bg-white p-4 backdrop:bg-black/40 sm:p-6'}>
  <header className={footer?'flex items-center justify-between gap-2':'flex items-start justify-between gap-2'}><h2 className="text-lg font-semibold">{title}</h2><DialogDismissButton label="关闭" disabled={busy} onClick={onClose}/></header>
  {children}
  {footer}
 </dialog>;
}
type Todo={id:string;date:string;profile:{company:string;contact:string;phone:string;address:string;brand:string;priceBand:string};
 items:{productId:string;patternNo:string;colorNo:number;fabricName:string}[];needsMatch:boolean;revision:number;selectionVersion:string};
type NameStatus='available'|'editable'|'restricted';
type CustomerSearch={status:'loading'|'failed'}|{status:'done';items:CustomerDTO[];total:number;nameStatus:NameStatus};
type Association={company:string;contact:string};
type MatchReceipt={revision:number;association:Association};
type MatchAction={label:string;summary:string;payload:{customerId?:string;contactId?:string}};
const newRecord='new';

function nameKey(value:string){return value.normalize('NFKC').trim().toLowerCase();}
function phoneKey(value:string|null){return value?.normalize('NFKC').replace(/\D/g,'')??'';}
function samePhone(person:CustomerContact,phone:string){
 const key=phoneKey(person.phone);
 return Boolean(key)&&key===phoneKey(phone);
}
function recommended(person:CustomerContact,profile:Todo['profile']){
 return samePhone(person,profile.phone)&&nameKey(person.name)===nameKey(profile.contact);
}

export function MiniappTodo({apiFetch,onOpen,query,visible,onCount,trigger}:{
 apiFetch:typeof fetch;onOpen?:(id:string)=>void;query:string;visible:boolean;
 onCount:(count:string)=>void;trigger:React.RefObject<HTMLButtonElement|null>;
}){
 const api=useMemo(()=>createCustomerClient(apiFetch),[apiFetch]);
 const [items,setItems]=useState<Todo[]>([]),[active,setActive]=useState<Todo|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[detailError,setDetailError]=useState('');
 const [association,setAssociation]=useState<Association|null>(null);
 const [keyword,setKeyword]=useState(''),[customerSearch,setCustomerSearch]=useState<CustomerSearch|null>(null);
 const [customerId,setCustomerId]=useState(''),[contactId,setContactId]=useState('');
 const searchRequest=useRef<AbortController|null>(null);
 const todoRequest=useRef<AbortController|null>(null);
 const prepareButton=useRef<HTMLButtonElement>(null),orderOpener=useRef<HTMLElement|null>(null);
 const [more,setMore]=useState(false),[page,setPage]=useState(1);
 const [loading,setLoading]=useState(true),[retryPage,setRetryPage]=useState(1);

 async function refresh(requestedPage=1,updateActive=false){
  todoRequest.current?.abort();
  const control=new AbortController();todoRequest.current=control;
  setLoading(true);setError('');setRetryPage(requestedPage);
  try{
   const params=new URLSearchParams({page:String(requestedPage)});
   if(query)params.set('query',query);
   const data=await loadMiniapp<{items:Todo[];more:boolean}>(apiFetch,'/todo?'+params,undefined,control.signal);
   if(control.signal.aborted)return;
   setItems(data.items);setMore(data.more);setPage(requestedPage);
   if(requestedPage===1)onCount(data.items.length?String(data.items.length)+(data.more?'+':''):'');
   if(updateActive)setActive(before=>before?data.items.find(item=>item.id===before.id)??null:null);
  }catch(error){
   if(control.signal.aborted)return;
   if(updateActive)setDetailError(explain(error));else setError(explain(error));
  }finally{if(!control.signal.aborted)setLoading(false);}
 }
 useEffect(()=>{
  setItems([]);setPage(1);setMore(false);onCount('');
  void refresh(1);
  return ()=>todoRequest.current?.abort();
 },[query,apiFetch]);
 useEffect(()=>()=>searchRequest.current?.abort(),[]);
 useEffect(()=>{if(association&&!busy)prepareButton.current?.focus();},[association,busy]);

 function resetSearch(){
  searchRequest.current?.abort();
  setCustomerSearch(null);setCustomerId('');setContactId('');setDetailError('');
 }
 function closeOrder(){resetSearch();setActive(null);setAssociation(null);}
 async function search(value:string,order:Todo){
  resetSearch();
  const query=value.trim();
  if(!query)return;
  const request=new AbortController();
  searchRequest.current=request;
  setCustomerSearch({status:'loading'});
  try{
   const [data,match]=await Promise.all([
    api.list({query,preferExactName:true,editableOnly:true},request.signal),
    loadMiniapp<{nameStatus:NameStatus}>(apiFetch,'/todo/'+order.id+'/customer-match',undefined,request.signal)
   ]);
   if(request.signal.aborted)return;
   setCustomerSearch({status:'done',items:data.items,total:data.total,nameStatus:match.nameStatus});
  }catch{
   if(!request.signal.aborted)setCustomerSearch({status:'failed'});
  }
 }
 function openOrder(order:Todo){
  orderOpener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  resetSearch();setAssociation(null);setActive(order);setKeyword(order.profile.company);
  if(order.needsMatch)void search(order.profile.company,order);
 }
 function selectCustomer(id:string){
  setCustomerId(id);setContactId('');setDetailError('');
 }
 async function save(operation:'customer'|'start',payload:object){
  if(!active||busy)return;
  setBusy(true);setDetailError('');
  try{
   const path='/todo/'+active.id+'/'+operation;
   if(operation==='customer'){
    const result=await loadMiniapp<MatchReceipt>(apiFetch,path,{revision:active.revision,...payload});
    const matched={...active,needsMatch:false,revision:result.revision};
    setAssociation(result.association);
    setItems(before=>before.map(item=>item.id===matched.id?matched:item));
    setActive(matched);
    void refresh(page);
   }else{
    await loadMiniapp(apiFetch,path,{revision:active.revision,selectionVersion:active.selectionVersion});
    setItems(before=>before.filter(item=>item.id!==active.id));
    closeOrder();
    onOpen?.(active.id);
    void refresh(items.length===1&&page>1?page-1:page);
   }
  }catch(error){setDetailError(explain(error));}
  finally{setBusy(false);}
 }
 async function reloadOrder(){
  setBusy(true);setDetailError('');
  try{
   await refresh(page,true);
  }
  finally{setBusy(false);}
 }
 const results=customerSearch?.status==='done'?customerSearch:null;
 const searching=customerSearch?.status==='loading';
 const searchFailed=customerSearch?.status==='failed';
 const submitted=active?.profile;
 const customer=results?.items.find(candidate=>candidate.id===customerId);
 const canCreate=results?.nameStatus==='available';
 const creatingCustomer=canCreate&&(results.total===0||customerId===newRecord);
 const contacts=customer&&submitted?customer.profile.contacts.filter((person):person is CustomerContact&{id:string}=>Boolean(person.id))
  .sort((left,right)=>Number(recommended(right,submitted))-Number(recommended(left,submitted))):[];
 const contact=contacts.find(person=>person.id===contactId);
 const exactContacts=submitted?contacts.filter(person=>recommended(person,submitted)).length:0;
 let action:MatchAction|undefined;
 if(creatingCustomer)action={label:'新建客户并关联',summary:'用本次资料建立客户档案',payload:{}};
 else if(customer&&contactId===newRecord)action={
  label:'新增联系人并关联',summary:`在${customer.profile.displayName}新增联系人`,payload:{customerId:customer.id}
 };
 else if(customer&&contact)action={
  label:'关联现有联系人',summary:`${customer.profile.displayName} / ${contact.name}`,payload:{customerId:customer.id,contactId:contact.id}
 };
 const searchMessage=searching?'正在搜索客户…':!results?'输入公司名称、简称或手机号搜索。'
  :results.total===0?'未找到匹配客户。'
   :`找到 ${results.total} 家匹配客户${results.total>results.items.length?`，当前显示前 ${results.items.length} 家。请缩小搜索范围。`:'。'}`;

 return <>
  <div hidden={!visible} className="space-y-2" aria-label="小程序待办列表">
   {error&&!active&&<div role="alert" className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 text-sm text-rose-800">{error}<Button variant="secondary" onClick={()=>void refresh(retryPage)}>重试读取</Button></div>}
   {loading&&<p role="status" className="px-3 py-2 text-sm text-slate-600">正在读取待办…</p>}
   {!!items.length&&<div className="sample-directory-list">
    <div aria-hidden="true" className="sample-todo-heading"><span>提交公司</span><span>联系人</span><span>单号 / 日期</span><span>配色</span><span>状态</span><span>操作</span></div>
    {items.map(order=><div key={order.id} className="sample-todo-row">
     <span className="sample-todo-company">{order.profile.company}</span>
     <span className="sample-todo-contact">{order.profile.contact}</span>
     <span className="sample-todo-date"><span>#{order.id}</span>{order.date&&<time dateTime={order.date}>{order.date}</time>}</span>
     <span className="sample-todo-count">{order.items.length} 色</span>
     <span className="sample-todo-status"><Badge tone={order.needsMatch?'warning':'success'}>{order.needsMatch?'待核对客户':'待备样'}</Badge></span>
     <Button variant="quiet" className="sample-todo-action" aria-label={`${order.profile.company} ${order.needsMatch?'待核对客户':'待备样'} #${order.id}`} onClick={()=>openOrder(order)}>{order.needsMatch?'核对客户':'查看待办'}</Button>
    </div>)}
   </div>}
   {!loading&&!items.length&&!error?<Empty title={query?'没有匹配的小程序待办':'暂无待办'}/>:null}
   {(page>1||more)&&<div className="flex justify-end gap-2">
    <Button variant="secondary" disabled={loading||page===1} onClick={()=>void refresh(page-1)}>上一页</Button>
    <Button variant="secondary" disabled={loading||!more} onClick={()=>void refresh(page+1)}>下一页</Button>
   </div>}
  </div>
  {active&&submitted&&<Dialog title={'小程序选样单 '+active.id} open onOpenChange={open=>{if(!open&&!busy)closeOrder();}} dismissDisabled={busy} preventOutsideDismiss
   onCloseAutoFocus={event=>{event.preventDefault();const target=orderOpener.current?.isConnected?orderOpener.current:trigger.current;target?.focus();}} contentClassName="miniapp-review-frame" footerClassName="miniapp-review-footer"
   footer={<>
    <div className="miniapp-review-footer-message">
     {detailError?<p role="alert" className="miniapp-review-error">{detailError}</p>:active.needsMatch?<p className="miniapp-review-muted">
      {action?.summary??(customer?'请选择联系人':'请选择客户和联系人')}
     </p>:null}
     {detailError&&<Button variant="secondary" type="button" disabled={busy} onClick={()=>void reloadOrder()}>重新读取待办</Button>}
     {detailError&&!active.needsMatch&&onOpen&&<Button variant="secondary" type="button" disabled={busy} onClick={()=>{closeOrder();onOpen(active.id);}}>查看选样明细</Button>}
    </div>
    {active.needsMatch
     ?<Button type="button" disabled={busy||!action} onClick={()=>{if(action)void save('customer',action.payload);}}>
      {busy?'正在关联…':action?.label??'确认关联'}
     </Button>
     :<Button ref={prepareButton} type="button" disabled={busy} onClick={()=>void save('start',{})}>{busy?'正在备样…':'备样'}</Button>}
   </>}>
   <div className="miniapp-review-body">
    <section className="miniapp-review-submission" aria-labelledby="miniapp-submission-heading">
     <h3 id="miniapp-submission-heading">本次提交</h3>
     <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
      <dt>公司名称</dt><dd className="font-semibold">{submitted.company}</dd>
      <dt>联系人</dt><dd>{submitted.contact}</dd>
      <dt>手机号</dt><dd className="tabular-nums">{submitted.phone}</dd>
      <dt>收货地址</dt><dd>{submitted.address}</dd>
      {submitted.brand&&<><dt>品牌</dt><dd>{submitted.brand}</dd></>}
      {submitted.priceBand&&<><dt>偏好价格段</dt><dd>{submitted.priceBand}</dd></>}
     </dl>
     <details className="miniapp-review-details">
      <summary>已选作品 · {active.items.length} 个配色</summary>
      <ul className="space-y-1 pb-1">{active.items.map(item=><li key={item.productId}>{item.patternNo}-{item.colorNo} · {item.fabricName}</li>)}</ul>
     </details>
    </section>
    {active.needsMatch?<section aria-labelledby="miniapp-match-heading" className="min-w-0 space-y-3">
     <h3 id="miniapp-match-heading">客户档案匹配</h3>
     <form className="miniapp-review-search space-y-1" onSubmit={event=>{event.preventDefault();if(!busy&&!searching)void search(keyword,active);}}>
      <FormField label="搜索客户">{field=><div className="flex items-center gap-2">
       <div className="min-w-0 flex-1"><SearchInput {...field} role="searchbox" aria-label="搜索客户" value={keyword} maxLength={160} disabled={busy}
        placeholder="公司名称、简称或手机号" aria-describedby="miniapp-search-status" aria-invalid={searchFailed||undefined}
        onChange={value=>{setKeyword(value);resetSearch();}}/></div>
       <Button type="submit" variant="secondary" className="shrink-0" disabled={busy||searching||!keyword.trim()}>{searchFailed?'重试搜索':'搜索'}</Button>
      </div>}</FormField>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
       <p id="miniapp-search-status" role={searchFailed?'alert':'status'} className={searchFailed?'miniapp-review-error':'miniapp-review-muted'}>{searchFailed?'客户搜索失败，请重试。':searchMessage}</p>
       {submitted.phone&&keyword!==submitted.phone&&<Button variant="quiet"
        disabled={busy} onClick={()=>{setKeyword(submitted.phone);void search(submitted.phone,active);}}>按提交手机号查</Button>}
      </div>
     </form>
     {results&&results.items.length>0&&<fieldset className="min-w-0 space-y-2" disabled={busy}>
      <legend className="mb-1 font-semibold">选择客户</legend>
      {results.items.map(candidate=>{
       const {displayName,region,brands,contacts}=candidate.profile;
       const phoneMatch=contacts.find(person=>samePhone(person,submitted.phone));
       const preview=phoneMatch??contacts.find(person=>person.name);
       return <label className="miniapp-review-choice" key={candidate.id}>
        <input type="radio" name="miniapp-customer" value={candidate.id} checked={customerId===candidate.id} onChange={()=>selectCustomer(candidate.id)}/>
        <span className="min-w-0">
         <span className="block font-medium">{displayName}</span>
         {(region||brands[0]||preview)&&<span className="miniapp-review-muted block">{[region,brands[0],preview?.name,preview?.phone].filter(Boolean).join(' / ')}</span>}
         <span className="flex flex-wrap gap-x-2">
          {nameKey(displayName)===nameKey(submitted.company)&&<Badge tone="info">公司名一致</Badge>}
          {phoneMatch&&<Badge tone="info">手机号一致</Badge>}
         </span>
        </span>
       </label>;
      })}
      {canCreate&&<label className="miniapp-review-choice">
       <input type="radio" name="miniapp-customer" value={newRecord} checked={customerId===newRecord} onChange={()=>selectCustomer(newRecord)}/>
       <span>按提交资料新建客户</span>
      </label>}
     </fieldset>}
     {results?.total===0&&results.nameStatus==='editable'&&<Button variant="secondary" type="button" disabled={busy}
      onClick={()=>{setKeyword(submitted.company);void search(submitted.company,active);}}>查看同名客户</Button>}
     {results?.nameStatus==='restricted'&&<p className="miniapp-review-muted" role="note">提交的公司已有同名档案，当前账号无权关联。请联系管理员或客户负责人处理。</p>}
     {creatingCustomer&&<p className="miniapp-review-muted">{submitted.company} / {submitted.contact} / {submitted.phone}</p>}
     {customer&&<fieldset className="min-w-0 space-y-2" disabled={busy}>
      <legend className="mb-1 font-semibold">选择联系人</legend>
      {contacts.map(person=><label className="miniapp-review-choice" key={person.id}>
       <input type="radio" name="miniapp-contact" value={person.id} checked={contactId===person.id} onChange={()=>{setContactId(person.id);setDetailError('');}}/>
       <span className="min-w-0">
        <span className="font-medium">{person.name}</span>
        <span className="miniapp-review-muted ml-2 tabular-nums">{person.phone||'未登记手机号'}</span>
        {recommended(person,submitted)?<span className="ml-2"><Badge tone="info">{exactContacts===1?'推荐关联':'姓名及手机号一致'}</Badge></span>
         :samePhone(person,submitted.phone)&&<span className="ml-2"><Badge tone="info">手机号一致</Badge></span>}
        {exactContacts>1&&person.address&&<span className="miniapp-review-muted block">{person.address}</span>}
       </span>
      </label>)}
      <label className="miniapp-review-choice">
       <input type="radio" name="miniapp-contact" value={newRecord} checked={contactId===newRecord} onChange={()=>{setContactId(newRecord);setDetailError('');}}/>
       <span><span className="block font-medium">新增联系人</span><span className="miniapp-review-muted">{submitted.contact} / {submitted.phone}</span></span>
      </label>
     </fieldset>}
    </section>:<section className="space-y-2" aria-labelledby="miniapp-ready-heading">
     <h3 id="miniapp-ready-heading">待备样</h3>
     {association&&<p role="status">已关联至<strong className="ml-1">{association.company}</strong> / {association.contact}</p>}
     <p className="miniapp-review-muted">点击备样后，客户看到「已备样」。</p>
    </section>}
   </div>
  </Dialog>}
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
   {!readOnly&&draft===null&&<Button variant="secondary" onClick={()=>setDraft(value.profile.address)}>修改本单地址</Button>}</div>
  <p className="mt-2 break-words">{value.profile.contact} · {value.profile.phone}</p>
  {draft===null?<p className="break-words">{value.profile.address}</p>:<form onSubmit={event=>{event.preventDefault();void save();}}>
   <Textarea aria-label="本单收货地址" required maxLength={500} disabled={busy} value={draft} onChange={event=>setDraft(event.target.value)}/>
   <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>保存</Button><Button variant="secondary" disabled={busy} onClick={()=>{setDraft(null);setError('');}}>取消</Button></div>
  </form>}
  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
   <span>{value.prepared||value.started?'已备样':'已提交'}</span>
  </div>
  {error&&<p role="alert" className="text-rose-700">{error}</p>}
 </section>;
}
