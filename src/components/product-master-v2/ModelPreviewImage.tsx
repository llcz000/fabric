import {useEffect,useRef,useState} from 'react';

export function ModelPreviewImage({apiFetch,assetId,alt,className,placeholder}:{
 apiFetch:typeof fetch;assetId:string;alt:string;className:string;
 placeholder?:React.ReactNode;
}){
 const host=useRef<HTMLSpanElement>(null);
 const [image,setImage]=useState<{assetId:string;url:string}|null>(null);

 useEffect(()=>{
  const controller=new AbortController();
  let url:string|undefined;
  const load=async()=>{
   try{
    const response=await apiFetch('/api/image-assets/'+encodeURIComponent(assetId)+'/content?variant=display&size=preview',
     {signal:controller.signal});
    if(!response.ok)throw Error('Model preview unavailable');
    const blob=await response.blob();
    if(controller.signal.aborted)return;
    url=URL.createObjectURL(blob);
    setImage({assetId,url});
   }catch{
    if(!controller.signal.aborted)setImage(null);
   }
  };
  const observer=typeof IntersectionObserver==='function'&&host.current?new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();void load();}
  },{rootMargin:'120px'}):null;
  if(observer&&host.current)observer.observe(host.current);
  else void load();
  return ()=>{
   observer?.disconnect();
   controller.abort();
   if(url)URL.revokeObjectURL(url);
  };
 },[apiFetch,assetId]);

 return <span ref={host} className={className}>
  {image?.assetId===assetId?<img src={image.url} alt={alt} decoding="async" className="h-full w-full object-contain"/>:placeholder}
 </span>;
}
