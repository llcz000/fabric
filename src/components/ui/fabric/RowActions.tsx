import React,{type ComponentProps} from 'react';
import {IconButton,Tooltip} from './index';
import {ActionMenu} from './Workspace';
import {Eye,SquarePen,Trash2,Download,FileText,Images,Shirt,Share2,Copy,LockKeyhole,PackagePlus,QrCode,KeyRound,Power} from 'lucide-react';

export const rowIcons={
 预览:Eye,编辑:SquarePen,删除:Trash2,导出:Download,详情:FileText,看图:Images,换装:Shirt,分享:Share2,复制为新单:Copy,查看删除限制:LockKeyhole,
 创建产品:PackagePlus,二维码:QrCode,重设密码:KeyRound,启用:Power,停用:Power
};
export type RowAction=Omit<ComponentProps<typeof ActionMenu>['actions'][number],'onSelect'|'label'> & {label:keyof typeof rowIcons;tooltip?:string;onSelect:(trigger:HTMLButtonElement|null)=>void};
export type RowMenuAction=Omit<RowAction,'label'> & {label:string;icon:keyof typeof rowIcons};
type Props={
 label:string;
 actions:RowAction[];
 more?:RowMenuAction[];
 moreLabel?:string;
 busy?:boolean;
};
/** Callers supply only permitted actions and own confirmation, requests and errors. */
export function RowActions({label,actions,more=[],moreLabel,busy=false}:Props){
 if(!actions.length&&!more.length)return <span>只读</span>;
 // A single secondary action is exposed directly, instead of adding an extra click.
 const single=more.length===1?more[0]:null;
 const shown=single?[...actions,{...single,label:single.icon,ariaLabel:single.ariaLabel??single.label,tooltip:single.tooltip??single.label}]:actions;
 return <div role="group" aria-label={label} className="fu-row-actions" data-row-actions>
  {shown.map(action=>{
   const Icon=rowIcons[action.label],tip=action.disabledReason??action.tooltip??action.label;
   const button=<IconButton variant="quiet" label={action.ariaLabel??action.label} data-row-danger={action.danger||undefined}
    disabled={busy||action.disabled||!!action.disabledReason} onClick={event=>action.onSelect(event?.currentTarget??null)}><Icon size={17} aria-hidden="true"/></IconButton>;
   return <Tooltip key={action.label} text={tip}>
    {action.disabledReason?<span tabIndex={0} aria-label={action.label+'，'+action.disabledReason}>{button}</span>:button}
   </Tooltip>;
  })}
  {more.length>1&&<ActionMenu iconTrigger iconVariant="quiet" alignEnd viewportPopover label={moreLabel??label+'更多操作'} actions={more} disabled={busy}/>}
 </div>;
}
