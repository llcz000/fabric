import {TagMultiSelect} from '../ui/fabric/Workspace';
import {Button} from '../ui/fabric';
import {useTagPanel} from './PatternTagControls';
import {FilterCustomTagManagement} from './FilterCustomTagManagement';
/** P1-7 topic filter: 16 preset + custom topics collapse into one dropdown,
 * selected topics are listed on their own row and can be removed one by one. */
import {useId,useMemo,useRef,useState} from 'react';
import {ChevronDown,X} from 'lucide-react';
import type {CatalogTag} from './catalogModel';
import {TOPIC_PRESETS,sortedTopicTags} from './topicCatalog';

export interface TopicFilterOption{
 key:string;name:string;id:string;available:boolean;checked:boolean;
}

export interface TopicFilterGroups{
 presets:TopicFilterOption[];others:TopicFilterOption[];
}

/** Pure helper: build dropdown options from catalog tags.
 * Presets stay listed even when the DB tag has not been seeded yet. */
export function buildTopicFilterGroups(topics:CatalogTag[],selected:string[]):TopicFilterGroups{
 const merged=sortedTopicTags(topics);
 const selectedSet=new Set(selected);
 const presets:TopicFilterOption[]=TOPIC_PRESETS.map(name=>{
  const tag=merged.find(t=>t.name===name);
  return {key:'preset:'+name,name,id:tag?.id??'',available:true,checked:!!tag&&selectedSet.has(tag.id)};
 });
 const others:TopicFilterOption[]=merged
  .filter(t=>!TOPIC_PRESETS.some(name=>name===t.name))
  .map(t=>({key:'tag:'+t.id,name:t.name,id:t.id,available:!t.isArchived,checked:selectedSet.has(t.id)}));
 return {presets,others};
}

/** Pure helper: resolve the label of every selected tag id, keeping unknown ids visible. */
export function resolveSelectedTopicLabels(topics:CatalogTag[],selected:string[]):{id:string;name:string}[]{
 return selected.map(id=>{
  const tag=topics.find(t=>t.id===id);
  return {id,name:tag?tag.name:'题材 #'+id};
 });
}

export function TopicFilterDropdown({topics,selected,onToggle,onResolveMissing,onAddCustom,onArchiveCustom,label='题材标签',showChips=true,max=10}:{
 topics:CatalogTag[];selected:string[];onToggle(id:string):void;
 onResolveMissing?(name:string):Promise<void>;
 onAddCustom?(name:string):Promise<void>;
 onArchiveCustom?(tag:CatalogTag):Promise<void>;
 label?:string;showChips?:boolean;max?:number;
}){
 const [open,setOpen]=useState(false);
 const [pending,setPending]=useState(false),[error,setError]=useState('');
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [managing,setManaging]=useState(false);
 const panelId=useId();
 useTagPanel(open,trigger,panel,setOpen);
 const groups=useMemo(()=>buildTopicFilterGroups(topics,selected),[topics,selected]);
 const chips=useMemo(()=>resolveSelectedTopicLabels(topics,selected),[topics,selected]);
 const atLimit=selected.length>=max;
 const options=[...groups.presets,...groups.others];
 const run=async(work:()=>Promise<void>)=>{
  if(pending)return;
  setPending(true);setError('');
  try{await work();}catch(e){setError(e instanceof Error?e.message:'题材操作失败，请重试');}
  finally{setPending(false);}
 };
 const toggle=(option:TopicFilterOption)=>{
  if(pending||!option.checked&&(!option.available||atLimit))return;
  if(option.id)onToggle(option.id);
  else if(onResolveMissing)void run(()=>onResolveMissing(option.name));
 };
 return <div className="v2-topic-select" aria-label={label}>
  <Button ref={trigger} variant="secondary" className="v2-topic-trigger" aria-expanded={open} aria-controls={panelId}
   onClick={()=>{if(!open)setManaging(false);setOpen(v=>!v);}}>
   <span className="v2-topic-trigger-label">{label}</span>
   <span className="v2-topic-trigger-count" data-testid="topic-selected-count">{selected.length}</span>
   <ChevronDown size={16} aria-hidden="true" className={open?'v2-topic-caret v2-topic-caret-open':"v2-topic-caret"}/>
  </Button>
  <div id={panelId} ref={panel} popover="manual" className={open?'v2-topic-panel v2-topic-panel-open':'v2-topic-panel'} hidden={!open}
   role="group" aria-label={label+' 选项'}>
   {!managing&&<TagMultiSelect field="topic" selectOnly label={label} disabled={pending} limit={max}
    items={options.map(o=>({name:o.name,selected:o.checked,archived:!o.available}))}
    onToggle={name=>{const option=options.find(o=>o.name===name);if(!option)return false;toggle(option);return true;}}
    onClear={()=>selected.forEach(onToggle)}/>}
   <FilterCustomTagManagement kind="题材" managing={managing} onToggle={()=>{setError('');setManaging(!managing);}}
    tags={groups.others.map(option=>topics.find(tag=>tag.id===option.id)!).filter(Boolean)} pending={pending} run={work=>void run(work)}
    onAdd={onAddCustom} onDelete={onArchiveCustom}/>
   {error?<p role="alert" className="v2-topic-panel-note text-rose-700">{error}</p>:null}
  </div>
  {showChips&&chips.length?<div className="v2-topic-selected" aria-label="已选题材">
   <span className="v2-topic-selected-label">已选题材</span>
   {chips.map(chip=><span key={chip.id} className="v2-topic-chip">
    <span>{chip.name}</span>
    <button type="button" className="v2-topic-chip-remove" aria-label={'移除题材 '+chip.name}
     title={'移除题材 '+chip.name} onClick={()=>onToggle(chip.id)}><X size={12}/></button>
   </span>)}
  </div>:null}
  <span className="sr-only" aria-live="polite">{label}已选 {selected.length} 项，共 {options.length} 个可选项</span>
 </div>;
}
