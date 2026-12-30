import React,{useId,type ReactNode} from 'react';

export type TabProps<Id extends string=string>={
 items:readonly {id:Id;label:ReactNode;panel:ReactNode}[];
 value:Id;
 onChange:(id:Id)=>void;
 label:string;
};

/** The original-image viewer retains mounted figures when switching categories. */
export function GalleryTabs<Id extends string>({items,value,onChange,label,variant='standard'}:
 TabProps<Id>&{variant?:'standard'|'originals'}){
 const uid=useId(),originals=variant==='originals';
 const Panel=originals?'section':'div';
 const tabId=(id:Id)=>uid+(originals?'-tab-':'t')+id;
 const panelId=(id:Id)=>uid+(originals?'-panel-':'p')+id;
 return <div className={originals?undefined:'fu-tabs'}>
  <div role="tablist" aria-label={label} className={originals?'mb-4 flex gap-1 overflow-x-auto border-b':undefined}>
   {items.map(({id,label},i)=><button key={id} type="button" role="tab" id={tabId(id)}
    data-image-role={originals?id:undefined} aria-selected={id===value} aria-controls={panelId(id)}
    className={originals?'whitespace-nowrap border-b-2 px-3 py-2 text-sm '+(value===id?'border-[#346ef6] font-semibold text-[#0053da]':'border-transparent text-slate-500'):undefined}
    tabIndex={id===value?0:-1} onClick={()=>onChange(id)}
    onKeyDown={event=>{
     const next=({ArrowRight:(i+1)%items.length,ArrowLeft:(i+items.length-1)%items.length,Home:0,End:items.length-1} as Record<string,number>)[event.key];
     if(typeof next!=='number')return;
     event.preventDefault();
     const target=items[next].id;
     onChange(target);
     document.getElementById(tabId(target))?.focus();
    }}>{label}</button>)}
  </div>
  {items.map(({id,panel})=><Panel key={id} role="tabpanel" tabIndex={0} id={panelId(id)}
   aria-labelledby={tabId(id)} hidden={id!==value}>{(originals||id===value)&&panel}</Panel>)}
 </div>;
}
