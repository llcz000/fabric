import {groupSelectedCards,loadCompleteSelection,resolveSelectionThumbnails,type SelectedCardRow,type SelectedItem} from './selectedCardModel';
import {SamplePatternThumbnail} from './SamplePatternThumbnail';
import {SampleProductTile} from './SampleProductTile';
import {ActionIcon} from './ActionIcon';
import {CardPhotoInput} from './CardPhotoInput';
import {ProductPatternDialog} from './ProductPatternPreview';
import type {CatalogImageResolver} from './ProductImageTabs';
import {useToast} from '../ui/Toast';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import './sampleReview.css';
import type {SampleSessionPage} from '../../../server/customer-samples/sessionRead';
import {selectionAccessRevoked,type SelectionApi} from './sampleSelectionClient';
import {ManualSelectionPane,type ManualSelectionPaneProps} from './ManualSelectionPane';
import {createManualSelectionAction} from './manualSelectionModel';
import type {SelectionCard} from './manualSelectionModel';
import {defaultPatternNumberSort} from '../../lib/patternNumberOrder';

import {GalleryPageEnd} from './GalleryPageLoading';

const fabricOrder=new Intl.Collator('zh-CN',{numeric:true});
export function sortSelectionByFabric(groups:readonly SelectedCardRow[]){
 // Each physical card has one fabric. Preserve the existing pattern and color order within a name.
 return [...groups].sort((a,b)=>{
  const left=a.items[0].current.fabricName?.trim()??'';
  const right=b.items[0].current.fabricName?.trim()??'';
  if(!left||!right)return Number(!left)-Number(!right);
  return fabricOrder.compare(left,right)||left.localeCompare(right);
 });
}

const LIMIT=20;
const buttonClass='v2-business-button v2-business-touch';
export interface SampleSelectionPanelProps {
 sessionId:string;
 load:(sessionId:string,limit:number,offset:number)=>Promise<SampleSessionPage>;
 remove:(sessionId:string,itemId:string)=>Promise<void>;
 removeItems?:SelectionApi['removeItems'];
 undoRemoval?:SelectionApi['undoRemoval'];
 resolveImages?:CatalogImageResolver;
 scanCard?:(value:string)=>Promise<{cardId:string;resolvedProductIds:string[];addedProductIds:string[];alreadySelectedProductIds:string[]}>;
 onBusyChange?:(busy:boolean)=>void;
 readOnly?:boolean;
 addManual?:SelectionApi['addManual'];
 searchManual?:ManualSelectionPaneProps['search'];
 cachedThumbnails?:(ids:string[])=>Map<string,string>;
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
function sampleSourceStatus(group:SelectedCardRow,item:SelectedItem){
 const labels=group.retired?[group.cardNo+' · 已失效']:[];
 for(const source of item.sources){
  if(source.cardId!==group.id){
   labels.push('历史来源 '+source.cardNo+(source.retired?' · 已失效':''));
  }
 }
 return labels.join('，');
}

export function SampleSelectionPanel({sessionId,load,removeItems,undoRemoval,readOnly=false,addManual,searchManual,cachedThumbnails,resolveThumbnails,resolveImages,scanCard,onBusyChange,onRescan,onExport,initialPage}:SampleSelectionPanelProps){
 const toast=useToast();
 const [page,setPage]=useState<SampleSessionPage|null>(
  initialPage?.session.id===sessionId?initialPage:null);
 const [busy,setBusy]=useState(false);
 const [cardOffset,setCardOffset]=useState(0);
 const [view,setView]=useState<'grid'|'list'>('grid');
 const [byFabric,setByFabric]=useState(false);

 const [gridLimit,setGridLimit]=useState(LIMIT);
 const [message,setMessage]=useState('');
 const [manualQuery,setManualQuery]=useState<string|null>(null);
 const [preview,setPreview]=useState<SelectedItem|null>(null);
 const [photoBusy,setPhotoBusy]=useState(false);
 useEffect(()=>{onBusyChange?.(busy||photoBusy);return()=>onBusyChange?.(false);},[busy,photoBusy,onBusyChange]);

 const [selectedItems,setSelectedItems]=useState<string[]>([]);
 const removing=selectedItems.length>0;
 const [undoQueue,setUndoQueue]=useState<string[][]>([]);
 const mounted=useRef(false);
 const groups=useMemo(()=>groupSelectedCards(page?.items??[],defaultPatternNumberSort),[page]);
 const gridGroups=useMemo(()=>byFabric?sortSelectionByFabric(groups):groups,[groups,byFabric]);
 const visibleGroups=view==='grid'?gridGroups.slice(0,gridLimit):groups.slice(cardOffset,cardOffset+LIMIT);
 const showMore=useCallback(()=>setGridLimit(gridLimit+LIMIT),[gridLimit]);
 const thumbnailIds=[...new Set(visibleGroups.flatMap(group=>group.items.map(item=>item.current.patternImageAssetId)).filter((id):id is string=>!!id))];
 const thumbnailKey=JSON.stringify(page?.session.id===sessionId?thumbnailIds:[]);
 const [thumbnailData,setThumbnailData]=useState<{sessionId:string;resolver:typeof resolveThumbnails;urls:Map<string,string>;failed:Set<string>}|null>(null);
 const thumbnails=thumbnailData?.sessionId===sessionId&&thumbnailData.resolver===resolveThumbnails?thumbnailData:null;
 // Progress renders must not restart the in-flight serial batches.
 const lastThumbnails=useRef(thumbnailData);
 useEffect(()=>{
  if(!resolveThumbnails)return;
  const previous=lastThumbnails.current;
  const same=previous?.sessionId===sessionId&&previous.resolver===resolveThumbnails;
  const ids:string[]=JSON.parse(thumbnailKey);
  const hits=cachedThumbnails?.(ids)??new Map<string,string>();
  const known=new Map(same?previous.urls:[]);
  const errors=new Set(same?previous.failed:[]);
  hits.forEach((url,id)=>{known.set(id,url);errors.delete(id);});
  const missing=ids.filter(id=>!known.has(id)&&!errors.has(id));
  const controller=new AbortController();
  const save=(urls:Map<string,string>,failed:Set<string>)=>{
   if(controller.signal.aborted)return;
   urls.forEach((url,id)=>known.set(id,url));
   failed.forEach(id=>{if(!known.has(id))errors.add(id);});
   lastThumbnails.current={sessionId,resolver:resolveThumbnails,urls:new Map(known),failed:new Set(errors)};
   setThumbnailData(lastThumbnails.current);
  };
  if(hits.size)save(new Map(),new Set());
  if(missing.length)void resolveSelectionThumbnails(missing,resolveThumbnails,controller.signal,save)
   .then(({urls,failed})=>save(urls,failed)).catch(()=>save(new Map(),new Set(missing)));
  return()=>controller.abort();
 },[sessionId,thumbnailKey,resolveThumbnails,cachedThumbnails]);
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
   await manualAction(card,productIds);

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
  setView('grid');setByFabric(false);setGridLimit(LIMIT);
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
  setBusy(true);setMessage('');
  try{
   const result=await scanCard(value);
   if(current!==ticket.current)return;
   await refresh(cardOffset);
   if(result.addedProductIds.length)toast.success('已加入 '+result.addedProductIds.length+' 款配色');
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
  return <div className={small?'sample-review-detail-thumb w-14':'w-full'}><SamplePatternThumbnail assetId={assetId} url={assetId?thumbnails?.urls.get(assetId):undefined}
   label={item.current.patternNo+'-'+item.current.colorwayNo} pending={!!(resolveThumbnails&&assetId&&!thumbnails?.urls.has(assetId)&&!thumbnails?.failed.has(assetId))}
   failed={!!assetId&&thumbnails?.failed.has(assetId)} onOpen={resolveImages?()=>setPreview(item):undefined}
   reload={resolveThumbnails&&assetId?async signal=>(await resolveThumbnails([assetId],signal)).get(assetId):undefined}/></div>;
 };
 const checkbox=(group:SelectedCardRow,item:SelectedItem)=>!closed&&removeItems&&<label className="sample-review-remove-choice" title="勾选移除"><input type="checkbox" data-selection-item={item.id}
  aria-label={'勾选配色 '+item.current.patternNo+'-'+item.current.colorwayNo+'，色卡 '+group.cardNo}
  disabled={busy||photoBusy} checked={selectedItems.includes(item.id)} onChange={event=>select(item.id,event.target.checked)}/></label>;
 const tile=(group:SelectedCardRow,item:SelectedItem)=><div className="sample-review-tile">
  <SampleProductTile productNo={item.current.productNo} fabricName={item.current.fabricName} patternNo={item.current.patternNo+'-'+item.current.colorwayNo}
   assetId={item.current.patternImageAssetId??null} url={item.current.patternImageAssetId?thumbnails?.urls.get(item.current.patternImageAssetId):undefined}
   pending={!!(resolveThumbnails&&item.current.patternImageAssetId&&!thumbnails?.urls.has(item.current.patternImageAssetId)&&!thumbnails?.failed.has(item.current.patternImageAssetId))}
   failed={!!item.current.patternImageAssetId&&!!thumbnails?.failed.has(item.current.patternImageAssetId)}
   reload={resolveThumbnails&&item.current.patternImageAssetId?async signal=>(await resolveThumbnails([item.current.patternImageAssetId!],signal)).get(item.current.patternImageAssetId!):undefined}
   status={sampleSourceStatus(group,item)}
   showSelectionMark onPreview={resolveImages?()=>setPreview(item):undefined}
   onImageClick={!closed&&removeItems&&!busy&&!photoBusy?()=>select(item.id,!selectedItems.includes(item.id)):undefined}
   onOpen={resolveImages&&(closed||!removeItems)?()=>setPreview(item):undefined} selected={selectedItems.includes(item.id)}>
   {checkbox(group,item)}
  </SampleProductTile>
 </div>;
 return <section aria-label="客户选样明细">
  <header className="sample-review-toolbar sample-review-detail-toolbar">
   <div className="flex items-center gap-2">
    <div className="sample-review-views" role="group" aria-label="选样明细视图">
    <button type="button" className="sample-review-button" aria-pressed={view==='grid'} onClick={()=>setView('grid')}>看图</button>
    <button type="button" className="sample-review-button" aria-pressed={view==='list'} onClick={()=>setView('list')}>列表</button>
    </div>
    {view==='grid'&&page.total>0&&<select aria-label="平铺排序" className="sample-review-button" value={byFabric?'fabric':'pattern'}
     onChange={event=>setByFabric(event.target.value==='fabric')}>
     <option value="pattern">默认排序</option>
     <option value="fabric">按品名排序</option>
    </select>}
   </div>
   <div className="sample-review-summary" data-removing={!closed&&removing}>
    <p className="sample-review-meta" aria-live="polite">已选 {page.selectedCardCount} 张色卡，{page.total} 个配色</p>
    {!closed&&removeItems&&removing&&<div className="flex items-center">
     <button type="button" className="sample-review-button" disabled={busy} onClick={()=>{setSelectedItems([]);}}>取消</button>
     <button type="button" disabled={busy||photoBusy||!selectedItems.length} className="sample-review-button sample-review-danger" onClick={()=>void removeSelected()}>移除（{selectedItems.length}）</button></div>}
   </div>
   <div className="sample-review-actions">
    {!closed&&scanCard&&<div className="v2-sample-touch-scan"><CardPhotoInput compact label="扫码选样" disabled={busy} onBusyChange={setPhotoBusy} onDecoded={value=>void scan(value)}/></div>}
    {!closed&&!scanCard&&onRescan&&<button type="button" disabled={busy} onClick={()=>void rescan()} className={buttonClass+' v2-sample-touch-scan'}><ActionIcon name="scan"/>扫码选样</button>}
    {!closed&&manualAction&&searchManual&&<button type="button" disabled={busy||photoBusy} onClick={()=>{setManualQuery('');setMessage('');}}
     className="sample-review-button sample-review-device-primary">看图选样</button>}
    {onExport&&<button type="button" aria-label="导出 Excel" disabled={busy||photoBusy||!page.total} onClick={()=>void exportExcel()} className="sample-review-button">导出 Excel</button>}
   </div>
  </header>

  {message&&<p role="alert" className="mb-3 text-sm text-red-700">{message}</p>}
  {manualQuery!==null&&!closed&&searchManual&&manualAction&&<ManualSelectionPane sessionId={sessionId} initialQuery={manualQuery} search={searchManual} selectedProductIds={page.items.map(i=>i.productId)}
   add={addOne} resolveImages={resolveImages} resolveThumbnails={resolveThumbnails} disabled={busy} actionError={message}
   onAccessLost={accessLost} onClose={()=>setManualQuery(null)}/>}
  {preview&&resolveImages&&<ProductPatternDialog item={{...preview.current,patternImageAssetId:preview.current.patternImageAssetId??null}}
   resolveImages={resolveImages} thumbnail={preview.current.patternImageAssetId?thumbnails?.urls.get(preview.current.patternImageAssetId):undefined}
   onClose={()=>setPreview(null)}/>}
  {page.items.length===0?<p className="sample-review-empty">暂无已选配色</p>:view==='grid'?<>
   <ul aria-label="已选配色平铺" className="sample-review-detail-grid">
    {visibleGroups.flatMap(group=>group.items.map(item=><li key={item.id} className="pattern-image-tile" aria-label={item.current.productNo+'，色卡 '+group.cardNo}>{tile(group,item)}</li>))}
   </ul>
   <GalleryPageEnd hasMore={gridLimit<groups.length} loading={false} failed={false} paused={busy} loadNext={showMore} errorText=""/>
  </>:
  <div className="sample-review-table-scroll" tabIndex={0} role="region" aria-label="选样明细列表">
   <table className="sample-review-table">
    <thead><tr>
     <th scope="col">色卡号</th><th scope="col">花型缩略图</th><th scope="col">货号</th>
     <th scope="col">品名</th><th scope="col">成分</th><th scope="col">克重</th><th scope="col">门幅</th>
    </tr></thead>
    <tbody>{visibleGroups.flatMap(group=>group.items.map((item,index)=>{
     const current=item.current;
     return <tr key={item.id} data-selected-card={index===0?group.id:undefined} className={'border-b border-slate-100 '+(selectedItems.includes(item.id)?'bg-rose-50':'')}>
      <td className="font-medium">{group.cardNo}{checkbox(group,item)}{group.retired&&<span className="block text-xs text-amber-800">已失效</span>}</td>
      <td className="py-1 pr-3">{thumbnail(item,true)}</td><td className="pr-3">{current.productNo}</td><td className="pr-3">{current.fabricName}</td>
      <td className="pr-3">{value(current.composition)}</td>
      <td className="whitespace-nowrap pr-3">{current.weightValue===null?'—':current.weightValue+' '+(current.weightUnit??'')}</td>
      <td className="whitespace-nowrap pr-3">{current.widthCm===null?'—':current.widthCm+' cm'}</td>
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
