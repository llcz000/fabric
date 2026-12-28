import React,{useEffect,useRef,useState} from 'react';
import {ProductFormHeader} from './ProductFormHeader';
import {useV2LeaveProtection} from './useV2LeaveProtection';
import {ProductFabricChoiceContent} from './ProductChoiceDialog';
import type {ProductPatternChoice} from './productEditorModel';
import type {FabricCatalogItem} from './fabricModel';
import {ProductChoiceDialog} from './ProductChoiceDialog';
import {loadBatchMasterVersions,previewProductBatch,saveProductBatch,toggleBatchVersion,type BatchPreviewItem,type BatchSaveResult} from './productBatchModel';
import {useConfirm} from '../ui/ConfirmDialog';
import {BatchGeneratedProductDetails} from './BatchGeneratedProductDetails';
import {BatchSelectedColorways} from './BatchSelectedColorways';
import {resolveImageUrls} from './catalogModel';

/** One fabric for up to twenty colorways, each with independent image lists. */
export function ProductBatchCreateV2({apiFetch,onCancel,onSaved,initialMasterId,onSingle}:{onSingle?():void;apiFetch:typeof fetch;initialMasterId?:string;onCancel():void;onSaved(result:BatchSaveResult):void}){
 const confirm=useConfirm(),workingRef=useRef(false);
 const [versions,setVersions]=useState<ProductPatternChoice[]>([]),[fabric,setFabric]=useState<FabricCatalogItem|null>(null);
 const [chooser,setChooser]=useState<'pattern'|'fabric'|null>(null);
 const [preview,setPreview]=useState<BatchPreviewItem[]|null>(null),[result,setResult]=useState<BatchSaveResult|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false);
 const [preparing,setPreparing]=useState(Boolean(initialMasterId)),[checking,setChecking]=useState(false);
 const [retry,setRetry]=useState(0);
 useV2LeaveProtection(!result&&(versions.length>0||!!fabric),busy);
 const lookupRev=useRef(0),thumbnailCache=useRef(new Map<string,string>());
 const [thumbnailUrls,setThumbnailUrls]=useState<Map<string,string>>(new Map());
 const [failedImageIds,setFailedImageIds]=useState<Set<string>>(new Set());
 useEffect(()=>{if(!initialMasterId)return;let canceled=false;
  loadBatchMasterVersions(apiFetch,initialMasterId).then(items=>{if(!canceled){setVersions(items);setPreparing(false);}})
  .catch(e=>{if(!canceled){setError(e instanceof Error?e.message:'花型配色加载失败');setPreparing(false);}});
  return ()=>{canceled=true;};
 },[apiFetch,initialMasterId]);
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
 const toggle=(item:ProductPatternChoice)=>{
  if(busy)return;
  // Validate in the event handler: updater callbacks run during React rendering,
  // where this try/catch cannot intercept a selection-limit exception.
  try{setVersions(toggleBatchVersion(versions,item));invalidate();}
  catch(e){setError(e instanceof Error?e.message:'无法选择配色');}
 };
 const selectFabric=(item:FabricCatalogItem)=>{setFabric(item);invalidate();setChooser(null);};
 const run=async(action:()=>Promise<void>)=>{
  if(workingRef.current)return;workingRef.current=true;setBusy(true);setError('');
  try{await action();}catch(e){setError(e instanceof Error?e.message:'产品批量操作失败');}
  finally{workingRef.current=false;setBusy(false);}
 };
 
 const doSave=()=>void run(async()=>{
  if(!preview||uncertain||checking||versions.length>20)return;
  setUncertain(true);
  const saved=await saveProductBatch(apiFetch,versions,fabric);
  setResult(saved);setUncertain(false);onSaved(saved);
 });
 const leave=async(next=onCancel)=>{
  if(busy)return;
  if(!result&&(versions.length>0||fabric)){
   if(!await confirm({title:'放弃批量新增草稿？',message:'当前选择尚未保存。',confirmText:'放弃',danger:true}))return;
  }
  next();
 };
 const pending=preview?.filter(x=>!x.existing).length??0;
 const locked=busy||preparing||uncertain||!!result;
 const hint=versions.length>20?'请移除多余配色，每批最多 20 个':!versions.length?'请选择花型配色':!fabric?'请选择面料':error?'核对失败':!preview?'正在核对组合…':pending===0?'全部组合已存在，无需新增':'预计新增 '+pending+' 个，跳过 '+(preview.length-pending)+' 个';
 return <section aria-label="批量新增产品" className="prd-form">
  <ProductFormHeader mode="batch" busy={locked} onSwitch={onSingle?()=>void leave(onSingle):undefined}/>
  <div className="prd-pair prd-batch">
   <section>
    <div className="prd-row"><h2>花型配色 <small>{versions.length} / 20</small></h2>
     <button type="button" disabled={locked} onClick={()=>setChooser('pattern')} className="prd-outline">勾选花型配色</button>
    </div>
    {preparing?<p role="status">正在带入花型的全部配色…</p>:null}
    {versions.length>20?<p role="alert">共 {versions.length} 个配色，请移除部分配色后分批创建。</p>:null}
    {versions.length?<BatchSelectedColorways items={versions} urls={thumbnailUrls}
     failedIds={failedImageIds} onImageError={id=>setFailedImageIds(previous=>new Set(previous).add(id))}
     onRemove={toggle} disabled={locked}/>:!preparing&&<p className="prd-help">可一次选中整款花型，也可跨花型勾选配色。</p>}
   </section>
   <section>
    <div className="prd-row"><h2>统一面料</h2>
     <button type="button" disabled={locked} onClick={()=>setChooser('fabric')} className="prd-outline">{fabric?'更换面料':'选择面料'}</button>
    </div>
    {fabric?<div className="mt-3"><ProductFabricChoiceContent item={fabric}/>{fabric.remark?.trim()&&<p className="prd-help">面料备注　{fabric.remark}</p>}</div>:<p className="prd-help">本批次所有配色使用同一种面料。</p>}
   </section>
  </div>
  <section className="prd-panel">
   <div className="prd-row"><h2>产品预览</h2><small>已有组合自动跳过，产品图片可后补</small></div>
   {preview&&fabric?<BatchGeneratedProductDetails items={preview} fabric={fabric} versions={versions}/>:<p className="prd-help">{hint}</p>}
  </section>
  {uncertain&&!busy?<p role="alert">提交结果尚未确认，请返回产品库核实，避免重复操作。</p>:null}
  {error&&!chooser?<p role="alert">{error} {fabric&&versions.length>0&&!locked&&<button type="button" onClick={()=>{setError('');setRetry(v=>v+1);}}>重新核对</button>}</p>:null}
  <footer className="prd-footer">
   <span role="status">已选 {versions.length} 个配色　{hint}</span>
   <button type="button" disabled={busy} onClick={()=>void leave()} className="prd-outline">取消</button>
   <button type="button" disabled={locked||checking||pending===0||versions.length>20} onClick={doSave} className="prd-primary">{busy?'正在创建…':'确认批量创建'}</button>
  </footer>
  {chooser?<ProductChoiceDialog type={chooser} apiFetch={apiFetch} onClose={()=>setChooser(null)}
   selectedFabricId={fabric?.id} onChooseMaster={async id=>{
    const all=await loadBatchMasterVersions(apiFetch,id);
    if(!all.length)throw Error('该花型暂无可选配色');
    const merged=[...versions,...all.filter(item=>!versions.some(v=>v.id===item.id))];
    if(merged.length>20)throw Error('整款加入后共 '+merged.length+' 个配色，每批最多20个，请逐项勾选。');
    setVersions(merged);invalidate();
   }} onChooseVersion={toggle} onChooseFabric={selectFabric} selectionError={chooser==='pattern'?error:undefined}
   multiSelectVersionIds={chooser==='pattern'?versions.map(v=>v.id):undefined}/>:null}
 </section>;
}
