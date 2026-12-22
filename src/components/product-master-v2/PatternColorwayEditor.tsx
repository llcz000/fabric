import {useConfirm} from '../ui/ConfirmDialog';
import {PatternDeleteDialog} from './PatternDeleteDialog';
import {patternBox as box,formatPatternTags as asTags} from './patternPresentation';
import { ActionIcon } from './ActionIcon';
import { useState, useEffect, useRef } from 'react';
import { Plus, X } from 'lucide-react';
import type { CatalogTag } from './catalogModel';
import { TopicTagPicker } from './TopicTagPicker';
import { type PatternMasterItem, type PatternVersionItem } from './patternModel';
import {TagSelector,masterColorChoices} from './PatternTagControls';
import {parsePatternDimensionDraft,formatPatternDimensions,type PatternDimensions} from '../../lib/patternDimensions';
import {PatternThumbnail,verifyPatternThumbnail} from './PatternThumbnail';
import {PatternDimensionFields} from './PatternDimensionFields';
export interface PatternColorwayEditorProps{
 master:PatternMasterItem;items:PatternVersionItem[];initialVersionId?:string;
 topics:CatalogTag[];apiFetch:typeof fetch;nextColorwayNo:number;canManage?:boolean;onTopicCreated?(tag:CatalogTag):void;
 thumbnailUrls?:Map<string,string>;onPreview?(item:PatternVersionItem):void;
 onResolveThumbnail?(assetId:string):Promise<string|undefined>;
 onClose():void;onSaveVersion(item:PatternVersionItem,value:{remark:string;isActive:boolean;patternImageAssetId?:string|null}):Promise<void>;
 onAdd(value:{remark:string;isActive:boolean;patternImageAssetId?:string|null}):Promise<void>;
 colors?:CatalogTag[];onSaveColors?(ids:string[]):Promise<void>;
 onSaveMasterTags(ids:string[]):Promise<void>;
 onSaveDimensions?(dimensions:PatternDimensions):Promise<void>;

 onUploadPatternImage?(file:File):Promise<string>;
 onDeleteVersion(item:PatternVersionItem):Promise<void>;
 onToggleMaster?(enabled:boolean):Promise<void>;
}

export function PatternColorwayEditor({
 master,items,initialVersionId,topics,apiFetch,nextColorwayNo,canManage=false,onClose,onSaveVersion,onAdd,onTopicCreated,
 thumbnailUrls=new Map(),onPreview,onResolveThumbnail,
 colors,onSaveColors,onSaveMasterTags,onUploadPatternImage,onDeleteVersion,onToggleMaster,onSaveDimensions
}:PatternColorwayEditorProps){
 const confirm=useConfirm();
 const [initialVersion]=useState(()=>canManage?items.find(item=>item.id===initialVersionId):undefined);
 const [editing,setEditing]=useState<string|null>(initialVersion?.id??null);
 const [draft,setDraft]=useState({remark:initialVersion?.remark??'',isActive:initialVersion?.isActive??true,patternImageAssetId:initialVersion?.patternImageAssetId??null});
 const [stagedThumbs,setStagedThumbs]=useState(new Map<string,string>());
 const [imageAttempt,setImageAttempt]=useState<{file:File;assetId?:string;error?:string}|null>(null);
 const [colorDraft,setColorDraft]=useState<string[]|null>(null);
 const assigned=master.colorTags??[];
 const [topicDraft,setTopicDraft]=useState(master.topicTags.map(t=>t.id));
 const [topicEditing,setTopicEditing]=useState(false);
 const [sizeEditing,setSizeEditing]=useState(false);
 const [width,setWidth]=useState(String(master.widthCm??'')),[height,setHeight]=useState(String(master.heightCm??''));
 const [adding,setAdding]=useState(false);
 const [newDraft,setNewDraft]=useState({remark:'',isActive:true,patternImageAssetId:null as string|null});
 const [confirmRemove,setConfirmRemove]=useState<PatternVersionItem|null>(null);
 const [working,setWorking]=useState(false),[error,setError]=useState('');
 const workRef=useRef(false);
 const closeButton=useRef<HTMLButtonElement>(null),newRow=useRef<HTMLTableRowElement>(null),initialField=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(adding)newRow.current?.scrollIntoView?.({block:'nearest'});},[adding]);
 const unchangedInitialVersion=initialVersion&&editing===initialVersion.id&&!imageAttempt&&
  draft.remark===initialVersion.remark&&draft.isActive===initialVersion.isActive&&draft.patternImageAssetId===initialVersion.patternImageAssetId;
 const unsaved=(editing!==null&&!unchangedInitialVersion)||adding||topicEditing||colorDraft!==null||sizeEditing;
 const close=async()=>{
  if(working)return;
  if(unsaved){
   const ok=await confirm({title:'放弃未保存的花型修改？',message:'当前修改尚未保存，放弃后无法恢复。',confirmText:'放弃修改',danger:true});
   if(!ok)return;
  }
  onClose();
 };
 const latestClose=useRef(close);latestClose.current=close;
 useEffect(()=>{
  const before=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const beforeLabel=before?.getAttribute('aria-label');
  (initialField.current??closeButton.current)?.focus();
  const key=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){if(e.defaultPrevented||document.querySelector('dialog[open]'))return;e.preventDefault();void latestClose.current();}
   if(e.key==='Tab'){
    const buttons=Array.from(document.querySelectorAll<HTMLElement>('[data-pattern-editor] button:not([disabled]),[data-pattern-editor] input:not([disabled])'));
    if(!buttons.length)return;
    if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons[buttons.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===buttons[buttons.length-1]){e.preventDefault();buttons[0].focus();}
   }
  };
  document.addEventListener('keydown',key);
  return ()=>{document.removeEventListener('keydown',key);if(before?.isConnected)before.focus();else if(beforeLabel)Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-label]')).find(button=>button.getAttribute('aria-label')===beforeLabel)?.focus();};
 },[]);
 const call=async(fn:()=>Promise<void>,after?:()=>void)=>{
  if(workRef.current)return;workRef.current=true;setWorking(true);setError('');
  try{await fn();after?.();}catch(e){
   setError(e instanceof Error?e.message:'保存失败，请核对权限或引用后重试。');
  }finally{workRef.current=false;setWorking(false);}
 };
 const stageImage=async(file:File,forNew:boolean,uploadedId?:string)=>{
  if(!onUploadPatternImage||workRef.current)return;
  await call(async()=>{
   let assetId=uploadedId;
   setImageAttempt({file,assetId});
   try{
    if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||!file.size||file.size>20*1024*1024){
     throw Error('请选择20MB以内的JPG、PNG、WebP或GIF图片。');
    }
    if(!assetId){
     assetId=await onUploadPatternImage(file);
     if(!/^[0-9a-f-]{36}$/.test(assetId)){assetId=undefined;throw Error('上传未返回有效图片标识。');}
    }
    setImageAttempt({file,assetId});
    const url=await verifyPatternThumbnail(await onResolveThumbnail?.(assetId));
    setStagedThumbs(before=>new Map(before).set(assetId!,url));
    const setImage=forNew?setNewDraft:setDraft;
    setImage(before=>({...before,patternImageAssetId:assetId!}));
    setImageAttempt(null);
   }catch(cause){
    const detail=cause instanceof Error?cause.message:'图片上传失败。';
    setImageAttempt({file,assetId,error:assetId?'图片已上传，缩略图无法显示。':detail});
   }
  });
 };
 const imageControls=(forNew:boolean,patternNo:string,imageId:string|null)=>{
  const setImage=forNew?setNewDraft:setDraft;
  return <div className="pattern-edit-upload flex max-w-full flex-wrap items-center gap-x-2 text-xs">
   {onUploadPatternImage?<label className="pattern-upload-select">
    <ActionIcon name="upload"/>{imageId||imageAttempt?'更换花型图':'上传花型图'}
    <input type="file" className="sr-only" disabled={working} accept="image/jpeg,image/png,image/webp,image/gif"
     aria-label={forNew?'新配色花型图':'上传花型图 '+patternNo} onChange={event=>{
      const file=event.target.files?.[0];event.target.value='';if(file)void stageImage(file,forNew);
     }}/>
   </label>:<span className="text-slate-600">上传服务未连接</span>}
   {imageId&&<button type="button" disabled={working} aria-label={'删除花型图 '+patternNo} className="min-h-10 text-rose-700 max-md:min-h-11"
    onClick={()=>{setImageAttempt(null);setImage(before=>({...before,patternImageAssetId:null}));}}><ActionIcon name="delete"/>移除图片</button>}
   {imageAttempt&&(imageAttempt.error?<div className="basis-full">
    <p role="alert" className="pattern-create-error break-all">{imageAttempt.file.name} · {imageAttempt.error}</p>
    <button type="button" className="min-h-10 text-blue-800 max-md:min-h-11" disabled={working}
     onClick={()=>void stageImage(imageAttempt.file,forNew,imageAttempt.assetId)}>重试图片</button>
    <button type="button" className="ml-2 min-h-10 text-slate-700 max-md:min-h-11" disabled={working}
     onClick={()=>setImageAttempt(null)}>放弃本次选图</button>
   </div>:<p role="status" className="pattern-edit-upload-status basis-full">{imageAttempt.assetId?'核对缩略图中…':'上传图片中…'}</p>)}
  </div>;
 };
 return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-2 sm:p-4" role="presentation">
  <div data-pattern-editor role="dialog" aria-modal="true" aria-label={'编辑花型 '+master.masterNo}
   className="flex max-h-[95dvh] w-full max-w-[1120px] flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
   <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e2e8f0] px-4 py-3">
    <h2 className="text-sm font-semibold">编辑花型</h2>
    <div className="flex items-center gap-2">
     <span className="text-[11px] text-slate-500">下一配色 {nextColorwayNo}</span>
     {canManage?<button type="button" disabled={working||adding||editing!==null||nextColorwayNo>4294967295}
       onClick={()=>{setNewDraft({remark:'',isActive:true,patternImageAssetId:null});setImageAttempt(null);setAdding(true);}}
       className="inline-flex items-center gap-1 rounded border border-[#346ef6] px-2 py-1 text-xs text-[#0053da]">
       <Plus size={13}/>添加配色</button>:null}
     <button ref={closeButton} type="button" onClick={close} className="rounded p-1 hover:bg-slate-100" aria-label="关闭配色编辑">
      <X size={18}/></button>
    </div>
   </header>
   <div className="flex max-h-[50dvh] shrink-0 flex-wrap items-center gap-4 overflow-y-auto border-b border-[#e2e8f0] bg-[#fafbfe] px-4 py-3 text-xs">
    <label>花型编号 <input aria-label="花型编号" readOnly value={master.masterNo}
      className="ml-2 w-28 rounded border border-[#e2e8f0] bg-slate-100 px-2 py-1"/></label>
    <div className="flex min-w-40 flex-1 flex-wrap items-center gap-2">
     <strong>题材标签</strong>
     {topicEditing?<><TopicTagPicker apiFetch={apiFetch} ariaLabel="修改题材标签" options={[...topics,...master.topicTags.filter(t=>!topics.some(x=>x.id===t.id))]} selected={topicDraft} onChange={setTopicDraft} onTagCreated={onTopicCreated} disabled={working}/>
      <button type="button" disabled={working} onClick={()=>call(()=>onSaveMasterTags(topicDraft),()=>setTopicEditing(false))}
       className="rounded bg-[#346ef6] px-2 py-1 text-white"><ActionIcon name="save"/>保存题材</button>
      <button type="button" onClick={()=>setTopicEditing(false)}><ActionIcon name="close"/>取消</button></>:
      <><span>{asTags(master.topicTags)}</span>
      {canManage?<button type="button" onClick={()=>{setTopicDraft(master.topicTags.map(x=>x.id));setTopicEditing(true);}}
       className="text-[#0053da] underline"><ActionIcon name="edit"/>维护</button>:null}</>}
    </div>
    <div className="pattern-master-colors flex flex-wrap items-center gap-2">
     <strong>花型色系</strong>
     {colorDraft&&colors&&onSaveColors?<><TagSelector ariaLabel="修改花型色系" selected={colorDraft} onChange={setColorDraft}
      options={masterColorChoices([...colors,...assigned.filter(t=>!colors.some(c=>c.id===t.id))])} disabled={working}/>
      <button type="button" disabled={working} className="rounded bg-[#0053da] px-3 py-1 text-white"
       onClick={()=>call(()=>onSaveColors(colorDraft),()=>setColorDraft(null))}>保存色系</button>
      <button type="button" disabled={working} onClick={()=>setColorDraft(null)}>取消</button></>:
      <><span>{asTags(assigned)}</span>
       {canManage&&onSaveColors&&<button type="button" disabled={working||!colors} className="text-[#0053da] underline"
        onClick={()=>setColorDraft(assigned.map(t=>t.id))}>编辑色系</button>}</>}
    </div>
   </div>
   <div className="flex shrink-0 flex-wrap items-end gap-3 border-b border-[#e2e8f0] px-4 py-3 text-xs">
    {sizeEditing?<><PatternDimensionFields width={width} height={height} disabled={working} onChange={(w,h)=>{setWidth(w);setHeight(h);}}/>
     <button type="button" disabled={working} onClick={()=>call(async()=>{await onSaveDimensions!(parsePatternDimensionDraft(width,height));},()=>setSizeEditing(false))} className="rounded bg-[#346ef6] px-3 py-2 text-white">保存尺寸</button>
     <button type="button" disabled={working} onClick={()=>{setSizeEditing(false);setError('');}} className="rounded px-2 py-2">取消</button></>:
     <><span>花型尺寸 <strong>{formatPatternDimensions(master)}</strong></span><span className="text-slate-500">全部配色共用</span>
      {canManage&&onSaveDimensions?<button type="button" disabled={working} onClick={()=>{setWidth(String(master.widthCm??''));setHeight(String(master.heightCm??''));setSizeEditing(true);}} className="rounded px-2 py-1 text-blue-700">修改尺寸</button>:null}</>}
   </div>
   {error?<p role="alert" className="px-4 py-2 text-sm text-rose-700">{error}</p>:null}
   <div className="min-h-0 overflow-auto">
    <table className="pattern-colorway-table w-full border-collapse text-left text-xs">
     <thead className="sticky top-0 bg-[#f8fafc] text-[#64748b]"><tr>
      {['花型图','配色序号','花型编号','版本备注','操作'].map(t=>
       <th key={t} className="border-b border-[#e2e8f0] px-3 py-2 font-medium">{t}</th>)}
     </tr></thead>
     <tbody>
      {items.map(version=>{
       const imageId=editing===version.id?draft.patternImageAssetId:version.patternImageAssetId;
       const imageUrl=imageId?(stagedThumbs.get(imageId)??thumbnailUrls.get(imageId)):undefined;
       return <tr key={version.id} className="border-b border-[#e2e8f0]">
       <td className="px-3 py-3">
        {imageId?<PatternThumbnail key={imageUrl??imageId} url={imageUrl} hasImage alt={version.patternNo}
         onOpen={onPreview?()=>onPreview({...version,patternImageAssetId:imageId}):undefined}
         onRetry={onResolveThumbnail?()=>onResolveThumbnail(imageId):undefined}/>:
         editing!==version.id&&<button type="button" disabled={!canManage||working||adding||editing!==null}
          aria-label={'编辑花型图 '+version.patternNo}
          onClick={()=>{setDraft({remark:version.remark,isActive:true,patternImageAssetId:version.patternImageAssetId});setImageAttempt(null);setEditing(version.id);}}
          className="min-h-11 rounded border border-dashed border-slate-500 px-2 text-blue-800">上传花型图</button>}
        {editing===version.id&&canManage&&imageControls(false,version.patternNo,imageId)}
       </td>
       <td className="px-3 py-3"><span aria-label={'配色 '+version.colorwayNo}
        className="rounded bg-slate-100 px-2 py-1 font-semibold">{version.colorwayNo}</span></td>
       <td className="px-3 py-3 font-semibold">{version.patternNo}</td>
       <td className="px-3 py-3">
        {editing===version.id?<input ref={version.id===initialVersion?.id?initialField:undefined} aria-label={'版本备注 '+version.patternNo}
          value={draft.remark} onChange={e=>setDraft({...draft,remark:e.target.value})}
          maxLength={500} className="min-h-10 w-full max-w-44 rounded border border-slate-500 px-2 py-1 focus-visible:outline-2 max-md:max-w-none"/>:
         <span className="block max-w-44 truncate" title={version.remark}>{version.remark||'—'}</span>}
       </td>
       
       <td className="px-3 py-3 whitespace-nowrap">
        {editing===version.id?<><button type="button" disabled={working||!!imageAttempt}
          onClick={()=>call(()=>onSaveVersion(version,draft),()=>setEditing(null))}
          className="rounded bg-[#346ef6] px-2 py-1 text-white"><ActionIcon name="save"/>保存配色</button>
         <button type="button" disabled={working} onClick={()=>{setImageAttempt(null);setEditing(null);}} className="ml-1"><ActionIcon name="close"/>取消</button></>:
         canManage?<><button type="button" disabled={working||adding||editing!==null} className="text-[#0053da] disabled:opacity-40" onClick={()=>{
          setDraft({remark:version.remark,isActive:true,patternImageAssetId:version.patternImageAssetId});
          setImageAttempt(null);setEditing(version.id);}}><ActionIcon name="edit"/>编辑</button>
          <button type="button" disabled={working||adding||editing!==null} className="ml-2 text-rose-600 disabled:opacity-40" onClick={()=>setConfirmRemove(version)}><ActionIcon name="delete"/>删除</button></>:<span className="text-slate-400">只读</span>}
       </td>
      </tr>;})}
      {adding&&canManage?<tr ref={newRow} className="bg-[#f3f2ff]">
       <td className="px-3 py-2 text-xs">
        {newDraft.patternImageAssetId&&<PatternThumbnail key={newDraft.patternImageAssetId} url={stagedThumbs.get(newDraft.patternImageAssetId)}
         hasImage alt="新配色花型图"/>}
        {imageControls(true,master.masterNo+'-'+nextColorwayNo,newDraft.patternImageAssetId)}
       </td>
       <td className="px-3 py-2 text-xs" title="保存时由服务端分配最终配色序号">下一配色 {nextColorwayNo}</td>
       <td className="px-3 py-2 text-xs">{master.masterNo}-{nextColorwayNo} (预计)</td>
       <td className="px-3 py-2"><input aria-label="新版本备注" maxLength={500}
        value={newDraft.remark} onChange={e=>setNewDraft({...newDraft,remark:e.target.value})}
        className="min-h-10 w-full max-w-44 rounded border border-slate-500 px-2 py-1 focus-visible:outline-2 max-md:max-w-none"/></td>
       
       <td className="px-3 py-2 whitespace-nowrap">
        <button disabled={working||!!imageAttempt} type="button" className="rounded bg-[#346ef6] px-2 py-1 text-white"
         onClick={()=>call(()=>onAdd(newDraft),()=>setAdding(false))}><ActionIcon name="save"/>保存新配色</button>
        <button type="button" disabled={working} onClick={()=>{setImageAttempt(null);setAdding(false);}} className="ml-2"><ActionIcon name="close"/>取消</button>
       </td>
      </tr>:null}
     </tbody>
    </table>
   </div>
   {confirmRemove&&<PatternDeleteDialog key={confirmRemove.id} apiFetch={apiFetch} kind="colorway"
    id={confirmRemove.id} label={confirmRemove.patternNo} onClose={()=>setConfirmRemove(null)}
    onDelete={()=>onDeleteVersion(confirmRemove)}/>}
   <footer className="border-t px-4 py-2 text-[11px] text-slate-500">题材标签由花型统一维护。每个配色保留独立花型图；上传、删除图片与备注一起保存，取消不改变原关联。配色序号保存后永久只读。</footer>
  </div>
 </div>;
}

