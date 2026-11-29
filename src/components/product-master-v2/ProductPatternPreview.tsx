import {useEffect,useRef,useState,type ReactNode} from 'react';
import {X} from 'lucide-react';
import type {CatalogProduct} from './catalogModel';
import type {CatalogImageResolver} from './ProductImageTabs';
import './patternWorkspace.css';

const display=(text:string|null)=>text?.trim()?text:'—';

export function ProductImageDialog({
 title,onClose,children,closeOnBackdrop=false
}:{title:string;onClose():void;children:ReactNode;closeOnBackdrop?:boolean}){
 const ref=useRef<HTMLButtonElement>(null);
 const backdropPress=useRef(false);
 const panel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const before=document.activeElement instanceof HTMLElement?document.activeElement:null;
  ref.current?.focus();
  const keydown=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();onClose();}
   if(e.key==='Tab'){
    const controls=Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),[tabindex]')??[])
     .filter(element=>element.tabIndex>=0&&element.getClientRects().length>0);
    if(!controls.length)return;
    if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls[controls.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===controls[controls.length-1]){e.preventDefault();controls[0].focus();}
   }
  };
  document.addEventListener('keydown',keydown);
  return ()=>{document.removeEventListener('keydown',keydown);before?.focus({preventScroll:true});};
 },[onClose]);
 return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3" role="presentation"
  onPointerDown={event=>{backdropPress.current=closeOnBackdrop&&event.button===0&&event.target===event.currentTarget;}}
  onPointerUp={event=>{if(event.target!==event.currentTarget)backdropPress.current=false;}}
  onClick={event=>{if(backdropPress.current&&event.target===event.currentTarget)onClose();backdropPress.current=false;}}>
  <div ref={panel} role="dialog" aria-modal="true" aria-label={title} data-v2-image-dialog
   className="flex max-h-[95vh] w-full max-w-[990px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
   <div className="flex items-center justify-between border-b px-4 py-3">
    <strong className="text-sm">{title}</strong>
    <button ref={ref} aria-label="关闭图片预览" type="button" className="grid size-10 shrink-0 place-items-center rounded hover:bg-slate-100 max-md:size-11" onClick={onClose}><X size={18}/></button>
   </div>
   <div className="overflow-y-auto p-4">{children}</div>
  </div>
 </div>;
}
export function ProductPatternTile({productNo,assetId,thumbnail,onOpen,placeholder}:{
 productNo:string;assetId:string|null;thumbnail?:string|null;onOpen():void;placeholder?:string;
}){
 const [brokenImage,setBrokenImage]=useState<string>();
 return <button type="button" aria-label={'查看产品花型 '+productNo}
   className="block w-full cursor-zoom-in scroll-mt-32 rounded-lg text-center"
   onClick={event=>{event.currentTarget.focus({preventScroll:true});onOpen();}}>
   <span className="pattern-grid-frame pattern-grid-open">
    {thumbnail&&thumbnail!==brokenImage?
     <img src={thumbnail} loading="lazy" decoding="async" alt="" className="pattern-grid-thumbnail"
      onError={()=>setBrokenImage(thumbnail)}/>:
     <span className="pattern-grid-placeholder">
      {placeholder??(!assetId?'待上传':thumbnail===undefined?'加载中':'缩略图不可用')}
     </span>}
   </span>
   <span className="pattern-image-code">{productNo}</span>
  </button>;
}

export type ProductPatternInfo=Pick<CatalogProduct,
 'productNo'|'patternImageAssetId'|'fabricName'|'composition'|'weightValue'|'weightUnit'|'widthCm'> & {remark?:string};

export function ProductPatternDialog({item,resolveImages,onClose}:{
 item:ProductPatternInfo;resolveImages:CatalogImageResolver;onClose():void;
}){
 const assetId=item.patternImageAssetId;
 const [original,setOriginal]=useState<string|null>(null);
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!assetId)return;
  const controller=new AbortController();
  void resolveImages([assetId],'original',controller.signal).then(urls=>{
   if(controller.signal.aborted)return;
   const url=urls.get(assetId);
   if(url)setOriginal(url);
   else setFailed(true);
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return ()=>controller.abort();
 },[assetId,attempt,resolveImages]);
 return <ProductImageDialog title={'花型原图 · '+item.productNo} onClose={onClose} closeOnBackdrop>
  <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]">
   <div className="min-w-0 break-words md:order-last">
    <h2 className="text-base font-semibold">{display(item.fabricName)}</h2>
    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
     <dt className="text-slate-500">成分</dt><dd>{display(item.composition)}</dd>
     <dt className="text-slate-500">克重</dt><dd>{item.weightValue===null?'—':item.weightValue+' '+(item.weightUnit??'')}</dd>
     <dt className="text-slate-500">门幅</dt><dd>{item.widthCm===null?'—':item.widthCm+' cm'}</dd>
     {item.remark?.trim()&&<><dt className="text-slate-500">备注</dt><dd className="whitespace-pre-wrap">{item.remark}</dd></>}
    </dl>
   </div>
   <div className="grid min-h-40 min-w-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-center text-sm">
    {failed?<div role="alert" className="text-rose-700">
     原图加载失败。<button type="button" onClick={()=>{setOriginal(null);setFailed(false);setAttempt(value=>value+1);}} className="ml-2 min-h-11 underline">重试原图</button>
    </div>:!assetId?<p className="text-slate-500">暂无花型图</p>:
    original?<img src={original} alt="当前配色花型原图" onError={()=>setFailed(true)}
     className="max-h-[70dvh] max-w-full object-contain"/>:
     <p role="status" className="text-slate-500">正在加载原图…</p>}
   </div>
  </div>
 </ProductImageDialog>;
}
