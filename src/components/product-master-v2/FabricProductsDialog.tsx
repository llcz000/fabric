import {useCallback,useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import './patternWorkspace.css';
import {parseCatalogPage,resolveImageUrls,type CatalogProduct} from './catalogModel';
import type {FabricCatalogItem} from './fabricModel';
import {PatternOriginalViewer} from './PatternOriginalViewer';
import {PatternThumbnail,verifyPatternThumbnail} from './PatternThumbnail';

const batchSize=40;
type Preview={product:CatalogProduct;thumbnail?:string};

function FabricPatternOriginal({apiFetch,preview,onClose}:{apiFetch:typeof fetch;preview:Preview;onClose():void}){
 const {product,thumbnail}=preview;
 const assetId=product.patternImageAssetId;
 const [original,setOriginal]=useState<string|null>(null);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);

 useEffect(()=>{
  if(!assetId)return;
  const controller=new AbortController();
  void resolveImageUrls(apiFetch,[assetId],'original',controller.signal).then(urls=>{
   if(controller.signal.aborted)return;
   const url=urls.get(assetId);
   if(url)setOriginal(url);
   else setError('原图加载失败，请重试。');
  }).catch(()=>{
   if(!controller.signal.aborted)setError('原图加载失败，请重试。');
  });
  return ()=>controller.abort();
 },[apiFetch,assetId,attempt]);

 const version={
  id:product.patternColorwayId,masterId:product.masterId,colorwayNo:product.colorwayNo,
  patternNo:product.masterNo+'-'+product.colorwayNo,patternImageAssetId:assetId,
 };
 return <PatternOriginalViewer current={version} versions={[version]} original={original} thumbnail={thumbnail}
  error={error} onClose={onClose} onImageError={()=>{setOriginal(null);setError('原图加载失败，请重试。');}}
  onRetry={()=>{setOriginal(null);setError('');setAttempt(value=>value+1);}}/>;
}

export function FabricProductsDialog({apiFetch,fabric,onClose}:{apiFetch:typeof fetch;fabric:FabricCatalogItem;onClose():void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const end=useRef<HTMLDivElement>(null);
 const request=useRef<AbortController|null>(null);
 const offset=useRef(0);
 const requestedImages=useRef(new Set<string>());
 const [items,setItems]=useState<CatalogProduct[]>([]);
 const [total,setTotal]=useState<number|null>(null);
 const [hasMore,setHasMore]=useState(true);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [thumbnails,setThumbnails]=useState(new Map<string,string|null>());
 const [preview,setPreview]=useState<Preview|null>(null);

 const loadNext=useCallback(async()=>{
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setLoading(true);
  setError('');
  try{
   const params=new URLSearchParams({fabricId:fabric.id,status:'all',limit:String(batchSize),offset:String(offset.current)});
   const response=await apiFetch('/api/v2/products?'+params,{signal:controller.signal});
   if(!response.ok)throw Error('关联产品读取失败，请重试。');
   const page=parseCatalogPage(await response.json());
   if(page.offset!==offset.current||page.limit!==batchSize||page.items.some(item=>item.fabricId!==fabric.id))
    throw Error('关联产品资料无效，请重试。');
   if(controller.signal.aborted)return;

   setItems(previous=>{
    const seen=new Set(previous.map(product=>product.id));
    return [...previous,...page.items.filter(product=>!seen.has(product.id))];
   });
   setTotal(page.total);
   offset.current=page.offset+page.limit;
   setHasMore(page.items.length>0&&offset.current<page.total);

   const ids=[...new Set(page.items.flatMap(item=>item.patternImageAssetId?[item.patternImageAssetId]:[]))]
    .filter(id=>!requestedImages.current.has(id));
   if(ids.length){
    const urls=await resolveImageUrls(apiFetch,ids,'thumbnail',controller.signal).catch(()=>new Map<string,string>());
    if(controller.signal.aborted)return;
    ids.forEach(id=>requestedImages.current.add(id));
    setThumbnails(previous=>new Map([...previous,...ids.map(id=>[id,urls.get(id)??null] as const)]));
   }
  }catch(cause){
   if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'关联产品读取失败，请重试。');
  }finally{
   if(request.current===controller){
    request.current=null;
    setLoading(false);
   }
  }
 },[apiFetch,fabric.id]);

 useEffect(()=>{
  const element=dialog.current;
  const trigger=document.activeElement;
  element?.showModal();
  return ()=>{
   element?.close();
   if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});
  };
 },[]);

 useEffect(()=>{
  void loadNext();
  return ()=>{
   request.current?.abort();
   request.current=null;
  };
 },[loadNext]);

 useEffect(()=>{
  if(!hasMore||loading||error||preview||!end.current)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting))void loadNext();
  },{root:dialog.current,rootMargin:'160px 0px'});
  observer.observe(end.current);
  return ()=>observer.disconnect();
 },[hasMore,loading,error,preview,loadNext]);

 return <>
  <dialog ref={dialog} aria-label={'面料关联产品 '+fabric.fabricNo}
   onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}
   onKeyDown={event=>{
    if(event.key!=='Tab')return;
    const controls=event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
   }}
   className="m-auto max-h-[90dvh] w-[min(94vw,1280px)] max-w-none overflow-auto rounded-xl border border-slate-300 bg-white text-slate-900 shadow-xl backdrop:bg-black/40">
   <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
    <div className="min-w-0">
     <h2 className="text-base font-semibold">关联产品</h2>
     <p className="mt-1 break-words text-sm text-slate-600">面料 · {fabric.fabricNo}{total!==null&&<> · 共 {total} 个产品</>}</p>
    </div>
    <button type="button" autoFocus onClick={onClose} aria-label="关闭关联产品" title="关闭" className="v2-icon-button shrink-0">
     <X size={18} aria-hidden="true"/>
    </button>
   </header>
   <div className="p-4 sm:p-5">
    {items.length>0&&<ul aria-label="关联产品花型" className="pattern-image-grid">
     {items.map(product=>{
      const assetId=product.patternImageAssetId;
      const thumbnail=assetId?thumbnails.get(assetId):undefined;
      return <li key={product.id} className="pattern-image-tile">
       <PatternThumbnail layout="grid" alt={product.productNo} hasImage={!!assetId} pending={!!assetId&&thumbnail===undefined}
        url={thumbnail??undefined} onOpen={assetId?image=>setPreview({product,thumbnail:image}):undefined}
        onRetry={assetId?async()=>verifyPatternThumbnail((await resolveImageUrls(apiFetch,[assetId],'thumbnail')).get(assetId)):undefined}/>
       <span className="pattern-image-code">{product.productNo}</span>
      </li>;
     })}
    </ul>}
    {total===0&&<p className="pattern-grid-message">暂无关联产品</p>}
    {loading&&<p role="status" className="pattern-grid-message">正在读取关联产品…</p>}
    {error&&<div role="alert" className="pattern-grid-message">
     {error} <button type="button" className="pattern-text-action" onClick={()=>void loadNext()}>重试</button>
    </div>}
    {hasMore&&<div ref={end} className="pattern-grid-end"/>}
   </div>
  </dialog>
  {preview&&<FabricPatternOriginal apiFetch={apiFetch} preview={preview} onClose={()=>setPreview(null)}/>}
 </>;
}
