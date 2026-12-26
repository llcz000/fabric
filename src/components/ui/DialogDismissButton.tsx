import React from 'react';
import {X} from 'lucide-react';

/** Unobtrusive dismissal control for dialogs; preserve a spoken name. */
export function DialogDismissButton({onClick,label,disabled=false,ref}:{ref?:React.Ref<HTMLButtonElement>;onClick():void;label:string;disabled?:boolean}){
 return <button ref={ref} data-dialog-dismiss type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-transparent bg-transparent text-[#64748b] enabled:hover:border-[#e2e8f0] enabled:hover:bg-[#f1f5f9] enabled:hover:text-[#1e293b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#346ef6] disabled:opacity-40">
  <X size={18} strokeWidth={1.9} aria-hidden="true"/>
 </button>;
}
