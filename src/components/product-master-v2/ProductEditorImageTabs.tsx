import {useEffect,useState,useRef} from 'react';
import {ImageUploadField} from './ImageUploadField';
import './imageUploadField.css';
import {resolveImageUrls} from './catalogModel';
import {emptyProductDraft,addDraftAsset,replaceDraftAsset,removeDraftAssets} from './productEditorModel';
import { type ImageRole, type EditorImages } from './productEditorModel';

const roles:{key:ImageRole;name:string}[]=[
 {key:'fabricDisplay',name:'面料大图'},{key:'detail',name:'面料细节图'},{key:'aiEffect',name:'成衣效果图'}
];

export interface ProductImageTabsProps{
 images:EditorImages;activeRole:ImageRole;
 onRole(role:ImageRole):void;onRemove(id:string):void;onMove(from:number,to:number):void;
 urls:Map<string,string>;canManage:boolean;onFiles?(files:File[],index?:number):void;disabled?:boolean;
}

export function ProductImageTabs({images,activeRole,onRole,onRemove,onMove,urls,canManage,onFiles,disabled=false}:ProductImageTabsProps){
 const source=useRef<string|null>(null);
 const [target,setTarget]=useState<number|null>(null);
 const list=images[activeRole],movable=canManage&&!disabled&&list.length>1;
 const reset=()=>{source.current=null;setTarget(null);};
 const name=roles.find(r=>r.key===activeRole)!.name;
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
   {canManage&&onFiles&&images[activeRole].length<10&&<ImageUploadField key={activeRole}
    label={'上传'+roles.find(r=>r.key===activeRole)?.name} prompt="上传图片" multiple disabled={disabled}
    onSelect={files=>onFiles(files)}/>}
  </div>
  <div role="tabpanel" aria-label={roles.find(x=>x.key===activeRole)?.name} className={images[activeRole].length?'flex flex-wrap gap-3 p-4':'hidden'}>
   {list.map((id,index)=>{
    const preview=<div className="prd-image-preview" draggable={movable}
     tabIndex={movable?0:undefined} aria-label={name+' 第'+(index+1)+'张'}
     title={movable?'拖动排序，或使用 Alt + 左右方向键':undefined}
     onKeyDown={event=>{
      if(!movable||!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      const to=index+(event.key==='ArrowLeft'?-1:1);
      if(to>=0&&to<list.length)onMove(index,to);
     }}
     onDragStart={event=>{
      if(!movable)return;
      source.current=id;event.dataTransfer.effectAllowed='move';
      event.dataTransfer.setData('application/x-product-position',String(index));
     }} onDragEnd={reset}>
     {urls.get(id)?<img draggable={false} src={urls.get(id)} alt={name+' 第'+(index+1)+'张'}/>:
      <span>图片暂不可用</span>}
     <small>{index===0?'主图':index+1}</small>
    </div>;
    return <div className="prd-image-card" key={id} data-target={target===index}
     onDragOver={event=>{
      if(!movable||!source.current)return;
      event.preventDefault();event.dataTransfer.dropEffect='move';setTarget(index);
     }}
     onDrop={event=>{
      if(!movable||!source.current)return;
      event.preventDefault();const from=list.indexOf(source.current);reset();
      if(from>=0&&from!==index)onMove(from,index);
     }}>
     {canManage?<ImageUploadField label={'更换第'+(index+1)+'张图片'} prompt="更换图片" iconActions replaceDisabled={!onFiles}
      disabled={disabled} removeLabel={'删除第'+(index+1)+'张图片'} onRemove={()=>onRemove(id)}
      onSelect={files=>onFiles?.(files,index)} preview={preview}/>:preview}
    </div>;
   })}
  </div>
 </section>;
}


export type ProductUpload=(file:File,role:ImageRole)=>Promise<string>;
export function ProductMediaEditor({images,onChange,apiFetch,upload,canManage,disabled,onBusy}:{
 images:EditorImages;onChange(images:EditorImages):void;apiFetch:typeof fetch;upload?:ProductUpload;
 canManage:boolean;disabled:boolean;onBusy(value:boolean):void;
}){
 const [role,setRole]=useState<ImageRole>('fabricDisplay');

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
   if(next!==draft){onChange(next.images);}
   setError(errors.join('；'));
  }finally{setStatus('');onBusy(false);}
 };
 return <>
  <ProductImageTabs images={images} activeRole={role} urls={urls}
   canManage={canManage} disabled={disabled||!!status} onRole={r=>{setRole(r);setError('');}}
   onMove={(from,to)=>{
    const reordered=images[role].slice();
    reordered.splice(to,0,...reordered.splice(from,1));
    onChange({...images,[role]:reordered});
   }}
   onRemove={id=>{onChange(removeDraftAssets(draft,role,[id]).images);setError('');}}
   onFiles={upload?uploadFiles:undefined}/>
  {status&&<p role="status">{status}</p>}
  {error&&<p role="alert">{error}</p>}
 </>;
}
