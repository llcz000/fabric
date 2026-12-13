import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useToast} from '../ui/Toast';
import './sampleReview.css';
import {readSampleCardScanToken} from '../../lib/sampleCardScanLink';

import type {InitialSampleSelection} from '../customers/customerModel';
import {CardPhotoInput} from './CardPhotoInput';
import {createSampleOperationsClient,type SampleSessionSummary} from './sampleOperationsModel';
import {createSampleSelectionClient,selectionAccessRevoked} from './sampleSelectionClient';
import type {CatalogImageResolver} from './ProductImageTabs';
import {resolveImageUrls} from './catalogModel';
import {loadScanSelection,type ScanSelectionCard,type ScanSelectionData} from './scanSelectionModel';
import {searchManualCards,type SelectionCard} from './manualSelectionModel';
import {ManualSelectionPane} from './ManualSelectionPane';
import {SampleProductTile} from './SampleProductTile';
import {ProductPatternDialog} from './ProductPatternPreview';
import {useV2LeaveProtection} from './useV2LeaveProtection';
import type {RegisterSampleLeaveGuard} from './SampleBusinessWorkspaceV2';
import type {SampleSelectionDraft} from './SampleScanCustomerStep';

const button='v2-business-button v2-business-touch';
type PickerProps={
 session?:SampleSessionSummary;prepared?:SampleSelectionDraft;apiFetch:typeof fetch;
 initialCardToken?:string;resolveImages?:CatalogImageResolver;onFinish(session?:SampleSessionSummary):void;
 onRegisterLeaveGuard?:RegisterSampleLeaveGuard;
};

export function FocusedSampleSelection({session,prepared,apiFetch,initialCardToken,resolveImages,onFinish,onRegisterLeaveGuard}:PickerProps){
 const toast=useToast();
 const selection=useMemo(()=>createSampleSelectionClient(apiFetch),[apiFetch]);
 const operations=useMemo(()=>createSampleOperationsClient(apiFetch),[apiFetch]);

 const saved=useRef(session),scope=useRef(new AbortController()),locked=useRef(false),incoming=useRef('');
 const pendingWrite=useRef<((signal:AbortSignal)=>Promise<void>)|null>(null);
 const title=prepared?.customerReference??session?.customerReference;
 const [data,setData]=useState<ScanSelectionData|null>(null);
 const [busy,setBusy]=useState(false),[photoBusy,setPhotoBusy]=useState(false),[error,setError]=useState(''),[revoked,setRevoked]=useState(false);
 const [urls,setUrls]=useState(new Map<string,string>()),[hidden,setHidden]=useState<string[]>([]),[newest,setNewest]=useState('');
 const [emptyRescan,setEmptyRescan]=useState<{cardId:string;productIds:string[]}|null>(null);
 const [manualQuery,setManualQuery]=useState<string|null>(null);
 const [scanMode,setScanMode]=useState(Boolean(initialCardToken));
 const [preview,setPreview]=useState<{card:ScanSelectionCard;product:ScanSelectionCard['products'][number]}|null>(null);

 const [pendingChoice,setPendingChoice]=useState<{id:string;selected:boolean}|null>(null);
 const search=useCallback((filters:Parameters<typeof searchManualCards>[1],signal?:AbortSignal)=>searchManualCards(apiFetch,filters,signal),[apiFetch]);
 const thumbnails=useCallback((ids:string[],signal?:AbortSignal)=>resolveImages?resolveImages(ids,'thumbnail',signal):resolveImageUrls(apiFetch,ids,'thumbnail',signal),[apiFetch,resolveImages]);
 const images=useCallback((ids:string[],variant:'thumbnail'|'original',signal?:AbortSignal)=>resolveImages?resolveImages(ids,variant,signal):resolveImageUrls(apiFetch,ids,variant,signal),[apiFetch,resolveImages]);
 const readOnly=data?.session.canManage===false||session?.canManage===false;
 const blocked=busy||photoBusy||!!pendingWrite.current||!!saved.current&&!data||readOnly||revoked;
 const canLeave=useCallback(()=>!locked.current&&!photoBusy&&!pendingWrite.current,[photoBusy]);
 useV2LeaveProtection(!!pendingWrite.current,busy||photoBusy);
 useEffect(()=>{onRegisterLeaveGuard?.(canLeave);return()=>onRegisterLeaveGuard?.(null);},[onRegisterLeaveGuard,canLeave]);
 useEffect(()=>{
  const cancel=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&!event.defaultPrevented&&manualQuery===null&&!saved.current&&canLeave())onFinish();
  };
  document.addEventListener('keydown',cancel);
  return()=>document.removeEventListener('keydown',cancel);
 },[manualQuery,canLeave,onFinish]);
 const revoke=()=>{pendingWrite.current=null;setRevoked(true);setData(null);setUrls(new Map());setHidden([]);setManualQuery(null);setEmptyRescan(null);setPreview(null);};
 const reload=useCallback(async(signal:AbortSignal)=>{
  if(!saved.current)return;
  const latest=await loadScanSelection(apiFetch,saved.current.id,signal);
  if(!signal.aborted)setData(latest);
 },[apiFetch]);
 useEffect(()=>{
  const controller=new AbortController();scope.current=controller;
  void reload(controller.signal).catch(cause=>{if(!controller.signal.aborted){
   if(selectionAccessRevoked(cause))revoke();
   else setError('选样读取失败，请重试');
  }});
  return()=>controller.abort();
 },[reload]);
 useEffect(()=>{
  const controller=new AbortController();
  const ids=[...new Set(data?.cards.flatMap(card=>card.products.map(p=>p.patternImageAssetId).filter((id):id is string=>!!id))??[])];
  void (async()=>{
   const signed=new Map<string,string>();
   for(let offset=0;offset<ids.length;offset+=100){
    const batch=await thumbnails(ids.slice(offset,offset+100),controller.signal);
    batch.forEach((value,id)=>signed.set(id,value));
   }
   if(!controller.signal.aborted)setUrls(signed);
  })().catch(()=>{});
  return()=>controller.abort();
 },[data,thumbnails]);

 async function mutate(action:(signal:AbortSignal)=>Promise<void>,retryWrite=false){
  const signal=scope.current.signal;
  if(locked.current||signal.aborted||revoked||readOnly)return false;
  locked.current=true;setBusy(true);setError('');
  if(retryWrite)pendingWrite.current=action;
  let written=false;
  try{
   await action(signal);written=true;pendingWrite.current=null;
   await reload(signal);
   if(!signal.aborted)setPendingChoice(null);
   return !signal.aborted;
  }catch(cause){
   if(signal.aborted)return false;
   const status=(cause as {status?:number}).status;
   if(status===401||status===403||written&&status===404)revoke();
   else if(status===404&&saved.current){
    pendingWrite.current=null;setPendingChoice(null);
    setData(null);
    try{await reload(signal);if(!signal.aborted)setError('色卡不可用，请核对后重试');}
    catch(error){if(!signal.aborted){if(selectionAccessRevoked(error))revoke();else setError('选样读取失败，请重试');}}
   }else if(written){setData(null);setError('操作已保存，读取清单失败，请重新读取');}
   else{
    if(!saved.current&&status!==undefined&&status<500)pendingWrite.current=null;
    setError(status===409?'资料或色卡已变更，请核对后重试':'保存未确认，请核对后重试');
   }
   return false;
  }finally{locked.current=false;if(!signal.aborted)setBusy(false);}
 }
 async function start(initial:InitialSampleSelection,signal:AbortSignal){
  if(!prepared)throw Error('Missing customer');
  saved.current=await prepared.create(initial,signal);
 }
 function scan(value:string){
  if(pendingWrite.current)return;
  const cardToken=readSampleCardScanToken(value);
  if(!cardToken){setError('色卡编码无效，请重新扫码');return;}
  setScanMode(true);
  let message='';
  void mutate(async signal=>{
   if(!saved.current){await start({cardToken},signal);message='已加入整张色卡';return;}
   const result=await operations.scan(saved.current.id,cardToken,signal);
   if(signal.aborted)return;
   setNewest(result.cardId);setHidden(before=>before.filter(id=>id!==result.cardId));
   const count=result.addedProductIds.length+result.alreadySelectedProductIds.length;
   setEmptyRescan(count?null:{cardId:result.cardId,productIds:result.resolvedProductIds});
   if(count)message=result.addedProductIds.length?'已加入 '+result.addedProductIds.length+' 个配色':'本卡已选 '+count+' 个配色';
  },!saved.current).then(ok=>{if(ok&&message)toast.success(message);});
 }
  useEffect(()=>{
  if(!initialCardToken||incoming.current===initialCardToken||blocked)return;
  incoming.current=initialCardToken;scan(initialCardToken);
 },[initialCardToken,blocked]); // The session-local lock guards duplicate QR effects.

 async function addManual(card:SelectionCard,productIds:string[]){
  if(!productIds.length)return false;
  return mutate(async signal=>{
   if(saved.current)await selection.addManual(saved.current.id,card.id,productIds);
   else await start({cardId:card.id,productIds},signal);
   if(signal.aborted)return;
   setNewest(card.id);setHidden(before=>before.filter(id=>id!==card.id));setEmptyRescan(value=>value?.cardId===card.id?null:value);
  });
 }
 function toggle(card:ScanSelectionCard,productId:string){
  const item=data?.items.find(i=>i.productId===productId),id=saved.current?.id;
  if(blocked)return;
  if(!id||!item){void addManual(card,[productId]);return;}
  setPendingChoice({id:productId,selected:false});
  void mutate(async()=>{await selection.remove(id,item.id);},true);
 }
 function removeCard(card:ScanSelectionCard){
  const id=saved.current?.id;
  if(!id||blocked||!selection.removeItems)return;
  const productIds=new Set(card.products.map(product=>product.id));
  const itemIds=data?.items.filter(item=>productIds.has(item.productId)).map(item=>item.id)??[];
  let events:string[]|undefined;
  void mutate(async()=>{events=(await selection.removeItems!(id,itemIds,true)).eventIds;}).then(ok=>{
   if(!ok)return;
   setHidden(before=>[...before,card.id]);setEmptyRescan(null);
   toast.show('已移除该色卡','success',events?{duration:10000,action:{label:'撤销',run:()=>{
    if(scope.current.signal.aborted)return;
    if(locked.current){toast.info('请完成当前操作后再撤销');return;}
    void mutate(async()=>{await selection.undoRemoval?.(id,events!);}).then(restored=>{
     if(restored){setHidden(before=>before.filter(cardId=>cardId!==card.id));toast.success('已撤销移除');}
    });
   }}}:undefined);
  });
 }
 const selected=new Set(data?.items.map(i=>i.productId)??[]);
 if(pendingChoice&&!pendingChoice.selected)selected.delete(pendingChoice.id);
 const selectedCards=data?.cards.filter(card=>card.products.some(p=>selected.has(p.id))).length??0;
 const cards=(data?.cards??[]).filter(card=>!hidden.includes(card.id)&&(card.id===newest||card.products.some(p=>selected.has(p.id))));
 cards.sort((a,b)=>a.id===newest?-1:b.id===newest?1:0);
 if(revoked)return <section className="p-4"><p role="alert">当前选样不可访问，请核对权限。</p><button className={button} onClick={()=>onFinish()}>返回客户选样</button></section>;

 return <section aria-label="选样工作台" className="v2-sample-picker sample-review-frame">
  <header className="sample-review-identity">
   <div className="min-w-0"><h2 className="break-words text-xl font-semibold">{data?.session.customerReference??title}</h2>
    <p className="sample-review-meta">联系人 {data?.session.contactName??prepared?.contactName??session?.contactName??'未指定'}</p>
   </div>
  </header>
  <div className="sample-review-toolbar" role="group" aria-label="选样操作"><h3 className="sample-review-toolbar-title">已选色卡</h3>
   {!readOnly&&<div className="sample-review-actions">
   <div className="v2-sample-touch-scan"><CardPhotoInput compact label="扫码选样" disabled={busy||!!pendingWrite.current||!!saved.current&&!data} onBusyChange={setPhotoBusy} onDecoded={scan}/></div>
   <button type="button" className="sample-review-button sample-review-device-primary" disabled={blocked} onClick={()=>setManualQuery('')}>看图选样</button>
  </div>}</div>
  {error&&<div role="alert" className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"><span>{error}</span>
   {pendingWrite.current&&<button type="button" className={button} disabled={busy} onClick={()=>{const operation=pendingWrite.current;if(operation)void mutate(operation,true);}}>重试保存</button>}
   {!data&&saved.current&&<button type="button" className={button} disabled={busy} onClick={()=>void mutate(async()=>{})}>重新读取</button>}
  </div>}
  {!error&&!data&&saved.current&&<p role="status" className="text-sm text-slate-500">正在读取选样单…</p>}
  {!cards.length&&(!saved.current||data)&&<div className="sample-review-empty"><strong>还没有选中配色</strong><p><span className="sample-review-mouse-guide">点击「看图选样」，挑选本单所需配色。</span><span className="sample-review-touch-guide">扫码默认加入整卡全部配色，可手动取消；也可看图挑选。</span></p></div>}
  <div className="sample-review-cards">{cards.map(card=>{
   const count=card.products.filter(p=>selected.has(p.id)).length;
   const recovery=emptyRescan?.cardId===card.id?emptyRescan:null;
   return <article key={card.id} aria-label={'色卡 '+card.cardNo} className="sample-review-card">
    <header className="sample-review-card-top"><div><h3>{card.cardNo}</h3><div className="sample-review-meta text-sm">{card.fabricName}，<span>已选 {count}/{card.products.length}</span></div></div>
     {!readOnly&&!!count&&<button type="button" aria-label={'移除色卡 '+card.cardNo} disabled={blocked} onClick={()=>removeCard(card)} className="sample-review-button sample-review-danger">移除色卡</button>}
    </header>

    {recovery&&!count&&<div className="mb-2 flex flex-wrap items-center gap-2 text-sm"><span>本卡当前未选配色</span>
     <button type="button" className={button} disabled={blocked} onClick={()=>void addManual(card,recovery.productIds)}>重新加入整卡</button>
     <button type="button" className={button} disabled={blocked} onClick={()=>setManualQuery(card.cardNo)}>重新选配色</button>
    </div>}
    {card.retired&&<p className="mb-2 text-xs text-amber-800">色卡已失效，保留原选样。</p>}
    <div className="sample-review-swatches">{card.products.map(product=>{
     const on=selected.has(product.id);
     const disabled=readOnly||!!card.retired&&!on;
     const changeChoice=disabled||blocked?undefined:()=>toggle(card,product.id);
     return <div key={product.id} className="sample-review-tile">
      <SampleProductTile productNo={product.productNo} fabricName={card.fabricName} patternNo={product.patternNo} assetId={product.patternImageAssetId}
       url={product.patternImageAssetId?urls.get(product.patternImageAssetId):undefined} selected={on}
       onOpen={scanMode?undefined:()=>setPreview({card,product})}
       onTileClick={scanMode?changeChoice:undefined}>
       <label className="sample-review-remove-choice" title="选择配色" onClick={event=>event.stopPropagation()}>
        <input type="checkbox" aria-label={'配色 '+product.patternNo} checked={on}
         disabled={disabled} aria-disabled={disabled||blocked} onChange={()=>changeChoice?.()}/>
       </label>
      </SampleProductTile>
     </div>;
    })}</div>
   </article>;
  })}</div>
  {manualQuery!==null&&!readOnly&&<ManualSelectionPane sessionId={saved.current?.id??null} initialQuery={manualQuery} search={search}
   add={addManual} selectedProductIds={data?.items.map(i=>i.productId)} resolveThumbnails={thumbnails} disabled={busy}
   actionError={error} onAccessLost={revoke} onClose={()=>setManualQuery(null)}/>}
  {preview&&<ProductPatternDialog item={{productNo:preview.product.productNo,patternImageAssetId:preview.product.patternImageAssetId??null,
   fabricName:preview.card.fabricName,composition:preview.card.composition,weightValue:preview.card.weightValue,weightUnit:preview.card.weightUnit,widthCm:preview.card.widthCm}}
   resolveImages={images} thumbnail={preview.product.patternImageAssetId?urls.get(preview.product.patternImageAssetId):undefined} onClose={()=>setPreview(null)}/>}
  <footer className="sample-review-finish">
   <p className="sample-review-meta">已选 {selectedCards} 张色卡，{selected.size} 个配色</p>
   <div className="sample-review-finish-actions">
    <button type="button" className="sample-review-button sample-review-quiet" disabled={!canLeave()} onClick={()=>{
     if(saved.current){toast.success('已保存');onFinish(saved.current);}else onFinish();
    }}>返回列表</button>
    <button type="button" className="sample-review-button sample-review-primary" disabled={blocked||!selected.size} onClick={()=>{toast.success('已保存');onFinish(saved.current);}}>完成选样</button>
   </div>
  </footer>
 </section>;
}
