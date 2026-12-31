import React,{type ComponentProps} from 'react';
import {Button,Tooltip} from './index';
import {ActionMenu} from './Workspace';

type Action=ComponentProps<typeof ActionMenu>['actions'][number] & {disabledReason?:string};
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
   const button=<Button key={action.label} variant="quiet" aria-label={action.ariaLabel}
    data-danger={action.danger} disabled={busy||!!action.disabledReason}
    onClick={event=>action.onSelect(event.currentTarget)}>{action.label}</Button>;
   return action.disabledReason?<Tooltip text={action.disabledReason} key={action.label}>
    <span tabIndex={0} aria-label={action.label+'，'+action.disabledReason}>{button}</span>
   </Tooltip>:button;
  })}
  {!!more.length&&<ActionMenu alignEnd label={label+'更多操作'} actions={more} disabled={busy}/>}
 </div>;
}
