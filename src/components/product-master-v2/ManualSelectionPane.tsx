import {SearchInput} from '../ui/fabric';
import {ChoiceDialog,FilterBar,TileGrid} from '../ui/fabric/Workspace';
import './sampleReview.css';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {ProductPatternDialog,type ProductPatternInfo} from './ProductPatternPreview';
import type {CatalogImageResolver} from './ProductImageTabs';
import {Search} from 'lucide-react';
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
 resolveImages?:CatalogImageResolver;
 resolveThumbnails?:(ids:string[],signal?:AbortSignal)=>Promise<Map<string,string>>;
 selectedProductIds?:readonly string[];
 disabled:boolean;
 actionError?:string;
 onAccessLost:(error:unknown)=>void;
 onClose:()=>void;
}

export function ManualSelectionPane({sessionId,search,add,resolveImages,resolveThumbnails,disabled,onAccessLost,onClose,initialQuery='',actionError='',selectedProductIds=[]}:ManualSelectionPaneProps){
 const toast=useToast();
 const [preview,setPreview]=useState<ProductPatternInfo|null>(null);
 const [query,setQuery]=useState(initialQuery),[filter,setFilter]=useState(initialQuery);
 const [draft,setDraft]=useState<ReadonlyMap<string,SelectionCard>>(()=>new Map());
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
   for(let i=0;i<ids.length;){
    const batch=ids.slice(i,i+(i===0?20:100));
    i+=batch.length;
    const urls=await resolveThumbnails(batch,controller.signal);
    if(controller.signal.aborted)return;
    urls.forEach((_,id)=>assets.current.add(id));
    setThumbnails(before=>new Map([...before,...urls]));
   }
  })().catch(error=>{
   if(!controller.signal.aborted&&selectionAccessRevoked(error))accessLost.current(error);
  }).finally(()=>{if(!controller.signal.aborted)setPendingImages(false);});
  return()=>controller.abort();
 },[page,resolveThumbnails]);

 const existing=new Set(selectedProductIds);
 const choices=[...draft].filter(([id])=>!existing.has(id));
 const visibleChoices=page?.items.flatMap(card=>card.products.map(product=>({card,product})))??[];
 const submitting=disabled||saving;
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

 return <><ChoiceDialog ref={dialog} aria-label="看图选样" aria-modal="true" className="sample-review-catalog"
  onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!submitting)onClose();}}}
  onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();if(!submitting)onClose();}}>
  <header className="sample-review-dialog-head">
   <h3>看图选样</h3>
   <DialogDismissButton ref={cancel} label="关闭看图选样" disabled={submitting} onClick={onClose}/>
  </header>
  <FilterBar className="sample-catalog-tools">
   <label className="sample-search-field"><Search size={16} aria-hidden="true"/>
    <SearchInput embedded inputRef={firstInput} autoComplete="off" aria-label="搜索货号、花型号或品名" placeholder="货号、花型号或品名" maxLength={160}
     value={query} disabled={submitting} onChange={text=>setQuery(text)} className="sample-review-search"/>
   </label>
  </FilterBar>
  {!submitting&&saveError&&<p role="alert" className="text-sm text-rose-700">{saveError}</p>}
  {!submitting&&unconfirmed>0&&confirmedCount>0&&<p role="status" className="text-sm">已确认加入 {confirmedCount} 款配色，剩余 {unconfirmed} 款待确认。</p>}
  <div ref={scrollRoot} className="sample-review-catalog-scroll" aria-busy={loading}>
   {!loading&&page&&!page.items.length&&<p className="sample-review-meta">没有匹配的配色。</p>}
   {visibleChoices.length>0&&<TileGrid className="sample-review-catalog-grid" aria-label="可补选配色">
    {visibleChoices.map(({card,product})=>{
     const already=existing.has(product.id),checked=draft.has(product.id),assetId=product.patternImageAssetId;
     return <li key={card.id+':'+product.id}>
      <SampleProductTile productNo={product.productNo} fabricName={card.fabricName} patternNo={product.patternNo} assetId={assetId}
       url={assetId?thumbnails.get(assetId):undefined} pending={pendingImages&&!!assetId} failed={!!assetId&&!pendingImages&&!thumbnails.has(assetId)}
       reload={resolveThumbnails&&assetId?async signal=>(await resolveThumbnails([assetId],signal)).get(assetId):undefined}
       showSelectionMark selected={checked&&!already} cornerLabel={already?'本单已选':undefined}
       onPreview={resolveImages&&!submitting?()=>setPreview({productNo:product.productNo,patternImageAssetId:assetId,
        fabricName:card.fabricName,composition:card.composition,weightValue:card.weightValue,weightUnit:card.weightUnit,widthCm:card.widthCm}):undefined}
       onImageClick={submitting||already?undefined:()=>toggle(card,product.id,!checked)}>
       <label className="sample-review-remove-choice" onClick={event=>event.stopPropagation()}>
        <input type="checkbox" aria-label={'配色 '+product.productNo} checked={already||checked} disabled={submitting||already}
         onChange={event=>toggle(card,product.id,event.target.checked)}/>
       </label>
      </SampleProductTile>
     </li>;
    })}
   </TileGrid>}
   <GalleryPageEnd {...gallery} root={scrollRoot} paused={submitting} errorText="色卡检索失败，请重试，筛选条件已保留。" retryText="重试检索"/>
  </div>
  <footer className="sample-review-catalog-foot">
   <span className="sample-review-meta" aria-live="polite">待加入 {choices.length} 个配色</span>
   <button type="button" disabled={submitting||!choices.length} onClick={()=>void addSelected()} className="sample-review-button sample-review-primary">{saving?'正在加入…':'加入选样'}</button>
  </footer>
 </ChoiceDialog>
 {preview&&resolveImages&&<ProductPatternDialog item={preview} resolveImages={resolveImages}
  thumbnail={preview.patternImageAssetId?thumbnails.get(preview.patternImageAssetId):undefined} onClose={()=>setPreview(null)}/>}
 </>;
}
