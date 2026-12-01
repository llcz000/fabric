import './patternWorkspace.css';
import {SamplePatternThumbnail} from './SamplePatternThumbnail';
import {ActionIcon} from './ActionIcon';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import type {SelectionCard,SelectionCardPage,ManualFilters} from './manualSelectionModel';
import {selectionAccessRevoked} from './sampleSelectionClient';

export interface ManualSelectionPaneProps{
 sessionId:string;
 search:(filters:ManualFilters,signal?:AbortSignal)=>Promise<SelectionCardPage>;
 add:(card:SelectionCard,productIds:string[])=>Promise<boolean>;
 resolveThumbnails?:(ids:string[],signal?:AbortSignal)=>Promise<Map<string,string>>;
 selectedProductIds?:readonly string[];
 disabled:boolean;actionError?:string;actionNotice?:string;customerReference?:string;onAccessLost:(error:unknown)=>void;onClose:()=>void;
}

type ManualCardChoice={card:SelectionCard;productIds:string[]};

function ManualColorwayGrid({cards,selectedProductIds,resolveThumbnails,disabled,addAll,onAccessLost}:{
 cards:SelectionCard[];
 selectedProductIds:readonly string[];
 resolveThumbnails:ManualSelectionPaneProps['resolveThumbnails'];
 disabled:boolean;
 addAll:(choices:ManualCardChoice[])=>Promise<string[]>;
 onAccessLost:ManualSelectionPaneProps['onAccessLost'];
}){
 const [selected,setSelected]=useState<ReadonlySet<string>>(()=>new Set());
 const [activeCardId,setActiveCardId]=useState('');
 const [thumbnails,setThumbnails]=useState(()=>new Map<string,string>());
 const [pending,setPending]=useState(false);
 const accessLost=useRef(onAccessLost);accessLost.current=onAccessLost;
 const tiles=useMemo(()=>cards.flatMap(card=>card.products.map(product=>({card,product}))),[cards]);
 useEffect(()=>{
  if(!resolveThumbnails)return;
  const controller=new AbortController();
  const ids=[...new Set(tiles.map(({product})=>product.patternImageAssetId).filter((id):id is string=>!!id))];
  setThumbnails(new Map());
  setPending(ids.length>0);
  void (async()=>{
   for(let i=0;i<ids.length;i+=100){
    const urls=await resolveThumbnails(ids.slice(i,i+100),controller.signal);
    if(controller.signal.aborted)return;
    setThumbnails(before=>new Map([...before,...urls]));
   }
  })().catch(error=>{
   if(!controller.signal.aborted&&selectionAccessRevoked(error))accessLost.current(error);
  }).finally(()=>{
   if(!controller.signal.aborted)setPending(false);
  });
  return ()=>controller.abort();
 },[tiles,resolveThumbnails]);

 const existing=new Set(selectedProductIds);
 const cardChoices=cards.map(card=>{
  const available=card.products.filter(product=>!existing.has(product.id)).map(product=>product.id);
  return {card,available,chosen:available.filter(id=>selected.has(id))};
 });
 const active=cardChoices.find(choice=>choice.card.id===activeCardId)??cardChoices[0];
 const {card,available,chosen}=active;
 const selectedCards=cardChoices.filter(choice=>choice.chosen.length>0);
 const totalChosen=selectedCards.reduce((total,choice)=>total+choice.chosen.length,0);
 const fabricSpecs=[
  card.composition,
  card.weightValue&&[card.weightValue,card.weightUnit].filter(Boolean).join(' '),
  card.widthCm&&card.widthCm+' cm',
 ].filter(Boolean).join(' · ');

 function updateSelection(ids:readonly string[],checked:boolean){
  setSelected(before=>{
   const next=new Set(before);
   for(const id of ids){
    if(checked)next.add(id);
    else next.delete(id);
   }
   return next;
  });
 }

 async function addSelected(){
  const confirmed=await addAll(selectedCards.map(({card,chosen})=>({card,productIds:chosen})));
  updateSelection(confirmed,false);
 }

 return <>
  <div className="min-h-0 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4">
   <ul aria-label="可补选配色" className="pattern-image-grid v2-manual-colorway-grid">
    {tiles.map(({card:tileCard,product})=>{
     const already=existing.has(product.id);
     const checked=!already&&selected.has(product.id);
     const assetId=product.patternImageAssetId;
     return <li key={tileCard.id+':'+product.id} className="pattern-image-tile">
      <label className={'v2-sample-tile '+(already?'is-existing':checked?'is-selected cursor-pointer':'cursor-pointer')}>
       <input type="checkbox" aria-label={'配色 '+product.productNo} checked={checked} disabled={disabled||already}
        onChange={event=>{setActiveCardId(tileCard.id);updateSelection([product.id],event.target.checked);}}/>
       <SamplePatternThumbnail label={product.patternNo} assetId={assetId} url={assetId?thumbnails.get(assetId):undefined} pending={pending}/>
       <strong className="v2-manual-product-no">{product.productNo}</strong>
       <span>{tileCard.fabricName}</span>
       {already&&<span className="rounded bg-slate-200 px-1 text-slate-700">本单已选</span>}
      </label>
     </li>;
    })}
   </ul>
  </div>
  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2 sm:px-4">
   <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
     <select value={card.id} aria-label="操作色卡" disabled={disabled} onChange={event=>setActiveCardId(event.target.value)}
      className="min-h-9 max-w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-800">
      {cardChoices.map(choice=><option key={choice.card.id} value={choice.card.id}>
       {choice.card.cardNo}{choice.chosen.length>0?' · 待加入 '+choice.chosen.length+' 款':''}
      </option>)}
     </select>
     <span aria-live="polite" className="text-xs text-slate-600">本页已勾选 {totalChosen} 款</span>
    </div>
    {fabricSpecs&&<p className="mt-1 break-words text-xs text-slate-600">{fabricSpecs}</p>}
   </div>
   <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={disabled||chosen.length===available.length} aria-label={'全选本卡 '+card.cardNo}
     onClick={()=>updateSelection(available,true)} className="v2-business-button">全选本卡</button>
    {chosen.length>0&&<button type="button" disabled={disabled} aria-label={'清空本卡 '+card.cardNo+' 的选择'}
     onClick={()=>updateSelection(chosen,false)} className="v2-business-button-quiet">清空本卡</button>}
    <button type="button" disabled={disabled||!totalChosen} onClick={()=>void addSelected()}
     className="v2-business-button-primary"><ActionIcon name="add"/>加入本单</button>
   </div>
  </div>
 </>;
}

/** Manual search never preselects results; explicit colorway choice is required before writing. */
export function ManualSelectionPane({sessionId,search,add,resolveThumbnails,disabled,onAccessLost,onClose,actionError='',actionNotice='',customerReference='',selectedProductIds=[]}:ManualSelectionPaneProps){
 const [query,setQuery]=useState('');
 const [filters,setFilters]=useState<ManualFilters>({sessionId,query:'',offset:0});
 const [revision,setRevision]=useState(0),[page,setPage]=useState<SelectionCardPage|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const [saveResult,setSaveResult]=useState<{confirmed:number;remaining:number;cards:number}|null>(null);
 const submission=useRef<AbortController|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const firstInput=useRef<HTMLInputElement>(null),accessLost=useRef(onAccessLost);accessLost.current=onAccessLost;
 useEffect(()=>{const previous=document.activeElement,element=dialog.current;element?.showModal();firstInput.current?.focus();return()=>{if(element?.open)element.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};},[]);
 useEffect(()=>()=>submission.current?.abort(),[]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setPage(null);
  void search(filters,controller.signal).then(result=>{if(!controller.signal.aborted)setPage(result);}).catch(error=>{
   if(controller.signal.aborted)return;
   if(selectionAccessRevoked(error)){accessLost.current(error);return;}
   setError('色卡检索失败，请重试，筛选条件已保留');
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[search,filters,revision]);
 const apply=(text:string)=>{setPage(null);setFilters({sessionId,query:text.trim(),offset:0});setRevision(x=>x+1);};
 const submitting=disabled||saving;
 const locked=submitting||loading;
 const saveError=actionError||(saveResult?.remaining?'加入未确认，请重试。':'');
 const saveNotice=saveResult&&saveResult.cards>1
  ? saveResult.remaining
   ? `已确认加入 ${saveResult.confirmed} 款配色，剩余 ${saveResult.remaining} 款待确认。`
   : `已加入 ${saveResult.confirmed} 款配色。`
  : actionNotice;

 async function addAll(choices:ManualCardChoice[]){
  if(locked||submission.current||!choices.length)return [];
  const controller=new AbortController();
  submission.current=controller;
  const confirmed:string[]=[];
  const total=choices.reduce((count,choice)=>count+choice.productIds.length,0);
  setSaveResult(null);
  setSaving(true);
  try{
   // The existing write endpoint verifies product membership within one color card.
   for(const {card,productIds} of choices){
    if(controller.signal.aborted||!await add(card,productIds))break;
    confirmed.push(...productIds);
   }
  }catch(error){
   if(!controller.signal.aborted&&selectionAccessRevoked(error))accessLost.current(error);
  }finally{
   submission.current=null;
   if(!controller.signal.aborted){
    setSaveResult({confirmed:confirmed.length,remaining:total-confirmed.length,cards:choices.length});
    setSaving(false);
   }
  }
  return confirmed;
 }

 function goToPage(offset:number){
  setPage(null);
  setFilters({...filters,offset});
 }
 return <dialog ref={dialog} aria-label="人工补选" aria-modal="true" className="m-auto w-[min(96vw,1000px)] overflow-hidden rounded-xl border p-0 shadow-xl backdrop:bg-black/30"
  onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();if(!submitting)onClose();}}>
  <section aria-label="人工补选色卡" aria-busy={locked} className="flex max-h-[90dvh] min-w-0 flex-col bg-[#f8f9ff]">
   <div className="shrink-0 border-b border-slate-200 bg-white px-3 pt-3 sm:px-4">
    <header className="mb-2 flex items-start justify-between gap-3">
     <div className="min-w-0">
      <h3 className="font-semibold">人工补选</h3>
      <p className="mt-1 text-xs text-slate-600">勾选配色后加入，本单已选的配色有标识。</p>
      {customerReference&&<p className="mt-1 text-sm text-slate-600">客户：{customerReference}</p>}
     </div>
     <button type="button" disabled={submitting} onClick={onClose} aria-label="关闭人工补选" title="关闭" className="v2-business-icon-button shrink-0"><ActionIcon name="close"/></button>
    </header>
    <form onSubmit={event=>{event.preventDefault();if(!locked)apply(query);}} className="mb-2 flex flex-wrap items-center gap-2">
     <label className="min-w-[150px] flex-1 text-sm">
      <span className="sr-only">色卡搜索</span>
      <input ref={firstInput} value={query} maxLength={100} disabled={submitting} onChange={event=>setQuery(event.target.value)} placeholder="色卡编号、花型编号、面料品号或品名"
       className="block w-full rounded border border-[#c3c6d7] bg-white px-3 py-2 focus:outline-[#346ef6]"/>
     </label>
     <button type="submit" disabled={locked} className="v2-business-button"><ActionIcon name="search"/>搜索色卡</button>
     {(query.trim()||filters.query)&&<button type="button" disabled={locked} onClick={()=>{setQuery('');apply('');}} className="v2-business-button-quiet"><ActionIcon name="reset"/>清空筛选</button>}
    </form>
    {!submitting&&saveError&&<p role="alert" className="mb-2 text-sm text-rose-700">{saveError}</p>}
    {!submitting&&saveNotice&&<p role="status" className={`mb-2 text-sm ${saveResult?.remaining?'text-slate-700':'text-emerald-800'}`}>{saveNotice}</p>}
   </div>
   {loading&&<p role="status" className="px-3 py-4 text-sm">正在加载色卡…</p>}
   {error&&<div role="alert" className="p-3 text-sm text-red-700">{error} <button type="button" disabled={locked} onClick={()=>setRevision(x=>x+1)} className="v2-business-button-quiet"><ActionIcon name="refresh"/>重试检索</button></div>}
   {!loading&&page&&!page.items.length&&<p className="px-3 py-6 text-center text-sm text-slate-600">{filters.query?'没有匹配的可选色卡，请调整搜索筛选':'暂无可选色卡，请先在产品库创建对应产品'}</p>}
   {!loading&&!!page?.items.length&&<ManualColorwayGrid cards={page.items} disabled={locked} selectedProductIds={selectedProductIds}
    addAll={addAll} resolveThumbnails={resolveThumbnails} onAccessLost={onAccessLost}/>}
   {page&&!loading&&page.total>page.limit&&<footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-sm sm:px-4">
    <span>共 {page.total} 张色卡 · 第 {Math.floor(page.offset/page.limit)+1} 页</span>
    <div className="flex gap-2">
     <button type="button" disabled={locked||page.offset===0} onClick={()=>goToPage(Math.max(0,page.offset-page.limit))} className="v2-business-button"><ActionIcon name="back"/>上一页色卡</button>
     <button type="button" disabled={locked||page.offset+page.limit>=page.total} onClick={()=>goToPage(page.offset+page.limit)} className="v2-business-button"><ActionIcon name="next"/>下一页色卡</button>
    </div>
   </footer>}
  </section>
 </dialog>;
}
