import {groupSelectedCards,loadCompleteSelection,resolveSelectionThumbnails,type SelectedCardRow,type SelectedItem} from './selectedCardModel';
import {SamplePatternThumbnail} from './SamplePatternThumbnail';
import {ActionIcon} from './ActionIcon';
import {CardPhotoInput} from './CardPhotoInput';
import {ProductPatternDialog} from './ProductPatternPreview';
import type {CatalogImageResolver} from './ProductImageTabs';
import {useToast} from '../ui/Toast';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {LayoutGrid,List} from 'lucide-react';
import type {SampleSessionPage} from '../../../server/customer-samples/sessionRead';
import {selectionAccessRevoked,type SelectionApi} from './sampleSelectionClient';
import {ManualSelectionPane,type ManualSelectionPaneProps} from './ManualSelectionPane';
import {createManualSelectionAction} from './manualSelectionModel';
import type {SelectionCard} from './manualSelectionModel';
import {defaultPatternNumberSort} from '../../lib/patternNumberOrder';

import {GalleryPageEnd} from './GalleryPageLoading';

const LIMIT=20;
const buttonClass='v2-business-button v2-business-touch';
export interface SampleSelectionPanelProps {
 sessionId:string;
 load:(sessionId:string,limit:number,offset:number)=>Promise<SampleSessionPage>;
 remove:(sessionId:string,itemId:string)=>Promise<void>;
 removeItems?:SelectionApi['removeItems'];
 undoRemoval?:SelectionApi['undoRemoval'];
 resolveImages?:CatalogImageResolver;
 scanCard?:(value:string)=>Promise<{cardId:string;cardNo?:string;resolvedProductIds:string[];addedProductIds:string[];alreadySelectedProductIds:string[]}>;
 onBusyChange?:(busy:boolean)=>void;
 readOnly?:boolean;
 addManual?:SelectionApi['addManual'];
 searchManual?:ManualSelectionPaneProps['search'];
 resolveThumbnails?:ManualSelectionPaneProps['resolveThumbnails'];
 onRescan?:()=>Promise<void>|void;
 onExport?:(session:SampleSessionPage['session'],onUpdated:()=>Promise<void>)=>Promise<boolean|void>;
 /** For SSR preview of a previously authorized response; never persist across sessions. */
 initialPage?:SampleSessionPage;
}
const errorText=(error:unknown):string=>{
 const status=(error as {status?:unknown})?.status;
 return status===401?'登录已失效，请重新登录':status===403||status===404?'无权查看或选样单不存在':'暂时无法读取选样资料';
};
const value=(text:string|null)=>text===null||text===''?'—':text;
export function SampleSelectionPanel({sessionId,load,removeItems,undoRemoval,readOnly=false,addManual,searchManual,resolveThumbnails,resolveImages,scanCard,onBusyChange,onRescan,onExport,initialPage}:SampleSelectionPanelProps){
 const toast=useToast();
 const [page,setPage]=useState<SampleSessionPage|null>(
  initialPage?.session.id===sessionId?initialPage:null);
 const [busy,setBusy]=useState(false);
 const [cardOffset,setCardOffset]=useState(0);
 const [view,setView]=useState<'grid'|'list'>('grid');

 const [gridLimit,setGridLimit]=useState(LIMIT);
 const [message,setMessage]=useState('');
 const [manualQuery,setManualQuery]=useState<string|null>(null);
 const [preview,setPreview]=useState<SelectedItem|null>(null);
 const [photoBusy,setPhotoBusy]=useState(false);
 const [emptyRescan,setEmptyRescan]=useState<{cardId:string;cardNo:string;productIds:string[]}|null>(null);
 useEffect(()=>{onBusyChange?.(busy||photoBusy);return()=>onBusyChange?.(false);},[busy,photoBusy,onBusyChange]);
 const [selectedItems,setSelectedItems]=useState<string[]>([]);
 const [undoQueue,setUndoQueue]=useState<string[][]>([]);
 const mounted=useRef(false);
 const groups=useMemo(()=>groupSelectedCards(page?.items??[],defaultPatternNumberSort),[page]);
 const visibleGroups=view==='grid'?groups.slice(0,gridLimit):groups.slice(cardOffset,cardOffset+LIMIT);
 const showMore=useCallback(()=>setGridLimit(gridLimit+LIMIT),[gridLimit]);
 const thumbnailIds=[...new Set(visibleGroups.flatMap(group=>group.items.map(item=>item.current.patternImageAssetId)).filter((id):id is string=>!!id))];
 const thumbnailKey=JSON.stringify(page?.session.id===sessionId?thumbnailIds:[]);
 const [thumbnailData,setThumbnailData]=useState<{sessionId:string;resolver:typeof resolveThumbnails;urls:Map<string,string>;failed:Set<string>}|null>(null);
 const thumbnails=thumbnailData?.sessionId===sessionId&&thumbnailData.resolver===resolveThumbnails?thumbnailData:null;
 useEffect(()=>{
  const ids:string[]=JSON.parse(thumbnailKey);
  const missing=ids.filter(id=>!thumbnails?.urls.has(id)&&!thumbnails?.failed.has(id));
  if(!missing.length||!resolveThumbnails)return;
  const controller=new AbortController();
  const save=(urls:Map<string,string>,failed:Set<string>)=>{
   if(controller.signal.aborted)return;
   setThumbnailData({sessionId,resolver:resolveThumbnails,
    urls:new Map([...(thumbnails?.urls??[]),...urls]),failed:new Set([...(thumbnails?.failed??[]),...failed])});
  };
  void resolveSelectionThumbnails(missing,resolveThumbnails,controller.signal)
   .then(({urls,failed})=>save(urls,failed)).catch(()=>save(new Map(),new Set(missing)));
  return()=>controller.abort();
 },[sessionId,thumbnailKey,resolveThumbnails,thumbnails]);
 const ticket=useRef(0);
 const manualPending=useRef(false),removePending=useRef(false),exportPending=useRef(false);

 const manualAction=useMemo(()=>addManual?createManualSelectionAction({sessionId,addManual,
  
  reload:async()=>{
   const seq=ticket.current;
   const latest=await loadCompleteSelection(load,sessionId);
   if(seq!==ticket.current)throw Error('Selection changed');
   if(latest.session.id!==sessionId)throw Error('Unexpected selection identity');
   setPage(latest);setCardOffset(0);
  }}):null,[sessionId,addManual,load]);
 function accessLost(error:unknown){setPage(null);setThumbnailData(null);setSelectedItems([]);setManualQuery(null);setPreview(null);setMessage(errorText(error));}
 async function addOne(card:SelectionCard,productIds?:string[]){
  if(!manualAction||busy||manualPending.current||!page||readOnly)return false;
  manualPending.current=true;
  setBusy(true);setMessage('');
  try{
   const result=await manualAction(card,productIds);
   setEmptyRescan(value=>value?.cardId===card.id?null:value);
   toast.success('已加入 '+result.items.length+' 款配色');
   return true;
  }catch(error){
   if(selectionAccessRevoked(error))accessLost(error);
   else setMessage((error as {status?:number})?.status===409?'产品供样状态或选样单已变更，请刷新核对':
    error instanceof Error&&error.message.includes('刷新失败')?error.message:'补选失败，请重试或刷新核对');
   return false;
  }finally{manualPending.current=false;setBusy(false);}
 }
 async function refresh(offset:number){
  const seq=++ticket.current;setBusy(true);setMessage('');
  try{
   const result=await loadCompleteSelection(load,sessionId);
   if(seq!==ticket.current)return;
   if(result.session.id!==sessionId)throw Error('Unexpected selection identity');
   setPage(result);setCardOffset(offset);
  }catch(error){
   if(seq!==ticket.current)return;
   if(selectionAccessRevoked(error))accessLost(error);else{setPage(null);setMessage(errorText(error));}
  }finally{if(seq===ticket.current)setBusy(false);}
 }
 useEffect(()=>{
  mounted.current=true;
  ticket.current++;
  setSelectedItems([]);
  setUndoQueue([]);
  setView('grid');setGridLimit(LIMIT);
  if(!initialPage||initialPage.session.id!==sessionId)setPage(null);
  void refresh(0);
  return ()=>{mounted.current=false;ticket.current++;};
 // The session ID is the security boundary; callers keep injected adapters stable.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[sessionId]);
 useEffect(()=>{
  if(busy||photoBusy||removePending.current||manualPending.current||!undoRemoval||readOnly||!undoQueue.length)return;
  const [events,...remaining]=undoQueue;
  const current=ticket.current;
  removePending.current=true;setBusy(true);setUndoQueue(remaining);
  void undoRemoval(sessionId,events).then(async()=>{
   if(current!==ticket.current)return;
   await refresh(0);
   if(mounted.current)toast.success('已撤销移除');
  }).catch(error=>{
   if(current!==ticket.current)return;
   if(selectionAccessRevoked(error))accessLost(error);else toast.error('撤销未完成，请刷新核对选样');
  }).finally(()=>{
   removePending.current=false;
   if(current===ticket.current)setBusy(false);
  });
 },[busy,photoBusy,readOnly,sessionId,toast,undoQueue,undoRemoval]);
 async function exportExcel(){
  if(!onExport||busy||exportPending.current||!page||!page.total )return;
  const seq=ticket.current;exportPending.current=true;setBusy(true);setMessage('');
  try{const exported=await onExport(page.session,()=>refresh(cardOffset));if(exported!==false&&seq===ticket.current)toast.success('Excel 已导出');}
  catch(error){if(seq!==ticket.current)return;if(selectionAccessRevoked(error))accessLost(error);else setMessage((error as {status?:number}).status===409?'暂无可导出的色卡，或部分色卡已失效，请核对后重试':'导出失败，请重试');}
  finally{exportPending.current=false;if(seq===ticket.current)setBusy(false);}
 }
 async function rescan(){
  if(!onRescan||!page||readOnly||busy)return;
  setBusy(true);setMessage('');
  try{await onRescan();await refresh(page.offset);}
  catch(error){
   if(selectionAccessRevoked(error))accessLost(error);
   setMessage(errorText(error));setBusy(false);
  }
 }
 // A session switch must never paint the previous customer's cached records.
 if(page&&page.session.id!==sessionId)return <section aria-label="客户选样明细">正在读取选样资料…</section>;
 if(!page)return <section aria-label="客户选样明细" className="rounded-xl border p-5">
  <h2 className="font-semibold">客户选样明细</h2>
  <p role={message?'alert':'status'}>{message||'正在读取选样资料…'}</p>
  {message&&<button type="button" disabled={busy} onClick={()=>void refresh(0)} className="mt-3 v2-business-button"><ActionIcon name="refresh"/>重试读取</button>}
 </section>;
 const closed=readOnly;
 const pageIds=visibleGroups.flatMap(group=>group.items.map(item=>item.id));
 const allChecked=pageIds.length>0&&pageIds.every(id=>selectedItems.includes(id));
 const select=(id:string,on:boolean)=>setSelectedItems(before=>on?[...new Set([...before,id])]:before.filter(value=>value!==id));
 const removeSelected=async()=>{
  if(closed||busy||photoBusy||removePending.current||!removeItems||!selectedItems.length)return;
  removePending.current=true;setBusy(true);setMessage('');
  const current=ticket.current;
  try{
   const result=await removeItems(sessionId,selectedItems,!!undoRemoval);
   if(current!==ticket.current)return;
   setSelectedItems([]);
   await refresh(0);
   if(!mounted.current)return;
   const events=result.eventIds;
   toast.show('已移除 '+result.removedCount+' 款配色','success',undoRemoval&&events?{duration:10000,action:{label:'撤销',run:()=>{
    if(mounted.current)setUndoQueue(queue=>[...queue,events]);
   }}}:undefined);
  }catch(error){if(current===ticket.current){if(selectionAccessRevoked(error))accessLost(error);else setMessage('移除未确认，请刷新核对后重试');setBusy(false);}}
  finally{removePending.current=false;}
 };
 async function scan(value:string){
  if(!scanCard||readOnly||busy||manualPending.current||removePending.current)return;
  const current=ticket.current;
  setBusy(true);setMessage('');setEmptyRescan(null);
  try{
   const result=await scanCard(value);
   if(current!==ticket.current)return;
   await refresh(cardOffset);
   if(result.cardNo)setEmptyRescan({cardId:result.cardId,cardNo:result.cardNo,productIds:result.resolvedProductIds});
   else if(result.addedProductIds.length)toast.success('已加入 '+result.addedProductIds.length+' 款配色');
   else toast.info('本卡已选 '+result.alreadySelectedProductIds.length+' 款配色');
  }catch(error){
   if(current!==ticket.current)return;
   if(selectionAccessRevoked(error))await refresh(cardOffset);
   setMessage('色卡不可用或扫码未确认，请核对后重试');
  }finally{if(current===ticket.current)setBusy(false);}
 }
 const max=Math.max(0,Math.ceil(groups.length/LIMIT)-1)*LIMIT;
 const thumbnail=(item:SelectedItem,small=false)=>{
  const {patternImageAssetId:assetId}=item.current;
  return <div className={small?'v2-selected-thumb w-12':'w-full'}><SamplePatternThumbnail assetId={assetId} url={assetId?thumbnails?.urls.get(assetId):undefined}
   label={item.current.patternNo+'-'+item.current.colorwayNo} pending={!!(resolveThumbnails&&assetId&&!thumbnails?.urls.has(assetId)&&!thumbnails?.failed.has(assetId))}
   failed={!!assetId&&thumbnails?.failed.has(assetId)} onOpen={resolveImages?()=>setPreview(item):undefined}
   reload={resolveThumbnails&&assetId?async signal=>(await resolveThumbnails([assetId],signal)).get(assetId):undefined}/></div>;
 };
 const checkbox=(group:SelectedCardRow,item:SelectedItem)=>!closed&&removeItems&&<input type="checkbox" data-selection-item={item.id}
  aria-label={'勾选配色 '+item.current.patternNo+'-'+item.current.colorwayNo+'，色卡 '+group.cardNo}
  disabled={busy} checked={selectedItems.includes(item.id)} onChange={event=>select(item.id,event.target.checked)}/>;
 const tile=(group:SelectedCardRow,item:SelectedItem)=><div className={'v2-sample-tile '+(selectedItems.includes(item.id)?'is-selected':'')}>
  {checkbox(group,item)}
  {thumbnail(item)}
  <span className="v2-manual-product-no">{item.current.productNo}</span>
  <span>{item.current.fabricName}</span>
  <span className="text-xs text-slate-600"><span className="sr-only">色卡编号 </span>{group.cardNo}{group.retired?' · 已失效':''}</span>
  {item.sources.filter(source=>source.cardId!==group.id).map(source=><span key={source.cardId} className="text-[10px] text-slate-500">历史来源 {source.cardNo}{source.retired?' · 已失效':''}</span>)}
 </div>;
 return <section aria-label="客户选样明细" className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800 sm:p-5">
  <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
   <p className="text-sm text-slate-600">已选 {page.total} 款 · {page.selectedCardCount} 张色卡</p>
   <div className="flex flex-wrap items-start gap-2">
    {!closed&&scanCard&&<div className="v2-sample-touch-scan"><CardPhotoInput compact label="扫码选样" disabled={busy} onBusyChange={setPhotoBusy} onDecoded={value=>void scan(value)}/></div>}
    {!closed&&!scanCard&&onRescan&&<button type="button" disabled={busy} onClick={()=>void rescan()} className={buttonClass+' v2-sample-touch-scan'}><ActionIcon name="scan"/>扫码选样</button>}
    {!closed&&manualAction&&searchManual&&<button type="button" disabled={busy||photoBusy} onClick={()=>{setManualQuery('');setMessage('');}}
     className={buttonClass}>看图选样</button>}
    {onExport&&<button type="button" aria-label="导出 Excel" disabled={busy||photoBusy||!page.total} onClick={()=>void exportExcel()} className={buttonClass}><ActionIcon name="excel"/>导出 Excel</button>}
   </div>
  </header>
  <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
   <div className="pattern-view-switch" role="group" aria-label="选样明细视图">
    <button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16} aria-hidden="true"/>列表</button>
    <button type="button" aria-pressed={view==='grid'} onClick={()=>setView('grid')}><LayoutGrid size={16} aria-hidden="true"/>看图</button>
   </div>
   {!closed&&removeItems&&<div className="flex flex-wrap items-center gap-3 text-sm"><label className="flex items-center gap-2"><input type="checkbox" aria-label={view==='grid'?'全选已加载配色':'全选当前页配色'} disabled={busy||!pageIds.length} checked={allChecked} ref={element=>{if(element)element.indeterminate=!allChecked&&pageIds.some(id=>selectedItems.includes(id));}} onChange={event=>setSelectedItems(before=>event.target.checked?[...new Set([...before,...pageIds])]:before.filter(id=>!pageIds.includes(id)))}/>{view==='grid'?'全选已加载配色':'全选当前页配色'}</label><button type="button" disabled={busy||!selectedItems.length} className="v2-business-button-danger" onClick={()=>void removeSelected()}><ActionIcon name="delete"/>移除所选{selectedItems.length?'（'+selectedItems.length+'）':''}</button></div>}
  </div>

  {message&&<p role="alert" className="mb-3 text-sm text-red-700">{message}</p>}
  {emptyRescan&&!closed&&<div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span>{emptyRescan.cardNo} 当前未选配色</span>
   <button type="button" className={buttonClass} disabled={busy} onClick={()=>{if(!addManual||busy)return;setBusy(true);setMessage('');void addManual(sessionId,emptyRescan.cardId,emptyRescan.productIds)
    .then(async()=>{setEmptyRescan(null);await refresh(cardOffset);toast.success('已加入整张色卡');})
    .catch(error=>{if(selectionAccessRevoked(error))accessLost(error);else setMessage('整卡加入未确认，请重试');})
    .finally(()=>setBusy(false));}}>重新加入整卡</button>
   <button type="button" className={buttonClass} disabled={busy} onClick={()=>setManualQuery(emptyRescan.cardNo)}>重新选配色</button>
  </div>}
  {manualQuery!==null&&!closed&&searchManual&&manualAction&&<ManualSelectionPane sessionId={sessionId} initialQuery={manualQuery} closeAfterAdd search={searchManual} selectedProductIds={page.items.map(i=>i.productId)}
   add={addOne} resolveThumbnails={resolveThumbnails} disabled={busy} actionError={message} customerReference={page.session.customerReference}
   onAccessLost={accessLost} onClose={()=>setManualQuery(null)}/>}
  {preview&&resolveImages&&<ProductPatternDialog item={{...preview.current,patternImageAssetId:preview.current.patternImageAssetId??null}}
   resolveImages={resolveImages} thumbnail={preview.current.patternImageAssetId?thumbnails?.urls.get(preview.current.patternImageAssetId):undefined}
   onClose={()=>setPreview(null)}/>}
  {page.items.length===0?<p className="rounded bg-slate-50 p-6 text-center text-sm text-slate-500">暂无已选产品</p>:view==='grid'?<>
   <ul aria-label="已选配色平铺" className="pattern-image-grid v2-manual-colorway-grid">
    {visibleGroups.flatMap(group=>group.items.map(item=><li key={item.id} className="pattern-image-tile">{tile(group,item)}</li>))}
   </ul>
   <GalleryPageEnd hasMore={gridLimit<groups.length} loading={false} failed={false} paused={busy} loadNext={showMore} errorText=""/>
  </>:
  <div className="overflow-x-auto" aria-label="选样明细列表">
   <table className="w-full min-w-[690px] text-left text-sm">
    <thead className="bg-slate-50 text-slate-600"><tr>
     <th scope="col" className="px-3 py-2">色卡号</th><th scope="col">花型</th><th scope="col">货号</th>
     <th scope="col">品名</th><th scope="col">成分</th><th scope="col">克重</th><th scope="col">门幅</th>
     {!closed&&removeItems&&<th scope="col" className="px-2">勾选</th>}
    </tr></thead>
    <tbody>{visibleGroups.flatMap(group=>group.items.map((item,index)=>{
     const current=item.current;
     return <tr key={item.id} data-selected-card={index===0?group.id:undefined} className={'border-b border-slate-100 '+(selectedItems.includes(item.id)?'bg-blue-50':'')}>
      <td className="px-3 py-2 font-medium">{group.cardNo}{group.retired&&<span className="block text-xs text-amber-800">已失效</span>}</td>
      <td className="py-1 pr-3">{thumbnail(item,true)}</td><td className="pr-3">{current.productNo}</td><td className="pr-3">{current.fabricName}</td>
      <td className="pr-3">{value(current.composition)}</td>
      <td className="whitespace-nowrap pr-3">{current.weightValue===null?'—':current.weightValue+' '+(current.weightUnit??'')}</td>
      <td className="whitespace-nowrap pr-3">{current.widthCm===null?'—':current.widthCm+' cm'}</td>
      {!closed&&removeItems&&<td className="px-2">{checkbox(group,item)}</td>}
     </tr>;
    }))}</tbody>
   </table>
  </div>}

  {view==='list'&&groups.length>LIMIT&&<footer className="mt-4 flex items-center justify-between gap-3 text-sm">
   <span>{groups.length===0?'0':cardOffset+1}–{Math.min(groups.length,cardOffset+LIMIT)} / {groups.length} 张色卡</span>
   <div className="flex gap-2">
    <button type="button" disabled={busy||cardOffset===0} onClick={()=>setCardOffset(Math.max(0,cardOffset-LIMIT))} className="v2-business-button v2-business-touch"><ActionIcon name="back"/>上一页</button>
    <button type="button" disabled={busy||cardOffset>=max} onClick={()=>setCardOffset(Math.min(max,cardOffset+LIMIT))} className="v2-business-button v2-business-touch"><ActionIcon name="next"/>下一页</button>
   </div>
  </footer>}
 </section>;
}
