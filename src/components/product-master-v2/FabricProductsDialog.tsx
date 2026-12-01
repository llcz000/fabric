import {useCallback,useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import './patternWorkspace.css';
import {parseCatalogPage,resolveImageUrls,type CatalogProduct} from './catalogModel';
import type {FabricCatalogItem} from './fabricModel';
import {ProductDetailsLink,ProductPatternDialog} from './ProductPatternPreview';
import {ProductCatalogGrid} from './ProductCatalogGrid';
import {trapDialogTab} from './PatternPreviewDialog';
import type {CatalogImageResolver} from './ProductImageTabs';

const batchSize=40;
const messages={
 label:'关联产品花型',
 empty:'暂无关联产品',
 loading:'正在读取关联产品…',
 error:'关联产品读取失败，请重试。',
};
type Preview={product:CatalogProduct;thumbnail?:string};

export function FabricProductsDialog({apiFetch,fabric,onClose}:{apiFetch:typeof fetch;fabric:FabricCatalogItem;onClose():void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [total,setTotal]=useState<number|null>(null);
 const [preview,setPreview]=useState<Preview|null>(null);
 const resolveImages=useCallback<CatalogImageResolver>((ids,variant,signal)=>resolveImageUrls(apiFetch,ids,variant,signal),[apiFetch]);
 const loadPage=useCallback(async(offset:number,signal:AbortSignal)=>{
  const params=new URLSearchParams({fabricId:fabric.id,status:'all',limit:String(batchSize),offset:String(offset)});
  const response=await apiFetch('/api/v2/products?'+params,{signal});
  if(!response.ok)throw Error(messages.error);
  const page=parseCatalogPage(await response.json());
  if(page.items.some(item=>item.fabricId!==fabric.id))throw Error('关联产品资料无效，请重试。');
  return page;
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

 return <>
  <dialog ref={dialog} aria-label={'面料关联产品 '+fabric.fabricNo}
   onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}
   onKeyDown={trapDialogTab}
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
    <ProductCatalogGrid loadPage={loadPage} batchSize={batchSize} imageResolver={resolveImages}
     scrollRoot={dialog} paused={!!preview} onTotal={setTotal} messages={messages}
     onPreview={(product,thumbnail)=>setPreview({product,thumbnail})}/>
   </div>
  </dialog>
  {preview&&<ProductPatternDialog item={{...preview.product,remark:undefined}} thumbnail={preview.thumbnail}
    resolveImages={resolveImages} onClose={()=>setPreview(null)}
    actions={<ProductDetailsLink item={preview.product}>查看产品</ProductDetailsLink>}/>}
 </>;
}
