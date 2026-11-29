import {useCallback,useEffect,useRef,useState} from 'react';
import {fetchCatalogPage,type CatalogFilters,type CatalogProduct} from './catalogModel';
import type {CatalogImageResolver} from './ProductImageTabs';

function ProductTile({product,thumbnail,onPreview}:{
 product:CatalogProduct;thumbnail?:string|null;onPreview(product:CatalogProduct):void;
}){
 const [brokenImage,setBrokenImage]=useState<string>();
 return <li className="pattern-image-tile">
  <button type="button" aria-label={'查看产品花型 '+product.productNo}
   className="block w-full cursor-zoom-in scroll-mt-32 rounded-lg text-center"
   onClick={event=>{event.currentTarget.focus({preventScroll:true});onPreview(product);}}>
   <span className="pattern-grid-frame pattern-grid-open">
    {thumbnail&&thumbnail!==brokenImage?
     <img src={thumbnail} loading="lazy" decoding="async" alt="" className="pattern-grid-thumbnail"
      onError={()=>setBrokenImage(thumbnail)}/>:
     <span className="pattern-grid-placeholder">
      {!product.patternImageAssetId?'待上传':thumbnail===undefined?'加载中':'缩略图不可用'}
     </span>}
   </span>
   <span className="pattern-image-code">{product.productNo}</span>
  </button>
 </li>;
}

export function ProductCatalogGrid({apiFetch,filters,imageResolver,onPreview}:{
 apiFetch:typeof fetch;filters:CatalogFilters;imageResolver:CatalogImageResolver;onPreview(product:CatalogProduct):void;
}){
 const [products,setProducts]=useState<CatalogProduct[]>([]);
 const [thumbnails,setThumbnails]=useState(new Map<string,string|null>());
 const [hasMore,setHasMore]=useState(true);
 const [loading,setLoading]=useState(true);
 const [failed,setFailed]=useState(false);
 const offset=useRef(0);
 const request=useRef<AbortController|null>(null);
 const signedAssets=useRef(new Set<string>());
 const end=useRef<HTMLDivElement>(null);
 const loadNext=useCallback(async()=>{
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setLoading(true);
  setFailed(false);
  try{
   const page=await fetchCatalogPage(apiFetch,{...filters,offset:offset.current},controller.signal);
   if(controller.signal.aborted)return;
   if(page.offset!==offset.current||page.limit!==filters.limit)throw Error('产品批次位置错误');
   setProducts(current=>{
    const seen=new Set(current.map(product=>product.id));
    return [...current,...page.items.filter(product=>!seen.has(product.id))];
   });
   offset.current=page.offset+page.limit;
   setHasMore(page.items.length>0&&offset.current<page.total);
   const assets=[...new Set(page.items.flatMap(product=>product.patternImageAssetId?[product.patternImageAssetId]:[]))]
    .filter(asset=>!signedAssets.current.has(asset));
   if(assets.length){
    const urls=await imageResolver(assets,'thumbnail',controller.signal).catch(()=>new Map<string,string>());
    if(controller.signal.aborted)return;
    assets.forEach(asset=>signedAssets.current.add(asset));
    setThumbnails(current=>{
     const next=new Map(current);
     assets.forEach(asset=>next.set(asset,urls.get(asset)??null));
     return next;
    });
   }
  }catch{
   if(!controller.signal.aborted)setFailed(true);
  }finally{
   if(request.current===controller){
    request.current=null;
    setLoading(false);
   }
  }
 },[apiFetch,filters,imageResolver]);

 useEffect(()=>{
  const timer=window.setTimeout(()=>void loadNext(),filters.productNo||filters.fabricName?220:0);
  return ()=>{
   window.clearTimeout(timer);
   request.current?.abort();
   request.current=null;
  };
 },[loadNext,filters.productNo,filters.fabricName]);
 useEffect(()=>{
  if(!hasMore||loading||failed||!end.current)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting))void loadNext();
  },{rootMargin:'240px 0px'});
  observer.observe(end.current);
  return ()=>observer.disconnect();
 },[hasMore,loading,failed,loadNext]);

 return <div className="v2-catalog-viewport min-w-0">
  {products.length>0&&<ul aria-label="产品花型图片" className="pattern-image-grid">
   {products.map(product=><ProductTile key={product.id} product={product} onPreview={onPreview}
    thumbnail={product.patternImageAssetId?thumbnails.get(product.patternImageAssetId):null}/>)}
  </ul>}
  {!hasMore&&!products.length&&<p className="pattern-grid-message">没有匹配的产品，请调整或清空筛选条件。</p>}
  {loading&&<p role="status" className="pattern-grid-message">正在加载产品…</p>}
  {failed&&<p role="alert" className="pattern-grid-message">
   产品加载失败，请重试。 <button type="button" className="pattern-text-action" onClick={()=>void loadNext()}>重试</button>
  </p>}
  {hasMore&&<div ref={end} className="pattern-grid-end"/>}
 </div>;
}
