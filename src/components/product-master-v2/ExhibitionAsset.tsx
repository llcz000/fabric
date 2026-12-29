import React,{useState,useEffect,useRef} from 'react';
import {Image,X,ZoomIn} from 'lucide-react';
import {fetchAssetBlob} from '../../lib/imageAssets';

export function ExhibitionDialog({title,busy,onClose,children,className=''}:{
 title:string;busy:boolean;onClose():void;children:React.ReactNode;className?:string;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const previous=document.activeElement;
  const element=dialog.current;
  element?.showModal();
  return ()=>{element?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 return <dialog ref={dialog} aria-label={title} className={'prd-form prd-media-dialog expo-dialog '+className}
  onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
  <header>
   <h2>{title}</h2>
   <button type="button" aria-label="关闭" disabled={busy} onClick={onClose}><X size={20}/></button>
  </header>
  {children}
 </dialog>;
}

export function ExhibitionAsset({apiFetch,id,alt,variant='thumbnail'}:{apiFetch:typeof fetch;id:string;alt:string;variant?:'thumbnail'|'preview'|'display'}){
 const [preview,setPreview]=useState<{id:string;url:string}|null>(null);
 const [failed,setFailed]=useState('');
 const placeholder=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  if(!id)return;
  const controller=new AbortController();let url:string|undefined;
  const fetchPreview=()=>void fetchAssetBlob('/api/image-assets/'+id+'/content?variant='+(variant==='preview'?'display&size=preview':variant),{apiFetch,signal:controller.signal}).then(blob=>{
    if(controller.signal.aborted)return;
    url=URL.createObjectURL(blob);setPreview({id,url});
   }).catch(()=>{if(!controller.signal.aborted)setFailed(id);});
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();fetchPreview();}
  },{rootMargin:'240px'});
  if(observer&&placeholder.current)observer.observe(placeholder.current);else fetchPreview();
  return ()=>{controller.abort();observer?.disconnect();if(url)URL.revokeObjectURL(url);};
 },[apiFetch,id,variant]);
 if(failed===id)return <span className="text-xs">图片加载失败</span>;
 return preview?.id===id?<img className="h-full w-full object-contain" alt={alt} src={preview.url} loading={variant==="display"?"eager":"lazy"} draggable={false}/>:
  <span ref={placeholder}><Image aria-hidden="true" size={18} className="text-slate-400"/></span>;
}

export function ZoomAsset({apiFetch,id,label,iconOnly=false}:{apiFetch:typeof fetch;id:string;label:string;iconOnly?:boolean}){
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className={iconOnly?"v2-icon-button expo-zoom":"expo-cover"} aria-label={'放大 '+label} onClick={()=>setOpen(true)}>
   {iconOnly?<ZoomIn size={16} aria-hidden="true"/>:<ExhibitionAsset apiFetch={apiFetch} id={id} alt={label}/>}
  </button>
  {open&&<ExhibitionDialog title={label} busy={false} onClose={()=>setOpen(false)}>
   <div className="prd-media-dialog-body grid h-[66dvh] place-items-center"><ExhibitionAsset variant="display" apiFetch={apiFetch} id={id} alt={label}/></div>
  </ExhibitionDialog>}
 </>;
}
