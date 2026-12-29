import {useEffect,useRef,useState,type KeyboardEventHandler,type ReactNode} from 'react';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import type {CatalogImageResolver} from './ProductImageTabs';
import './patternWorkspace.css';

export const trapDialogTab:KeyboardEventHandler<HTMLDialogElement>=event=>{
 if(event.key!=='Tab')return;
 event.stopPropagation();
 const dialog=event.currentTarget;
 const items=Array.from(dialog.querySelectorAll<HTMLElement>(
  'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex]',
 )).filter(item=>item.tabIndex>=0&&item.getClientRects().length>0);
 const edge=event.shiftKey?items[0]:items.at(-1);
 if(dialog.ownerDocument.activeElement!==edge)return;
 event.preventDefault();
 (event.shiftKey?items.at(-1):items[0])?.focus();
};

export function PatternPreviewDialog({title,heading=title,closeLabel='关闭图片预览',onClose,onKeyDown,children}:{
 title:string;heading?:ReactNode;closeLabel?:string;onClose():void;
 onKeyDown?:KeyboardEventHandler<HTMLDialogElement>;children:ReactNode;
}){
 const ref=useRef<HTMLDialogElement>(null);
 const backdrop=useRef(false);
 useEffect(()=>{
  const dialog=ref.current;
  const previous=document.activeElement;
  const tile=previous?.closest('.pattern-image-tile');
  const label=previous?.getAttribute('aria-label');
  dialog?.showModal();
  return ()=>{
   dialog?.close();
   if(previous instanceof HTMLElement&&previous.isConnected){
    previous.focus({preventScroll:true});
   }else if(tile?.isConnected&&label){
    // If a thumbnail changed state behind the preview, return to its replacement button.
    Array.from(tile.querySelectorAll('button')).find(button=>button.getAttribute('aria-label')===label)?.focus({preventScroll:true});
   }
  };
 },[]);
 return <dialog ref={ref} role="dialog" aria-modal="true" aria-label={title} data-v2-image-dialog
  className="pattern-preview-dialog m-auto w-[min(94vw,1024px)] max-w-none rounded-xl bg-white text-slate-900 shadow-xl backdrop:bg-black/65"
  onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}
  onKeyDown={event=>{
   trapDialogTab(event);
   onKeyDown?.(event);
  }}
  onPointerDown={event=>{backdrop.current=event.button===0&&event.target===event.currentTarget;}}
  onClick={event=>{
   if(backdrop.current&&event.target===event.currentTarget){
    const bounds=event.currentTarget.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onClose();
   }
   backdrop.current=false;
  }}>
  <header className="pattern-preview-header flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
   <h2 className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{heading}</h2>
   <DialogDismissButton onClick={onClose} label={closeLabel}/>
  </header>
  <div className="p-3 sm:p-4">{children}</div>
 </dialog>;
}

export function PatternPreviewLayout({children,details}:{children:ReactNode;details?:ReactNode}){
 return <div className={details?'pattern-preview-layout':undefined}>
  <div className="min-w-0">{children}</div>
  {details&&<aside aria-label="花型详情" className="pattern-preview-details min-w-0 [overflow-wrap:anywhere]">{details}</aside>}
 </div>;
}

export function PatternOriginalImage({assetId,imageLabel,thumbnail,resolveImages}:{
 assetId:string|null;imageLabel:string;thumbnail?:string;resolveImages:CatalogImageResolver;
}){
 const [original,setOriginal]=useState<string|null>(null);
 const [loadedSource,setLoadedSource]=useState<string|null>(null);
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!assetId)return;
  const controller=new AbortController();
  void resolveImages([assetId],'original',controller.signal,{originalPolicy:attempt>0?'refresh':'reuse'}).then(urls=>{
   if(controller.signal.aborted)return;
   const source=urls.get(assetId);
   if(source)setOriginal(source);
   else setFailed(true);
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return ()=>controller.abort();
 },[assetId,attempt,resolveImages]);
 const showThumbnail=!!thumbnail&&(!original||loadedSource!==original||failed);
 return <div className="grid min-h-40 min-w-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-center text-sm">
  {(showThumbnail||original&&!failed)&&<div className="pattern-original-image-stack">
   {showThumbnail&&<img src={thumbnail} alt="" className="pattern-preview-thumbnail"/>}
   {original&&!failed&&<img fetchPriority="high" src={original} alt={imageLabel}
    onLoad={()=>setLoadedSource(original)} onError={()=>setFailed(true)}
    className={'max-h-[65dvh] max-w-full object-contain'+(showThumbnail?' pattern-original-pending':'')}/>}
  </div>}
  {failed?<div role="alert" className="text-rose-700">原图加载失败。
   <button type="button" className="ml-2 min-h-11 underline" onClick={()=>{setOriginal(null);setLoadedSource(null);setFailed(false);setAttempt(n=>n+1);}}>重试原图</button>
  </div>:!assetId?<p className="text-slate-500">暂无花型图</p>:
  !original&&!showThumbnail?<p role="status" className="text-slate-500">正在加载原图…</p>:null}
 </div>;
}
