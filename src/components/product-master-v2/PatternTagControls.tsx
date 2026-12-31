import {ChevronDown} from 'lucide-react';
import {Button} from '../ui/fabric';
import { useEffect,useId,useLayoutEffect,useRef,useState,type RefObject } from 'react';
import type { CatalogTag } from './catalogModel';

import {DialogDismissButton} from '../ui/DialogDismissButton';

import {ColorFilter,Swatch,swatches} from './ColorFilter';
import {FilterCustomTagManagement} from './FilterCustomTagManagement';
import {isCustomColor} from './colorCatalog';
export function ColorNames({tags,empty='—'}:{tags:CatalogTag[];empty?:string}){
 return tags.length?<span className="pattern-color-names">{tags.map(tag=>
  <span key={tag.id}><Swatch {...tag}/>{tag.name}</span>)}</span>:<>{empty}</>;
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

export function PatternTagField({desktop,...props}:React.ComponentProps<typeof TagDropdown>&{desktop:boolean}){
 return desktop?<>{props.children}</>:<TagDropdown {...props}/>;
}

/** All pattern tag pickers share the same top-layer anchoring, sizing and dismissal. */
export function useTagPanel(open:boolean,trigger:RefObject<HTMLButtonElement|null>,panel:RefObject<HTMLDivElement|null>,setOpen:(open:boolean)=>void){
 const close=()=>{setOpen(false);trigger.current?.focus({preventScroll:true});};
 useLayoutEffect(()=>{
  if(!open)return;
  const button=trigger.current,menu=panel.current;
  if(!button||!menu)return;
  // The top layer avoids clipping by both the native dialog and the scrolling editor.
  if(!menu.matches(':popover-open'))menu.showPopover();
  const place=()=>{
   const rect=button.getBoundingClientRect(),viewport=window.visualViewport;
   const top=viewport?.offsetTop??0,left=viewport?.offsetLeft??0;
   const right=left+(viewport?.width??innerWidth),bottom=top+(viewport?.height??innerHeight);
   const above=rect.top-top-16,below=bottom-rect.bottom-16;
   const width=Math.min(Math.max(rect.width,460),right-left-20);
   menu.style.width=width+'px';
   // A constrained popover reports its clipped height. Measure the actual scrolling contents.
   const content=menu.querySelector<HTMLElement>('.pattern-tag-scroll');
   const needed=content?content.scrollHeight+2:menu.scrollHeight+2;
   const up=below<Math.min(needed,400)&&above>below;
   Object.assign(menu.style,{left:Math.max(left+10,Math.min(rect.left,right-width-10))+'px',right:'auto',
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
  const resize=new ResizeObserver(place);resize.observe(menu);resize.observe(button);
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
 },[open,trigger,panel,setOpen]);
 return close;
}

export function TagDropdown({label,selected,colors=false,disabled=false,pending=false,children,actions}:{
 label:string;selected:CatalogTag[];colors?:boolean;disabled?:boolean;pending?:boolean;
 children:React.ReactNode;actions?:(close:()=>void)=>React.ReactNode;
}){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false);
 const close=useTagPanel(open,trigger,panel,setOpen);
 return <div className="pattern-tag-field">
  <Button variant="secondary" ref={trigger} disabled={disabled} aria-expanded={open} aria-controls={id}
   className="pattern-tag-trigger" title={selected.map(t=>t.name).join('、')} onClick={()=>setOpen(!open)}>
   <span>{label}{pending&&<small>未保存</small>}</span>
   <span className="pattern-tag-value">{selected.length?selected.map(tag=><span key={tag.id}>{colors&&<Swatch {...tag}/>}{tag.name}</span>):'选填'}</span>
   <ChevronDown size={16} aria-hidden="true"/>
  </Button>
  <div id={id} ref={panel} popover="manual" className="pattern-tag-panel" role="group" aria-label={label+'选项'}>
   {open&&<><div className="pattern-tag-scroll">{children}</div>
    {actions&&<div className="pattern-tag-actions">{actions(close)}</div>}</>}
  </div>
 </div>;
}

const presets=Array.from(swatches.keys());

// Preset names are resolved by the master write transaction on first use.
export function masterColorChoices(tags:CatalogTag[]){
 const names=new Set(tags.map(t=>t.name));
 return [...tags,...presets.filter(name=>!names.has(name)).map(name=>({id:'preset:'+name,name,isArchived:false}))];
}
export function masterColorPayload(ids:string[]){
 const added=ids.filter(id=>id.startsWith('preset:')||id.startsWith('custom:'));
 return {colorTagIds:ids.filter(id=>!added.includes(id)),
  newColorTags:added.map(id=>id.startsWith('custom:')?id.slice(15):id.slice(7)),
  ...(added.some(id=>id.startsWith('custom:'))?{newColorHexes:added.map(id=>id.startsWith('custom:')?id.slice(7,14):null)}:{})};
}

export function MasterColorMenu({options,selected,onChange,onAddCustom,onArchiveCustom}:{options:CatalogTag[];selected:string[];onChange:(ids:string[])=>void;onAddCustom?:(name:string,swatch:string)=>Promise<void>;onArchiveCustom?:(tag:CatalogTag)=>Promise<void>}){
 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null),panelId=useId(),panel=useRef<HTMLDivElement>(null);
 useTagPanel(open,trigger,panel,setOpen);
 const [managing,setManaging]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState('');
 const run=async(work:()=>Promise<void>)=>{if(pending)return;setPending(true);setError('');try{await work();}catch(e){setError(e instanceof Error?e.message:'色系操作失败，请重试');}finally{setPending(false);}};
 const names=options.filter(t=>selected.includes(t.id)).map(t=>t.name).join('、');
 return <div className="v2-topic-select pattern-color-filter">
  <Button variant="secondary" ref={trigger} className="v2-topic-trigger" aria-label="色系" aria-description={names||'全部色系'} title={names||'全部色系'}
   aria-expanded={open} aria-controls={panelId} onClick={()=>{if(!open)setManaging(false);setOpen(v=>!v);}}>
   色系<span className="v2-topic-trigger-count">{selected.length}</span><ChevronDown size={16} aria-hidden="true" className={open?"v2-topic-caret v2-topic-caret-open":"v2-topic-caret"}/>
  </Button>
  <div id={panelId} ref={panel} popover="manual" hidden={!open} className={open?'v2-topic-panel v2-topic-panel-open':'v2-topic-panel'} role="group" aria-label="筛选花型色系">
   {!managing&&<ColorFilter tagLayout ariaLabel="可选色系" options={options} selected={selected} onChange={onChange} disabled={pending}/>}
   <FilterCustomTagManagement kind="色系" managing={managing} onToggle={()=>{setError('');setManaging(!managing);}} tags={options.filter(isCustomColor)} pending={pending} run={work=>void run(work)} onAdd={onAddCustom} onDelete={onArchiveCustom}/>
   {error?<p role="alert" className="v2-topic-panel-note text-rose-700">{error}</p>:null}
  </div>
 </div>;
}

export function ColorQuickEdit({number,options,assigned,onSave,onClose}:{
 number:string;options:CatalogTag[];assigned:CatalogTag[];onSave:(ids:string[])=>Promise<void>;onClose:()=>void;
}){
 const desktop=usePatternDesktop();
 const dialog=useRef<HTMLDialogElement>(null);
 const [custom,setCustom]=useState<CatalogTag[]>([]);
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
  <ColorFilter tagLayout={desktop} custom={custom} onCustom={setCustom} ariaLabel="修改花型色系" options={choices} selected={draft} onChange={setDraft} disabled={busy}/>
  {error&&<p role="alert">{error}</p>}
  <footer><button type="button" disabled={busy} className="pattern-action pattern-action-secondary" onClick={onClose}>取消</button>
   <button type="button" disabled={busy} className="pattern-action pattern-action-primary" onClick={save}>{busy?'保存中…':'保存色系'}</button></footer>
 </dialog>;
}
