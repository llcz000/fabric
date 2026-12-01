import {ChevronLeft,ChevronRight} from 'lucide-react';
import type {ReactNode} from 'react';
import type {PatternVersionItem} from './patternModel';
import type {CatalogImageResolver} from './ProductImageTabs';
import {PatternOriginalImage,PatternPreviewDialog,PatternPreviewLayout} from './PatternPreviewDialog';

type ImageVersion=Pick<PatternVersionItem,'id'|'masterId'|'colorwayNo'|'patternNo'|'patternImageAssetId'>;

/** Keep the opened colorway's master as the gallery boundary; no neighboring master leakage. */
export function galleryVersions<T extends ImageVersion>(selected:T,versions:T[]):T[]{
 const sameMaster=versions.filter(v=>v.masterId===selected.masterId&&v.patternImageAssetId);
 if(!sameMaster.some(v=>v.id===selected.id))return selected.patternImageAssetId?[selected]:[];
 return [...sameMaster].sort((a,b)=>a.colorwayNo-b.colorwayNo||a.id.localeCompare(b.id));
}
export function PatternOriginalViewer<T extends ImageVersion>({current,versions,resolveImages,onChange,onClose,thumbnail,details,onRetryVersions}:{
 current:T;versions:T[];resolveImages:CatalogImageResolver;
 onChange?(next:T):void;onClose():void;
 thumbnail?:string;details?:ReactNode;onRetryVersions?():void;
}){
 const options=galleryVersions(current,versions);
 const position=Math.max(0,options.findIndex(item=>item.id===current.id));
 const multiple=!!onChange&&options.length>1;
 const switchTo=(direction:-1|1)=>{
  if(multiple)onChange?.(options[(position+direction+options.length)%options.length]);
 };
 const label='花型原图 '+current.patternNo;
 return <PatternPreviewDialog title={label} closeLabel="关闭原图"
  heading={<>{current.patternNo}{multiple&&<span className="ml-2 text-xs text-slate-500">{position+1}/{options.length}</span>}</>}
  onClose={onClose} onKeyDown={event=>{
   if(!multiple||event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
   event.preventDefault();
   switchTo(event.key==='ArrowLeft'?-1:1);
  }}>
  <PatternPreviewLayout details={details}>
   <PatternOriginalImage key={current.id+':'+current.patternImageAssetId} assetId={current.patternImageAssetId}
    imageLabel={label} thumbnail={thumbnail} resolveImages={resolveImages}/>
   {(multiple||onRetryVersions)&&<div className="mt-2 flex items-center justify-center gap-3">
    {multiple&&<button type="button" aria-label="上一配色原图" onClick={()=>switchTo(-1)}
     className="v2-business-button v2-business-touch"><ChevronLeft size={18}/></button>}
    {onRetryVersions&&<button type="button" className="pattern-text-action" onClick={onRetryVersions}>重试读取配色</button>}
    {multiple&&<button type="button" aria-label="下一配色原图" onClick={()=>switchTo(1)}
     className="v2-business-button v2-business-touch"><ChevronRight size={18}/></button>}
   </div>}
  </PatternPreviewLayout>
 </PatternPreviewDialog>;
}
