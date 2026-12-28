import {useCallback,useEffect,useRef,useState} from 'react';
import type {FabricCatalogItem} from './fabricModel';
import type {BatchPreviewItem,ProductExtras} from './productBatchModel';
import {ProductPatternDialog} from './ProductPatternPreview';
import {PatternPreviewDialog,trapDialogTab} from './PatternPreviewDialog';
import {ProductImageTabs,type CatalogImageResolver} from './ProductImageTabs';
import {resolveImageUrls} from './catalogModel';
import {X,ChevronLeft,ChevronRight} from 'lucide-react';
import {ProductMediaEditor,type ProductUpload} from './ProductEditorImageTabs';
import {emptyProductDraft,loadProductForEdit,type ProductEditorDetails} from './productEditorModel';

type PreviewProps={
 versions?:{id:string;patternNo:string}[];items:BatchPreviewItem[];fabric:FabricCatalogItem;
 editor?:{drafts:Record<string,ProductExtras>;update(id:string,next:ProductExtras):void;
  apiFetch:typeof fetch;upload?:ProductUpload;locked:boolean;onBusy(value:boolean):void};
};
export function BatchGeneratedProductDetails({items,fabric,versions,editor}:PreviewProps){
 const [existing,setExisting]=useState<{id:string;productNo:string}>();
 const [open,setOpen]=useState<string>();
 const remark=fabric.remark?.trim();
 const columns=['花型配色','产品货号','面料品号','品名','成分','克重','门幅',...(remark?['面料备注']:[]),'状态','图片与备注'];
 return <div className="prd-table-wrap">
  <table className="prd-preview" aria-label="自动生成产品信息明细">
   <thead><tr>{columns.map(title=><th key={title} scope="col">{title}</th>)}</tr></thead>
   <tbody>{items.map(item=>{
    const id=item.patternColorwayId;
    const draft=editor?.drafts[id];
    const count=draft?Object.values(draft.images).flat().length:0;
    const expanded=open===id;
    return <tr key={id} data-current={expanded} aria-label={'产品 '+item.productNo+' 预览'}>
      <td>{versions?.find(v=>v.id===id)?.patternNo}</td>
      <td><strong>{item.productNo}</strong></td>
      <td>{fabric.fabricNo}</td><td>{fabric.fabricName}</td>
      <td className="break-words">{fabric.composition?.trim()||'未填写'}</td>
      <td>{fabric.weightValue===null?'未填写':fabric.weightValue+' '+(fabric.weightUnit??'')}</td>
      <td>{fabric.widthValue===null?'未填写':fabric.widthValue+' cm'}</td>
      {remark&&<td className="whitespace-pre-wrap break-words">{remark}</td>}
      <td className={item.existing?'text-amber-700':'text-emerald-700'}>{item.existing?'已存在，跳过':'待创建'}</td>
      <td>{item.existing?item.id&&editor&&<button type="button" aria-haspopup="dialog"
       onClick={()=>setExisting({id:item.id!,productNo:item.productNo})}>查看已有产品</button>:
       editor&&<button type="button" disabled={editor.locked} aria-expanded={expanded} aria-haspopup="dialog"
        onClick={()=>setOpen(id)}>
        {count?'产品图片 ('+count+')':'添加图片'}{draft?.remark.trim()?' · 已备注':' / 备注'}
       </button>}</td>
     </tr>;
   })}</tbody>
  </table>
  {existing&&editor&&<ExistingProduct item={existing} apiFetch={editor.apiFetch} onClose={()=>setExisting(undefined)}/>}
  {open&&editor&&<MediaDrawer items={items.filter(v=>!v.existing)} fabric={fabric} versions={versions}
   editor={editor} id={open} select={setOpen} close={()=>setOpen(undefined)}/>}
 </div>;
}

function ExistingProduct({item,apiFetch,onClose}:{item:{id:string;productNo:string};apiFetch:typeof fetch;onClose():void}){
 const [data,setData]=useState<ProductEditorDetails>();
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0),[photos,setPhotos]=useState(false);
 const resolve=useCallback<CatalogImageResolver>((ids,variant,signal)=>resolveImageUrls(apiFetch,ids,variant,signal),[apiFetch]);
 useEffect(()=>{
  const ctrl=new AbortController();
  setFailed(false);
  loadProductForEdit(apiFetch,item.id,ctrl.signal).then(product=>{
   if(product.id!==item.id||product.productNo!==item.productNo)throw Error('产品已变更');
   if(!ctrl.signal.aborted)setData(product);
  }).catch(()=>{if(!ctrl.signal.aborted)setFailed(true);});
  return ()=>ctrl.abort();
 },[apiFetch,item,retry]);
 if(!data)return <PatternPreviewDialog title={'产品详情 · '+item.productNo} onClose={onClose}>
  {failed?<p role="alert">无法读取当前货号，请重新核对。 <button type="button" onClick={()=>setRetry(n=>n+1)}>重试</button></p>:<p role="status">正在读取产品详情…</p>}
 </PatternPreviewDialog>;
 return <>
  <ProductPatternDialog title={'产品详情 · '+item.productNo} item={data} resolveImages={resolve} onClose={onClose}
   actions={<button type="button" className="prd-outline" onClick={()=>setPhotos(true)}>查看产品图</button>}/>
  {photos&&<PatternPreviewDialog title={'产品图片 · '+item.productNo} onClose={()=>setPhotos(false)}>
   <ProductImageTabs images={data.images} resolveImages={resolve}/>
  </PatternPreviewDialog>}
 </>;
}

function MediaDrawer({items,fabric,versions,editor,id,select,close}:PreviewProps&{
 editor:NonNullable<PreviewProps['editor']>;id:string;select(value:string):void;close():void;
}){
 const ref=useRef<HTMLDialogElement>(null);
 const index=items.findIndex(item=>item.patternColorwayId===id);
 const draft=editor.drafts[id]??{remark:'',images:emptyProductDraft().images};
 const busy=editor.locked;
 useEffect(()=>{
  const dialog=ref.current,previous=document.activeElement;
  dialog?.showModal();
  return ()=>{
   dialog?.close();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[]);
 if(index<0)return null;
 return <dialog ref={ref} aria-label="图片与备注" className="prd-drawer" onKeyDown={trapDialogTab}
  onCancel={event=>{event.preventDefault();if(!busy)close();}}
  onClick={event=>{if(!busy&&event.target===event.currentTarget&&event.clientX<event.currentTarget.getBoundingClientRect().left)close();}}>
  <header>
   <div aria-live="polite"><h2>{items[index].productNo}</h2>
    <p>{versions?.find(v=>v.id===id)?.patternNo} · {fabric.fabricName}</p>
   </div>
   <button type="button" aria-label="关闭图片与备注" disabled={busy} onClick={close}><X size={20}/></button>
  </header>
  <div key={id} className="prd-drawer-body">
   <ProductMediaEditor apiFetch={editor.apiFetch} images={draft.images} canManage upload={editor.upload}
    disabled={busy} onBusy={editor.onBusy} onChange={images=>editor.update(id,{...draft,images})}/>
   <label>产品备注<textarea rows={3} maxLength={5000} className="mt-2 w-full p-2" value={draft.remark}
    disabled={busy} onChange={e=>editor.update(id,{...draft,remark:e.target.value})}/></label>
  </div>
  <footer>
   <small>{busy?'上传中…':'随新增产品一起保存'}</small>
   {items.length>1&&<div>
    <button type="button" disabled={busy||index===0} onClick={()=>select(items[index-1].patternColorwayId)}><ChevronLeft size={16}/>上一个</button>
    <span>{index+1} / {items.length}</span>
    <button type="button" disabled={busy||index===items.length-1} onClick={()=>select(items[index+1].patternColorwayId)}>下一个<ChevronRight size={16}/></button>
   </div>}
   <button type="button" className="prd-primary" disabled={busy} onClick={close}>完成</button>
  </footer>
 </dialog>;
}
