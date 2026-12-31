import {useRef,useState} from 'react';
import {Check,Plus,X} from 'lucide-react';
import {Button,Input} from '../ui/fabric';
import {TagMultiSelect} from '../ui/fabric/Workspace';
import type {CatalogTag} from './catalogModel';

export const swatches=new Map([
 ['红色','#d44749'],['橙色','#ed8739'],['黄色','#f4cc42'],['绿色','#409568'],
 ['蓝色','#447bd7'],['紫色','#9062bf'],['粉色','#f1a0bd'],['大地色','#a67b55'],
 ['黑色','#22252b'],['白色','#fff'],['灰色','#939aa5'],
 ['多彩','conic-gradient(#d44749 0 25%,#f4cc42 25% 50%,#409568 50% 75%,#447bd7 75%)']
]);
// Historical production dictionary names are display aliases, not additional protected presets.
const legacySwatches=new Map([['藏蓝','#25395b'],['棕色','#8b5e3c'],['米色','#e7d5b6'],['米白','#f7f2e7'],['多色',swatches.get('多彩')!]]);
export function resolveColorSwatch(name:string,swatch?:string){
 return swatches.get(name)??(swatch&&/^#[a-f0-9]{6}$/i.test(swatch)?swatch:undefined)??legacySwatches.get(name);
}
export function Swatch({name,swatch}:{name:string;swatch?:string}){
 const background=resolveColorSwatch(name,swatch);
 return background?<span className="pattern-swatch" style={{background}} aria-hidden="true"/>:null;
}
const normalize=(name:string)=>name.trim().normalize('NFKC').toLowerCase().trim();
type Props={
 tagLayout?:boolean;pending?:boolean;
 options:CatalogTag[];
 selected:string[];
 onChange:(ids:string[])=>void;
 ariaLabel:string;
 disabled?:boolean;
 custom?:CatalogTag[];
 onCustom?:(tags:CatalogTag[])=>void;
};

// Only drafts may be removed. A saved shared tag can be deselected, never deleted here.
export function ColorFilter(props:Props){
 if(!props.tagLayout)return <LegacyColors {...props}/>;
 const {options,selected,onChange,ariaLabel,disabled,custom=[],onCustom,pending}=props;
 const choices=[...options,...custom];
 return <TagMultiSelect field="color" selectOnly={!onCustom} label={ariaLabel} heading={onCustom?'花型色系':'色系'}
  disabled={disabled} pending={pending} items={choices.map(t=>({
   name:t.name,selected:selected.includes(t.id),archived:t.isArchived,icon:<Swatch {...t}/>,removable:custom.includes(t)
  }))}
  onToggle={(name,swatch)=>{
   const existing=choices.find(t=>t.name===name);
   if(existing){
    onChange(selected.includes(existing.id)?selected.filter(id=>id!==existing.id):[...selected,existing.id]);
   }else{
    if(!onCustom||!swatch)return false;
    const tag={id:'custom:'+swatch+':'+name,name,swatch,isArchived:false};
    onCustom([...custom,tag]);onChange([...selected,tag.id]);
   }
   return true;
  }} onRemove={name=>{
   const tag=custom.find(t=>t.name===name);if(!tag||!onCustom)return;
   onCustom(custom.filter(t=>t!==tag));onChange(selected.filter(id=>id!==tag.id));
  }} onClear={()=>onChange([])}/>;
}

function LegacyColors({options,selected,onChange,ariaLabel,disabled=false,custom=[],onCustom}:Props){
 const [name,setName]=useState(''),[swatch,setSwatch]=useState('#779db4'),[notice,tell]=useState('');
 const input=useRef<HTMLInputElement>(null);
 const full=selected.length>=10;
 const add=()=>{
  const text=name.trim();
  if(!text||!onCustom||disabled)return;
  const key=normalize(text);
  if(!key||/[\p{Cc}\p{Cf}]/u.test(text)||[...key].length>64){tell('请输入有效的颜色名称');return;}
  const match=[...options,...custom].find(t=>normalize(t.name)===key);
  if(match?.isArchived){tell('已归档的颜色不能新增关联');return;}
  if(match&&selected.includes(match.id)){tell('“'+match.name+'”已选中');input.current?.select();return;}
  if(full){tell('已选满 10 项，请先取消一项');return;}
  const tag=match??{id:'custom:'+swatch+':'+text,name:text,swatch,isArchived:false};
  if(!match)onCustom([...custom,tag]);
  tell(match?'已选中已有标签“'+match.name+'”':'');
  onChange([...selected,tag.id]);setName('');input.current?.focus();
 };
 function chip(tag:CatalogTag){
  const on=selected.includes(tag.id);
  return <button key={tag.id} type="button" className="fu-color-chip" aria-pressed={on}
   disabled={disabled||(!on&&(full||tag.isArchived))}
   title={tag.isArchived?'已归档标签，仅可移除':undefined}
   onClick={()=>{tell('');onChange(on?selected.filter(id=>id!==tag.id):[...selected,tag.id]);}}>
   {on&&<Check size={14} aria-hidden="true"/>}<Swatch {...tag}/><span>{tag.name}</span>
  </button>;
 }
 return <div className="fu-colors" role="group" aria-label={ariaLabel}>
  <div className="fu-color-list">
   {options.map(chip)}
   {custom.map(t=><div key={t.id} className="fu-color-draft">
    {chip(t)}
    <button type="button" disabled={disabled} aria-label={'移除自定义颜色 '+t.name}
     onClick={()=>{tell('');onCustom?.(custom.filter(x=>x.id!==t.id));onChange(selected.filter(v=>v!==t.id));}}><X size={14}/></button>
   </div>)}
  </div>
  {onCustom&&<>
   <div className="fu-color-add">
    <input type="color" aria-label="选择自定义色值" title="选择颜色" value={swatch} disabled={disabled} onChange={e=>setSwatch(e.target.value)}/>
    <Input ref={input} aria-label="自定义颜色" placeholder="输入颜色名称，如水漾蓝" value={name} maxLength={32} disabled={disabled}
     onChange={e=>{setName(e.target.value);tell('');}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();add();}}}/>
    <Button variant="secondary" disabled={disabled||!name.trim()} onClick={add}><Plus size={15}/>添加颜色</Button>
   </div>
   <div className="fu-color-status"><span aria-live="polite">已选 {selected.length} 项</span>
    <Button variant="quiet" disabled={disabled||!selected.length} onClick={()=>{tell('');onChange([]);}}>清空色系</Button>
   </div>
  </>}
  {(notice||full)&&<span role="status">{notice||'已选满 10 项，请先取消一项'}</span>}
 </div>;
}
