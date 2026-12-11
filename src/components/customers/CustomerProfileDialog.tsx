import React,{useEffect,useId,useRef,useState} from 'react';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {useV2LeaveProtection,useV2DiscardGuard} from '../product-master-v2/useV2LeaveProtection';
import {CustomerProfileForm,customerButton as button,customerPrimaryButton as primaryButton} from './CustomerProfileForm';
import {customerError,emptyCustomerProfile,type CustomerClient,type CustomerDTO,type CustomerProfile,type CustomerActivity,type Page} from './customerModel';

export type CustomerDialogMode='view'|'edit'|'create';
type Props={api:CustomerClient;apiFetch:typeof fetch;id:string|null;mode:CustomerDialogMode;onClose():void;onSaved(customer:CustomerDTO):void;onAccessLost():void;onOpenSession?(id:string):void;onOpenDocument?(id:string):void};

export function CustomerProfileDialog({api,apiFetch,id,mode:initialMode,onClose,onSaved,onAccessLost,onOpenSession,onOpenDocument}:Props){
 const uid=useId(),dialog=useRef<HTMLDialogElement>(null),scope=useRef(new AbortController()),pending=useRef(false),closing=useRef(false);
 const [mode,setMode]=useState(initialMode),[customer,setCustomer]=useState<CustomerDTO|null>(null),[profile,setProfile]=useState(emptyCustomerProfile),[saved,setSaved]=useState(JSON.stringify(emptyCustomerProfile())),[busy,setBusy]=useState(false),[loading,setLoading]=useState(!!id),[error,setError]=useState(''),[retry,setRetry]=useState(0),[tab,setTab]=useState<'profile'|'activity'>('profile');
 const editing=mode!=='view',dirty=editing&&JSON.stringify(profile)!==saved;
 useV2LeaveProtection(dirty,busy);const canLeave=useV2DiscardGuard(dirty,busy,{title:'放弃尚未保存的客户资料？'});
 useEffect(()=>{const controller=new AbortController();scope.current=controller;const node=dialog.current,before=typeof document==='undefined'?null:document.activeElement;node?.showModal();node?.querySelector?.<HTMLElement>('h2')?.focus();return()=>{controller.abort();node?.close();if(typeof HTMLElement!=='undefined'&&before instanceof HTMLElement&&before.isConnected)before.focus();};},[]);
 useEffect(()=>{if(!id)return;const c=new AbortController();setLoading(true);setCustomer(null);setError('');void api.detail(id,c.signal).then(value=>{if(!c.signal.aborted){setCustomer(value);setProfile(value.profile);setSaved(JSON.stringify(value.profile));}}).catch(e=>{if(!c.signal.aborted){setError(customerError(e));if([401,403,404].includes((e as {status:number}).status))onAccessLost();}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[api,id,retry]);
 const close=async()=>{if(pending.current||closing.current)return;closing.current=true;try{if(await canLeave()&&!scope.current.signal.aborted)onClose();}finally{closing.current=false;}};
 async function save(e:React.FormEvent){e.preventDefault();if(!editing||pending.current||customer&&!customer.canEdit||id&&!customer||scope.current.signal.aborted)return;pending.current=true;setBusy(true);setError('');try{const value=customer?await api.save(customer,profile,scope.current.signal):await api.create(profile,scope.current.signal);if(!scope.current.signal.aborted)onSaved(value);}catch(e){if(!scope.current.signal.aborted){setError(customerError(e));if([401,403,404].includes((e as {status:number}).status)){setCustomer(null);setProfile(emptyCustomerProfile());setSaved(JSON.stringify(emptyCustomerProfile()));onAccessLost();}}}finally{pending.current=false;if(!scope.current.signal.aborted)setBusy(false);}}
 const title=mode==='create'?'新建客户':mode==='edit'?'编辑客户':customer?.profile.displayName??'客户详情';
 const changeTab=(next:'profile'|'activity')=>setTab(next);
 return <dialog ref={dialog} aria-label={mode==='view'?'客户详情':title} aria-labelledby={uid+'-title'} className="customer-dialog" onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();void close();}}>
  <header className="customer-dialog-header"><h2 id={uid+'-title'} tabIndex={-1}>{title}</h2><DialogDismissButton label="关闭客户窗口" disabled={busy} onClick={()=>void close()}/></header>
  {!editing&&customer&&<nav className="customer-tabs" role="tablist" aria-label="客户详情分区">{(['profile','activity'] as const).map((key,i)=><button type="button" role="tab" id={uid+'-'+key} key={key} aria-selected={tab===key} aria-controls={uid+'-panel'} tabIndex={tab===key?0:-1} onClick={()=>changeTab(key)} onKeyDown={e=>{const index=e.key==='Home'?0:e.key==='End'?1:['ArrowRight','ArrowLeft'].includes(e.key)?1-i:null;if(index!==null){e.preventDefault();changeTab(index===0?'profile':'activity');e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role=tab]')[index]?.focus();}}}>{key==='profile'?'客户资料':'业务历史'}</button>)}</nav>}
  <div key={mode} className="customer-dialog-body">
   {error&&<p role="alert" className="customer-error">{error}</p>}
   {loading?<p role="status">正在读取档案…</p>:id&&!customer?<div className="customer-empty"><p>档案暂不可用。</p><button className={button} onClick={()=>setRetry(n=>n+1)}>重试</button></div>:editing?<form id={uid+'-form'} aria-label="客户档案表单" onSubmit={save}><CustomerProfileForm apiFetch={apiFetch} value={profile} onChange={setProfile} disabled={busy||!!customer&&!customer.canEdit}/></form>:customer&&<section role="tabpanel" id={uid+'-panel'} aria-labelledby={uid+'-'+tab}>{tab==='profile'?<CustomerSummary apiFetch={apiFetch} value={customer.profile}/>:<ActivityBoard api={api} customer={customer} onOpenSession={onOpenSession?key=>{onClose();onOpenSession(key);}:undefined} onOpenDocument={onOpenDocument?key=>{onClose();onOpenDocument(key);}:undefined}/>}</section>}
  </div>
  {editing?<footer className="customer-dialog-footer"><button type="button" className={button} disabled={busy} onClick={()=>void close()}>取消</button>{(!id||customer?.canEdit)&&!loading&&<button form={uid+'-form'} className={primaryButton} disabled={busy}>{busy?'正在保存…':'保存'}</button>}</footer>:customer?.canEdit&&<footer className="customer-dialog-footer"><button type="button" className={primaryButton} onClick={()=>{setMode('edit');dialog.current?.querySelector<HTMLElement>('h2')?.focus({preventScroll:true});}}>编辑</button></footer>}
 </dialog>;
}

function CustomerSummary({value:p,apiFetch}:{value:CustomerProfile;apiFetch:typeof fetch}){
 const [topics,setTopics]=useState<{id:string;name:string}[]>([]),[fabrics,setFabrics]=useState<{id:string;fabricNo:string;fabricName:string}[]>([]),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{const c=new AbortController();setError(false);const read=async(url:string)=>{const r=await apiFetch(url,{signal:c.signal});if(!r.ok)throw Error();return r.json();};void Promise.all([(p.styleTagIds?.length?read('/api/v2/tags?dimension=topic').then(v=>{if(!Array.isArray(v.items))throw Error();if(!c.signal.aborted)setTopics(v.items);}):Promise.resolve()),Promise.all((p.commonFabricIds??[]).map(id=>read('/api/v2/fabrics/'+encodeURIComponent(id)))).then(v=>{if(!c.signal.aborted)setFabrics(v);})]).catch(()=>{if(!c.signal.aborted)setError(true);});return()=>c.abort();},[apiFetch,JSON.stringify(p.styleTagIds),JSON.stringify(p.commonFabricIds),retry]);
 const fact=(label:string,value:React.ReactNode)=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>;
 return <div className="customer-summary">
  <dl className="customer-facts">{fact('客户名称',<>{p.displayName}{p.important&&<span className="customer-important-badge">重点客户</span>}</>)}{fact('品牌',p.brands.join('、'))}{fact('客户主体',{company:'公司',individual:'个人',unknown:'—'}[p.subjectType])}{fact('销售渠道',{online:'线上',offline:'线下',both:'线上 / 线下',unknown:'—'}[p.salesChannel])}{fact('详细地址',p.region)}</dl>
  <section><h3>联系人</h3>{p.contacts.length?<ul className="customer-contact-summary">{p.contacts.map((c,i)=><li key={i}><strong>{c.name||'未填写姓名'}</strong>{c.phone&&<span>电话 {c.phone}</span>}{c.wechat&&<span>微信 {c.wechat}</span>}{c.address&&<span>专用地址 {c.address}</span>}</li>)}</ul>:<p className="customer-muted">未填写</p>}</section>
  <section><h3>产品偏好</h3><dl className="customer-inline-facts">{fact('花型风格',(p.styleTagIds??[]).map(id=>topics.find(t=>t.id===id)?.name??'原风格').join('、'))}{fact('常用面料',(p.commonFabricIds??[]).map(id=>{const f=fabrics.find(f=>f.id===id);return f?f.fabricNo+' '+f.fabricName:'原面料';}).join('、'))}{p.fabricNote&&fact('面料备注',p.fabricNote)}</dl>{error&&<p className="customer-muted" role="alert">偏好名称读取失败，原选择保留。<button className="customer-add" onClick={()=>setRetry(n=>n+1)}>重试</button></p>}</section>
  <section><h3>价格与回访</h3><dl className="customer-inline-facts">{fact('接受价格',p.prices.length?p.prices.map((price,i)=><p key={i}>{[price.fabricCategory,price.minPrice===null&&price.maxPrice===null?'未填写范围':`${price.minPrice??'未定'} — ${price.maxPrice??'未定'} 元/米`,price.remark].filter(Boolean).join(' · ')}</p>):'未填写')}{fact('下次回访',p.nextFollowupOn)}{p.followupNote&&fact('回访备注',p.followupNote)}{p.notes&&fact('客户备注',p.notes)}</dl></section>
 </div>;
}

function ActivityBoard({api,customer,onOpenSession,onOpenDocument}:{api:CustomerClient;customer:CustomerDTO;onOpenSession?(id:string):void;onOpenDocument?(id:string):void}){
 const [data,setData]=useState<(Page<CustomerActivity>&{salesAmount:string})|null>(null),[offset,setOffset]=useState(0),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{const c=new AbortController();setData(null);setError('');void api.activity(customer.id,offset,c.signal).then(v=>{if(!c.signal.aborted)setData(v);}).catch(e=>{if(!c.signal.aborted)setError(customerError(e));});return()=>c.abort();},[api,customer.id,offset,retry]);
 const documentLabels={sample:'样布码单',bulk:'销售发货码单',deposit:'定金单'};
 return <section className="customer-activity" aria-label="客户业务时间线">
  {data&&<p className="customer-sales">销售额 <strong>{data.salesAmount}</strong> 元<span>不重复计入定金</span></p>}
  {error&&<div className="customer-error"><p role="alert">{error}</p><button className={button} onClick={()=>setRetry(n=>n+1)}>重试</button></div>}
  {!data&&!error&&<p role="status">正在读取业务历史…</p>}
  <ol>{data?.items.map(item=><li key={item.kind+':'+item.id} className="customer-activity-row">
   {item.kind==='document'?<>
    <div><strong>{item.documentType?documentLabels[item.documentType]:'单据'}</strong>{item.occurredOn&&<time>{item.occurredOn}</time>}</div>
    {item.amount!==undefined&&<p>{item.amount} 元</p>}
    <button type="button" className="customer-add max-w-[40ch] !whitespace-normal [overflow-wrap:anywhere] max-sm:max-w-full" aria-label={'查看原单据 '+item.summary} disabled={!onOpenDocument} onClick={()=>onOpenDocument?.(item.id)}>{item.summary}</button>
   </>:<>
    <div><strong>{item.kind==='session'?'选样记录':'选样反馈'}</strong><time>{item.occurredOn}</time></div>
    <p>{item.summary}</p>
    <button type="button" className="customer-add" disabled={!onOpenSession} onClick={()=>onOpenSession?.(item.sessionId??item.id)}>查看选样详情</button>
   </>}
  </li>)}</ol>
  {data&&!data.items.length&&<p className="customer-muted">暂无业务记录。</p>}
  {data&&<footer className="customer-pager"><span>共 {data.total} 条</span><div><button className={button} disabled={offset===0} onClick={()=>setOffset(n=>Math.max(0,n-20))}>上一页</button><button className={button} disabled={offset+20>=data.total} onClick={()=>setOffset(n=>n+20)}>下一页</button></div></footer>}
 </section>;
}
