import {GalleryTabs} from './GalleryTabs';
import {ActionIcon} from './ActionIcon';
import React,{useEffect,useRef,useState} from 'react';
import type {CatalogProductImages} from './catalogModel';

export type CatalogImageResolver=(ids:string[],variant:'thumbnail'|'display'|'original',signal?:AbortSignal,options?:import('./catalogModel').ImageResolveOptions)=>Promise<Map<string,string>>;
const roles=[['fabricDisplay','面料大图'],['detail','面料细节图'],['aiEffect','效果图']] as const;
type Role=typeof roles[number][0];

/** Session-only cache: mounted originals survive tab switches, and close clears everything. */
export function ProductImageTabs({images,resolveImages}:{images:CatalogProductImages['images'];resolveImages:CatalogImageResolver}){
 const [role,setRole]=useState<Role>('fabricDisplay');
 const cache=useRef(new Map<string,string>());
 const [urls,setUrls]=useState(new Map<string,string>()),[loading,setLoading]=useState(false);
 const [error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [failed,setFailed]=useState(new Set<string>());
 useEffect(()=>{
  const controller=new AbortController();let current=true;
  const missing=images[role].filter(id=>!cache.current.has(id));
  setError('');setLoading(missing.length>0);
  if(missing.length)void resolveImages(missing,'original',controller.signal).then(result=>{
   if(!current)return;
   for(const id of missing){const url=result.get(id);if(url)cache.current.set(id,url);}
   setUrls(new Map(cache.current));
   if(missing.some(id=>!result.has(id)))setError('部分原图暂不可用，请重试。');
  }).catch(()=>{if(current)setError('原图加载失败，请重试。');})
   .finally(()=>{if(current)setLoading(false);});
  return ()=>{current=false;controller.abort();};
 },[images,role,resolveImages,retry]);
 const reload=()=>{
  for(const id of images[role])if(failed.has(id))cache.current.delete(id);
  setFailed(previous=>new Set([...previous].filter(id=>!images[role].includes(id))));
  setUrls(new Map(cache.current));setRetry(value=>value+1);
 };
 const loadFailed=images[role].some(id=>failed.has(id));
 return <GalleryTabs<Role> variant="originals" label="产品图片分类" value={role} onChange={setRole}
  items={roles.map(([key,label])=>({id:key,label:label+"（"+images[key].length+"）",panel:<>
   {role===key&&loading?<p role="status" className="mb-3 text-sm text-slate-500">正在加载原图…</p>:null}
   {role===key&&(error||loadFailed)?<p role="alert" className="mb-3 text-sm text-rose-700">{error||'原图加载失败，请重试。'}
    <button type="button" onClick={reload} className="ml-2 underline"><ActionIcon name="refresh"/>重试原图</button></p>:null}
   {!images[key].length?<p className="py-8 text-center text-sm text-slate-500">暂无{label}</p>:
    <div className="space-y-4">{images[key].map((id,index)=>urls.has(id)?<figure key={id}>
     {failed.has(id)?<div className="rounded border bg-slate-50 p-6 text-center text-sm text-slate-500">图片暂不可用</div>:
      <img src={urls.get(id)} alt={label+'原图 '+(index+1)} loading="lazy"
       onError={()=>setFailed(previous=>new Set(previous).add(id))}
       className="mx-auto max-h-[75vh] max-w-full rounded object-contain"/>}
     <figcaption className="mt-1 text-center text-xs text-slate-500">{index+1} / {images[key].length}</figcaption>
    </figure>:null)}</div>}
  </>}))}/>;
}
