import React,{type ComponentProps} from 'react';
import {IconButton,Tooltip} from './index';
import {ActionMenu} from './Workspace';

import {Eye,SquarePen,Trash2,Download,FileText,Images,Shirt,Share2,Copy,LockKeyhole} from 'lucide-react';

export const rowIcons={
 预览:Eye,编辑:SquarePen,删除:Trash2,导出:Download,详情:FileText,看图:Images,换装:Shirt,分享:Share2,复制为新单:Copy,查看删除限制:LockKeyhole
};
type Action=ComponentProps<typeof ActionMenu>['actions'][number] & {label:keyof typeof rowIcons;disabledReason?:string};
type Props={
 label:string;
 actions:Action[];
 more?:ComponentProps<typeof ActionMenu>['actions'];
 busy?:boolean;
};

/** Callers supply only permitted actions and own confirmation, requests and errors. */
export function RowActions({label,actions,more=[],busy=false}:Props){
 if(!actions.length&&!more.length)return <span>只读</span>;
 return <div role="group" aria-label={label} className="fu-row-actions">
  {actions.map(action=>{
   const Icon=rowIcons[action.label];
   const button=<IconButton variant="quiet" label={action.ariaLabel??action.label} disabled={busy||!!action.disabledReason}
    onClick={event=>action.onSelect(event.currentTarget)}><Icon size={17}/></IconButton>;
   return <Tooltip key={action.label} text={action.disabledReason??action.label}>
    {action.disabledReason?<span tabIndex={0} aria-label={action.label+'，'+action.disabledReason}>{button}</span>:button}
   </Tooltip>;
  })}
  {!!more.length&&<ActionMenu iconTrigger iconVariant="quiet" alignEnd label={label+'更多操作'} actions={more} disabled={busy}/>}
 </div>;
}
