import {useState} from 'react';
import { ActionIcon } from './ActionIcon';
import type { FabricCatalogItem } from './fabricModel';
import { FabricSearchSelect } from './FabricSearchSelect';
import { type ProductPatternChoice } from './productEditorModel';

const show=(x:string|null|number)=>x===null||x===''?'—':x;

const heading='text-sm font-semibold text-[#191b24]';

const tag='rounded-md border border-[#c3c6d7] bg-white px-3 py-2 text-xs text-[#191b24]';

export interface ProductIdentityChoicesProps{
 version:ProductPatternChoice|null;fabric:FabricCatalogItem|null;
 canChange:boolean;onChooseVersion():void;onChooseFabric():void;
 apiFetch?:typeof fetch;onSelectFabric?(item:FabricCatalogItem):void;
 onPatternLibrary?():void;onFabricLibrary?():void;patternUrl?:string;
}

export function ProductIdentityChoices({
 version,fabric,canChange,onChooseVersion,onChooseFabric,onPatternLibrary,onFabricLibrary,patternUrl,apiFetch,onSelectFabric
}:ProductIdentityChoicesProps){
 const [failed,setFailed]=useState('');
 return <div className="prd-pair">
  <section className="rounded-lg border border-[#c3c6d7] bg-white p-3">
   <header className="flex items-center justify-between gap-2">
    <h2 className={heading}>花型配色</h2>
    {onPatternLibrary?<button type="button" onClick={onPatternLibrary} className="text-xs text-[#0053da]"><ActionIcon name="next"/>去花型库维护</button>:null}
   </header>
   <button type="button" disabled={!canChange} onClick={onChooseVersion}
    aria-label="选择花型版本" className={tag+' mt-2 w-full text-left disabled:opacity-65'}>
    <span className="font-semibold">{version?.patternNo??'选择花型配色'}</span>
    {canChange?<span className="float-right text-[#0053da]">{version?'更换':'选择'}</span>:null}
   </button>
   {version&&<div className="prd-swatch">
    {patternUrl&&patternUrl!==failed?<img src={patternUrl} alt={'当前配色花型 '+version.patternNo} onError={()=>setFailed(patternUrl)}/>:
     <span>{version.patternImageAssetId?'图片暂不可用':'暂无原图'}</span>}
    <div><strong>{version.patternNo}</strong><p>{version.topicTags.length>0&&'题材标签：'}{version.topicTags.map(t=>t.name).join('、')}</p></div>
   </div>}
  </section>
  <section className="rounded-lg border border-[#c3c6d7] bg-white p-3">
   <header className="flex items-center justify-between gap-2">
    <h2 className={heading}>面料</h2>
    {onFabricLibrary?<button type="button" onClick={onFabricLibrary} className="text-xs text-[#0053da]"><ActionIcon name="next"/>去面料库维护</button>:null}
   </header>
   {apiFetch&&onSelectFabric?<FabricSearchSelect apiFetch={apiFetch} fabric={fabric} disabled={!canChange} onSelect={onSelectFabric}/>:
   <button type="button" disabled={!canChange} onClick={onChooseFabric} aria-label="选择面料" className={tag+' mt-2 w-full text-left disabled:opacity-65'}>{fabric?.fabricNo??'搜索选择面料'}</button>}
   {fabric&&<div className="mt-3 space-y-1 text-sm text-slate-600">
    <div>品名：<strong>{show(fabric?.fabricName??null)}</strong></div>
    <div>成分：{show(fabric?.composition??null)}</div>
    <div>克重：{fabric?.weightValue==null?'—':fabric.weightValue+' '+fabric.weightUnit} · 门幅：{fabric?.widthValue==null?'—':fabric.widthValue+' cm'}</div>
    {fabric.remark?.trim()&&<div>面料备注：{fabric.remark}</div>}
   </div>}
  </section>
 </div>;
}

