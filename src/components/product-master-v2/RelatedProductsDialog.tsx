import React,{useContext,useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import {parseCatalogPage,resolveImageUrls,type CatalogPage} from './catalogModel';
import {v2Route} from './v2Navigation';
import {ProductDetailsLink} from './ProductPatternPreview';
import {V2DocumentLookupContext} from './useV2Identity';
export type RelatedProductSource={kind:'pattern'|'fabric'|'colorway';id:string;label:string};
const text=(value:string|null|undefined)=>value?.trim()||'未填写';
function RelatedPatternThumbnail({url,number,pending,hasImage,onError}:{url?:string;number:string;pending:boolean;hasImage:boolean;onError():void}){
 const [failed,setFailed]=useState(false);
 const size='h-10 w-10 rounded bg-slate-50';
 return url&&!failed?<img src={url} alt={'花型 '+number} width={40} height={40} loading="lazy"
  onError={()=>{setFailed(true);onError();}} className={size+' object-contain'}/>:
  <span aria-label={'花型 '+number+'：'+(!hasImage?'暂无图片':failed?'加载失败':pending?'加载中':'图片不可用')}
   className={size+' flex items-center justify-center border border-dashed text-center text-[10px] leading-4 text-slate-500'}>
   {!hasImage?'暂无图片':failed?'加载失败':pending?'加载中':'图片不可用'}
  </span>;
}

const relatedPageSize=20;

async function readRelatedProducts(apiFetch:typeof fetch,source:RelatedProductSource,offset:number,signal:AbortSignal){
 const field=source.kind==='pattern'?'masterId':source.kind==='colorway'?'patternColorwayId':'fabricId';
 const params=new URLSearchParams({[field==='patternColorwayId'?'colorwayId':field]:source.id,status:'all',limit:String(relatedPageSize),offset:String(offset)});
 const response=await apiFetch('/api/v2/products?'+params,{signal});
 if(!response.ok)throw Error('关联产品读取失败，请重试。');
 const page=parseCatalogPage(await response.json());
 if(page.limit!==relatedPageSize||page.offset!==offset||page.items.some(item=>item[field]!==source.id))throw Error('关联产品资料无效，请重试。');
 return page;
}

export function PatternRelatedProducts({apiFetch,colorwayId}:{apiFetch:typeof fetch;colorwayId:string}){
 const [offset,setOffset]=useState(0);
 const [retry,setRetry]=useState(0);
 const [page,setPage]=useState<CatalogPage|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  setError('');
  void readRelatedProducts(apiFetch,{kind:'colorway',id:colorwayId,label:''},offset,controller.signal).then(result=>{
   if(controller.signal.aborted)return;
   const last=Math.max(0,Math.ceil(result.total/relatedPageSize)-1)*relatedPageSize;
   if(offset>last){setOffset(last);return;}
   setPage(result);
  }).catch(cause=>{
   if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'关联产品读取失败，请重试。');
  });
  return ()=>controller.abort();
 },[apiFetch,colorwayId,offset,retry]);
 const pagePending=page?.offset!==offset;
 const loading=!error&&pagePending;
 return <section aria-label="关联产品">
  <h3 className="text-sm font-semibold">关联产品{page?'（'+page.total+'）':''}</h3>
  {loading&&<p role="status" className="mt-2 text-sm text-slate-500">正在读取关联产品…</p>}
  {error&&<p role="alert" className="mt-2 text-sm text-rose-700">{error} <button type="button" className="min-h-10 underline" onClick={()=>setRetry(n=>n+1)}>重试</button></p>}
  {page?.total===0&&<p className="mt-2 text-sm text-slate-500">暂无关联产品</p>}
  {page&&page.items.length>0&&<ul className="mt-2 max-h-[45dvh] divide-y divide-slate-100 overflow-y-auto text-sm">
   {page.items.map(item=><li key={item.id}><ProductDetailsLink item={item}>{item.productNo}</ProductDetailsLink></li>)}
  </ul>}
  {page&&page.total>relatedPageSize&&<div className="mt-2 flex items-center justify-between gap-2 text-sm">
   <button type="button" className="v2-business-button v2-business-touch" disabled={pagePending||offset===0}
    onClick={()=>setOffset(n=>Math.max(0,n-relatedPageSize))}>上一页</button>
   <button type="button" className="v2-business-button v2-business-touch" disabled={pagePending||offset+relatedPageSize>=page.total}
    onClick={()=>setOffset(n=>n+relatedPageSize)}>下一页</button>
  </div>}
 </section>;
}

export function RelatedProductsDialog({apiFetch,source,onClose,showActions=false}:{
 apiFetch:typeof fetch;source:RelatedProductSource;onClose():void;showActions?:boolean;
}){
 const canQueryDocuments=useContext(V2DocumentLookupContext);
 const dialog=useRef<HTMLDialogElement>(null);
 const [offset,setOffset]=useState(0),[retry,setRetry]=useState(0);
 const [data,setData]=useState<CatalogPage|null>(null),[error,setError]=useState('');
 const [imageUrls,setImageUrls]=useState(new Map<string,string>()),[imagePending,setImagePending]=useState(false),[imageError,setImageError]=useState(false),[imageRetry,setImageRetry]=useState(0);

 useEffect(()=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const element=dialog.current;element?.showModal();
  return()=>{element?.close();previous?.focus({preventScroll:true});};
 },[]);
 useEffect(()=>{
  if(!showActions)return;
  const refresh=()=>setRetry(n=>n+1);
  window.addEventListener('focus',refresh);
  return()=>window.removeEventListener('focus',refresh);
 },[showActions]);
 useEffect(()=>{
  const controller=new AbortController();setData(null);setError('');
  void (async()=>{try{
   const page=await readRelatedProducts(apiFetch,source,offset,controller.signal);
   if(controller.signal.aborted)return;
   const last=page.total?Math.floor((page.total-1)/20)*20:0;
   if(offset>last){setOffset(last);return;}setData(page);
  }catch(cause){if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'关联产品读取失败，请重试。');}})();
  return()=>controller.abort();
 },[apiFetch,source.kind,source.id,offset,retry]);
 useEffect(()=>{
  const controller=new AbortController();setImageUrls(new Map());setImageError(false);
  const ids=[...new Set(data?.items.map(item=>item.patternImageAssetId).filter((id):id is string=>Boolean(id))??[])];
  setImagePending(ids.length>0);
  if(ids.length)void resolveImageUrls(apiFetch,ids,'thumbnail',controller.signal).then(urls=>{
   if(controller.signal.aborted)return;
   setImageUrls(urls);setImageError(ids.some(id=>!urls.has(id)));
  }).catch(()=>{if(!controller.signal.aborted)setImageError(true);})
   .finally(()=>{if(!controller.signal.aborted)setImagePending(false);});
  return()=>controller.abort();
 },[apiFetch,data,imageRetry]);
 const kind=source.kind==='pattern'?'花型':source.kind==='colorway'?'配色':'面料';
 return <dialog ref={dialog} aria-label={kind+'关联产品 '+source.label} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}
  onKeyDown={event=>{
   if(event.key!=='Tab')return;
   const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],[tabindex="0"]'));
   const first=controls[0],last=controls.at(-1);
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }}
  className="m-auto max-h-[90dvh] w-[min(94vw,1000px)] max-w-none overflow-auto rounded-xl border border-slate-300 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-black/40 sm:p-5">
  <header className="mb-4 flex items-start justify-between gap-3">
   <div className="min-w-0"><h2 className="text-base font-semibold">关联产品</h2><p className="mt-1 break-words text-sm text-slate-600">{kind} · {source.label}</p></div>
   <button type="button" autoFocus onClick={onClose} aria-label="关闭关联产品" title="关闭" className="v2-icon-button shrink-0"><X size={18} aria-hidden="true"/></button>
  </header>
  {error?<div role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}<button type="button" onClick={()=>setRetry(n=>n+1)} className="ml-3 underline">重试</button></div>:
   !data?<p role="status" className="py-8 text-center text-sm text-slate-500">正在读取关联产品…</p>:<>
   <p role="status" className="mb-3 text-sm text-slate-600">共 {data.total} 个产品</p>
   {imageError&&<p role="alert" className="mb-3 text-xs text-slate-600">缩略图暂不可用
    <button type="button" onClick={()=>setImageRetry(n=>n+1)} className="ml-2 rounded px-2 py-1 text-blue-800 underline focus-visible:outline-2 focus-visible:outline-blue-700">重试缩略图</button>
   </p>}
   {!data.items.length?<p className="py-10 text-center text-sm text-slate-500">暂无关联产品</p>:
   <div className="max-h-[58dvh] overflow-auto rounded-lg border border-slate-200" tabIndex={0} aria-label="关联产品明细">
    <table className="w-full table-fixed text-left text-sm sm:min-w-[680px]">
     <colgroup className="hidden sm:table-column-group"><col className="w-16"/><col className="w-[22%]"/><col className="w-[17%]"/><col/></colgroup>
     <thead className="sticky top-0 hidden bg-slate-50 text-xs text-slate-600 sm:table-header-group"><tr>{['花型图','货号','花型编号','面料详细信息'].map(label=><th key={label} className="border-b p-3 font-medium">{label}</th>)}</tr></thead>
     <tbody className="block sm:table-row-group">{data.items.map(item=>{
      const fabricInfo=[item.fabricNo,item.fabricName,text(item.composition),
       item.weightValue===null?'未填写':item.weightValue+' '+(item.weightUnit??''),
       item.widthCm===null?'未填写':item.widthCm+' cm',text(item.fabricRemark)].join(' · ');
      return <tr key={item.id} className="grid grid-cols-[52px_minmax(0,1fr)] border-b border-slate-200 align-middle last:border-0 sm:table-row">
       <td className="row-span-3 block self-center py-1.5 pl-3 sm:table-cell sm:px-3">
        <RelatedPatternThumbnail key={item.patternImageAssetId+':'+imageRetry+':'+imageUrls.get(item.patternImageAssetId??'')} number={item.masterNo+'-'+item.colorwayNo}
         hasImage={Boolean(item.patternImageAssetId)} pending={imagePending} url={imageUrls.get(item.patternImageAssetId??'')} onError={()=>setImageError(true)}/>
       </td>
       <td title={item.productNo} className="col-start-2 block min-w-0 overflow-x-auto whitespace-nowrap px-3 pb-0 pt-2 font-semibold sm:table-cell sm:py-2">{item.productNo}</td>
       <td className="col-start-2 block min-w-0 overflow-x-auto whitespace-nowrap px-3 py-0.5 text-xs text-slate-600 sm:table-cell sm:py-2"><span className="mr-2 sm:hidden">花型</span>{item.masterNo}-{item.colorwayNo}</td>
       <td className="col-start-2 block min-w-0 px-3 pb-2 pt-1 sm:table-cell sm:py-2">
        <div tabIndex={0} aria-label="面料信息，可左右滚动" title={fabricInfo}
         className="overflow-x-auto whitespace-nowrap text-xs leading-5 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-blue-700">{fabricInfo}</div>
        {showActions&&<div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
         {showActions&&(item.hasOrderReference&&canQueryDocuments?<a target="_blank" rel="noopener" className="font-medium text-blue-800 underline"
          href={v2Route('documents',{productId:item.id,refNo:item.productNo})}>查看关联单据</a>:
          <span className="text-slate-600">{item.hasOrderReference===true?'请联系管理员核对关联单据':item.hasOrderReference===false?'未被单据引用':'单据关联待确认'}</span>)}
         <a target="_blank" rel="noopener" className="text-blue-800 underline"
          href={v2Route('products',{productId:item.id,refNo:item.productNo,status:'all'})}>去产品库处理</a>
        </div>}
       </td>
      </tr>;
     })}</tbody>
    </table>
   </div>}
   <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
    <span>第 {Math.floor(offset/20)+1} / {Math.max(1,Math.ceil(data.total/20))} 页</span>
    <div className="flex gap-2"><button type="button" disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-20))} className="min-h-10 rounded-lg border px-3 py-2 disabled:opacity-40 max-md:min-h-11">上一页</button>
     <button type="button" disabled={offset+20>=data.total} onClick={()=>setOffset(n=>n+20)} className="min-h-10 rounded-lg border px-3 py-2 disabled:opacity-40 max-md:min-h-11">下一页</button></div>
   </footer>
  </>}
 </dialog>;
}
