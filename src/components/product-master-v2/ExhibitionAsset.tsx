import React,{useState,useEffect,useRef} from 'react';
import {Image,X} from 'lucide-react';
import {fetchAssetBlob} from '../../lib/imageAssets';
import {ActionIcon} from './ActionIcon';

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

export function ExhibitionAsset({apiFetch,id,alt,large=false}:{apiFetch:typeof fetch;id:string;alt:string;large?:boolean}){
 const [preview,setPreview]=useState<{id:string;url:string}|null>(null);
 const [failed,setFailed]=useState('');
 const placeholder=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  if(!id)return;
  const controller=new AbortController();let url:string|undefined;
  const fetchPreview=()=>void fetchAssetBlob('/api/image-assets/'+id+'/content?variant='+(large?'display':'thumbnail'),{apiFetch,signal:controller.signal}).then(blob=>{
    if(controller.signal.aborted)return;
    url=URL.createObjectURL(blob);setPreview({id,url});
   }).catch(()=>{if(!controller.signal.aborted)setFailed(id);});
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();fetchPreview();}
  },{rootMargin:'240px'});
  if(observer&&placeholder.current)observer.observe(placeholder.current);else fetchPreview();
  return ()=>{controller.abort();observer?.disconnect();if(url)URL.revokeObjectURL(url);};
 },[apiFetch,id,large]);
 if(failed===id)return <span className="text-xs">图片加载失败</span>;
 return preview?.id===id?<img className="h-full w-full object-contain" alt={alt} src={preview.url} loading={large?"eager":"lazy"} draggable={false}/>:
  <span ref={placeholder}><Image aria-hidden="true" size={18} className="text-slate-400"/></span>;
}

export function ZoomAsset({apiFetch,id,label,textOnly=false}:{apiFetch:typeof fetch;id:string;label:string;textOnly?:boolean}){
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className={textOnly?"v2-icon-button":"expo-cover"} aria-label={'放大 '+label} onClick={()=>setOpen(true)}>
   {textOnly?<ActionIcon name="view"/>:<ExhibitionAsset apiFetch={apiFetch} id={id} alt={label}/>}
  </button>
  {open&&<ExhibitionDialog title={label} busy={false} onClose={()=>setOpen(false)}>
   <div className="prd-media-dialog-body grid h-[66dvh] place-items-center"><ExhibitionAsset large apiFetch={apiFetch} id={id} alt={label}/></div>
  </ExhibitionDialog>}
 </>;
}
