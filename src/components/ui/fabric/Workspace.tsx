import React,{useRef,useState,type ComponentProps,type ReactNode} from 'react';
import {Check,Plus,X,ChevronDown,Ellipsis} from 'lucide-react';
import {Button,IconButton,Tooltip,Input,Dialog,SearchInput,Empty} from './index';

// Keep native semantics, refs, existing focus traps and business-owned state.
export function DataTable(props:ComponentProps<'table'>){
 return <table data-fu="table" {...props}/>;
}
export function FilterBar({as='div',...props}:({as:'form'}&ComponentProps<'form'>)|({as?:'div'}&ComponentProps<'div'>)){
 return as==='form'?<form data-fu="filter" {...props as ComponentProps<'form'>}/>:<div data-fu="filter" {...props as ComponentProps<'div'>}/>;
}
export function BatchActions({children,...props}:ComponentProps<'div'>){
 return <div role="group" aria-label="批量操作" data-fu="batch" {...props}>{children}</div>;
}
export function TileGrid(props:ComponentProps<'ul'>){
 return <ul data-fu="tiles" {...props}/>;
}
export function ImageWall(props:ComponentProps<'div'>){
 return <div data-fu="tiles" {...props}/>;
}
export function OrderedGallery(props:ComponentProps<'ol'>){
 return <ol data-fu="tiles" {...props}/>;
}
export function EditorPanel(props:ComponentProps<'section'>){
 return <section data-fu="edit" {...props}/>;
}
export function EditForm(props:ComponentProps<'form'>){
 return <form data-fu="edit" {...props}/>;
}
export function ChoiceDialog(props:ComponentProps<'dialog'>){
 return <dialog aria-modal="true" data-fu="choice" {...props}/>;
}
export function DetailDrawer(props:ComponentProps<'dialog'>){
 return <dialog data-fu="drawer" {...props}/>;
}
export function StatCard(props:ComponentProps<'article'>){
 return <article data-fu="stat" {...props}/>;
}
const desktopQuery='(min-width:1024px)';
function subscribeDesktop(change:()=>void){
 if(typeof window==='undefined'||!window.matchMedia)return ()=>{};
 const media=window.matchMedia(desktopQuery);
 media.addEventListener('change',change);
 return ()=>media.removeEventListener('change',change);
}
export function useDesktopControls(){
 return React.useSyncExternalStore(subscribeDesktop,()=>typeof window!=='undefined'&&!!window.matchMedia?.(desktopQuery).matches,()=>false);
}

export type MenuAction={label:string;ariaLabel?:string;danger?:boolean;disabled?:boolean;disabledReason?:string;onSelect:(trigger:HTMLButtonElement)=>void};
export function ActionMenu({actions,menuClassName,label="更多操作",disabled,alignEnd,iconTrigger=false,iconVariant='secondary',viewportPopover=false}:{
 actions:MenuAction[];menuClassName?:string;label?:string;disabled?:boolean;alignEnd?:boolean;iconTrigger?:boolean;iconVariant?:'secondary'|'quiet';viewportPopover?:boolean;
}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null);
 const trigger=()=>root.current?.querySelector<HTMLButtonElement>('button[aria-haspopup=menu]');
 function close(restore=true){
  if(restore)trigger()?.focus({preventScroll:true});
  setOpen(false);
 }
 React.useLayoutEffect(()=>{
  if(!open||disabled)return;
  const panel=menu.current,button=trigger();if(!panel||!button)return;
  if(!viewportPopover){panel.querySelector<HTMLButtonElement>('[role=menuitem]:not([disabled])')?.focus();return;}
  if(!panel.matches(':popover-open'))panel.showPopover();
  const place=()=>{
   const rect=button.getBoundingClientRect(),margin=8,gap=5;
   const width=window.visualViewport?.width??window.innerWidth,height=window.visualViewport?.height??window.innerHeight;
   panel.style.maxWidth=Math.max(0,width-margin*2)+'px';panel.style.maxHeight=Math.max(44,height-margin*2)+'px';
   const below=height-rect.bottom-gap-margin,above=rect.top-gap-margin;
   const up=below<panel.offsetHeight&&above>below;
   panel.style.maxHeight=Math.max(44,up?above:below)+'px';
   const left=alignEnd?rect.right-panel.offsetWidth:rect.left;
   panel.style.left=Math.max(margin,Math.min(left,width-panel.offsetWidth-margin))+'px';
   panel.style.top=Math.max(margin,up?rect.top-gap-panel.offsetHeight:rect.bottom+gap)+'px';
  };
  place();
  const observer=new ResizeObserver(place);observer.observe(button);observer.observe(panel);
  const outside=(event:Event)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))close(false);};
  document.addEventListener('pointerdown',outside,true);
  window.addEventListener('resize',place);window.addEventListener('scroll',place,true);window.visualViewport?.addEventListener('resize',place);
  panel.querySelector<HTMLButtonElement>('[role=menuitem]:not([disabled])')?.focus({preventScroll:true});
  return()=>{observer.disconnect();document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);window.visualViewport?.removeEventListener('resize',place);if(panel.matches(':popover-open'))panel.hidePopover();};
 },[open,disabled,viewportPopover,alignEnd]);
 return <div className="fu-action-menu" ref={root}
  onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))close(false)}}
  onKeyDown={event=>{
   if(!open)return;
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
   if(event.key!=='ArrowUp'&&event.key!=='ArrowDown'&&event.key!=='Home'&&event.key!=='End')return;
   event.preventDefault();
   const list=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not([disabled])'));
   if(!list.length)return;
   const index=list.indexOf(document.activeElement as HTMLButtonElement);
   list[event.key==='Home'?0:event.key==='End'?list.length-1:(index+(event.key==='ArrowDown'?1:-1)+list.length)%list.length]?.focus({preventScroll:true});
  }}>
  {iconTrigger?<Tooltip text="更多操作"><IconButton variant={iconVariant} disabled={disabled} label={label} aria-expanded={open}
   aria-haspopup="menu" onClick={()=>setOpen(!open)}><Ellipsis size={17}/></IconButton></Tooltip>:
   <Button variant="secondary" disabled={disabled} aria-label={label} aria-expanded={open} aria-haspopup="menu" onClick={()=>setOpen(!open)}><Ellipsis size={18}/></Button>}
  {open&&!disabled&&<div ref={menu} popover={viewportPopover?'manual':undefined} style={!viewportPopover&&alignEnd?{left:'auto',right:0}:undefined} className={menuClassName} role="menu" aria-label="更多操作">
   {actions.map(action=><button key={action.label} type="button" role="menuitem" aria-label={action.ariaLabel}
    title={action.disabledReason??action.label} disabled={action.disabled||!!action.disabledReason} data-danger={action.danger}
    onClick={event=>{const from=viewportPopover?trigger()??event.currentTarget:event.currentTarget;close();action.onSelect(from)}}>{action.label}</button>)}
  </div>}
 </div>;
}

export function viewModeItems(disableGrid=false){
 return [{value:'grid',label:'平铺',disabled:disableGrid},{value:'list',label:'列表'}] as const;
}

export function SegmentedControl<T extends string>({items,value,onChange,label,className}:{
 items:readonly {value:T;label:ReactNode;disabled?:boolean}[];value:T;onChange:(value:T)=>void;label:string;className?:string;
}){
 return <div role="group" aria-label={label} data-fu="segments" className={className}>
  {items.map(item=><button type="button" key={item.value} disabled={item.disabled} aria-pressed={value===item.value}
   onClick={()=>onChange(item.value)}>{item.label}</button>)}
 </div>;
}

type Tag={name:string;selected:boolean;archived?:boolean;removable?:boolean;icon?:ReactNode};
const tagKey=(s:string)=>s.normalize('NFKC').trim().toLowerCase();
export function TagMultiSelect({items,label,disabled=false,onToggle,onRemove,onClear,compact=false,field,selectOnly=false,heading=label,pending=false,limit=10}:{
 items:Tag[];label:string;disabled?:boolean;field?:"topic"|"color";selectOnly?:boolean;heading?:string;pending?:boolean;limit?:number;onToggle:(name:string,swatch?:string)=>boolean|Promise<boolean>;
 onRemove?:(name:string)=>void;onClear?:()=>void;compact?:boolean;
}){
 const [name,setName]=useState(''),[notice,tell]=useState('');
 const input=useRef<HTMLInputElement>(null);
 const [swatch,setSwatch]=useState('#779db4');
 const color=field==='color',noun=color?'颜色':'题材';
 const count=items.filter(t=>t.selected).length,full=count>=limit;
 async function add(){
  const text=name.trim(),found=items.find(t=>tagKey(t.name)===tagKey(text));
  if(!text||disabled)return;
  if(found?.selected){tell('“'+found.name+'”已选中');input.current?.select();return;}
  if(found?.archived){tell('已归档的'+noun+'不能新增关联');return;}
  if(full){tell('已选满 '+limit+' 项，请先取消一项');return;}
  if(color&&/[\p{Cc}\p{Cf}]/u.test(text)){tell('请输入有效的颜色名称');return;}
  if(await (color&&!found?onToggle(text,swatch):onToggle(found?.name??text))){
   setName('');tell(found?'已选中已有标签“'+found.name+'”':'');input.current?.focus();
  }
 }
 return <div role="group" aria-label={label} className="fu-tags" data-field={field}>
  {field&&<div className="fu-tag-heading"><strong>{heading}</strong>{pending&&<small className="text-amber-800">未保存</small>}<span aria-live="polite">{count} / {limit}</span>
   {onClear&&<Button variant="quiet" disabled={disabled||!count} onClick={()=>{tell('');onClear();}}>清空</Button>}
  </div>}
  <div className={compact?'pattern-topic-choices':'fu-tag-list'}>
   {items.map(t=>{
    const chip=<button type="button" key={t.name} aria-pressed={t.selected} className={compact?'pattern-topic-option':'fu-tag'}
     disabled={disabled||(!t.selected&&(full||t.archived))}
     onClick={()=>{tell('');void onToggle(t.name);}}>{!field&&t.selected&&<Check size={14} aria-hidden/>}{t.icon}<span>{t.name}</span>
     {field&&t.selected&&<Check size={14} aria-hidden/>}</button>;
    return t.removable&&onRemove?<div className="fu-tag-custom" key={t.name}>{chip}
     <button type="button" disabled={disabled} aria-label={'移除自定义'+noun+' '+t.name} onClick={()=>{tell('');onRemove(t.name);}}><X size={14}/></button>
    </div>:chip;
   })}
  </div>
  {!selectOnly&&<div className="fu-tag-add">
   {color&&<input type="color" aria-label="选择自定义色值" title="选择颜色" value={swatch} disabled={disabled} onChange={e=>setSwatch(e.target.value)}/>}
   <Input ref={input} aria-label={'自定义'+noun} maxLength={32} placeholder={field?(color?'输入颜色名称，如水漾蓝':'输入题材名称，如山茶花'):compact?'输入自定义题材':'输入题材，如山茶花'}
    disabled={disabled} value={name} onChange={e=>{setName(e.target.value);tell('');}}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();void add();}}}/>
   <Button variant="secondary" disabled={disabled||!name.trim()||full} onClick={()=>void add()}><Plus size={15}/>{field?'添加':'添加题材'}</Button>
   {!field&&onClear&&<><span aria-live="polite">已选 {count} 项</span>
    <Button variant="quiet" disabled={disabled||!count} onClick={()=>{tell('');onClear();}}>清空标签</Button></>}
  </div>}
  {(notice||full)&&<span role="status">{notice||'已选满 '+limit+' 项，请先取消一项'}</span>}
 </div>;
}

type ImageControls={
 drag:Pick<ComponentProps<'div'>,'draggable'|'onDragStart'|'onDragEnd'>;
 drop:Pick<ComponentProps<'div'>,'onDragOver'|'onDragLeave'|'onDrop'> & {'data-target':boolean};
 moveKey:(event:React.KeyboardEvent)=>void;
};
// Drag only a known item in this group. External files still go to the upload field.
export function ImageManager<T extends string|number>({ids,disabled=false,onMove,children}:{
 ids:readonly T[];disabled?:boolean;onMove:(from:number,to:number)=>void;
 children:(id:T,index:number,controls:ImageControls)=>ReactNode;
}){
 const source=useRef<T|null>(null),[target,mark]=useState<T|null>(null);
 const reset=()=>{source.current=null;mark(null);};
 const movable=!disabled&&ids.length>1;
 return <>{ids.map((id,index)=><React.Fragment key={id}>{children(id,index,{
  drag:{draggable:movable,onDragStart:e=>{
   if(!movable)return;
   source.current=id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-product-position',String(index));
  },onDragEnd:reset},
  drop:{'data-target':target===id,onDragOver:e=>{
   if(!movable||source.current===null)return;
   e.preventDefault();e.dataTransfer.dropEffect='move';mark(id);
  },onDragLeave:e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))mark(null);},
  onDrop:e=>{
   if(!movable||source.current===null)return;
   e.preventDefault();const from=ids.indexOf(source.current);reset();
   if(from>=0&&from!==index)onMove(from,index);
  }},
  moveKey:e=>{
   if(!movable||!['ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();const to=index+(e.key==='ArrowLeft'?-1:1);
   if(to>=0&&to<ids.length)onMove(index,to);
  },
 })}</React.Fragment>)}</>;
}

export type CustomerPickerRow={id:string;name:string;detail?:string;disabled?:boolean};
export function CustomerPicker({open,trigger,rows,query,onQueryChange,selectedId,onSelect,onConfirm,onOpenChange,busy=false,loading=false,disabled=false,searchLabel='搜索客户',status,extra,empty}:{
 open:boolean;trigger?:React.ReactElement;rows:readonly CustomerPickerRow[];query:string;onQueryChange:(value:string)=>void;selectedId:string;onSelect:(id:string)=>void;
 onConfirm:()=>void;onOpenChange:(open:boolean)=>void;busy?:boolean;loading?:boolean;disabled?:boolean;searchLabel?:string;status?:ReactNode;extra?:ReactNode;empty?:ReactNode;
}){
 const searchRoot=useRef<HTMLDivElement>(null);
 const canConfirm=!busy&&!loading&&!disabled&&rows.some(row=>row.id===selectedId&&!row.disabled);
 return <Dialog title="选择客户" open={open} trigger={trigger} onOpenChange={onOpenChange} dismissDisabled={busy}
   onOpenAutoFocus={event=>{const input=searchRoot.current?.querySelector('input');if(input){event.preventDefault();input.focus();}}}
   footer={<><Button variant="secondary" disabled={busy} onClick={()=>onOpenChange(false)}>取消</Button><Button disabled={!canConfirm} onClick={onConfirm}>确认选择</Button></>}>
   <div ref={searchRoot}><SearchInput role="searchbox" aria-label={searchLabel} placeholder="客户名称、联系人或城市" value={query} onChange={onQueryChange} disabled={busy||disabled} maxLength={160}/></div>
   {status}
   <div className="fu-customer-picker-list" aria-busy={loading}>
    {!loading&&rows.map(row=><button key={row.id} type="button" aria-label={[row.name,row.detail,'选择'].filter(Boolean).join(' ')} aria-pressed={selectedId===row.id} disabled={busy||disabled||row.disabled}
     onClick={()=>onSelect(row.id)}><span>{row.name}</span><span>{row.detail??'—'}</span>{selectedId===row.id&&<Check size={17} aria-hidden/>}</button>)}
    {!loading&&!rows.length&&(empty??<Empty title="没有匹配的客户"><Button variant="quiet" onClick={()=>onQueryChange('')}>清空条件</Button></Empty>)}
    {extra}
   </div>
 </Dialog>;
}

export function RadioGroup({label,options,value,onChange,name,disabled=false}:{
 label:string;options:readonly {value:string;label:ReactNode;disabled?:boolean}[];
 value:string;onChange:(value:string)=>void;name?:string;disabled?:boolean;
}){
 const group=React.useId();
 return <fieldset className="fu-radio" disabled={disabled}>
  <legend>{label}</legend>
  <div>{options.map(item=><label key={item.value}>
   <input type="radio" name={name??group} value={item.value} checked={value===item.value}
    disabled={item.disabled} onChange={()=>onChange(item.value)}/>
   {item.label}
  </label>)}</div>
 </fieldset>;
}

export function Disclosure({summary,children,...props}:Omit<ComponentProps<'details'>,'className'> & {summary:ReactNode}){
 return <details className="fu-disclosure" {...props}>
  <summary>{summary}<ChevronDown aria-hidden size={18}/></summary>
  <div>{children}</div>
 </details>;
}

export function DetailGroup({title,extra,items}:{
 title:string;extra?:ReactNode;items:readonly {label:string;value?:ReactNode}[];
}){
 return <section className="fu-details" aria-label={title}>
  <div className="fu-details-heading"><h3>{title}</h3>{extra}</div>
  <dl>{items.map(({label,value})=><div key={label}>
   <dt>{label}</dt><dd>{value==null||value===''?'—':value}</dd>
  </div>)}</dl>
 </section>;
}
