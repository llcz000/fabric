import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {Button,IconButton,Input,Tooltip} from '../ui/fabric';
import type {CatalogTag} from './catalogModel';
import {Swatch} from './ColorFilter';

export function FilterCustomTagManagement({kind,managing,onToggle,tags,pending,run,onAdd,onDelete}:{
 kind:'题材'|'色系';managing:boolean;onToggle():void;tags:CatalogTag[];pending:boolean;
 run(work:()=>Promise<void>):void;onAdd?:(name:string,swatch:string)=>Promise<void>;onDelete?:(tag:CatalogTag)=>Promise<void>;
}){
 const [name,setName]=useState(''),[swatch,setSwatch]=useState('#779db4');
 const color=kind==='色系';
 if(!onAdd&&!onDelete)return null;
 const add=()=>{if(!onAdd||!name.trim()||pending)return;run(async()=>{await onAdd(name,swatch);setName('');});};
 return <div className="pattern-filter-manage">
  <Button variant="quiet" disabled={pending} onClick={onToggle}>{managing?'返回'+kind+'筛选':'管理自定义'+kind}</Button>
  {managing&&onDelete&&<ul className="pattern-filter-custom-list">
   {tags.map(tag=><li key={tag.id}><span>{color&&<Swatch {...tag}/>}<span>{tag.name}</span></span>
    <Tooltip text={'删除自定义'+kind+' '+tag.name}><IconButton variant="quiet" label={'删除自定义'+kind+' '+tag.name} disabled={pending} onClick={()=>run(()=>onDelete(tag))}><Trash2 size={16}/></IconButton></Tooltip>
   </li>)}
   {!tags.length&&<li className="pattern-filter-custom-empty">暂无自定义{kind}</li>}
  </ul>}
  {managing&&onAdd&&<div className="pattern-filter-custom-add">
   {color&&<Input type="color" aria-label="选择自定义色值" title="选择自定义色值" value={swatch} disabled={pending} onChange={e=>setSwatch(e.target.value)}/>}
   <Input aria-label={'添加自定义'+kind} placeholder={'输入自定义'+kind} maxLength={32} value={name} disabled={pending}
    onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();add();}}}/>
   <Button variant="secondary" disabled={pending||!name.trim()} onClick={add}>添加</Button>
  </div>}
 </div>;
}
