import {ImagePlus,Replace,Trash2} from 'lucide-react';
import {useRef,useState,type ReactNode} from 'react';
import {Button,Tooltip} from '../ui/fabric';
import './imageUploadField.css';

const imageTypes=['image/jpeg','image/png','image/webp','image/gif'];

interface ImageUploadFieldProps {
 label:string;
 prompt:string;
 preview?:ReactNode;
 multiple?:boolean;
 disabled?:boolean;
 maxMB?:number;
 status?:ReactNode;
 removeLabel?:string;
 iconActions?:boolean;
 layout?:'single';
 replaceDisabled?:boolean;
 onSelect(files:File[]):void;
 onRemove?():void;
}

// The owner controls preview, staging and persistence. A rejected batch never replaces existing files.
export function ImageUploadField({label,prompt,preview,multiple=false,disabled=false,maxMB=20,
 status,removeLabel,iconActions=false,layout,replaceDisabled=false,onSelect,onRemove}:ImageUploadFieldProps){
 const input=useRef<HTMLInputElement>(null);
 const [dragging,setDragging]=useState(false);
 const [error,setError]=useState('');
 const select=(list:FileList|null)=>{
  if(disabled||replaceDisabled||!list?.length)return;
  const files=Array.from(list);
  if(!multiple&&files.length>1){setError('这里只能选择一张图片。');return;}
  const bad=files.find(file=>!imageTypes.includes(file.type)||!file.size||file.size>maxMB*1024*1024);
  if(bad){setError(bad.name+' 未选入。请选择 '+maxMB+' MB 以内的 JPG、PNG、WebP 或 GIF 图片。');return;}
  setError('');
  onSelect(files);
 };
 return <div className="image-upload-field" data-layout={layout} data-dragging={dragging&&!disabled}
  onDragOver={event=>{
   if(!event.dataTransfer.types.includes('Files'))return;
   event.preventDefault();
   event.dataTransfer.dropEffect=disabled?'none':'copy';
   if(!disabled)setDragging(true);
  }}
  onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setDragging(false);}}
  onDrop={event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();event.stopPropagation();setDragging(false);select(event.dataTransfer.files);}}>
  <input ref={input} type="file" hidden disabled={disabled} multiple={multiple} aria-label={label}
   accept={imageTypes.join(',')} onChange={event=>{select(event.target.files);event.target.value='';}}/>
  {preview||<button className="image-upload-empty" type="button" disabled={disabled} onClick={()=>input.current?.click()}>
   <ImagePlus size={26} aria-hidden="true"/>{prompt}
   <small>{multiple?'可拖入多张图片':'或拖入一张图片'}</small>
  </button>}
  {preview&&layout==='single'&&<div className="image-upload-tools image-upload-single-tools">
   <Tooltip text="更换图片"><Button variant="quiet" type="button" className="image-upload-single-action" disabled={disabled||replaceDisabled} aria-label={label} onClick={()=>input.current?.click()}><Replace size={16} aria-hidden/><span>更换图片</span></Button></Tooltip>
   {onRemove&&<Tooltip text="移除图片"><Button variant="quiet" type="button" className="image-upload-single-action" data-image-remove="" disabled={disabled} aria-label={removeLabel||'移除图片'} onClick={()=>{setError('');onRemove();}}><Trash2 size={16} aria-hidden/><span>移除图片</span></Button></Tooltip>}
  </div>}
  {preview&&layout!=='single'&&<div className="image-upload-tools">
   <button type="button" disabled={disabled||replaceDisabled} aria-label={iconActions?label:undefined} data-prd-tip={iconActions?'更换图片':undefined}
    onClick={()=>input.current?.click()}><Replace size={iconActions?16:14}/>{!iconActions&&'更换图片'}</button>
   {onRemove&&<button type="button" disabled={disabled} aria-label={removeLabel} data-prd-tip={iconActions?'删除图片':undefined}
    onClick={()=>{setError('');onRemove();}}><Trash2 size={iconActions?16:14}/>{!iconActions&&'移除图片'}</button>}
  </div>}
  {status}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
