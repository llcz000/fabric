import React,{useEffect,useRef,useState} from 'react';
import {ProductFormHeader} from './ProductFormHeader';
import {useV2LeaveProtection} from './useV2LeaveProtection';
import {FabricSearchSelect} from './FabricSearchSelect';
import type {ProductUpload} from './ProductEditorImageTabs';
import type {ProductExtras} from './productBatchModel';
import {fetchColorwayChoices,type ProductPatternChoice} from './productEditorModel';
import type {FabricCatalogItem} from './fabricModel';
import {ProductChoiceDialog} from './ProductChoiceDialog';
import {BatchRejectedError,loadBatchMasterVersions,previewProductBatch,saveProductBatch,toggleBatchVersion,type BatchPreviewItem,type BatchSaveResult} from './productBatchModel';
import {useConfirm} from '../ui/ConfirmDialog';
import {BatchGeneratedProductDetails} from './BatchGeneratedProductDetails';
import {BatchSelectedColorways} from './BatchSelectedColorways';
import {resolveImageUrls} from './catalogModel';

/** One fabric for up to twenty colorways, each with independent image lists. */
export function ProductBatchCreateV2({apiFetch,onCancel,onSaved,initialMasterId,initialPatternId,initialPatternNo,onUploadImage}:{
 apiFetch:typeof fetch;initialMasterId?:string;initialPatternId?:string;initialPatternNo?:string;
 onUploadImage?:ProductUpload;onCancel():void;onSaved(result:BatchSaveResult):void;
}){
 const confirm=useConfirm(),workingRef=useRef(false);
 const [versions,setVersions]=useState<ProductPatternChoice[]>([]),[fabric,setFabric]=useState<FabricCatalogItem|null>(null);
 const [selection,setSelection]=useState<ProductPatternChoice[]|null>(null);
 const [selectionError,setSelectionError]=useState('');
 const [drafts,setDrafts]=useState<Record<string,ProductExtras>>({});
 const [uploading,setUploading]=useState(false);
 const [preview,setPreview]=useState<BatchPreviewItem[]|null>(null),[result,setResult]=useState<BatchSaveResult|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false);
 const [preparing,setPreparing]=useState(Boolean(initialMasterId||initialPatternId)),[checking,setChecking]=useState(false);
 const [retry,setRetry]=useState(0);
 useV2LeaveProtection(!result&&(versions.length>0||!!fabric||!!selection?.length),busy||uploading);
 const lookupRev=useRef(0),thumbnailCache=useRef(new Map<string,string>());
 const [thumbnailUrls,setThumbnailUrls]=useState<Map<string,string>>(new Map());
 const [failedImageIds,setFailedImageIds]=useState<Set<string>>(new Set());
 useEffect(()=>{
  if(!initialMasterId&&!initialPatternId)return;
  const controller=new AbortController();
  const load=async()=>{
   if(initialMasterId)return loadBatchMasterVersions(apiFetch,initialMasterId);
   const data=await fetchColorwayChoices(apiFetch,initialPatternNo??'',controller.signal);
   const match=data.items.find(v=>v.id===initialPatternId&&v.patternNo===initialPatternNo);
   if(!match)throw Error('预选配色不可用，请重新选择');
   return [match];
  };
  load().then(items=>{if(!controller.signal.aborted)setVersions(items);})
   .catch(()=>{if(!controller.signal.aborted)setError('预选配色不可用，请重新选择');})
   .finally(()=>{if(!controller.signal.aborted)setPreparing(false);});
  return ()=>controller.abort();
 },[apiFetch,initialMasterId,initialPatternId,initialPatternNo]);
 useEffect(()=>{
  const revision=++lookupRev.current;
  setPreview(null);setChecking(false);
  if(!fabric||!versions.length||versions.length>20||preparing||result)return;
  let canceled=false;
  const timer=setTimeout(()=>{
   setChecking(true);
   previewProductBatch(apiFetch,versions,fabric).then(items=>{if(!canceled&&lookupRev.current===revision){setPreview(items);setError('');}})
    .catch(e=>{if(!canceled&&lookupRev.current===revision)setError(e instanceof Error?e.message:'自动核对失败');})
    .finally(()=>{if(!canceled&&lookupRev.current===revision)setChecking(false);});
  },180);
  return ()=>{canceled=true;clearTimeout(timer);};
 },[apiFetch,versions,fabric,preparing,result,retry]);
 useEffect(()=>{
  const ids=[...new Set(versions.map(item=>item.patternImageAssetId).filter((id):id is string=>Boolean(id)))];
  const current=()=>new Map(ids.filter(id=>thumbnailCache.current.has(id))
   .map(id=>[id,thumbnailCache.current.get(id)!] as const));
  setThumbnailUrls(current());
  const missing=ids.filter(id=>!thumbnailCache.current.has(id));
  if(!missing.length)return;
  const controller=new AbortController();let active=true;
  void (async()=>{
   for(let start=0;start<missing.length;start+=100){
    try{
     const batch=await resolveImageUrls(apiFetch,missing.slice(start,start+100),'thumbnail',controller.signal);
     if(!active||controller.signal.aborted)return;
     for(const [id,url] of batch)thumbnailCache.current.set(id,url);
     setThumbnailUrls(current());
    }catch{/* Thumbnail failure only affects the placeholder, not selected colorways. */}
    if(!active||controller.signal.aborted)return;
   }
  })();
  return ()=>{active=false;controller.abort();};
 },[apiFetch,versions]);
 const invalidate=()=>{setPreview(null);setError('');setUncertain(false);};
 const hasContent=(v:ProductExtras)=>!!v.remark.trim()||Object.values(v.images).some(group=>group.length>0);
 const discard=()=>confirm({title:'放弃对应产品的图片和备注？',message:'本次更改会移除已填写的产品资料。',confirmText:'确认更改',danger:true});
 const applySelection=async(next:ProductPatternChoice[])=>{
  const retained=Object.entries(drafts).filter(([id])=>next.some(v=>v.id===id));
  if(Object.entries(drafts).some(([id,v])=>!next.some(x=>x.id===id)&&hasContent(v))&&!await discard())return;
  setDrafts(Object.fromEntries(retained));setVersions(next);setSelection(null);invalidate();
 };
 const toggle=(item:ProductPatternChoice)=>{
  if(!selection)return;
  try{setSelection(toggleBatchVersion(selection,item));setSelectionError('');}
  catch(e){setSelectionError(e instanceof Error?e.message:'无法选择配色');}
 };
 const selectFabric=async(item:FabricCatalogItem)=>{
  if(item.id===fabric?.id)return;
  if(Object.values(drafts).some(hasContent)&&!await discard())return;
  setDrafts({});setFabric(item);invalidate();
 };
 const run=async(action:()=>Promise<void>)=>{
  if(workingRef.current)return;workingRef.current=true;setBusy(true);setError('');
  try{await action();}catch(e){setError(e instanceof Error?e.message:'产品批量操作失败');}
  finally{workingRef.current=false;setBusy(false);}
 };
 
 const doSave=()=>void run(async()=>{
  if(!preview||uncertain||checking||uploading||versions.length>20||!pending)return;
  const details=preview.flatMap(({patternColorwayId:colorwayId,existing})=>{
   const row=drafts[colorwayId];
   return !existing&&row&&hasContent(row)?[{colorwayId,...row}]:[];
  });
  if(details.some(v=>/[\p{Cc}\p{Cf}]/u.test(v.remark.replace(/\r?\n/g,''))))throw Error('产品备注含有不支持的控制字符，请修改后保存。');
  try{
   const saved=await saveProductBatch(apiFetch,versions,fabric,details);
   setResult(saved);onSaved(saved);
  }catch(e){
   if(!(e instanceof BatchRejectedError))setUncertain(true);
   else if(e.status===409)setPreview(null);
   throw e;
  }
 });
 const leave=async()=>{
  if(busy)return;
  if(!result&&(versions.length>0||fabric)){
   if(!await confirm({title:'放弃新增草稿？',message:'当前选择尚未保存。',confirmText:'放弃',danger:true}))return;
  }
  onCancel();
 };
 const pending=preview?.filter(x=>!x.existing).length??0;
 const locked=busy||uploading||preparing||uncertain||!!result;
 const hint=versions.length>20?'请移除多余配色，每批最多 20 个':!versions.length?'请选择花型配色':!fabric?'请选择面料':error&&!preview?'核对失败':!preview?'正在核对组合…':pending===0?'全部组合已存在，无需新增':'预计新增 '+pending+' 个，跳过 '+(preview.length-pending)+' 个';
 return <section aria-label="新增产品" className="prd-form">
  <ProductFormHeader mode="create"/>
  <div className="prd-pair prd-batch">
   <section>
    <div className="prd-row"><h2>花型配色 <small>{versions.length} / 20</small></h2>
     <button type="button" disabled={locked} onClick={()=>{setSelectionError('');setSelection(versions);}} className="prd-outline">勾选花型配色</button>
    </div>
    {preparing?<p role="status">正在带入花型的全部配色…</p>:null}
    {versions.length>20?<p role="alert">共 {versions.length} 个配色，请移除部分配色后分批创建。</p>:null}
    {versions.length?<BatchSelectedColorways items={versions} urls={thumbnailUrls}
     failedIds={failedImageIds} onImageError={id=>setFailedImageIds(previous=>new Set(previous).add(id))}
     onRemove={item=>void applySelection(versions.filter(v=>v.id!==item.id))} disabled={locked}/>:!preparing&&<p className="prd-help">可一次选中整款花型，也可跨花型勾选配色。</p>}
   </section>
   <section>
    <h2>面料</h2>
    <FabricSearchSelect apiFetch={apiFetch} fabric={fabric} disabled={locked} onSelect={selectFabric}/>
    {fabric?<p className="prd-help">{[fabric.composition,fabric.weightValue==null?'':fabric.weightValue+' '+(fabric.weightUnit??''),fabric.widthValue==null?'':fabric.widthValue+' cm'].filter(Boolean).join(' · ')}</p>:
     <p className="prd-help">所选配色使用同一种面料。</p>}
   </section>
  </div>
  <section className="prd-panel">
   <div className="prd-row"><h2>产品预览</h2><small>已有组合自动跳过，产品图片可后补</small></div>
   {preview&&fabric?<BatchGeneratedProductDetails items={preview} fabric={fabric} versions={versions}
     editor={{drafts,apiFetch,upload:onUploadImage,locked,onBusy:setUploading,update:(id,next)=>setDrafts(prev=>({...prev,[id]:next}))}}/>:<p className="prd-help">{hint}</p>}
  </section>
  {uncertain&&!busy?<p role="alert">提交结果尚未确认，请返回产品库核实，避免重复操作。</p>:null}
  {error&&!selection?<p role="alert">{error} {fabric&&versions.length>0&&!preview&&!locked&&<button type="button" onClick={()=>{setError('');setRetry(v=>v+1);}}>重新核对</button>}</p>:null}
  <footer className="prd-footer">
   <span role="status">已选 {versions.length} 个配色　{hint}</span>
   <button type="button" disabled={busy||uploading} onClick={()=>void leave()} className="prd-outline">取消</button>
   <button type="button" disabled={locked||checking||pending===0||versions.length>20} onClick={doSave} className="prd-primary">{busy?'正在创建…':'保存产品'}</button>
  </footer>
  {selection&&<ProductChoiceDialog type="pattern" apiFetch={apiFetch} onClose={()=>setSelection(null)}
   onConfirm={()=>void applySelection(selection)} onChooseMaster={async id=>{
    const all=await loadBatchMasterVersions(apiFetch,id);
    if(!all.length)throw Error('该花型暂无可选配色');
    const other=selection.filter(v=>v.masterId!==id);
    const first=selection.findIndex(v=>v.masterId===id);
    const merged=[...other];
    merged.splice(first<0?other.length:first,0,...all);
    if(merged.length>20)throw Error('整款加入后共 '+merged.length+' 个配色，每批最多20个，请逐项勾选。');
    setSelection(merged);setSelectionError('');
   }} onChooseVersion={toggle} onChooseFabric={selectFabric} selectionError={selectionError}
   multiSelectVersionIds={selection.map(v=>v.id)}/>}
 </section>;
}
