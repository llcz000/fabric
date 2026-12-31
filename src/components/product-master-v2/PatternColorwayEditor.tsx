import {ActionMenu} from '../ui/fabric/Workspace';
import {ColorFilter} from './ColorFilter';
import {ImageUploadField} from './ImageUploadField';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {useConfirm} from '../ui/ConfirmDialog';
import {PatternDeleteDialog} from './PatternDeleteDialog';
import {formatPatternTags as asTags} from './patternPresentation';

import { MoreHorizontal } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';

import type { CatalogTag } from './catalogModel';
import { TopicTagPicker } from './TopicTagPicker';
import { type PatternMasterItem, type PatternVersionItem } from './patternModel';
import {ColorNames,PatternTagField,usePatternDesktop,masterColorPayload,masterColorChoices} from './PatternTagControls';
import {parsePatternDimensionDraft,formatPatternDimensions,type PatternDimensions} from '../../lib/patternDimensions';
import {PatternThumbnail,verifyPatternThumbnail} from './PatternThumbnail';
import {PatternDimensionFields} from './PatternDimensionFields';
type Change={id?:string;remark?:string;patternImageAssetId?:string|null;remove?:boolean};
type Selection={ids:string[];names:string[];hexes?:(string|null)[]};
type Edit={changes:Change[];expectedNext:number;dimensions?:PatternDimensions;topics?:Selection;colors?:Selection};
type Tile={
 key:string;source?:PatternVersionItem;remark:string;image:string|null;removed?:boolean;showNote?:boolean;
 attempt?:{file:File;assetId?:string;error?:string};
};
export interface PatternColorwayEditorProps{
 master:PatternMasterItem;items:PatternVersionItem[];initialVersionId?:string;
 topics:CatalogTag[];colors?:CatalogTag[];apiFetch:typeof fetch;nextColorwayNo:number;canManage?:boolean;
 thumbnailUrls?:Map<string,string>;onPreview?(item:PatternVersionItem):void;
 onResolveThumbnail?(assetId:string):Promise<string|undefined>;
 onUploadPatternImage?(file:File):Promise<string>;
 onClose():void;onSave(edit:Edit):Promise<void>;
}
function modifications(tiles:Tile[]){
 const changes:Change[]=[];
 for(const {source,remark,image,removed} of tiles){
  if(!source)changes.push({remark,patternImageAssetId:image});
  else if(removed)changes.push({id:source.id,remove:true});
  else{
   const change:Change={id:source.id};
   if(remark!==source.remark)change.remark=remark;
   if(image!==source.patternImageAssetId)change.patternImageAssetId=image;
   if(Object.keys(change).length>1)changes.push(change);
  }
 }
 return changes;
}

export function PatternColorwayEditor({
 master,items,initialVersionId,topics,apiFetch,nextColorwayNo,canManage=false,onClose,onSave,
 thumbnailUrls=new Map(),onPreview,onResolveThumbnail,colors,onUploadPatternImage
}:PatternColorwayEditorProps){
 const confirm=useConfirm();
 const [tiles,setTiles]=useState<Tile[]>(()=>items.map(source=>({key:source.id,source,remark:source.remark,image:source.patternImageAssetId})));
 const sequence=useRef(0);
 const [stagedThumbs,setStagedThumbs]=useState(new Map<string,string>());
 const [customColors,setCustomColors]=useState<CatalogTag[]>([]);
 const [colorDraft,setColorDraft]=useState<string[]|null>(null);
 const assigned=master.colorTags??[];
 const [topicDraft,setTopicDraft]=useState<string[]|null>(null);
 const [custom,setCustom]=useState<CatalogTag[]>([]);
 const topicOptions=[...topics,...master.topicTags.filter(t=>!topics.some(x=>x.id===t.id)),...custom];
 const colorOptions=masterColorChoices([...(colors??[]),...assigned.filter(t=>!colors?.some(c=>c.id===t.id))]);
 const desktop=usePatternDesktop();
 const [width,setWidth]=useState(String(master.widthCm??'')),[height,setHeight]=useState(String(master.heightCm??''));
 const [confirmRemove,setConfirmRemove]=useState<PatternVersionItem|null>(null);
 const [working,setWorking]=useState(false),[error,setError]=useState('');
 const workRef=useRef(false);
 const closeButton=useRef<HTMLButtonElement>(null),initialField=useRef<HTMLElement>(null);
 const sizeDirty=width!==String(master.widthCm??'')||height!==String(master.heightCm??'');
 const changes=modifications(tiles);
 const pending=tiles.some(t=>!!t.attempt);
 const unsaved=!!(changes.length||topicDraft||colorDraft||sizeDirty||pending);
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
   if(e.key==='Escape'){
    const menu=document.querySelector<HTMLDetailsElement>('[data-pattern-editor] details[open]');
    if(menu){e.preventDefault();menu.open=false;menu.querySelector('summary')?.focus();return;}
    if(e.defaultPrevented||document.querySelector('dialog[open]'))return;e.preventDefault();void latestClose.current();}
   if(e.key==='Tab'){
    const buttons=Array.from(document.querySelectorAll<HTMLElement>('[data-pattern-editor] summary,[data-pattern-editor] button:not([disabled]),[data-pattern-editor] input:not([disabled],[hidden])')).filter(el=>el.getClientRects().length);
    if(!buttons.length)return;
    if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons[buttons.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===buttons[buttons.length-1]){e.preventDefault();buttons[0].focus();}
   }
  };
  const outside=(event:Event)=>{
   document.querySelectorAll<HTMLDetailsElement>('[data-pattern-editor] details[open]').forEach(menu=>{
    if(!menu.contains(event.target as Node))menu.open=false;
   });
  };
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('focusin',outside,true);
  document.addEventListener('keydown',key);
  return ()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('focusin',outside,true);document.removeEventListener('keydown',key);if(before?.isConnected)before.focus();else if(beforeLabel)Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-label]')).find(button=>button.getAttribute('aria-label')===beforeLabel)?.focus();};
 },[]);
 const call=async(fn:()=>Promise<void>,after?:()=>void)=>{
  if(workRef.current)return;workRef.current=true;setWorking(true);setError('');
  try{await fn();after?.();}catch(e){
   setError(e instanceof Error?e.message:'保存失败，请核对权限或引用后重试。');
  }finally{workRef.current=false;setWorking(false);}
 };
 const patch=(key:string,change:Partial<Tile>)=>setTiles(all=>all.map(t=>t.key===key?{...t,...change}:t));
 const upload=async(key:string,file:File,assetId?:string)=>{
  patch(key,{attempt:{file,assetId}});
  try{
   if(!assetId){
    const id=await onUploadPatternImage!(file);
    if(!/^[0-9a-f-]{36}$/.test(id))throw Error('上传未返回有效图片标识。');
    assetId=id;
   }
   const url=await verifyPatternThumbnail(await onResolveThumbnail?.(assetId));
   setStagedThumbs(before=>new Map(before).set(assetId!,url));
   patch(key,{image:assetId,attempt:undefined});
  }catch(cause){
   patch(key,{attempt:{file,assetId,error:assetId?'图片已上传，缩略图无法显示。':cause instanceof Error?cause.message:'上传失败'}});
  }
 };
 const append=(files:File[])=>{
  const count=Math.max(1,files.length);
  if(nextColorwayNo+tiles.filter(t=>!t.source).length+count-1>4294967295||changes.length+count>200){
   setError('已达到配色编号或单次修改数量上限。');return;
  }
  const added=Array.from({length:count},():Tile=>({key:'new'+sequence.current++,remark:'',image:null}));
  setTiles(all=>[...all,...added]);
  if(files.length)void call(async()=>{
   for(const [i,file] of files.entries())await upload(added[i].key,file);
  });
 };
 const save=()=>call(async()=>{
  const edit:Edit={changes,expectedNext:nextColorwayNo};
  if(sizeDirty)edit.dimensions=parsePatternDimensionDraft(width,height);
  if(topicDraft)edit.topics={ids:topicDraft.filter(id=>!id.startsWith('draft:')),names:topicDraft.filter(id=>id.startsWith('draft:')).map(id=>id.slice(6))};
  if(colorDraft){
   const {colorTagIds,newColorTags,newColorHexes}=masterColorPayload(colorDraft);
   edit.colors={ids:colorTagIds,names:newColorTags,hexes:newColorHexes};
  }
  const removed=tiles.filter(t=>t.removed).map(t=>t.source!.patternNo);
  if(removed.length&&!await confirm({title:'保存花型并删除配色？',message:'将永久删除 '+removed.join('、')+' 及对应花型图。',confirmText:'保存并删除',danger:true}))return;
  await onSave(edit);
  onClose();
 });
 let next=nextColorwayNo;
 return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-2 sm:p-4" role="presentation">
  <div data-pattern-editor role="dialog" aria-modal="true" aria-label={'编辑花型 '+master.masterNo}
   className="flex max-h-[95dvh] w-full max-w-[860px] flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
   <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e2e8f0] px-4 py-3">
    <h2 className="text-lg font-semibold">编辑花型 <strong className="ml-2 select-text" aria-label={'花型编号 '+master.masterNo}>{master.masterNo}</strong></h2>
    <DialogDismissButton ref={closeButton} label="关闭配色编辑" onClick={close}/>
   </header>
   <div className="pattern-edit-body">
   <section className="pattern-edit-base">
    <div className="pattern-edit-size">
     {canManage?<PatternDimensionFields width={width} height={height} disabled={working} onChange={(w,h)=>{setWidth(w);setHeight(h);}}/>:
      <span>花型尺寸 {formatPatternDimensions(master)}</span>}
    </div>
    {canManage?<PatternTagField desktop={desktop} label="题材标签" disabled={working} pending={!!topicDraft}
     selected={topicDraft?topicOptions.filter(t=>topicDraft.includes(t.id)):master.topicTags}>
     <TopicTagPicker desktop={desktop} pending={!!topicDraft} onRemoveDraft={id=>setCustom(list=>list.filter(t=>t.id!==id))} defer apiFetch={apiFetch} ariaLabel="修改题材标签" options={topicOptions}
      selected={topicDraft??master.topicTags.map(t=>t.id)} onChange={setTopicDraft} onTagCreated={tag=>setCustom(list=>[...list,tag])} disabled={working}/>
    </PatternTagField>:<div>题材标签　{asTags(master.topicTags)}</div>}
    {canManage?<PatternTagField desktop={desktop} label="花型色系" colors disabled={working||!colors} pending={!!colorDraft}
     selected={colorDraft?[...colorOptions,...customColors].filter(t=>colorDraft.includes(t.id)):assigned}>
     <ColorFilter tagLayout={desktop} pending={!!colorDraft} custom={customColors} onCustom={setCustomColors} ariaLabel="修改花型色系" selected={colorDraft??assigned.map(t=>t.id)}
      onChange={setColorDraft} options={colorOptions} disabled={working||!colors}/>
    </PatternTagField>:<div>花型色系　<ColorNames tags={assigned}/></div>}
   </section>
   <section className="pattern-edit-gallery-area">
   <h3 className="text-sm font-semibold mb-2">配色与图片 · {tiles.filter(t=>!t.removed).length}</h3>
   <div className="pattern-gallery">
    {tiles.map(tile=>{
     const {source,key,image,attempt,remark}=tile;
     const code=source?.patternNo??master.masterNo+'-'+next++;
     const url=image?(stagedThumbs.get(image)??thumbnailUrls.get(image)):undefined;
     const preview=image?<PatternThumbnail key={url??image} url={url} hasImage alt={source?code:'新配色花型图'}
      onOpen={source&&onPreview&&image===source.patternImageAssetId?()=>onPreview(source):undefined}
      onRetry={onResolveThumbnail?()=>onResolveThumbnail(image):undefined}/>:null;
     const editNote=(button:HTMLButtonElement)=>{
      const card=button.closest('article')!;
      patch(key,{showNote:true});
      requestAnimationFrame(()=>card.querySelector<HTMLInputElement>('input:not([type=file])')?.focus());
     };
     const removeTile=()=>{
      if(source)setConfirmRemove(source);
      else setTiles(list=>list.filter(t=>t.key!==key));
     };
     return <article key={key} aria-label={code} tabIndex={-1} ref={source&&source.id===initialVersionId?initialField:undefined}>
      <div className="flex items-center gap-2">
       <strong className="mr-auto break-all">{code}{!source&&'（预计）'}</strong>
       {canManage&&!tile.removed&&(desktop?<ActionMenu label={'更多操作 '+code} disabled={working} alignEnd actions={[
        {label:remark?'编辑备注':'添加备注',onSelect:editNote},
        {label:'删除配色',ariaLabel:'删除配色 '+code,danger:true,onSelect:removeTile}
       ]}/>:<details className="pattern-tile-menu">
        <summary aria-label={'更多操作 '+code}><MoreHorizontal size={18}/></summary>
        <div>
         <button type="button" disabled={working} onClick={event=>{
          event.currentTarget.closest('details')!.open=false;
          const card=event.currentTarget.closest('article')!;
          patch(key,{showNote:true});
          requestAnimationFrame(()=>card.querySelector<HTMLInputElement>('input:not([type=file])')?.focus());
         }}>{remark?'编辑备注':'添加备注'}</button>
         <button type="button" className="text-rose-700" disabled={working} aria-label={'删除配色 '+code}
          onClick={event=>{
           const menu=event.currentTarget.closest('details')!;
           menu.open=false;menu.querySelector('summary')?.focus();
           if(source)setConfirmRemove(source);
           else setTiles(list=>list.filter(t=>t.key!==key));
          }}>删除配色</button>
        </div>
       </details>)}
      </div>
      {tile.removed?<div className="pattern-gallery-removed">待删除<button disabled={working} onClick={()=>patch(key,{removed:false})}>撤销删除</button></div>:<>
       {canManage&&onUploadPatternImage?<ImageUploadField label={source?'上传花型图 '+code:'新配色花型图'} prompt="上传花型图"
        disabled={working} preview={preview} onSelect={([file])=>void call(()=>upload(key,file))}
        removeLabel={'删除花型图 '+code} onRemove={()=>patch(key,{image:null,attempt:undefined})}/>:
        preview??<span>暂无花型图</span>}
       {attempt&&(attempt.error?<div>
        <p role="alert" className="break-all text-rose-700">{attempt.file.name} · {attempt.error}</p>
        <button disabled={working} onClick={()=>void call(()=>upload(key,attempt.file,attempt.assetId))}>重试图片</button>
        <button disabled={working} onClick={()=>patch(key,{attempt:undefined})}>放弃本次选图</button>
       </div>:<p role="status">上传图片中…</p>)}
       {canManage?tile.showNote||remark?<input disabled={working} aria-label={source?'版本备注 '+code:'新版本备注'} placeholder="配色备注" maxLength={500}
        className="w-full rounded border px-2" value={remark} onChange={e=>patch(key,{remark:e.target.value,showNote:true})}/>:
        null:remark}
      </>}
     </article>;
    })}
    {canManage&&<div className="pattern-gallery-add">
     {onUploadPatternImage&&<ImageUploadField multiple label="添加配色" prompt="添加配色" disabled={working} onSelect={append}/>}
     <button type="button" disabled={working} onClick={()=>append([])}>添加空白配色</button>
    </div>}
   </div>
   </section>
   </div>
   {error&&<p role="alert" className="px-4 py-2 text-sm text-rose-700">{error}</p>}
   {canManage&&<footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-4 py-3">
    <button type="button" className="pattern-action pattern-action-secondary" disabled={working} onClick={close}>取消</button>
    <button type="button" className="pattern-action pattern-action-primary" disabled={working||pending||!unsaved} onClick={save}>保存花型</button>
   </footer>}
   {confirmRemove&&<PatternDeleteDialog staged key={confirmRemove.id} apiFetch={apiFetch} kind="colorway"
    id={confirmRemove.id} label={confirmRemove.patternNo} onClose={()=>setConfirmRemove(null)}
    onDelete={async()=>patch(confirmRemove.id,{removed:true,attempt:undefined})}/>}
  </div>
 </div>;
}
