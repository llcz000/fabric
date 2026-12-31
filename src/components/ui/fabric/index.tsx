import {GalleryTabs,type TabProps} from '../../product-master-v2/GalleryTabs';
import React, {useEffect, useId, useRef, useState, type ComponentProps, type ReactNode} from 'react';
import * as Modal from '@radix-ui/react-dialog';
import {CalendarDays, ChevronLeft, ChevronRight, Check, Inbox, LoaderCircle, Search, X} from 'lucide-react';
import {DialogDismissButton} from '../DialogDismissButton';
import './fabric.css';

import {LibraryPagination} from '../../product-master-v2/LibraryPagination';

export function Pagination({children,label,...props}:ComponentProps<typeof LibraryPagination>&{children?:ReactNode}) {
  const pager=(where:string)=><LibraryPagination {...props} label={label+where}/>;
  return <div className="fu-pages">{children==null?pager(''):<>
    {pager('顶部')}{children}{pager('底部')}
  </>}</div>;
}
type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary'|'secondary'|'quiet'|'danger';
  loading?: boolean;
};
export function Button({variant='primary',loading,disabled,type='button',className='',children,...props}:ButtonProps) {
  return <button {...props} type={type} className={'fu-button '+className} data-variant={variant}
    disabled={loading||disabled} aria-busy={loading||undefined}>
    {loading && <LoaderCircle size={16} className="fu-spin" aria-hidden/>}{children}
  </button>;
}
export function IconButton({label,variant='secondary',...props}:Omit<ButtonProps,'className'>&{label:string}) {
  return <Button {...props} variant={variant} className="fu-icon" aria-label={label}/>;
}
export function Input({className='',...props}:ComponentProps<'input'>){
  return <input {...props} className={'fu-control '+className}/>;
}
export function Textarea({className='',...props}:ComponentProps<'textarea'>){
  return <textarea rows={3} {...props} className={'fu-control '+className}/>;
}
export function Select({className='',...props}:ComponentProps<'select'>){
  return <select {...props} className={'fu-control '+className}/>;
}
type FieldControl = {id:string; 'aria-invalid'?:true; 'aria-describedby'?:string; required?:boolean};
export function FormField({label,hint,error,required,children}:{label:string;hint?:string;error?:string;required?:boolean;children:(props:FieldControl)=>ReactNode}){
  const id=useId(), note=id+'-note';
  return <div className="fu-field">
    <label htmlFor={id}>{label}{required&&<span aria-hidden> *</span>}</label>
    {children({id,required,'aria-invalid':error?true:undefined,'aria-describedby':error||hint?note:undefined})}
    {(hint||error)&&<small id={note} role={error?'alert':undefined}>{error||hint}</small>}
  </div>;
}
export function SearchInput({value,onChange,disabled=false,embedded=false,inputRef,searchType='search',...props}:Omit<ComponentProps<'input'>,'type'|'value'|'onChange'|'defaultValue'|'ref'> & {value:string;onChange:(value:string)=>void;'aria-label':string;embedded?:boolean;inputRef?:React.Ref<HTMLInputElement>;searchType?:'text'|'search'}){
  const ref=useRef<HTMLInputElement>(null);
  if(embedded)return <input type={searchType} autoComplete="off" {...props} disabled={disabled} data-fu="search" ref={inputRef} value={value} onChange={e=>onChange(e.target.value)}/>;
  return <div className="fu-search">
    <Search size={17} aria-hidden/>
    <input {...props} type="text" inputMode="search" ref={ref} autoComplete="off" disabled={disabled}
      value={value} onChange={e=>onChange(e.target.value)}/>
    {value&&!disabled&&!props.readOnly&&<IconButton label="清空搜索" variant="quiet" onClick={()=>{onChange('');ref.current?.focus();}}><X size={16}/></IconButton>}
  </div>;
}
export function Checkbox({children,className='',...props}:Omit<ComponentProps<'input'>,'type'>){
  return <label className={'fu-check '+className}>
    <input {...props} type="checkbox"/><span aria-hidden><Check size={13} strokeWidth={3}/></span>{children}
  </label>;
}
export function DateRangePicker({value,onChange,disabled,label='日期范围'}:{value:[string,string];onChange:(value:[string,string])=>void;disabled?:boolean;label?:string}){
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState(value);
  const [from,to]=draft;
  const now=new Date();
  const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const [month,setMonth]=useState(today.slice(0,7));
  const [year,m]=month.split('-').map(Number);
  const first=new Date(year,m-1,1);
  const days=new Date(year,m,0).getDate();
  const move=(step:number)=>{
    const target=new Date(year,m-1+step,1);
    setMonth(target.getFullYear()+'-'+String(target.getMonth()+1).padStart(2,'0'));
  };
  const commit=(range:[string,string])=>{setOpen(false);onChange(range)};
  const rangeText=([a,b]:[string,string])=>a===b?a:(a||'不限')+' 至 '+(b||'不限');
  return <Dialog open={open} title={'选择'+label} onOpenChange={next=>{
    if(next){setDraft(value);setMonth((value[0]||value[1]||today).slice(0,7))}
    setOpen(next);
  }} trigger={<Button variant="secondary" disabled={disabled} className="fu-date-trigger"
    aria-label={label+'，'+(rangeText(value)||'未选择')}><CalendarDays size={17}/>{rangeText(value)||'选择起止日期'}</Button>}
    footer={<>
      <Button variant="quiet" onClick={()=>commit(['',''])}>清空日期</Button>
      <Button variant="secondary" onClick={()=>setOpen(false)}>取消</Button>
      <Button disabled={!from||!to} onClick={()=>commit(draft)}>确定</Button>
    </>}>
    <div className="fu-calendar">
      <div className="fu-month">
        <IconButton label="上个月" disabled={month==='1000-01'} onClick={()=>move(-1)}><ChevronLeft size={17}/></IconButton>
        <Input type="month" aria-label="显示月份" min="1000-01" max="9999-12" value={month}
          onChange={e=>{if(e.target.value&&e.target.validity.valid)setMonth(e.target.value)}}/>
        <IconButton label="下个月" disabled={month==='9999-12'} onClick={()=>move(1)}><ChevronRight size={17}/></IconButton>
      </div>
      <div className="fu-days">
        {[...'一二三四五六日'].map(day=><span key={day}>{day}</span>)}
        {Array.from({length:days},(_,i)=>{
          const iso=month+'-'+String(i+1).padStart(2,'0');
          return <button type="button" key={iso} aria-label={iso} aria-current={iso===today?'date':undefined}
            aria-pressed={iso===from||iso===to} data-between={iso>from&&iso<to}
            style={i===0?{gridColumnStart:(first.getDay()+6)%7+1}:undefined}
            onClick={()=>setDraft(!from||to?[iso,'']:iso<from?[iso,from]:[from,iso])}>{i+1}</button>;
        })}
      </div>
      <p aria-live="polite">{!from?'请选择起始日期':!to?from+' 起，请选择截止日期':rangeText(draft)}</p>
    </div>
  </Dialog>;
}
type LayerProps={title:string;description?:string;open:boolean;onOpenChange:(open:boolean)=>void;children:ReactNode;footer?:ReactNode;trigger?:React.ReactElement;dismissDisabled?:boolean;onOpenAutoFocus?:(event:Event)=>void;onCloseAutoFocus?:(event:Event)=>void;contentClassName?:string;bodyClassName?:string;footerClassName?:string;preventOutsideDismiss?:boolean};
function Layer({title,description,open,onOpenChange,children,footer,trigger,drawer,dismissDisabled=false,onOpenAutoFocus,onCloseAutoFocus,contentClassName,bodyClassName,footerClassName,preventOutsideDismiss=false}:LayerProps & {drawer?:boolean}){
  return <Modal.Root open={open} onOpenChange={onOpenChange}>
    {trigger&&<Modal.Trigger asChild>{trigger}</Modal.Trigger>}
    <Modal.Portal>
      <Modal.Overlay className="fu-mask"/>
      <Modal.Content className={'fu-layer'+(contentClassName?' '+contentClassName:'')} data-drawer={!!drawer} onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus} onEscapeKeyDown={event=>{if(dismissDisabled)event.preventDefault();}} onInteractOutside={event=>{if(dismissDisabled||preventOutsideDismiss)event.preventDefault();}} {...(!description?{'aria-describedby':undefined}:{})}>
        <header><Modal.Title>{title}</Modal.Title><DialogDismissButton label={'关闭'+title} disabled={dismissDisabled} onClick={()=>onOpenChange(false)}/></header>
        {description&&<Modal.Description>{description}</Modal.Description>}
        <div className={'fu-body'+(bodyClassName?' '+bodyClassName:'')}>{children}</div>
        {footer&&<footer className={footerClassName}>{footer}</footer>}
      </Modal.Content>
    </Modal.Portal>
  </Modal.Root>;
}
export function Dialog(props:LayerProps){return <Layer {...props}/>;}
export function Drawer(props:LayerProps){return <Layer {...props} drawer/>;}
export function Tabs(props:TabProps){return <GalleryTabs {...props}/>;}
// One accessible, viewport-positioned tooltip at a time, including inside sticky/scrolling tables.
let activeTooltip:((visible:boolean)=>void)|undefined;
export function Tooltip({text,children}:{text:string;children:ReactNode}){
  const id=useId(),[visible,setVisible]=useState(false);
  const anchor=useRef<HTMLSpanElement>(null),tip=useRef<HTMLSpanElement>(null);
  function show(){
    if(activeTooltip!==setVisible)activeTooltip?.(false);
    activeTooltip=setVisible;setVisible(true);
  }
  function hide(){
    if(activeTooltip===setVisible)activeTooltip=undefined;
    setVisible(false);
  }
  useEffect(()=>()=>{if(activeTooltip===setVisible)activeTooltip=undefined;},[]);
  useEffect(()=>{
    const target=anchor.current,panel=tip.current;
    if(!visible||!target||!panel)return;
    if(typeof panel.showPopover==='function'&&!panel.matches(':popover-open'))panel.showPopover();
    const place=()=>{
      const r=target.getBoundingClientRect(),v=window.visualViewport;
      const left=v?.offsetLeft??0,top=v?.offsetTop??0,width=v?.width??document.documentElement.clientWidth,height=v?.height??document.documentElement.clientHeight;
      const gap=8;
      const w=panel.offsetWidth,h=panel.offsetHeight;
      const x=Math.min(left+width-w-gap,Math.max(left+gap,r.left+(r.width-w)/2));
      const y=r.top-h-gap>=top+gap?r.top-h-gap:r.bottom+gap;
      panel.style.left=Math.max(left+gap,x)+'px';
      panel.style.top=Math.max(top+gap,Math.min(top+height-h-gap,y))+'px';
    };
    const dismiss=()=>{if(activeTooltip===setVisible)activeTooltip=undefined;setVisible(false);};
    const onScroll=()=>{
      const r=target.getBoundingClientRect();
      // Keyboard focus may itself scroll a row into view. Keep that tip attached,
      // but dismiss a mouse tip or a target that was scrolled out of the viewport.
      if(target.contains(document.activeElement)&&r.bottom>0&&r.top<window.innerHeight&&r.right>0&&r.left<window.innerWidth)place();
      else dismiss();
    };
    place();window.addEventListener('resize',place);window.addEventListener('scroll',onScroll,true);
    window.visualViewport?.addEventListener('resize',place);
    window.visualViewport?.addEventListener('scroll',onScroll);
    return()=>{
      window.removeEventListener('resize',place);window.removeEventListener('scroll',onScroll,true);
      window.visualViewport?.removeEventListener('resize',place);window.visualViewport?.removeEventListener('scroll',onScroll);
      if(typeof panel.hidePopover==='function'&&panel.matches(':popover-open'))panel.hidePopover();
    };
  },[visible,text]);
  return <span ref={anchor} className="fu-tip" onMouseEnter={show} onMouseLeave={hide}
    onFocus={show} onBlur={hide} onClick={hide} onKeyDown={e=>{if(visible&&e.key==='Escape'){e.stopPropagation();hide();}}}>
    {React.isValidElement<{'aria-describedby'?:string;title?:string}>(children)?React.cloneElement(children,{'aria-describedby':[children.props['aria-describedby'],id].filter(Boolean).join(' '),title:undefined}):children}
    <span ref={tip} id={id} role="tooltip" popover="manual" hidden={!visible}>{text}</span>
  </span>;
}
export function Badge({tone='neutral',children}:{tone?:'neutral'|'info'|'success'|'warning'|'danger';children:ReactNode}){
  return <span className="fu-badge" data-tone={tone}>{children}</span>;
}
export function Empty({title,children}:{title:string;children?:ReactNode}){
  return <div className="fu-empty"><Inbox aria-hidden size={28}/>{title}{children}</div>;
}
export function Skeleton({width='100%',height=16}:{width?:number|string;height?:number|string}){
  return <div aria-hidden className="fu-skeleton" style={{width,height}}/>;
}
