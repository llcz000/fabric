import {Button,SearchInput} from '../ui/fabric';
import {FilterBar,DataTable} from '../ui/fabric/Workspace';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {CustomerProfileDialog,type CustomerDialogMode} from './CustomerProfileDialog';
import {useConfirm} from '../ui/ConfirmDialog';
import {customerButton as button,customerField as field} from './CustomerProfileForm';
import {createCustomerClient,CustomerHttpError,customerError,emptyCustomerProfile,type CustomerClient,type CustomerDTO,type Page,type CustomerActivity} from './customerModel';
function useScope(){const scope=useRef(new AbortController());useEffect(()=>{const controller=new AbortController();scope.current=controller;return()=>controller.abort();},[]);return scope;}
function IdentityScope({apiFetch,children}:{apiFetch:typeof fetch;children:React.ReactNode}){const identity=useRef({fetch:apiFetch,revision:0});if(identity.current.fetch!==apiFetch)identity.current={fetch:apiFetch,revision:identity.current.revision+1};return <React.Fragment key={identity.current.revision}>{children}</React.Fragment>;}
function Pager({offset,total,busy,onChange}:{offset:number;total:number;busy?:boolean;onChange(offset:number):void}){return <footer className="flex items-center justify-between gap-2 py-3 text-sm"><span>共 {total} 条</span><div className="flex gap-2"><button type="button" className={button} disabled={busy||offset===0} onClick={()=>onChange(Math.max(0,offset-20))}>上一页</button><button type="button" className={button} disabled={busy||offset+20>=total} onClick={()=>onChange(offset+20)}>下一页</button></div></footer>;}


type WorkspaceProps={apiFetch:typeof fetch;onOpenSession?(id:string):void;onOpenDocument?(id:string):void};
export function CustomerWorkspace(props:WorkspaceProps){return <IdentityScope apiFetch={props.apiFetch}><CapabilityWorkspace {...props}/></IdentityScope>;}
function CapabilityWorkspace(props:WorkspaceProps){
 const api=useMemo(()=>createCustomerClient(props.apiFetch),[props.apiFetch]),[enabled,setEnabled]=useState<boolean|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{const c=new AbortController();setEnabled(null);setError('');void api.capability(c.signal).then(v=>{if(!c.signal.aborted)setEnabled(v.enabled);}).catch(e=>{if(!c.signal.aborted)setError(customerError(e));});return()=>c.abort();},[api,revision]);
 if(error)return <section className="p-4"><p role="alert">{error}</p><button className={button} onClick={()=>setRevision(n=>n+1)}>重新读取</button></section>;
 if(enabled===null)return <p role="status" className="p-4">正在读取客户功能…</p>;
 if(!enabled)return <p role="status" className="p-4">客户档案尚未启用。</p>;
 return <Directory {...props} api={api}/>;
}
function Directory({api,apiFetch,onOpenSession,onOpenDocument}:WorkspaceProps&{api:CustomerClient}){
 const confirm=useConfirm(),scope=useScope(),pending=useRef(false),focusTarget=useRef<HTMLElement|null>(null),heading=useRef<HTMLHeadingElement>(null);
 const [actionError,setActionError]=useState('');
 const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[due,setDue]=useState('all'),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[data,setData]=useState<Page<CustomerDTO>|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[modal,setModal]=useState<{id:string|null;mode:CustomerDialogMode}|null>(null),[removing,setRemoving]=useState<string|null>(null);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');setActionError('');void api.list({query:search,due,offset},c.signal).then(p=>{if(!c.signal.aborted)setData(p);}).catch(e=>{if(!c.signal.aborted){setError(customerError(e));if([401,403,404].includes((e as {status:number}).status))setData(null);}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[api,search,due,offset,revision]);
 useEffect(()=>{if(!modal&&!loading&&!removing&&focusTarget.current){const target=focusTarget.current;focusTarget.current=null;(target.isConnected?target:heading.current)?.focus();}},[modal,loading,removing]);
 const open=(mode:CustomerDialogMode,id:string|null,trigger:HTMLElement|null)=>{focusTarget.current=trigger;setModal({mode,id});setNotice('');};
 const reset=()=>{setQuery('');setSearch('');setDue('all');setOffset(0);setRevision(n=>n+1);};
 async function remove(id:string,trigger:HTMLElement|null){
  if(pending.current)return;pending.current=true;focusTarget.current=trigger;setRemoving(id);setError('');setActionError('');setNotice('');
  try{const current=await api.detail(id,scope.current.signal);if(scope.current.signal.aborted)return;if(!current.canDelete)throw new CustomerHttpError(403);const info=await api.deletionInfo(id);if(scope.current.signal.aborted)return;if(info.sessions>0)throw new CustomerHttpError(409,'customer_has_selections',info.sessions);const documents=info.sample+info.bulk+info.deposit;if(documents>0)throw new CustomerHttpError(409,'customer_has_documents',undefined,documents);const ok=await confirm({title:'删除客户档案？',message:`${current.profile.displayName}：当前无关联选样单或单据，确认删除客户档案？删除后不再可选。`,confirmText:'确认删除',danger:true});if(ok){await api.remove(current);if(!scope.current.signal.aborted){setNotice('客户档案已删除');if(offset>0&&(data?.total??0)-1<=offset)setOffset(Math.max(0,offset-20));else setRevision(n=>n+1);}}}catch(e){if(!scope.current.signal.aborted){if(['customer_has_documents','customer_has_selections'].includes((e as CustomerHttpError).code??''))setActionError(customerError(e));else setError(customerError(e));if([401,403,404].includes((e as {status:number}).status))setData(null);}}finally{pending.current=false;if(!scope.current.signal.aborted)setRemoving(null);}
 }
 const blocked=loading||!!error||!!removing;
 return <section aria-label="客户档案" className="customer-workspace"><header className="customer-directory-header"><h2 ref={heading} tabIndex={-1}>客户档案</h2><Button disabled={!!removing} onClick={e=>open('create',null,e?.currentTarget??null)}>新建客户</Button></header>
 <FilterBar as="form" className="customer-toolbar" role="search" onSubmit={e=>{e.preventDefault();setSearch(query);setOffset(0);setRevision(n=>n+1);}}>
 <SearchInput embedded searchType="text" className={field} aria-label="搜索名称、联系人或品牌" placeholder="名称、联系人或品牌…" maxLength={160} value={query} onChange={text=>setQuery(text)}/>
 <select aria-label="待回访筛选" className={field} value={due} onChange={e=>{setDue(e.target.value);setOffset(0);}}><option value="all">全部客户</option><option value="today">今日待回访</option><option value="overdue">逾期待回访</option></select><button className={button} disabled={loading}>查询</button><button type="button" className={button} aria-label="刷新客户列表" title="刷新列表" disabled={loading} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={15} aria-hidden="true"/></button>
 {(search||due!=='all')&&<button type="button" className="customer-add" onClick={reset}>清空筛选</button>}</FilterBar>
 {error&&<div className="customer-error" role="alert">{error}<button type="button" className={button} onClick={()=>setRevision(n=>n+1)}>重试</button></div>}{actionError&&<p role="alert" className="customer-error">{actionError}</p>}{notice&&<p role="status" className="customer-notice">{notice}</p>}
 {loading&&<p role="status" className="customer-loading">正在读取客户…</p>}
 {data&&<><div className="customer-table-scroll" aria-busy={loading}><DataTable className="customer-table"><thead><tr>{['客户','联系人','品牌','下次回访','操作'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{data.items.map(c=><tr key={c.id}><td><button className="customer-name-link" disabled={blocked} onClick={e=>open('view',c.id,e?.currentTarget??null)}>{c.profile.displayName}</button>{c.profile.important&&<span className="customer-important-badge">重点</span>}</td><td>{c.profile.contacts.map((x,i)=><div key={i}>{[x.name,x.phone,x.wechat].filter(Boolean).join(' / ')}</div>)}</td><td>{c.profile.brands.join('、')||'—'}</td><td><time>{c.profile.nextFollowupOn||'—'}</time>{c.profile.followupNote&&<p className="customer-followup-note">{c.profile.followupNote}</p>}</td><td><div className="customer-row-actions"><button className="customer-add" aria-label="查看档案" disabled={blocked} onClick={e=>open('view',c.id,e?.currentTarget??null)}>详情</button>{c.canEdit&&<button className="customer-add" aria-label="编辑客户" disabled={blocked} onClick={e=>open('edit',c.id,e?.currentTarget??null)}>编辑</button>}{c.canDelete&&<button className="customer-add customer-delete" aria-label="删除客户" disabled={blocked} onClick={e=>void remove(c.id,e?.currentTarget??null)}>{removing===c.id?'处理中…':'删除'}</button>}</div></td></tr>)}</tbody></DataTable>{!data.items.length&&<div className="customer-empty"><p>{search||due!=='all'?'暂无匹配的客户。':'还没有客户档案。'}</p>{search||due!=='all'?<button className="customer-add" onClick={reset}>清空筛选</button>:<Button onClick={e=>open('create',null,e?.currentTarget??null)}>新建客户</Button>}</div>}</div><Pager offset={offset} total={data.total} busy={blocked} onChange={setOffset}/></>}
 {modal&&<CustomerProfileDialog key={modal.id??'new'} api={api} apiFetch={apiFetch} id={modal.id} mode={modal.mode} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);setNotice('客户档案已保存');setRevision(n=>n+1);}} onAccessLost={()=>{setData(null);setError('当前资料不可访问，请重试或检查权限。');}} onOpenSession={onOpenSession} onOpenDocument={onOpenDocument}/>}
 </section>;
}
