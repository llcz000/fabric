import {useState,type MouseEvent} from 'react';

export async function verifyPatternThumbnail(url:string|undefined){
 if(!url)throw Error('缩略图暂时无法读取。');
 const image=new Image();
 image.src=url;
 await image.decode();
 return url;
}

export function PatternThumbnail({url,hasImage,pending,alt,onOpen,onRetry,openLabel,placeholder,openOnPlaceholder=false,layout='row'}:{
 url?:string;hasImage:boolean;pending?:boolean;alt:string;onOpen?(thumbnail?:string):void;onRetry?():Promise<string|undefined>;
 layout?:'row'|'grid';openLabel?:string;placeholder?:string;openOnPlaceholder?:boolean;
}){
 const [retried,setRetried]=useState<{url?:string}|null>(null);
 const [failed,setFailed]=useState(false);
 const [retrying,setRetrying]=useState(false);
 const source=retried?retried.url:url;
 const available=source&&!failed&&!retrying;
 const grid=layout==='grid';
 const label=openLabel??'查看花型原图 '+alt;
 const open=(event:MouseEvent<HTMLButtonElement>,thumbnail?:string)=>{
  event.currentTarget.focus({preventScroll:true});
  onOpen?.(thumbnail);
 };
 if(available){
  const image=<img src={source} alt={alt} className={grid?'pattern-grid-thumbnail':'size-full rounded object-cover'} loading="lazy" decoding={grid?'async':undefined} onError={()=>setFailed(true)}/>;
  return onOpen?<button type="button" aria-label={label} className={grid?'pattern-grid-frame pattern-grid-open':'block size-16 rounded focus-visible:outline-2 focus-visible:outline-blue-700'} onClick={event=>open(event,source)}>{image}</button>:
   <span className="block size-16">{image}</span>;
 }
 if(!hasImage||pending||retrying||openOnPlaceholder&&!onRetry){
  const message=placeholder??(!hasImage?'待上传':pending||retrying?'加载中':'缩略图不可用');
  if(onOpen&&openOnPlaceholder)return <button type="button" aria-label={label}
   className="pattern-grid-frame pattern-grid-placeholder pattern-grid-open" onClick={event=>open(event)}>{message}</button>;
  return <span className={grid?'pattern-grid-frame pattern-grid-placeholder':'grid size-16 place-items-center rounded border border-dashed border-slate-500 bg-slate-50 px-1 text-center text-[11px] text-slate-700'}>{message}</span>;
 }
 return <div className={grid?'pattern-grid-frame pattern-grid-placeholder pattern-grid-error':'flex min-h-16 min-w-16 flex-col items-stretch justify-center rounded border border-dashed border-slate-500 px-1 text-center text-[11px] text-rose-800'}>
  <span>缩略图失败</span>
  <button type="button" disabled={!onRetry} aria-label={'重试缩略图 '+alt}
  className="min-h-8 rounded text-blue-800 focus-visible:outline-2 max-md:min-h-11"
  onClick={async()=>{
   setRetrying(true);
   try{setRetried({url:await onRetry?.()});setFailed(false);}
   catch{setFailed(true);}
   finally{setRetrying(false);}
  }}>重试</button>
  {onOpen&&<button type="button" aria-label={label}
   onClick={event=>open(event)}
   className="min-h-8 rounded text-blue-800 focus-visible:outline-2 max-md:min-h-11">看原图</button>}
 </div>;
}
