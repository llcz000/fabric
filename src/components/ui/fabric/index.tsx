import React, {useId, useRef, useState, type ComponentProps, type ReactNode} from 'react';
import * as Modal from '@radix-ui/react-dialog';
import {Check, Inbox, LoaderCircle, Search, X} from 'lucide-react';
import {DialogDismissButton} from '../DialogDismissButton';
import './fabric.css';

export {LibraryPagination as Pagination} from '../../product-master-v2/LibraryPagination';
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
export function SearchInput({value,onChange,disabled=false,...props}:Omit<ComponentProps<'input'>,'type'|'value'|'onChange'|'defaultValue'|'ref'> & {value:string;onChange:(value:string)=>void;'aria-label':string}){
  const ref=useRef<HTMLInputElement>(null);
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
  const [from,to]=value;
  return <div role="group" aria-label={label} className="fu-range">
    <Input type="date" aria-label={label+'开始'} value={from} max={to||undefined} disabled={disabled} onChange={e=>onChange([e.target.value,to])}/>
    至<Input type="date" aria-label={label+'结束'} value={to} min={from||undefined} disabled={disabled} onChange={e=>onChange([from,e.target.value])}/>
  </div>;
}
type LayerProps={title:string;description?:string;open:boolean;onOpenChange:(open:boolean)=>void;children:ReactNode;footer?:ReactNode;trigger:React.ReactElement};
function Layer({title,description,open,onOpenChange,children,footer,trigger,drawer}:LayerProps & {drawer?:boolean}){
  return <Modal.Root open={open} onOpenChange={onOpenChange}>
    <Modal.Trigger asChild>{trigger}</Modal.Trigger>
    <Modal.Portal>
      <Modal.Overlay className="fu-mask"/>
      <Modal.Content className="fu-layer" data-drawer={!!drawer} {...(!description?{'aria-describedby':undefined}:{})}>
        <header><Modal.Title>{title}</Modal.Title><DialogDismissButton label={'关闭'+title} onClick={()=>onOpenChange(false)}/></header>
        {description&&<Modal.Description>{description}</Modal.Description>}
        <div className="fu-body">{children}</div>
        {footer&&<footer>{footer}</footer>}
      </Modal.Content>
    </Modal.Portal>
  </Modal.Root>;
}
export function Dialog(props:LayerProps){return <Layer {...props}/>;}
export function Drawer(props:LayerProps){return <Layer {...props} drawer/>;}
type TabItem={id:string;label:ReactNode;panel:ReactNode};
export function Tabs({items,value,onChange,label}:{items:TabItem[];value:string;onChange:(id:string)=>void;label:string}){
  const uid=useId();
  return <div className="fu-tabs">
    <div role="tablist" aria-label={label}>
      {items.map(({id,label},i)=><button key={id} type="button" role="tab" id={uid+'t'+id} aria-selected={id===value}
        tabIndex={id===value?0:-1} aria-controls={uid+'p'+id} onClick={()=>onChange(id)}
        onKeyDown={e=>{
          const next=({ArrowRight:(i+1)%items.length,ArrowLeft:(i+items.length-1)%items.length,Home:0,End:items.length-1} as Record<string,number>)[e.key];
          if(typeof next!=='number')return;
          e.preventDefault();onChange(items[next].id);document.getElementById(uid+'t'+items[next].id)?.focus();
        }}>{label}</button>)}
    </div>
    {items.map(({id,panel})=><div key={id} role="tabpanel" tabIndex={0} id={uid+'p'+id} aria-labelledby={uid+'t'+id} hidden={id!==value}>{id===value&&panel}</div>)}
  </div>;
}
export function Tooltip({text,children}:{text:string;children:ReactNode}){
  const id=useId(),[visible,setVisible]=useState(false);
  return <span className="fu-tip" onMouseEnter={()=>setVisible(true)} onMouseLeave={()=>setVisible(false)}
    onFocus={()=>setVisible(true)} onBlur={()=>setVisible(false)} onKeyDown={e=>{if(visible&&e.key==='Escape'){e.stopPropagation();setVisible(false);}}}>
    {React.isValidElement<{'aria-describedby'?:string}>(children)?React.cloneElement(children,{'aria-describedby':id}):children}
    <span id={id} role="tooltip" hidden={!visible}>{text}</span>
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
