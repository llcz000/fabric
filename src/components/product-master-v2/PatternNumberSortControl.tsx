import type {PatternNumberSort} from '../../lib/patternNumberOrder';

export function PatternNumberSortControl({sort,onChange,disabled=false}:{
 sort:PatternNumberSort;onChange(sort:PatternNumberSort):void;disabled?:boolean;
}){
 return <select aria-label="花型号排序" value={sort} disabled={disabled}
  onChange={event=>onChange(event.target.value as PatternNumberSort)}
  className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm max-md:min-h-11">
  <option value="numberDesc">花型号降序</option>
  <option value="numberAsc">花型号升序</option>
 </select>;
}
