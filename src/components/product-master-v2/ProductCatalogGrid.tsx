import {TileGrid} from '../ui/fabric/Workspace';
import {useCallback,useEffect,useRef,useState,type RefObject} from 'react';
import type {CatalogPage,CatalogProduct} from './catalogModel';
import type {CatalogImageResolver} from './ProductImageTabs';

import {ProductPatternTile} from './ProductPatternPreview';
import {verifyPatternThumbnail} from './PatternThumbnail';

type GalleryMessages={label:string;empty:string;loading:string;error:string};
const catalogMessages:GalleryMessages={
 label:'产品花型图片',
 empty:'没有匹配的产品，请调整或清空筛选条件。',
 loading:'正在加载产品…',
 error:'产品加载失败，请重试。',
};

export function ProductCatalogGrid({
 loadPage,imageResolver,onPreview,batchSize,searchDelay=0,scrollRoot,paused=false,onTotal,openProductId,messages=catalogMessages
}:{
 loadPage(offset:number,signal:AbortSignal):Promise<CatalogPage>;
 imageResolver:CatalogImageResolver;
 onPreview(product:CatalogProduct,thumbnail?:string):void;
 batchSize:number;
 searchDelay?:number;
 scrollRoot?:RefObject<HTMLDialogElement|null>;
 paused?:boolean;
 onTotal?(total:number):void;
 openProductId?:string;
 messages?:GalleryMessages;
}){
 const [products,setProducts]=useState<CatalogProduct[]>([]);
 const [thumbnails,setThumbnails]=useState(new Map<string,string|null>());
 const [hasMore,setHasMore]=useState(true);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const offset=useRef(0);
 const request=useRef<AbortController|null>(null);
 const signedAssets=useRef(new Set<string>());
 const end=useRef<HTMLDivElement>(null);
 const grid=useRef<HTMLUListElement>(null);
 const autoOpened=useRef(false);
 const loadNext=useCallback(async()=>{
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setLoading(true);
  setError('');
  try{
   const page=await loadPage(offset.current,controller.signal);
   if(controller.signal.aborted)return;
   if(page.offset!==offset.current||page.limit!==batchSize)throw Error('产品批次位置错误');
   setProducts(current=>{
    const seen=new Set(current.map(product=>product.id));
    return [...current,...page.items.filter(product=>!seen.has(product.id))];
   });
   onTotal?.(page.total);
   offset.current=page.offset+page.limit;
   setHasMore(page.items.length>0&&offset.current<page.total);
   const assets=[...new Set(page.items.flatMap(product=>product.patternImageAssetId?[product.patternImageAssetId]:[]))]
    .filter(asset=>!signedAssets.current.has(asset));
   if(assets.length){
    let cached=new Map<string,string>();
    const urls=await imageResolver(assets,'thumbnail',controller.signal,{onCached:hits=>{
     if(controller.signal.aborted)return;
     cached=hits;
     setThumbnails(current=>new Map([...current,...hits]));
    }}).catch(()=>cached);
    if(controller.signal.aborted)return;
    assets.forEach(asset=>signedAssets.current.add(asset));
    setThumbnails(current=>{
     const next=new Map(current);
     assets.forEach(asset=>next.set(asset,urls.get(asset)??null));
     return next;
    });
   }
  }catch(cause){
   if(!controller.signal.aborted)setError(scrollRoot&&cause instanceof Error?cause.message:messages.error);
  }finally{
   if(request.current===controller){
    request.current=null;
    setLoading(false);
   }
  }
 },[batchSize,imageResolver,loadPage,messages.error,onTotal,scrollRoot]);

 useEffect(()=>{
  const timer=setTimeout(()=>void loadNext(),searchDelay);
  return ()=>{
   clearTimeout(timer);
   request.current?.abort();
   request.current=null;
  };
 },[loadNext,searchDelay]);
 useEffect(()=>{
  if(!hasMore||loading||error||paused||!end.current)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting))void loadNext();
  },{root:scrollRoot?.current??null,rootMargin:scrollRoot?'160px 0px':'240px 0px'});
  observer.observe(end.current);
  return ()=>observer.disconnect();
 },[hasMore,loading,error,paused,loadNext,scrollRoot]);

 useEffect(()=>{
  if(!openProductId||autoOpened.current||loading)return;
  const item=products.find(product=>product.id===openProductId);
  if(!item)return;
  autoOpened.current=true;
  const tile=grid.current?.querySelector('[data-product-id="'+item.id+'"]');
  tile?.querySelector<HTMLButtonElement>('button[aria-label^="查看"]')?.focus({preventScroll:true});
  onPreview(item,item.patternImageAssetId?thumbnails.get(item.patternImageAssetId)??undefined:undefined);
 },[openProductId,loading,products,thumbnails,onPreview]);

 return <div className="v2-catalog-viewport min-w-0">
  {products.length>0&&<TileGrid ref={grid} aria-label={messages.label} className="pattern-image-grid">
   {products.map(product=>{
    const assetId=product.patternImageAssetId;
    return <li key={product.id} className="pattern-image-tile" data-product-id={product.id}>
     <ProductPatternTile fabricName={product.fabricName} productNo={product.productNo} assetId={assetId} onOpen={image=>onPreview(product,image)}
      thumbnail={assetId?thumbnails.get(assetId):null}
      onRetry={assetId?async()=>verifyPatternThumbnail((await imageResolver([assetId],'thumbnail')).get(assetId)):undefined}/>
    </li>;
   })}
  </TileGrid>}
  {!hasMore&&!products.length&&<p className="pattern-grid-message">{messages.empty}</p>}
  {loading&&<p role="status" className="pattern-grid-message">{messages.loading}</p>}
  {error&&<p role="alert" className="pattern-grid-message">
   {error} <button type="button" className="pattern-text-action" onClick={()=>void loadNext()}>重试</button>
  </p>}
  {hasMore&&<div ref={end} className="pattern-grid-end"/>}
 </div>;
}
