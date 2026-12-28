import {Fragment,useState} from 'react';
import type {FabricCatalogItem} from './fabricModel';
import type {BatchPreviewItem,ProductExtras} from './productBatchModel';
import {ProductDetailsLink} from './ProductPatternPreview';
import {ProductMediaEditor,type ProductUpload} from './ProductEditorImageTabs';
import {emptyProductDraft} from './productEditorModel';

export function BatchGeneratedProductDetails({items,fabric,versions,editor}:{
 versions?:{id:string;patternNo:string}[];items:BatchPreviewItem[];fabric:FabricCatalogItem;
 editor?:{drafts:Record<string,ProductExtras>;update(id:string,next:ProductExtras):void;
  apiFetch:typeof fetch;upload?:ProductUpload;locked:boolean;onBusy(value:boolean):void};
}){
 const [open,setOpen]=useState<string>();
 const remark=fabric.remark?.trim();
 const columns=['花型配色','产品货号','面料品号','品名','成分','克重','门幅',...(remark?['面料备注']:[]),'状态','图片与备注'];
 return <div className="prd-table-wrap">
  <table className="prd-preview" aria-label="自动生成产品信息明细">
   <thead><tr>{columns.map(title=><th key={title} scope="col">{title}</th>)}</tr></thead>
   <tbody>{items.map(item=>{
    const id=item.patternColorwayId;
    const draft=editor?.drafts[id]??{remark:'',images:emptyProductDraft().images};
    const count=Object.values(draft.images).flat().length;
    const expanded=open===id;
    return <Fragment key={id}>
     <tr aria-label={'产品 '+item.productNo+' 预览'}>
      <td>{versions?.find(v=>v.id===id)?.patternNo}</td>
      <td><strong>{item.productNo}</strong></td>
      <td>{fabric.fabricNo}</td><td>{fabric.fabricName}</td>
      <td className="break-words">{fabric.composition?.trim()||'未填写'}</td>
      <td>{fabric.weightValue===null?'未填写':fabric.weightValue+' '+(fabric.weightUnit??'')}</td>
      <td>{fabric.widthValue===null?'未填写':fabric.widthValue+' cm'}</td>
      {remark&&<td className="whitespace-pre-wrap break-words">{remark}</td>}
      <td className={item.existing?'text-amber-700':'text-emerald-700'}>{item.existing?'已存在，跳过':'待创建'}</td>
      <td>{item.existing?item.id&&<ProductDetailsLink item={{id:item.id,productNo:item.productNo}}>查看已有产品</ProductDetailsLink>:
       editor&&<button type="button" disabled={editor.locked} aria-expanded={expanded} onClick={()=>setOpen(expanded?undefined:id)}>
        {expanded?'收起':count?'产品图片 ('+count+')':'添加图片'}{draft.remark.trim()?' · 已备注':expanded?'':' / 备注'}
       </button>}</td>
     </tr>
     {expanded&&editor&&!item.existing&&<tr><td colSpan={columns.length} className="prd-expanded">
      <ProductMediaEditor apiFetch={editor.apiFetch} images={draft.images} canManage upload={editor.upload}
       disabled={editor.locked} onBusy={editor.onBusy} onChange={images=>editor.update(id,{...draft,images})}/>
      <label>产品备注<textarea rows={2} maxLength={5000} className="mt-1 w-full p-2" value={draft.remark}
       disabled={editor.locked} onChange={e=>editor.update(id,{...draft,remark:e.target.value})}/></label>
     </td></tr>}
    </Fragment>;
   })}</tbody>
  </table>
 </div>;
}
