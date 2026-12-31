import {ColorNames} from './PatternTagControls';
import {RowActions,type RowAction} from '../ui/fabric/RowActions';
import {useSyncExternalStore} from 'react';
const phoneMedia='(max-width:767px)';
const subscribePhone=(change:()=>void)=>{const media=window.matchMedia(phoneMedia);media.addEventListener('change',change);return()=>media.removeEventListener('change',change);};
import {ArrowDown,ArrowUp,ArrowUpDown,Pencil} from 'lucide-react';
import {formatPatternDimensions} from '../../lib/patternDimensions';
import {formatPatternTags} from './patternPresentation';
import {PatternThumbnail} from './PatternThumbnail';
import type {ExhibitionSettings} from './MiniappExhibition';
import {patternExhibitionTriggerId,type PatternExhibitionSection,type PatternMasterItem,type PatternVersionItem} from './patternModel';

export function PatternMasterRows({items,thumbnailUrls,onPreview,onEdit,onDelete,onCreateProduct,onQuickTopicEdit,onQuickColorEdit,onViewProducts,onRetryThumbnail,imagesPending,canManage=false,sort='newest',onSort,showExhibition=false,onEditExhibition,themeOptions,themeEditor}:{
 items:PatternMasterItem[];thumbnailUrls:Map<string,string>;
 onPreview(version:PatternVersionItem):void;onEdit(master:PatternMasterItem):void;onDelete?(master:PatternMasterItem):void;canManage?:boolean;
 onShare?(master:PatternMasterItem):void;onCreateProduct?(master:PatternMasterItem):void;
 onQuickColorEdit?(master:PatternMasterItem):void;
 onQuickTopicEdit?(master:PatternMasterItem):void;onViewProducts?(master:PatternMasterItem):void;
 onRetryThumbnail?(assetId:string):Promise<string|undefined>;imagesPending?:boolean;
 sort?:'newest'|'numberAsc'|'numberDesc';onSort?():void;
 showExhibition?:boolean;
 onEditExhibition?(master:PatternMasterItem,section:PatternExhibitionSection):void;
 themeOptions?:ExhibitionSettings['themes'];
 themeEditor?:{drafts:ReadonlyMap<string,{themeId:string|null}>;onChange(master:PatternMasterItem,value:string):void;saving:boolean};
}){
 const phone=useSyncExternalStore(subscribePhone,()=>typeof window!=='undefined'&&window.matchMedia(phoneMedia).matches,()=>false);
 const SortIcon=sort==='numberAsc'?ArrowUp:sort==='numberDesc'?ArrowDown:ArrowUpDown;
 return <div role="table" aria-label="花型母版列表" className={'pattern-master-table'+(showExhibition?' pattern-master-table-exhibition':'')}>
  <div role="row" className="pattern-master-head">
   <span role="columnheader" aria-sort={sort==='newest'?'none':sort==='numberAsc'?'ascending':'descending'}>
    {onSort?<button type="button" aria-label={'按花型号排序 '+(sort==='numberAsc'?'降序':'升序')} onClick={onSort}
     className="inline-flex min-h-10 items-center gap-1 rounded text-blue-800 focus-visible:outline-2 max-md:min-h-11">花型号 <SortIcon size={13}/></button>:'花型号'}
   </span><span role="columnheader">题材标签</span><span role="columnheader">色系</span><span role="columnheader">配色版本</span>
   {showExhibition&&<><span role="columnheader">展出主题</span><span role="columnheader">精选作品</span></>}
   <span role="columnheader">关联产品</span><span role="columnheader">操作</span>
  </div>
  {items.map(master=><div key={master.id} role="row" className="pattern-master-row">
   <div role="cell" className="pattern-master-identity min-w-0 break-words"><strong className="block text-sm">{master.masterNo}</strong>
    <span className="mt-1 block text-xs text-slate-600" aria-label={master.masterNo+' 花型尺寸'}>{formatPatternDimensions(master)}</span>
   </div>
   <div role="cell" className="pattern-master-topics min-w-0 break-words text-xs text-slate-700">
    {canManage&&onQuickTopicEdit?<button type="button" aria-label={'修改 '+master.masterNo+' 题材标签'} title="直接修改题材标签"
     onClick={()=>onQuickTopicEdit(master)} className="inline-flex min-h-10 max-w-full items-center gap-1 rounded px-1 text-left text-blue-800 focus-visible:outline-2 max-md:min-h-11">
     <span className="min-w-0 break-words">{master.topicTags.length?formatPatternTags(master.topicTags):'添加题材'}</span><Pencil size={12} aria-hidden="true" className="shrink-0"/>
    </button>:formatPatternTags(master.topicTags)}
   </div>
   <div role="cell" className="pattern-master-palette min-w-0 break-words text-xs text-slate-700">
    {canManage&&onQuickColorEdit?<button type="button" aria-label={'修改 '+master.masterNo+' 色系'}
     onClick={()=>onQuickColorEdit(master)} className="inline-flex min-h-10 max-w-full items-center gap-1 rounded px-1 text-left text-blue-800 focus-visible:outline-2 max-md:min-h-11">
     <span className="min-w-0 break-words"><ColorNames tags={master.colorTags??[]} empty="添加色系"/></span><Pencil size={12} aria-hidden="true" className="shrink-0"/>
    </button>:<ColorNames tags={master.colorTags??[]}/>}
   </div>
   <div role="cell" className="pattern-master-colors flex min-w-0 flex-wrap gap-2">
    {master.versions.length?master.versions.map(version=>{
     const id=version.patternImageAssetId,url=id?thumbnailUrls.get(id):undefined;
     return <div key={version.id} className="pattern-master-tile">
      <PatternThumbnail key={url??id??''} url={url} hasImage={!!id} pending={!!id&&!url&&imagesPending}
       alt={version.patternNo} onOpen={()=>onPreview(version)} onRetry={id&&onRetryThumbnail?()=>onRetryThumbnail(id):undefined}/>
      <strong title={version.patternNo} className="pattern-master-colorway-number">{version.patternNo}</strong>
     </div>;
    }):<span className="text-xs text-slate-600">尚无配色版本</span>}
   </div>
   {showExhibition&&(['theme','featured'] as const).map(section=>{
    const theme=master.exhibition?.theme;
    const count=master.exhibition?.featuredCount??0;
    const isTheme=section==='theme';
    const label=isTheme?'展出主题':'精选作品';
    const value=isTheme?(theme?theme.title+(theme.active?'':'（已下架）'):'未分配'):(count?'已选 '+count+' 款':'未选入');
    let content=<span className="pattern-master-muted">{value}</span>;
    if(isTheme&&theme)content=<span>{theme.title}{!theme.active&&<span className="pattern-master-muted">（已下架）</span>}</span>;
    if(!isTheme&&count)content=<strong>{value}</strong>;
    const editable=canManage&&master.isActive;
    const triggerId=patternExhibitionTriggerId(master.id,section);
    const draft=themeEditor?.drafts.get(master.id);
    const valueId=(draft?draft.themeId:theme?.id)??'';
    return <div key={section} role="cell" className={'pattern-master-'+section}>
     <span className="pattern-master-compact-label" aria-hidden="true">{label}</span>
     {editable&&isTheme&&themeEditor?<select className="pattern-grid-sort pattern-theme-select" id={triggerId}
      aria-label={master.masterNo+' 展出主题'} value={valueId} disabled={themeEditor.saving}
      data-changed={Boolean(draft)} onChange={event=>themeEditor.onChange(master,event.target.value)}>
      <option value="">未分配</option>
      {themeOptions?.map(option=>(option.active||option.id===theme?.id||option.id===valueId)&&
       <option key={option.id} value={option.id} disabled={!option.active&&option.id!==theme?.id}>{option.title}{option.active?'':'（已下架）'}</option>)}
      {valueId&&!themeOptions?.some(option=>option.id===valueId)&&<option value={valueId} disabled>{valueId===theme?.id?theme.title:'主题已不可用'}</option>}
     </select>:editable&&onEditExhibition&&(!isTheme||themeOptions)?<button type="button" className="pattern-exhibition-edit"
      id={triggerId} aria-haspopup={isTheme?undefined:'dialog'}
      aria-label={'修改 '+master.masterNo+' '+label+'，'+value} onClick={()=>onEditExhibition(master,section)}>
      <span className={isTheme?'min-w-0 truncate':'min-w-0'} title={isTheme?value:undefined}>{content}</span><Pencil size={12} aria-hidden="true" className="shrink-0"/>
     </button>:content}
    </div>;
   })}
   <div role="cell" className="pattern-master-linked">
    {master.productCount===undefined?<span title="尚未读取关联产品统计">待统计</span>:onViewProducts?
     <button type="button" aria-label={'查看 '+master.masterNo+' 关联产品 '+master.productCount+' 个'} onClick={()=>onViewProducts(master)}
      className="min-h-10 rounded px-2 text-blue-800 hover:underline focus-visible:outline-2 max-md:min-h-11"><span className="md:hidden">关联产品 </span>{master.productCount}</button>:<span>{master.productCount}</span>}
   </div>
   <div role="cell" className="pattern-master-actions">
    <RowActions label={'花型操作 '+master.masterNo} moreLabel={'更多操作 '+master.masterNo} actions={[
     {label:canManage?'编辑':'详情',ariaLabel:'编辑花型及配色 '+master.masterNo,tooltip:canManage?'编辑花型及配色':'查看花型及配色',onSelect:()=>onEdit(master)},
     ...(!phone&&onCreateProduct?[{label:'创建产品',ariaLabel:'使用花型 '+master.masterNo+' 的全部配色创建产品',tooltip:'使用全部配色创建产品',disabled:!master.isActive||!master.versions.some(v=>v.isActive),onSelect:()=>onCreateProduct(master)} as RowAction]:[]),
     ...(!phone&&canManage&&onDelete?[{label:'删除',ariaLabel:'删除花型 '+master.masterNo,tooltip:'删除整个花型',danger:true,onSelect:()=>onDelete(master)} as RowAction]:[])
    ]} more={phone?[
     ...(onCreateProduct?[{label:'创建产品',icon:'创建产品' as const,tooltip:'使用全部配色创建产品',ariaLabel:'使用花型 '+master.masterNo+' 的全部配色创建产品',disabled:!master.isActive||!master.versions.some(v=>v.isActive),onSelect:()=>onCreateProduct(master)}]:[]),
     ...(canManage&&onDelete?[{label:'删除花型',icon:'删除' as const,ariaLabel:'删除花型 '+master.masterNo,tooltip:'删除整个花型',danger:true,onSelect:()=>onDelete(master)}]:[])
    ]:[]}/>
   </div>
  </div>)}
  {!items.length?<p className="py-16 text-center text-sm text-slate-600">没有匹配的花型，可调整或清空筛选条件。</p>:null}
 </div>;
}
