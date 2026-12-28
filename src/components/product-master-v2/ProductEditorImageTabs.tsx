import {useEffect,useState} from 'react';
import {ImageUploadField} from './ImageUploadField';
import './imageUploadField.css';
import {resolveImageUrls} from './catalogModel';
import {emptyProductDraft,addDraftAsset,replaceDraftAsset,moveDraftAsset,removeDraftAssets,updateSelectedImages} from './productEditorModel';
import { ActionIcon } from './ActionIcon';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type ImageRole, type EditorImages } from './productEditorModel';

const roles:{key:ImageRole;name:string}[]=[
 {key:'fabricDisplay',name:'面料大图'},{key:'detail',name:'面料细节图'},{key:'aiEffect',name:'成衣效果图'}
];

const tag='rounded-md border border-[#c3c6d7] bg-white px-3 py-2 text-xs text-[#191b24]';

export interface ProductImageTabsProps{
 images:EditorImages;selected:string[];activeRole:ImageRole;
 onRole(role:ImageRole):void;onSelect(id:string,checked:boolean):void;
 onDeleteSelected():void;onMove(index:number,direction:-1|1):void;
 urls:Map<string,string>;canManage:boolean;onFiles?(files:File[],index?:number):void;disabled?:boolean;
}

export function ProductImageTabs({images,selected,activeRole,onRole,onSelect,onDeleteSelected,
 onMove,urls,canManage,onFiles,disabled=false}:ProductImageTabsProps){
 return <section className="prd-media rounded-lg border border-[#c3c6d7] bg-white">
  <div role="tablist" aria-label="产品三类图片" className="flex flex-wrap items-center border-b border-[#e2e1ee]">
   {roles.map(r=><button key={r.key} type="button" role="tab" disabled={disabled}
    aria-selected={activeRole===r.key} onClick={()=>onRole(r.key)}
    className={'border-b-2 px-4 py-3 text-xs font-medium '+(activeRole===r.key?
     'border-[#346ef6] text-[#0053da]':'border-transparent text-slate-600')}>
    {r.name} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">{images[r.key].length} / 10</span>
   </button>)}
  </div>

  <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-2">
   {canManage&&selected.length>0?<button type="button" disabled={disabled} onClick={onDeleteSelected}
    className={tag+' disabled:opacity-40'}><ActionIcon name="delete"/>删除选中（{selected.length}）</button>:null}
   {canManage&&onFiles&&images[activeRole].length<10&&<ImageUploadField key={activeRole}
    label={'上传'+roles.find(r=>r.key===activeRole)?.name} prompt="上传图片" multiple disabled={disabled}
    onSelect={files=>onFiles(files)}/>}
  </div>
  <div role="tabpanel" aria-label={roles.find(x=>x.key===activeRole)?.name} className={images[activeRole].length?'flex flex-wrap gap-3 p-4':'hidden'}>
   {images[activeRole].length?images[activeRole].map((id,index)=><div key={id}
    className="w-28 space-y-1 rounded border border-[#e2e1ee] bg-white p-1">
    <ImageUploadField label={'替换第'+(index+1)+'张图片'} prompt="替换图片" disabled={disabled||!canManage||!onFiles}
     onSelect={files=>onFiles?.(files,index)} preview={<div className="relative h-24 w-full">
      {urls.get(id)?<img src={urls.get(id)} alt={roles.find(x=>x.key===activeRole)?.name+' 第'+(index+1)+'张'}
       loading="lazy" className="h-24 w-full rounded object-contain"/>:
       <span className="flex h-24 items-center justify-center rounded bg-slate-100 text-xs text-slate-500">图片暂不可用</span>}
      {canManage&&<input type="checkbox" disabled={disabled} aria-label={'选中第'+(index+1)+'张图片'}
       checked={selected.includes(id)} onChange={e=>onSelect(id,e.target.checked)}
       className="absolute left-1 top-1 h-4 w-4"/>}
     </div>}/>
    <div className="flex items-center justify-between gap-1 text-[10px]">
     <span>{index===0?'主图':'第 '+(index+1)+' 张'}</span>
     {canManage?<span className="flex gap-1">
      <button type="button" aria-label={'图片'+(index+1)+'前移'} disabled={disabled||index===0}
       onClick={()=>onMove(index,-1)} className="rounded border px-1 disabled:opacity-30"><ChevronUp size={12}/></button>
      <button type="button" aria-label={'图片'+(index+1)+'后移'}
       disabled={disabled||index===images[activeRole].length-1} onClick={()=>onMove(index,1)}
       className="rounded border px-1 disabled:opacity-30"><ChevronDown size={12}/></button>
     </span>:null}
    </div>
   </div>):<p className="text-xs text-slate-500">当前分类暂无图片</p>}
  </div>
 </section>;
}


export type ProductUpload=(file:File,role:ImageRole)=>Promise<string>;
export function ProductMediaEditor({images,onChange,apiFetch,upload,canManage,disabled,onBusy}:{
 images:EditorImages;onChange(images:EditorImages):void;apiFetch:typeof fetch;upload?:ProductUpload;
 canManage:boolean;disabled:boolean;onBusy(value:boolean):void;
}){
 const [role,setRole]=useState<ImageRole>('fabricDisplay');
 const [selected,setSelected]=useState<EditorImages>(()=>emptyProductDraft().images);
 const [urls,setUrls]=useState(new Map<string,string>());
 const [status,setStatus]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  const ids=[...new Set(Object.values(images).flat())];
  if(ids.length)resolveImageUrls(apiFetch,ids,'thumbnail',controller.signal).then(next=>{
   if(!controller.signal.aborted)setUrls(next);
  }).catch(()=>{/* Image identity is retained if the thumbnail is unavailable. */});
  return ()=>controller.abort();
 },[images,apiFetch]);
 const draft={...emptyProductDraft(),images};
 const clear=()=>setSelected(prev=>({...prev,[role]:[]}));
 const uploadFiles=async(files:File[],index?:number)=>{
  if(!upload||disabled||status)return;
  if(index===undefined&&files.length+images[role].length>10){setError('每类最多 10 张，还可添加 '+(10-images[role].length)+' 张。');return;}
  setError('');onBusy(true);
  let next=draft;
  const errors:string[]=[];
  try{
   for(const [i,file] of files.entries()){
    setStatus('上传中 '+(i+1)+' / '+files.length);
    try{
     const id=await upload(file,role);
     next=index===undefined?addDraftAsset(next,role,id):replaceDraftAsset(next,role,index,id);
    }catch(e){errors.push(file.name+'：'+(e instanceof Error?e.message:'上传失败'));}
   }
   if(next!==draft){onChange(next.images);clear();}
   setError(errors.join('；'));
  }finally{setStatus('');onBusy(false);}
 };
 return <>
  <ProductImageTabs images={images} activeRole={role} selected={selected[role]} urls={urls}
   canManage={canManage} disabled={disabled||!!status} onRole={r=>{setRole(r);setError('');}}
   onSelect={(id,value)=>setSelected(prev=>({...prev,[role]:updateSelectedImages(prev[role],id,value)}))}
   onMove={(i,dir)=>onChange(moveDraftAsset(draft,role,i,dir).images)}
   onDeleteSelected={()=>{onChange(removeDraftAssets(draft,role,selected[role]).images);clear();setError('');}}
   onFiles={upload?uploadFiles:undefined}/>
  {status&&<p role="status">{status}</p>}
  {error&&<p role="alert">{error}</p>}
 </>;
}
