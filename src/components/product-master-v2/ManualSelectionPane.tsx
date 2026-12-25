import './sampleReview.css';
import {Search,X} from 'lucide-react';
import {useToast} from '../ui/Toast';
import {SampleProductTile} from './SampleProductTile';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {groupManualChoices} from './manualSelectionModel';
import type {SelectionCard,SelectionCardPage,ManualFilters} from './manualSelectionModel';
import {selectionAccessRevoked} from './sampleSelectionClient';
import {GalleryPageEnd,useGalleryPages} from './GalleryPageLoading';
import {defaultPatternNumberSort} from '../../lib/patternNumberOrder';

export interface ManualSelectionPaneProps{
 sessionId:string|null;
 initialQuery?:string;
 search:(filters:ManualFilters,signal?:AbortSignal)=>Promise<SelectionCardPage>;
 add:(card:SelectionCard,productIds:string[])=>Promise<boolean>;
 resolveThumbnails?:(ids:string[],signal?:AbortSignal)=>Promise<Map<string,string>>;
 selectedProductIds?:readonly string[];
 disabled:boolean;
 actionError?:string;
 onAccessLost:(error:unknown)=>void;
 onClose:()=>void;
}

export function ManualSelectionPane({sessionId,search,add,resolveThumbnails,disabled,onAccessLost,onClose,initialQuery='',actionError='',selectedProductIds=[]}:ManualSelectionPaneProps){
 const toast=useToast();
 const [query,setQuery]=useState(initialQuery),[filter,setFilter]=useState(initialQuery);
 const [draft,setDraft]=useState<ReadonlyMap<string,SelectionCard>>(()=>new Map());
 const [reviewing,setReviewing]=useState(false);
 const previousTop=useRef(0);
 const [saving,setSaving]=useState(false),[unconfirmed,setUnconfirmed]=useState(0),[confirmedCount,setConfirmedCount]=useState(0);
 const [thumbnails,setThumbnails]=useState(()=>new Map<string,string>());
 const [pendingImages,setPendingImages]=useState(false);
 const submission=useRef<AbortController|null>(null),assets=useRef(new Set<string>());
 const dialog=useRef<HTMLDialogElement>(null),scrollRoot=useRef<HTMLDivElement>(null),firstInput=useRef<HTMLInputElement>(null);
 const cancel=useRef<HTMLButtonElement>(null),accessLost=useRef(onAccessLost);
 accessLost.current=onAccessLost;
 useEffect(()=>{
  const previous=document.activeElement,element=dialog.current;
  element?.showModal();
  if(window.matchMedia('(hover: none) and (pointer: coarse)').matches)cancel.current?.focus();
  else firstInput.current?.focus();
  return()=>{if(element?.open)element.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
 },[]);
 useEffect(()=>()=>submission.current?.abort(),[]);
 useEffect(()=>{
  const timer=setTimeout(()=>{setFilter(query.trim());if(scrollRoot.current)scrollRoot.current.scrollTop=0;},180);
  return()=>clearTimeout(timer);
 },[query]);
 const loadPage=useCallback((offset:number,signal:AbortSignal)=>search({sessionId,query:filter,offset,sort:defaultPatternNumberSort},signal),[search,sessionId,filter]);
 const gallery=useGalleryPages(loadPage,true,error=>{if(selectionAccessRevoked(error))accessLost.current(error);});
 const {page,loading}=gallery;
 useEffect(()=>{
  if(!resolveThumbnails||!page)return;
  const controller=new AbortController();
  const ids=[...new Set(page.items.flatMap(card=>card.products.map(product=>product.patternImageAssetId)).filter((id):id is string=>!!id))]
   .filter(id=>!assets.current.has(id));
  setPendingImages(ids.length>0);
  void (async()=>{
   for(let i=0;i<ids.length;i+=100){
    const batch=ids.slice(i,i+100),urls=await resolveThumbnails(batch,controller.signal);
    if(controller.signal.aborted)return;
    batch.forEach(id=>assets.current.add(id));
    setThumbnails(before=>new Map([...before,...urls]));
   }
  })().catch(error=>{
   if(!controller.signal.aborted&&selectionAccessRevoked(error))accessLost.current(error);
  }).finally(()=>{if(!controller.signal.aborted)setPendingImages(false);});
  return()=>controller.abort();
 },[page,resolveThumbnails]);

 const existing=new Set(selectedProductIds);
 const choices=[...draft].filter(([id])=>!existing.has(id));
 const pendingChoices=choices.flatMap(([id,card])=>{
  const product=card.products.find(p=>p.id===id);
  return product?[{card,product}]:[];
 });
 const latest=pendingChoices[pendingChoices.length-1];
 const visibleChoices=reviewing?pendingChoices:page?.items.flatMap(card=>card.products.map(product=>({card,product})))??[];
 const submitting=disabled||saving;
 function switchReview(){
  if(!reviewing)previousTop.current=scrollRoot.current?.scrollTop??0;
  setReviewing(!reviewing);
 }
 React.useLayoutEffect(()=>{
  if(scrollRoot.current)scrollRoot.current.scrollTop=reviewing?0:previousTop.current;
 },[reviewing]);
 const saveError=actionError||(unconfirmed?'加入未确认，请重试。':'');
 function toggle(card:SelectionCard,id:string,checked:boolean){
  setDraft(before=>{
   const next=new Map(before);
   if(checked)next.set(id,card);else next.delete(id);
   return next;
  });
 }
 async function addSelected(){
  if(submitting||submission.current||!choices.length)return;
  const grouped=groupManualChoices(choices);
  const controller=new AbortController();
  submission.current=controller;setConfirmedCount(0);setUnconfirmed(0);setSaving(true);
  const confirmed:string[]=[];
  try{
   for(const {card,productIds} of grouped.values()){
    if(controller.signal.aborted||!await add(card,productIds))break;
    confirmed.push(...productIds);
   }
  }catch(error){
   if(!controller.signal.aborted&&selectionAccessRevoked(error))accessLost.current(error);
  }finally{
   submission.current=null;
   if(!controller.signal.aborted){
    setDraft(before=>new Map([...before].filter(([id])=>!confirmed.includes(id))));
    setConfirmedCount(confirmed.length);setUnconfirmed(choices.length-confirmed.length);
    setSaving(false);
    if(confirmed.length===choices.length){
     onClose();
     toast.success('已加入 '+confirmed.length+' 款配色');
    }
   }
  }
 }

 return <dialog ref={dialog} aria-label="看图选样" aria-modal="true" className="sample-review-catalog"
  onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!submitting)onClose();}}}
  onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();if(!submitting)onClose();}}>
  <header className="sample-review-dialog-head">
   <h3>看图选样</h3>
   <button ref={cancel} type="button" disabled={submitting} onClick={onClose} className="sample-review-button sample-review-quiet">取消</button>
  </header>
  <div className="sample-catalog-tools">
   <label className="sample-search-field"><Search size={16} aria-hidden="true"/>
    <input ref={firstInput} type="search" autoComplete="off" aria-label="搜索货号、花型号或品名" placeholder="货号、花型号或品名" maxLength={160}
     value={query} disabled={submitting||reviewing} onChange={event=>setQuery(event.target.value)} className="sample-review-search"/>
   </label>
   <button type="button" className="sample-review-button" aria-pressed={reviewing} onClick={switchReview} disabled={submitting||(!reviewing&&!choices.length)}>{reviewing?'返回全部':'只看待加入'}</button>
  </div>
  {!submitting&&saveError&&<p role="alert" className="text-sm text-rose-700">{saveError}</p>}
  {!submitting&&unconfirmed>0&&confirmedCount>0&&<p role="status" className="text-sm">已确认加入 {confirmedCount} 款配色，剩余 {unconfirmed} 款待确认。</p>}
  <div ref={scrollRoot} className="sample-review-catalog-scroll" aria-busy={!reviewing&&loading}>
   {reviewing&&!choices.length&&<p className="sample-review-empty">暂无待加入的配色，可返回全部继续挑选。</p>}
   {!reviewing&&!loading&&page&&!page.items.length&&<p className="sample-review-meta">没有匹配的配色。</p>}
   {visibleChoices.length>0&&<ul className="sample-review-catalog-grid" aria-label="可补选配色">
    {visibleChoices.map(({card,product})=>{
     const already=existing.has(product.id),checked=draft.has(product.id),assetId=product.patternImageAssetId;
     return <li key={card.id+':'+product.id}>
      <SampleProductTile productNo={product.productNo} fabricName={card.fabricName} patternNo={product.patternNo} assetId={assetId}
       url={assetId?thumbnails.get(assetId):undefined} pending={pendingImages&&!!assetId} failed={!!assetId&&!pendingImages&&!thumbnails.has(assetId)}
       reload={resolveThumbnails&&assetId?async signal=>(await resolveThumbnails([assetId],signal)).get(assetId):undefined}
       selected={already||checked} status={already?'本单已选':undefined}
       onTileClick={submitting||already?undefined:()=>toggle(card,product.id,!checked)}>
       <label className="sample-review-remove-choice" onClick={event=>event.stopPropagation()}>
        <input type="checkbox" aria-label={'配色 '+product.productNo} checked={already||checked} disabled={submitting||already}
         onChange={event=>toggle(card,product.id,event.target.checked)}/>
       </label>
      </SampleProductTile>
     </li>;
    })}
   </ul>}
   {!reviewing&&<GalleryPageEnd {...gallery} root={scrollRoot} paused={submitting} errorText="色卡检索失败，请重试，筛选条件已保留。" retryText="重试检索"/>}
  </div>
  {latest&&<div className="sample-picked" aria-live="polite">
   <div><strong>{latest.product.productNo} · {latest.card.fabricName}</strong>
    <p>{['色卡 '+latest.card.cardNo,latest.card.composition,latest.card.weightValue!=null?latest.card.weightValue+' '+(latest.card.weightUnit??''):'',latest.card.widthCm!=null?latest.card.widthCm+' cm':''].filter(Boolean).join(' · ')}</p>
   </div>
   <button type="button" disabled={submitting} aria-label={'移除待加入 '+latest.product.productNo} onClick={()=>toggle(latest.card,latest.product.id,false)}><X size={15}/>移除</button>
  </div>}
  <footer className="sample-review-catalog-foot">
   <span className="sample-review-meta" aria-live="polite">待加入 {choices.length} 个配色</span>
   <button type="button" disabled={submitting||!choices.length} onClick={()=>void addSelected()} className="sample-review-button sample-review-primary">{saving?'正在加入…':'加入选样'}</button>
  </footer>
 </dialog>;
}
