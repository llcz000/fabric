import {ActionIcon} from '../product-master-v2/ActionIcon';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Grid2X2,List} from 'lucide-react';
import type {PickerPage,PickerProduct,ProductSelectorFilters} from './selection';
import {buildProductSelectorUrl,validateProductSelectorPage,resolveProductSelectorThumbnails} from './selection';
import {useConfirm} from '../ui/ConfirmDialog';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {ProductPatternDialog,ProductPatternTile} from '../product-master-v2/ProductPatternPreview';
import {trapDialogTab} from '../product-master-v2/PatternPreviewDialog';
import {verifyPatternThumbnail} from '../product-master-v2/PatternThumbnail';
import {resolveImageUrls} from '../product-master-v2/catalogModel';
import type {CatalogImageResolver} from '../product-master-v2/ProductImageTabs';

const PAGE_SIZE=20;
type SelectorView='grid'|'list';
type LoadedPage=PickerPage&{hasMore:boolean};
export interface ProductSelectorDialogProps{
 open:boolean;
 mode:'add'|'replace';
 role:'admin'|'sales';
 apiFetch:typeof fetch;
 onSelect(product:PickerProduct):void;
 onCancel():void;
 onRequestManual?():void;
 endpoint?:string;
}

function ChooseProductButton({item,onChoose}:{item:PickerProduct;onChoose(product:PickerProduct):void}){
 return <button type="button" onClick={()=>onChoose(item)}
  className="min-h-10 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 max-md:min-h-11"
  aria-label={`选用产品 ${item.productNo}`}><ActionIcon name="check"/>选用</button>;
}

export function ProductSelectorTable({items,onChoose}:{
 items:PickerProduct[];onChoose(product:PickerProduct):void;
}){
 return <div className="overflow-x-auto rounded-xl border border-slate-200">
  <table className="min-w-[930px] w-full text-xs text-slate-700">
   <thead className="bg-slate-50 text-left text-slate-500"><tr>
    {['花型缩略图','货号','品名','配色','成分','克重','门幅/cm','操作'].map(s=><th key={s} className="px-3 py-2 font-semibold">{s}</th>)}
   </tr></thead>
   <tbody>{items.map(item=><tr key={item.id} className="border-t border-slate-100 hover:bg-sky-50/40">
    <td className="px-3 py-2">{item.thumbnailUrl?
     <img src={item.thumbnailUrl} alt={`花型 ${item.masterNo} 的配色 ${item.colorwayNo}`}
       width={56} height={56} className="h-14 w-14 rounded-md object-cover border border-slate-100" loading="lazy"/>:
     <span className="inline-flex h-14 w-20 items-center justify-center rounded-md bg-slate-100 text-center text-[10px] text-slate-500">{item.patternImageAssetId?'图片暂不可用':'待上传花型图'}</span>}</td>
    <td className="px-3 py-2 font-semibold break-all">{item.productNo}</td>
    <td className="px-3 py-2 max-w-[160px] break-words">{item.fabricName}</td>
    <td className="px-3 py-2">{item.colorwayNo}</td>
    <td className="px-3 py-2 max-w-[175px] break-words">{item.composition??'—'}</td>
    <td className="px-3 py-2">{item.weight==null?'—':`${item.weight} ${item.weightUnit??''}`}</td>
    <td className="px-3 py-2">{item.widthCm??'—'}</td>
    <td className="px-3 py-2"><ChooseProductButton item={item} onChoose={onChoose}/></td>
   </tr>)}</tbody>
  </table>
 </div>;
}
/**
 * A single reusable draft-only picker. It requires the caller's authenticated
 * V2 fetch and intentionally does not write to legacy /api/orders.
 */
export default function ProductSelectorDialog({
 open,mode,role,apiFetch,onSelect,onCancel,onRequestManual,
 endpoint='/api/v2/document-products/selector'
}:ProductSelectorDialogProps){
 const confirm=useConfirm();
 const [view,setView]=useState<SelectorView>('grid');
 const [inputNo,setInputNo]=useState('');
 const [inputName,setInputName]=useState('');
 const [filters,setFilters]=useState<Omit<ProductSelectorFilters,'limit'|'offset'>>({productNo:'',fabricName:''});
 const [offset,setOffset]=useState(0);
 const [reload,setReload]=useState(0);
 const [page,setPage]=useState<LoadedPage|null>(null);
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [imageError,setImageError]=useState(false);
 const [preview,setPreview]=useState<{item:PickerProduct;thumbnail?:string}|null>(null);
 const [addedCount,setAddedCount]=useState(0);
 const firstInput=useRef<HTMLInputElement>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const results=useRef<HTMLDivElement>(null);
 const end=useRef<HTMLDivElement>(null);
 const resolveImages=useCallback<CatalogImageResolver>((ids,variant,signal)=>
  resolveImageUrls(apiFetch,ids,variant,signal),[apiFetch]);
 useEffect(()=>{
  if(!open)return;
  const picker=dialog.current;
  const previouslyFocused=document.activeElement instanceof HTMLElement?document.activeElement:null;
  picker?.showModal();
  firstInput.current?.focus({preventScroll:true});
  return ()=>{picker?.close();previouslyFocused?.focus({preventScroll:true});};
 },[open]);
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();setBusy(true);setError('');setImageError(false);
  (async()=>{
   try{
    const url=buildProductSelectorUrl(endpoint,{...filters,limit:PAGE_SIZE,offset});
    const response=await apiFetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});
    if(!response.ok){
     if(controller.signal.aborted)return;
     if(response.status===401||response.status===403){
      setPage(null);
      setPreview(null);
      throw Error(response.status===401?'登录已失效，请重新登录':'当前账号没有开单选品权限');
     }
     throw Error('产品检索失败，请重试');
    }
    let result=validateProductSelectorPage(await response.json());
    if(result.offset!==offset||result.limit!==PAGE_SIZE)throw Error('产品检索结果位置错误，请重试');
    try{result=await resolveProductSelectorThumbnails(apiFetch,result,controller.signal);}
    catch{/* Image failure leaves all returned products available for selection. */}
    if(controller.signal.aborted)return;
    const next={...result,hasMore:result.items.length>0&&offset+PAGE_SIZE<result.total};
    setPage(previous=>{
     if(view!=='grid'||offset===0||!previous||previous.offset>=offset)return next;
     const seen=new Set(previous.items.map(item=>item.id));
     return {...next,items:[...previous.items,...next.items.filter(item=>!seen.has(item.id))]};
    });
    setImageError(result.items.some(item=>item.patternImageAssetId&&!item.thumbnailUrl));
   }catch(e){
    if(!controller.signal.aborted)setError(e instanceof Error?e.message:'产品检索失败');
   }finally{if(!controller.signal.aborted)setBusy(false);}
  })();
  return ()=>controller.abort();
 },[open,filters,offset,endpoint,apiFetch,reload,view]);
 const hasMore=!!page?.hasMore&&page.offset===offset;
 useEffect(()=>{
  const marker=end.current;
  if(!open||view!=='grid'||busy||error||preview||!hasMore||!marker)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting))setOffset(offset+PAGE_SIZE);
  },{root:results.current,rootMargin:'120px 0px'});
  observer.observe(marker);
  return ()=>observer.disconnect();
 },[open,view,busy,error,preview,hasMore,offset]);
 if(!open)return null;
 const resetResults=(nextOffset=0)=>{
  setPage(null);setOffset(nextOffset);setBusy(true);setError('');setImageError(false);
  if(results.current)results.current.scrollTop=0;
 };
 const close=()=>{setPreview(null);setAddedCount(0);resetResults();onCancel();};
 const choose=(item:PickerProduct)=>{onSelect(item);close();};
 const addFromPreview=(item:PickerProduct)=>{
  onSelect(item);
  setAddedCount(count=>count+1);
  setPreview(null);
 };
 const applySearch=()=>{
  resetResults();
  setFilters({productNo:inputNo.trim(),fabricName:inputName.trim()});
 };
 const changeView=(next:SelectorView)=>{
  if(next===view)return;
  resetResults();
  setView(next);
 };
 return <dialog ref={dialog} aria-modal="true" aria-labelledby="fabric-product-selector-title"
  onCancel={event=>{event.preventDefault();close();}} onKeyDown={trapDialogTab}
  className="fixed inset-0 m-auto w-[calc(100%_-_1.5rem)] max-w-6xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl backdrop:bg-slate-950/45 sm:w-[calc(100%_-_3rem)]">
  <div className="flex h-[min(90dvh,760px)] flex-col">
   <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-2 sm:px-6">
    <div><h2 id="fabric-product-selector-title" className="text-base font-semibold text-slate-900">
     {mode==='replace'?'更换产品':'选择产品添加'}</h2>
     <p className="text-xs text-slate-500">选用后仅更新当前单据草稿</p></div>
    <DialogDismissButton onClick={close} label="关闭产品选择窗口"/>
   </header>
   <form role="search" aria-label="产品筛选" onSubmit={event=>{event.preventDefault();applySearch();}}
     className="grid shrink-0 grid-cols-2 items-end gap-2 border-b border-slate-100 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:gap-3 sm:px-6">
    <label className="min-w-0 text-xs font-semibold text-slate-600">货号
     <input ref={firstInput} value={inputNo} maxLength={160} onChange={e=>setInputNo(e.target.value)}
       placeholder="输入货号" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-sky-500 max-md:min-h-11"/></label>
    <label className="min-w-0 text-xs font-semibold text-slate-600">品名
     <input value={inputName} maxLength={255} onChange={e=>setInputName(e.target.value)}
       placeholder="输入品名" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-sky-500 max-md:min-h-11"/></label>
    <button type="submit" className="min-h-10 justify-self-start rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 max-md:min-h-11"><ActionIcon name="search"/>搜索</button>
    <div className="pattern-view-switch inline-flex items-center justify-self-end" role="group" aria-label="选品视图">
     <button type="button" aria-pressed={view==='list'} onClick={()=>changeView('list')}><List size={16} aria-hidden="true"/>列表</button>
     <button type="button" aria-pressed={view==='grid'} onClick={()=>changeView('grid')}><Grid2X2 size={16} aria-hidden="true"/>看图</button>
    </div>
   </form>
   <div ref={results} role="region" aria-label="产品搜索结果" tabIndex={0}
    className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
    {view==='list'&&imageError&&<p role="status" className="mb-3 text-xs text-slate-500">花型图片读取失败，仍可选用产品。<button type="button" onClick={()=>setReload(n=>n+1)} className="ml-2 text-sky-700 underline">重试图片</button></p>}
    {!busy&&page?.items.length===0&&<p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-600">没有找到符合条件的产品</p>}
    {!!page?.items.length&&(view==='list'?<ProductSelectorTable items={page.items} onChoose={choose}/>:
     <ul aria-label="可选产品花型" className="pattern-image-grid">
      {page.items.map(item=>{
       const assetId=item.patternImageAssetId;
       return <li key={item.id} className="pattern-image-tile">
        <ProductPatternTile productNo={item.productNo} assetId={assetId} thumbnail={item.thumbnailUrl}
         onOpen={thumbnail=>setPreview({item,thumbnail})}
         onRetry={assetId?async()=>verifyPatternThumbnail((await resolveImages([assetId],'thumbnail')).get(assetId)):undefined}/>
       </li>;
      })}
     </ul>)}
    {busy&&<p role="status" className="pattern-grid-message">正在查询产品…</p>}
    {view==='grid'&&hasMore&&<div ref={end} className="pattern-grid-end"/>}
   </div>
   {error&&<p role="alert" className="mx-4 my-2 flex shrink-0 items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 text-sm text-rose-700 sm:mx-6">
    {error}<button type="button" onClick={()=>setReload(n=>n+1)} className="min-h-10 shrink-0 px-2 underline max-md:min-h-11">重试</button>
   </p>}
   <footer className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 border-t border-slate-100 px-4 py-1 text-xs text-slate-600 sm:px-6">
    <div className="flex flex-wrap items-center gap-x-3">
     <span>{page&&`共 ${page.total} 条`}{view==='list'&&` · 第 ${Math.floor(offset/PAGE_SIZE)+1} 页`}</span>
     <span role="status" className="font-semibold text-sky-800">{addedCount>0&&`已添加 ${addedCount} 项`}</span>
    </div>
    {view==='list'&&<nav aria-label="选品分页" className="flex items-center gap-2">
     <button type="button" disabled={busy||offset===0} onClick={()=>resetResults(Math.max(0,offset-PAGE_SIZE))}
      className="min-h-10 rounded border border-slate-200 px-3 hover:bg-slate-50 disabled:opacity-40 max-md:min-h-11"><ActionIcon name="back"/>上一页</button>
     <button type="button" disabled={busy||!hasMore} onClick={()=>resetResults(offset+PAGE_SIZE)}
      className="min-h-10 rounded border border-slate-200 px-3 hover:bg-slate-50 disabled:opacity-40 max-md:min-h-11"><ActionIcon name="next"/>下一页</button>
    </nav>}
    {role==='admin'&&onRequestManual&&<button type="button"
     onClick={async()=>{const ok=await confirm({title:'切换为管理员手工录入？',message:'该行将不再关联产品库。',confirmText:'切换为手工录入'});if(ok){onRequestManual();close();}}}
     className="min-h-10 font-semibold text-amber-700 underline max-md:min-h-11"><ActionIcon name="edit"/>改为手工录入（仅管理员）</button>}
   </footer>
  </div>
  {preview&&<ProductPatternDialog item={{...preview.item,weightValue:preview.item.weight}}
   thumbnail={preview.thumbnail} resolveImages={resolveImages} onClose={()=>setPreview(null)}
   actions={<ChooseProductButton item={preview.item} onChoose={mode==='add'?addFromPreview:choose}/>}/>}
 </dialog>;
}
