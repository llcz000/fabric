import {TagMultiSelect} from '../ui/fabric/Workspace';
import React,{useState} from 'react';
import type {CatalogTag} from './catalogModel';
import {ensureTopicTag,TOPIC_PRESETS,sortedTopicTags} from './topicCatalog';

/** Presets can be chosen even before corresponding DB tags exist.
 * New tags are written only after an explicit user selection. */
export function TopicTagPicker({tagLayout=false,pending=false,onRemoveDraft,apiFetch,options,selected,onChange,onTagCreated,defer=false,disabled=false,ariaLabel}:{
 apiFetch:typeof fetch;options:CatalogTag[];selected:string[];onChange(ids:string[]):void;
 tagLayout?:boolean;pending?:boolean;onRemoveDraft?:(id:string)=>void;defer?:boolean;onTagCreated?(tag:CatalogTag):void;disabled?:boolean;ariaLabel:string;
}){
 const [working,setWorking]=useState(false),[error,setError]=useState('');
 const merged=sortedTopicTags(options);
 const others=merged.filter(t=>!TOPIC_PRESETS.some(name=>name===t.name));
 const add=async(name:string)=>{
  if(working||disabled)return false;
  const found=options.find(t=>t.name===name.trim());
  if(found&&selected.includes(found.id)){onChange(selected.filter(id=>id!==found.id));return true;}
  if(selected.length>=10)return false;
  setWorking(true);setError('');
  try{
   const text=name.trim();
   if(!text||text.length>32)throw Error('题材名称须为 1 至 32 个字');
   const tag=defer?(options.find(t=>t.name===text)??{id:'draft:'+text,name:text,isArchived:false}):await ensureTopicTag(apiFetch,options,name);
   if(!found)onTagCreated?.(tag);
   onChange([...selected,tag.id]);return true;
  }catch(e){setError(e instanceof Error?e.message:'题材标签保存失败');return false;}
  finally{setWorking(false);}
 };
 const items=[...TOPIC_PRESETS,...others.map(t=>t.name)].map(name=>{
  const tag=options.find(t=>t.name===name);
  return {name,selected:!!tag&&selected.includes(tag.id),archived:tag?.isArchived,removable:tagLayout&&!!onRemoveDraft&&tag?.id.startsWith('draft:')&&!TOPIC_PRESETS.some(p=>p===name)};
 });
 return <div className="space-y-2">
  <TagMultiSelect label={ariaLabel} items={items} compact={!tagLayout} field={tagLayout?'topic':undefined} heading="题材标签" pending={pending}
   onClear={tagLayout?()=>{setError('');onChange([]);}:undefined} onRemove={name=>{
    const tag=options.find(t=>t.name===name);if(!tag)return;onRemoveDraft?.(tag.id);onChange(selected.filter(id=>id!==tag.id));
   }} disabled={disabled||working} onToggle={add}/>
  {error?<p role="alert" className="text-xs text-rose-700">{error}</p>:null}
 </div>;
}
