import {EditorPanel} from '../ui/fabric/Workspace';
import { ActionIcon } from './ActionIcon';
import { useV2LeaveProtection } from './useV2LeaveProtection';
import {useConfirm} from '../ui/ConfirmDialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import {ProductFormHeader} from './ProductFormHeader';
import type { FabricCatalogItem } from './fabricModel';
import { emptyProductDraft, initialProductDraft, buildProductNumberPreview, loadProductForEdit, saveProductDraft, fetchColorwayChoices, type ImageRole, type ProductEditorDetails, type ProductEditorDraft, type ProductPatternChoice } from './productEditorModel';
import { resolveImageUrls, createLatestRequestGuard } from './catalogModel';
import {ProductIdentityChoices} from './ProductIdentityChoices';
import {ProductImageTabs,ProductMediaEditor} from './ProductEditorImageTabs';
import {ProductChoiceDialog} from './ProductChoiceDialog';
type ChoiceState='pattern'|'fabric'|null;

export interface ProductEditorV2Props{
 apiFetch:typeof fetch;mode:'edit';productId:string;canManage?:boolean;
 onCancel():void;onSaved(product:ProductEditorDetails):void;
 onPatternLibrary?():void;onFabricLibrary?():void;
 onUploadImage?(file:File,role:ImageRole):Promise<string>;
}

export function ProductEditorV2({apiFetch,mode,productId,canManage=false,onCancel,onSaved,
 onPatternLibrary,onFabricLibrary,onUploadImage}:ProductEditorV2Props){
 const confirm=useConfirm();
 const [draft,setDraft]=useState<ProductEditorDraft>(emptyProductDraft);
 const [original,setOriginal]=useState<ProductEditorDetails|null>(null);
 const [version,setVersion]=useState<ProductPatternChoice|null>(null);
 const [fabric,setFabric]=useState<FabricCatalogItem|null>(null);
 const [chooser,setChooser]=useState<ChoiceState>(null);
 const [loadBusy,setLoadBusy]=useState(mode==='edit'),[saving,setSaving]=useState(false);
 const [imageBusy,setImageBusy]=useState(false),[error,setError]=useState('');
 const [fatal,setFatal]=useState(false),[urls,setUrls]=useState<Map<string,string>>(new Map());
 const activeSave=useRef(false),draftRef=useRef(draft),baseline=useRef(emptyProductDraft());
 const loaded=useRef(createLatestRequestGuard());
 useEffect(()=>{draftRef.current=draft;},[draft]);
 const dirty=JSON.stringify(draft)!==JSON.stringify(baseline.current);
 useV2LeaveProtection(dirty,saving||imageBusy);
 const close=async()=>{
  if(saving||imageBusy)return;
  if(dirty){
   const ok=await confirm({title:'放弃未保存的产品修改？',message:'当前修改尚未保存，放弃后无法恢复。',confirmText:'放弃修改',danger:true});
   if(!ok)return;
  }
  onCancel();
 };
 useEffect(()=>{
  const listener=(e:BeforeUnloadEvent)=>{
   if(JSON.stringify(draftRef.current)!==JSON.stringify(baseline.current)){
    e.preventDefault();e.returnValue='';
   }
  };
  window.addEventListener('beforeunload',listener);
  return ()=>window.removeEventListener('beforeunload',listener);
 },[]);
 useEffect(()=>{
  if(mode!=='edit')return;
  if(!productId){setLoadBusy(false);setError('没有提供产品身份，无法编辑');return;}
  const ctrl=new AbortController(),seq=loaded.current.next();
  (async()=>{
   try{
    const detail=await loadProductForEdit(apiFetch,productId,ctrl.signal);
    if(ctrl.signal.aborted||!loaded.current.isCurrent(seq))return;
    const initial=initialProductDraft(detail);
    setOriginal(detail);setDraft(initial);baseline.current=initial;
    // Derive an immutable read-only identity summary from server detail even when
    // original parents are inactive; re-selection always queries active sources.
    const patternNo=detail.masterNo+'-'+detail.colorwayNo;
    setVersion({id:detail.patternColorwayId,masterId:'0',
     colorwayNo:detail.colorwayNo,patternNo,patternImageAssetId:detail.patternImageAssetId,
     remark:'',isActive:detail.colorwayActive,colorTags:[],topicTags:[]});
    setFabric({id:detail.fabricId,fabricNo:detail.fabricNo,fabricName:detail.fabricName,
     composition:detail.composition,weightValue:detail.weightValue,weightUnit:detail.weightUnit,
     widthValue:detail.widthCm,remark:null,isActive:detail.fabricActive,productCount:0});
    // Enrich parent topic and version color tags from their authoritative
    // pattern catalog; keep the safe detail snapshot when a parent is inactive.
    try{
     const found=await fetchColorwayChoices(apiFetch,patternNo,ctrl.signal);
     const match=found.items.find(v=>v.id===detail.patternColorwayId);
     if(match&&!ctrl.signal.aborted&&loaded.current.isCurrent(seq))setVersion(match);
    }catch{/* Keep the original product detail if current catalog cannot be read. */}
   }catch(e){
    if(!ctrl.signal.aborted&&loaded.current.isCurrent(seq))
     setError(e instanceof Error?e.message:'产品详情加载失败');
   }finally{if(!ctrl.signal.aborted&&loaded.current.isCurrent(seq))setLoadBusy(false);}
  })();
  return ()=>{ctrl.abort();loaded.current.cancel();};
 },[apiFetch,mode,productId]);
 useEffect(()=>{
  const ctrl=new AbortController(),ids=[
   ...(version?.patternImageAssetId?[version.patternImageAssetId]:[])
  ];
  setUrls(new Map());
  if(!ids.length)return ()=>ctrl.abort();
  resolveImageUrls(apiFetch,[...new Set(ids)],'thumbnail',ctrl.signal).then(m=>{
   if(!ctrl.signal.aborted)setUrls(m);
  }).catch(()=>{/* no preview URL means non-clickable placeholder */});
  return ()=>ctrl.abort();
 },[version?.patternImageAssetId,apiFetch]);
 const [showRemark,setShowRemark]=useState(false);
 const ready=!!original;
 const save=async()=>{
  if(!ready)return;
  if(saving||imageBusy||loadBusy||!canManage||fatal||activeSave.current)return;
  setError('');activeSave.current=true;setSaving(true);
  try{
   const result=await saveProductDraft(apiFetch,mode,draft,productId);
   baseline.current=initialProductDraft(result);draftRef.current=baseline.current;
   onSaved(result);
  }catch(e){
   setError(e instanceof Error?e.message:'保存失败，请检查资料后重试。');
   // If network succeeded but response was malformed we cannot establish whether the
   // POST committed. The UI must not invite an automatic duplicate create.
   if(e instanceof Error&&/产品详情|JSON|Unexpected token/.test(e.message))
    setFatal(true);
  }finally{activeSave.current=false;setSaving(false);}
 };
 const autoNo=useMemo(()=>buildProductNumberPreview(version,fabric),[version,fabric]);
 return <EditorPanel aria-label="V2 产品编辑" className="prd-form">
  <ProductFormHeader mode="edit"/>
  {error?<p role="alert" className="rounded border border-rose-200 bg-white p-3 text-xs text-rose-700">{error}
   {fatal?'提交结果不明确，请先返回产品库核实是否已创建；不要重复点击保存。':''}</p>:null}
  {loadBusy?<p role="status" className="rounded bg-white p-5 text-sm text-slate-500">正在加载产品详情…</p>:
   <><ProductIdentityChoices version={version} fabric={fabric} canChange={canManage&&!saving&&!imageBusy} apiFetch={apiFetch}
    onSelectFabric={f=>{setFabric(f);setDraft(d=>({...d,fabricId:f.id}));}}
    onChooseVersion={()=>setChooser('pattern')} onChooseFabric={()=>setChooser('fabric')}
    onPatternLibrary={onPatternLibrary} onFabricLibrary={onFabricLibrary}
    patternUrl={version?.patternImageAssetId?urls.get(version.patternImageAssetId):undefined}/>
    <section className="prd-panel">
     <div className="prd-row">
      <div>自动货号　<strong aria-label="自动货号" className="select-text">{autoNo??'—'}</strong></div>
     </div>
      {original&&autoNo!==original.productNo?
       <p className="mt-1 text-[11px] text-amber-700">身份变化：{original.productNo} → {autoNo}。已开单产品由服务器禁止更改。</p>:null}
     {showRemark||draft.remark?<label className="mt-3 block">产品备注
      <textarea aria-label="产品备注" rows={2} maxLength={5000} value={draft.remark} disabled={!canManage||saving}
       onChange={e=>{setShowRemark(true);setDraft(v=>({...v,remark:e.target.value}));}}
       className="mt-1 block w-full p-2"/></label>:<button type="button" disabled={!canManage||saving} onClick={()=>setShowRemark(true)}>＋ 添加备注</button>}
    </section>
    <ProductMediaEditor images={draft.images} onChange={images=>setDraft(v=>({...v,images}))}
     apiFetch={apiFetch} upload={onUploadImage} canManage={canManage} disabled={saving||imageBusy} onBusy={setImageBusy}/>
   </>}
  <footer className="prd-footer">
   <span>{autoNo}</span>
   <button type="button" className="prd-outline" onClick={close} disabled={saving||imageBusy}>取消</button>
   {canManage&&<button type="button" onClick={save} disabled={!ready||saving||imageBusy||loadBusy||fatal} className="prd-primary">
    <ActionIcon name="save"/>{saving?'正在保存…':'保存产品'}</button>}
  </footer>
  {chooser?<ProductChoiceDialog selectedVersionId={version?.id} type={chooser} apiFetch={apiFetch} onClose={()=>setChooser(null)}
   onChooseVersion={v=>{setVersion(v);setDraft(d=>({...d,patternColorwayId:v.id}));setChooser(null);}}
   onChooseFabric={f=>{setFabric(f);setDraft(d=>({...d,fabricId:f.id}));setChooser(null);}}/>:null}
 </EditorPanel>;
}
export {ProductIdentityChoices,ProductImageTabs};
export type {ProductIdentityChoicesProps} from './ProductIdentityChoices';
export type {ProductImageTabsProps} from './ProductEditorImageTabs';
export default ProductEditorV2;
