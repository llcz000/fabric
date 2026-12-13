import {SampleSessionContact} from './SampleSessionContact';
import {SampleSessionDirectory as Directory} from './SampleSessionDirectory';

import {ActionIcon} from './ActionIcon';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {SampleSelectionWorkspaceV2} from './SampleSelectionWorkspaceV2';
import {ScannedSampleEntry} from './ScannedSampleEntry';
import type {CatalogImageResolver} from './ProductImageTabs';
import {FocusedSampleSelection} from './FocusedSampleSelection';
import {useToast} from '../ui/Toast';
import {type SampleSessionSummary} from './sampleOperationsModel';
import {selectionAccessRevoked} from './sampleSelectionClient';
import {createSampleSelectionClient} from './sampleSelectionClient';

const button='v2-business-button v2-business-touch';
export type RegisterSampleLeaveGuard=(guard:(()=>boolean|Promise<boolean>)|null)=>void;
export function SampleBusinessWorkspaceV2({apiFetch,onRegisterLeaveGuard,initialCardToken,resolveImages,sessionId,onSessionRouteChange}:{apiFetch:typeof fetch;onRegisterLeaveGuard?:RegisterSampleLeaveGuard;initialCardToken?:string;resolveImages?:CatalogImageResolver;sessionId?:string;onSessionRouteChange?:(id:string)=>void}){
 // React must discard private customer state synchronously on adapter/identity change.
 const identity=useRef({fetch:apiFetch,revision:0});if(identity.current.fetch!==apiFetch)identity.current={fetch:apiFetch,revision:identity.current.revision+1};
 return <React.Fragment key={identity.current.revision}>
  <div hidden={!!sessionId}><ScopedWorkspace visible={!sessionId} apiFetch={apiFetch} resolveImages={resolveImages} initialCardToken={initialCardToken} onRegisterLeaveGuard={onRegisterLeaveGuard} onOpenSession={onSessionRouteChange}/></div>
  {sessionId&&<RoutedSampleSession key={sessionId} sessionId={sessionId} apiFetch={apiFetch} resolveImages={resolveImages} onRegisterLeaveGuard={onRegisterLeaveGuard} onBack={()=>onSessionRouteChange?.('')}/>}
 </React.Fragment>;
}
function RoutedSampleSession({sessionId,apiFetch,onBack,resolveImages,onRegisterLeaveGuard}:{sessionId:string;apiFetch:typeof fetch;onBack:()=>void;resolveImages?:CatalogImageResolver;onRegisterLeaveGuard?:RegisterSampleLeaveGuard}){
 const [session,setSession]=useState<SampleSessionSummary|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{
  const c=new AbortController();setSession(null);setError('');
  void createSampleSelectionClient(apiFetch).load(sessionId,1,0,c.signal).then(page=>{if(!c.signal.aborted)setSession(page.session);}).catch(cause=>{if(!c.signal.aborted)setError(selectionAccessRevoked(cause)?'无权查看或选样单不存在':'暂时无法读取选样资料，请重试');});
  return()=>c.abort();
 },[apiFetch,sessionId,revision]);
 if(session)return <Session session={session} mode="details" apiFetch={apiFetch} resolveImages={resolveImages} readOnly={session.canManage===false} onStatusChanged={setSession} onBack={onBack} onRegisterLeaveGuard={onRegisterLeaveGuard}/>;
 return <section className="space-y-3 p-4" aria-label="客户选样明细"><button className={button} onClick={onBack}><ActionIcon name="back"/>返回客户选样</button><p role={error?'alert':'status'}>{error||'正在读取选样资料…'}</p>{error&&<button className={button} onClick={()=>setRevision(n=>n+1)}>重试读取</button>}</section>;
}
function ScopedWorkspace(props:{apiFetch:typeof fetch;visible:boolean;onRegisterLeaveGuard?:RegisterSampleLeaveGuard;initialCardToken?:string;resolveImages?:CatalogImageResolver;onOpenSession?:(id:string)=>void}){
 const [scanning,setScanning]=useState(!!props.initialCardToken),[consumed,setConsumed]=useState<string|undefined>(),[finished,setFinished]=useState<string>();
 const newScan=!!props.initialCardToken&&props.initialCardToken!==consumed;
 if(scanning||newScan)return props.visible?<ScannedSampleEntry apiFetch={props.apiFetch} resolveImages={props.resolveImages} cardToken={props.initialCardToken!} onRegisterLeaveGuard={props.onRegisterLeaveGuard} onFinish={session=>{setFinished(session?.id);setConsumed(props.initialCardToken);setScanning(false);}}/>:null;
 return <Directory visible={props.visible} recentlyCompletedId={finished} resolveImages={props.resolveImages} apiFetch={props.apiFetch} onRegisterLeaveGuard={props.onRegisterLeaveGuard} onOpenSession={props.onOpenSession}/>;
}
type SessionProps=Parameters<typeof SessionDetails>[0]&{mode?:'scan'|'details'};
export function Session({mode='scan',...props}:SessionProps){
 if(!props.readOnly&&mode==='scan')return <FocusedSampleSelection key={props.session.id} session={props.session} apiFetch={props.apiFetch} resolveImages={props.resolveImages} initialCardToken={props.initialCardToken} onFinish={props.onBack} onRegisterLeaveGuard={props.onRegisterLeaveGuard}/>;
 return <SessionDetails {...props}/>;
}
function SessionDetails({session,apiFetch,onBack,onRegisterLeaveGuard,readOnly=false,resolveImages,onStatusChanged}:{
 session:SampleSessionSummary;apiFetch:typeof fetch;onBack:()=>void;onRegisterLeaveGuard?:RegisterSampleLeaveGuard;
 onStatusChanged(value:SampleSessionSummary):void;readOnly?:boolean;initialCardToken?:string;resolveImages?:CatalogImageResolver;
}){
 const toast=useToast();
 const [editingContact,setEditingContact]=useState(false),[revoked,setRevoked]=useState(false);
 const contactPending=useRef(false),selectionPending=useRef(false);
 const canLeave=useCallback(()=>!contactPending.current&&!selectionPending.current,[]);
 useEffect(()=>{onRegisterLeaveGuard?.(canLeave);return()=>onRegisterLeaveGuard?.(null);},[canLeave,onRegisterLeaveGuard]);
 const accessRevoked=useCallback(()=>setRevoked(true),[]);
 const selectionBusy=useCallback((value:boolean)=>{selectionPending.current=value;},[]);
 if(revoked)return <section className="space-y-4 p-6"><p role="alert">访问权限已失效，请返回列表</p><button className={button} onClick={onBack}><ActionIcon name="back"/>返回客户选样</button></section>;
 return <section className="sample-review-frame" aria-label="客户选样业务">
  <header className="sample-review-detail-head">
   <button type="button" className="v2-icon-button shrink-0" onClick={()=>{if(canLeave())onBack();}} aria-label="返回列表" title="返回列表"><ActionIcon name="back"/></button>
   <h2 tabIndex={0} title={session.customerReference}>{session.customerReference} · 选样明细</h2>
   <span className="sample-review-meta sample-review-detail-order">选样单 #{session.id}</span>
   <div className="sample-review-contact sample-review-detail-contact"><span className="sample-review-meta" tabIndex={0} title={session.contactName??'未指定'}>联系人 {session.contactName??'未指定'}</span>
    {!readOnly&&session.customerId&&<button type="button" aria-label="编辑联系人" title="编辑联系人" className="v2-icon-button" onClick={()=>setEditingContact(true)}><ActionIcon name="edit"/></button>}
   </div>
   {readOnly&&<span className="sample-review-detail-readonly">只读</span>}
  </header>
  {editingContact&&<SampleSessionContact sessionId={session.id} apiFetch={apiFetch} onClose={()=>setEditingContact(false)}
   onSaved={value=>{onStatusChanged({...session,...value});toast.success('联系人已更新');}}
   onBusyChange={value=>{contactPending.current=value;}} onAccessLost={accessRevoked}/>}
  <SampleSelectionWorkspaceV2 readOnly={readOnly} sessionId={session.id} apiFetch={apiFetch} resolveImages={resolveImages}
   onAccessRevoked={accessRevoked} onBusyChange={selectionBusy}/>
 </section>;
}

export function SampleSessionActions({busy,onView,onEdit,onDelete,canManage=true}:{busy:boolean;canManage?:boolean;onView():void;onEdit():void;onDelete():void}){
 return <div className="flex gap-3"><button className="v2-icon-button" aria-label="查看" title="查看选样单" disabled={busy} onClick={onView}><ActionIcon name="view"/></button>{canManage&&<><button className="v2-icon-button" aria-label="编辑" title="编辑选样单" disabled={busy} onClick={onEdit}><ActionIcon name="edit"/></button><button className="v2-icon-button v2-icon-danger" aria-label="删除" title="删除选样单" disabled={busy} onClick={onDelete}><ActionIcon name="delete"/></button></>}</div>;
}

