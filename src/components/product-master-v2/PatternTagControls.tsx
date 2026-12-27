import { ActionIcon } from './ActionIcon';
import {Check,ChevronDown} from 'lucide-react';
import { useEffect,useId,useLayoutEffect,useRef,useState } from 'react';
import type { CatalogTag } from './catalogModel';
import { addColorTagChoice } from './patternModel';

import {DialogDismissButton} from '../ui/DialogDismissButton';

const swatches=new Map([
 ['红色','#d44749'],['橙色','#ed8739'],['黄色','#f4cc42'],['绿色','#409568'],
 ['蓝色','#447bd7'],['紫色','#9062bf'],['粉色','#f1a0bd'],['大地色','#a67b55'],
 ['黑色','#22252b'],['白色','#fff'],['灰色','#939aa5'],
 ['多彩','conic-gradient(#d44749 0 25%,#f4cc42 25% 50%,#409568 50% 75%,#447bd7 75%)']
]);
function Swatch({name}:{name:string}){
 const background=swatches.get(name);
 return background?<span className="pattern-swatch" style={{background}} aria-hidden="true"/>:null;
}
export function ColorNames({tags,empty='—'}:{tags:CatalogTag[];empty?:string}){
 return tags.length?<span className="pattern-color-names">{tags.map(tag=>
  <span key={tag.id}><Swatch name={tag.name}/>{tag.name}</span>)}</span>:<>{empty}</>;
}

/** A draft stays with its owner. Opening and dismissing the picker never commits it. */
export function usePatternDesktop(){
 const [desktop,setDesktop]=useState(()=>typeof window!=='undefined'&&!!window.matchMedia?.('(min-width:1024px)').matches);
 useEffect(()=>{
  if(typeof window==='undefined'||!window.matchMedia)return;
  const query=window.matchMedia('(min-width:1024px)');
  const update=()=>setDesktop(query.matches);
  query.addEventListener('change',update);
  return ()=>query.removeEventListener('change',update);
 },[]);
 return desktop;
}

export function PatternTopics({desktop,...props}:React.ComponentProps<typeof TagDropdown>&{desktop:boolean}){
 if(!desktop)return <TagDropdown {...props}/>;
 return <section className="pattern-inline-topics">
  <div className="flex items-center gap-2"><span>{props.label}</span>
   {props.pending&&<small className="text-amber-800">未保存</small>}
   <span className="ml-auto text-slate-500">{props.selected.length} / 10</span>
  </div>
  {props.children}
 </section>;
}

export function TagDropdown({label,selected,colors=false,disabled=false,pending=false,children,actions}:{
 label:string;selected:CatalogTag[];colors?:boolean;disabled?:boolean;pending?:boolean;
 children:React.ReactNode;actions?:(close:()=>void)=>React.ReactNode;
}){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false);
 const close=()=>{setOpen(false);trigger.current?.focus({preventScroll:true});};
 useLayoutEffect(()=>{
  if(!open)return;
  const button=trigger.current!,menu=panel.current!;
  // The top layer avoids clipping by both the native dialog and the scrolling editor.
  menu.showPopover();
  const place=()=>{
   const rect=button.getBoundingClientRect(),viewport=window.visualViewport;
   const top=viewport?.offsetTop??0,left=viewport?.offsetLeft??0;
   const right=left+(viewport?.width??innerWidth),bottom=top+(viewport?.height??innerHeight);
   const above=rect.top-top-16,below=bottom-rect.bottom-16;
   const width=Math.min(Math.max(rect.width,colors?380:460),right-left-20);
   const up=below<Math.min(menu.scrollHeight+2,360)&&above>below;
   Object.assign(menu.style,{width:width+'px',left:Math.max(left+10,Math.min(rect.left,right-width-10))+'px',
    maxHeight:Math.max(0,Math.min(400,up?above:below))+'px'});
   menu.style.top=(up?rect.top-6-menu.offsetHeight:rect.bottom+6)+'px';
  };
  const outside=(event:Event)=>{
   if(!menu.contains(event.target as Node)&&!button.contains(event.target as Node))setOpen(false);
  };
  const escape=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();close();}
  };
  place();
  const resize=new ResizeObserver(place);resize.observe(menu);
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('focusin',outside,true);
  document.addEventListener('keydown',escape,true);
  window.addEventListener('scroll',place,true);
  window.addEventListener('resize',place);
  window.visualViewport?.addEventListener('resize',place);
  return()=>{
   resize.disconnect();
   document.removeEventListener('pointerdown',outside,true);
   document.removeEventListener('focusin',outside,true);
   document.removeEventListener('keydown',escape,true);
   window.removeEventListener('scroll',place,true);
   window.removeEventListener('resize',place);
   window.visualViewport?.removeEventListener('resize',place);
   if(menu.matches(':popover-open'))menu.hidePopover();
  };
 },[open,colors]);
 const visible=colors?selected:selected.slice(0,2);
 return <div className="pattern-tag-field">
  <button type="button" ref={trigger} disabled={disabled} aria-expanded={open} aria-controls={id}
   className="pattern-tag-trigger" data-palette={colors||undefined} title={selected.map(t=>t.name).join('、')} onClick={()=>setOpen(!open)}>
   <span>{label}{pending&&<small>未保存</small>}</span>
   <span className="pattern-tag-value">{!visible.length?'选填':colors?<ColorNames tags={visible}/>:visible.map(t=>t.name).join('、')}</span>
   {!colors&&selected.length>2&&<span>共{selected.length}项</span>}
   <ChevronDown size={16} aria-hidden="true"/>
  </button>
  <div id={id} ref={panel} popover="manual" className="pattern-tag-panel" role="group" aria-label={label+'选项'}>
   {open&&<><div className="pattern-tag-scroll">{children}</div>
    {actions&&<div className="pattern-tag-actions">{actions(close)}</div>}</>}
  </div>
 </div>;
}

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
    ><Swatch name={tag.name}/><span>{tag.name}</span>{on&&<Check size={13} aria-hidden="true"/>}</button>;
  }):<span className="text-[11px] text-[#737686]">暂无可选标签</span>}
 </div>;
}

const presets=Array.from(swatches.keys());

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



export function ColorFilter({options,selected,onChange}:{options:CatalogTag[];selected:string[];onChange:(ids:string[])=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),panel=useId();
 const close=()=>{setOpen(false);trigger.current?.focus({preventScroll:true});};
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented)close();};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 const names=options.filter(t=>selected.includes(t.id)).map(t=>t.name).join('、');
 return <div className="v2-topic-select pattern-color-filter" ref={root} onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}>
  <button type="button" ref={trigger} className="v2-topic-trigger" aria-label="色系" aria-description={names||'全部色系'} title={names||'全部色系'}
   aria-expanded={open} aria-controls={panel} onClick={()=>setOpen(v=>!v)}>
   色系<span className="v2-topic-trigger-count">{selected.length}</span><ChevronDown size={16} aria-hidden="true" className={open?"v2-topic-caret v2-topic-caret-open":"v2-topic-caret"}/>
  </button>
  {open&&<div id={panel} className="v2-topic-panel v2-topic-panel-open" role="group" aria-label="筛选花型色系">
   <ul className="v2-topic-option-list pattern-swatch-grid">{options.map(tag=>{
    const checked=selected.includes(tag.id);
    return <li key={tag.id}><button type="button" className="v2-topic-option" aria-pressed={checked} disabled={!checked&&(tag.isArchived||selected.length>=10)}
     onClick={()=>onChange(checked?selected.filter(id=>id!==tag.id):[...selected,tag.id])}>
     <Swatch name={tag.name}/><span>{tag.name}</span>{checked&&<Check size={13} aria-hidden="true"/>}</button></li>;
   })}</ul>
  </div>}
 </div>;
}

export function ColorQuickEdit({number,options,assigned,onSave,onClose}:{
 number:string;options:CatalogTag[];assigned:CatalogTag[];onSave:(ids:string[])=>Promise<void>;onClose:()=>void;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [draft,setDraft]=useState(()=>assigned.map(tag=>tag.id));
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useLayoutEffect(()=>{const node=dialog.current!;node.showModal();return ()=>node.close();},[]);
 const choices=masterColorChoices([...options,...assigned.filter(t=>!options.some(c=>c.id===t.id))]);
 const save=async()=>{
  if(busy)return;
  setBusy(true);setError('');
  try{await onSave(draft);onClose();}catch{setBusy(false);setError('色系保存失败，请重试');}
 };
 return <dialog ref={dialog} aria-label={'修改色系 '+number} className="pattern-color-dialog"
  onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
  <header><h2>修改色系 · {number}</h2><DialogDismissButton label="关闭色系编辑" disabled={busy} onClick={onClose}/></header>
  <TagSelector ariaLabel="修改花型色系" options={choices} selected={draft} onChange={setDraft} disabled={busy}/>
  {error&&<p role="alert">{error}</p>}
  <footer><button type="button" disabled={busy} className="pattern-action pattern-action-secondary" onClick={onClose}>取消</button>
   <button type="button" disabled={busy} className="pattern-action pattern-action-primary" onClick={save}>{busy?'保存中…':'保存色系'}</button></footer>
 </dialog>;
}
