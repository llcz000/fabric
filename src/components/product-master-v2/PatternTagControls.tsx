import { ActionIcon } from './ActionIcon';
import { useState } from 'react';
import type { CatalogTag } from './catalogModel';
import { addColorTagChoice } from './patternModel';

export function TagSelector({options,selected,onChange,disabled=false,ariaLabel,reserved=0}:{
 options:CatalogTag[];selected:string[];onChange(value:string[]):void;disabled?:boolean;ariaLabel:string;
 reserved?:number;
}){
 return <div className="pattern-color-options" role="group" aria-label={ariaLabel}>
  {options.length?options.map(tag=>{
   const on=selected.includes(tag.id);
   return <button key={tag.id} type="button" aria-label={tag.name} aria-pressed={on} disabled={disabled||(!on&&(selected.length+reserved>=10||tag.isArchived))}
    onClick={()=>onChange(on?selected.filter(x=>x!==tag.id):[...selected,tag.id])}
    title={tag.isArchived?'已归档标签（仅可从历史关联移除）':tag.name}
    >{tag.name}</button>;
  }):<span className="text-[11px] text-[#737686]">暂无可选标签</span>}
 </div>;
}

const presets=['红色','橙色','黄色','绿色','蓝色','紫色','粉色','大地色','黑色','白色','灰色','多彩'];

// Preset names are resolved by the master write transaction on first use.
export function masterColorChoices(tags:CatalogTag[]){
 const names=new Set(tags.map(t=>t.name));
 return [...tags,...presets.filter(name=>!names.has(name)).map(name=>({id:'preset:'+name,name,isArchived:false}))];
}
export function masterColorPayload(ids:string[]){
 return {colorTagIds:ids.filter(id=>!id.startsWith('preset:')),
  newColorTags:ids.filter(id=>id.startsWith('preset:')).map(id=>id.slice(7))};
}

export function InlineColorTagEditor({options,tagIds,newColorTags,onChange,disabled=false,label}:{
 options:CatalogTag[];tagIds:string[];newColorTags:string[];
 onChange(value:{tagIds:string[];newColorTags:string[]}):void;
 disabled?:boolean;label:string;
}){
 const [text,setText]=useState(''),[error,setError]=useState('');
 const add=()=>{
  try{onChange(addColorTagChoice(options,tagIds,newColorTags,text));setText('');setError('');}
  catch(e){setError(e instanceof Error?e.message:'颜色名称错误');}
 };
 return <div className="space-y-1">
  <TagSelector ariaLabel={label} options={options} selected={tagIds}
   onChange={next=>onChange({tagIds:next,newColorTags})}
   reserved={newColorTags.length} disabled={disabled}/>
  {newColorTags.length?<div className="flex flex-wrap gap-1" aria-label={'待创建颜色 '+label}>
   {newColorTags.map(name=><button key={name} type="button" disabled={disabled}
    aria-label={'移除自定义颜色 '+name}
    title="取消本次新颜色标签"
    onClick={()=>onChange({tagIds,newColorTags:newColorTags.filter(x=>x!==name)})}
    className="rounded bg-[#e9f0ff] px-1.5 py-0.5 text-[11px] text-[#0053da]">{name} ×</button>)}
   </div>:null}
  <div className="flex max-w-[250px] items-center gap-1">
   <input type="text" aria-label={'自定义颜色 '+label} maxLength={32} value={text}
    disabled={disabled} onChange={e=>{setText(e.target.value);setError('');}}
    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}}
    placeholder="输入自定义颜色" className="w-32 min-w-0 rounded border border-[#c3c6d7] px-1.5 py-1 text-[11px]"/>
   <button type="button" disabled={disabled||tagIds.length+newColorTags.length>=10}
    onClick={add} className="whitespace-nowrap rounded border px-1.5 py-1 text-[11px] text-[#0053da]"><ActionIcon name="add"/>添加颜色</button>
  </div>
  {error?<span role="alert" className="block text-[11px] text-rose-700">{error}</span>:null}
 </div>;
}

