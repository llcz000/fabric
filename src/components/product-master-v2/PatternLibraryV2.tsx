import {SearchInput} from '../ui/fabric';
import {SegmentedControl,useDesktopControls,viewModeItems,FilterBar} from '../ui/fabric/Workspace';
import './patternWorkspace.css';
import {patternExhibitionTriggerId} from './patternModel';
import { ActionIcon } from './ActionIcon';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { FolderOpen, Grid2X2, List, Pencil, Plus, Search, X } from 'lucide-react';
import type { CatalogTag } from './catalogModel';
import {MasterColorMenu,ColorQuickEdit,masterColorPayload} from './PatternTagControls';
import {Swatch} from './ColorFilter';
import {ensureColorTag,previewCustomColorDeletion,deleteCustomColor} from './colorCatalog';
import {saveMasterColorTags} from './patternModel';
import { TopicFilterDropdown,resolveSelectedTopicLabels } from './TopicFilterDropdown';
import {ensureTopicTag,resolvePresetTopicForFilter,previewCustomTopicDeletion,deleteCustomTopic} from './topicCatalog';
import { uploadImageAsset } from '../../lib/imageAssets';
import { cachedThumbnailUrls, createLatestRequestGuard, loadCatalogTags, resolveImageUrls } from './catalogModel';
import { initialPatternFilters, reducePatternFilters, fetchPatternPage, fetchMasterColorways, type PatternMasterItem, type PatternVersionItem, type PatternPage, type PatternFilters } from './patternModel';
import {defaultPatternNumberSort} from '../../lib/patternNumberOrder';
import {PatternPagination} from './PatternPagination';
import {PatternRelatedProducts,RelatedProductsDialog,type RelatedProductSource} from './RelatedProductsDialog';
import {PatternImageGrid} from './PatternImageGrid';
import {PatternMasterRows} from './PatternMasterRows';
import {PatternTopicQuickEdit} from './PatternTopicQuickEdit';
import {PatternOriginalViewer} from './PatternOriginalViewer';
import {PatternExhibitionDialog} from './PatternExhibitionDialog';
import type {ExhibitionSettings} from './MiniappExhibition';
import {loadMiniapp} from './MiniappWorkspace';
import {PatternColorwayEditor} from './PatternColorwayEditor';
import {PatternDeleteDialog} from './PatternDeleteDialog';
import {PatternBulkImportDialog} from './PatternBulkImportDialog';
import {deleteWholePatternMaster} from './patternBulkImportModel';
import {useConfirm} from '../ui/ConfirmDialog';
import {useToast} from '../ui/Toast';
import {useV2LeaveProtection} from './useV2LeaveProtection';
// image signing request max 100 IDs
function chunks<T>(items:T[],size:number):T[][]{
 const result:T[][]=[];for(let i=0;i<items.length;i+=size)result.push(items.slice(i,i+size));
 return result;
}

const throttle=100;
type ThemeChange={masterId:string;expectedThemeId:string|null;themeId:string|null};


export interface PatternLibraryV2Props{
 apiFetch:typeof fetch;canManage?:boolean;initialView?:'list'|'grid';onCreateMaster?():void;onEditorStateChange?(active:boolean):void;
 catalogRevision?:number;miniappEnabled?:boolean;
 onShareMaster?(master:PatternMasterItem):void;onCreateProduct?(master:PatternMasterItem,version?:PatternVersionItem):void;
 onUploadPatternImage?(file:File):Promise<string>;
 resolvePatternImages?(ids:string[],variant:'thumbnail'|'display'|'original',signal?:AbortSignal,options?:import('./catalogModel').ImageResolveOptions):Promise<Map<string,string>>;
}

export function PatternLibraryV2({apiFetch,canManage=false,initialView='grid',onCreateMaster,onEditorStateChange,onUploadPatternImage,resolvePatternImages,onShareMaster,onCreateProduct,catalogRevision,miniappEnabled=false}:PatternLibraryV2Props){
 const confirm=useConfirm();
 const toast=useToast();
 const imageResolver=useCallback((ids:string[],variant:'thumbnail'|'display'|'original',signal?:AbortSignal,options?:import('./catalogModel').ImageResolveOptions)=>resolvePatternImages?resolvePatternImages(ids,variant,signal,options):resolveImageUrls(apiFetch,ids,variant,signal,options),[apiFetch,resolvePatternImages]);
 const [filters,setFilters]=useState<PatternFilters>(()=>{
  const themeId=miniappEnabled&&typeof window!=='undefined'?new URLSearchParams(window.location.hash.split('?')[1]).get('themeId'):null;
  return {...initialPatternFilters,sort:defaultPatternNumberSort,...(themeId&&/^[1-9]\d{0,19}$/.test(themeId)?{themeId}:{})};
 });
 const desktop=useDesktopControls();
 const [view,setView]=useState(initialView);
 const [page,setPage]=useState<PatternPage|null>(null),[loading,setLoading]=useState(false);
 const [error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [tagRevision,setTagRevision]=useState(0);
 const [colors,setColors]=useState<CatalogTag[]>();
 const [topics,setTopics]=useState<CatalogTag[]>([]);
 const [themes,setThemes]=useState<ExhibitionSettings['themes']|null>(null);
 const [themeError,setThemeError]=useState(false),[themeRetry,retryThemes]=useState(0);
 const [themeDrafts,setThemeDrafts]=useState<Map<string,ThemeChange>|null>(null);
 const [savingThemes,setSavingThemes]=useState(false),[themeSaveError,setThemeSaveError]=useState('');
 const [themeListRefreshFailed,setThemeListRefreshFailed]=useState(false);
 const themeRefreshInPlace=useRef(false);
 const themeEditButton=useRef<HTMLButtonElement>(null),themeCancelButton=useRef<HTMLButtonElement>(null);
 const themeFocus=useRef<string|null>(null);
 const editingThemes=themeDrafts!==null;
 useV2LeaveProtection(Boolean(themeDrafts?.size),savingThemes);
 useLayoutEffect(()=>{
  if(themeFocus.current===null)return;
  const row=themeFocus.current&&document.getElementById(themeFocus.current);
  themeFocus.current=null;
  (row||(editingThemes?themeCancelButton.current:themeEditButton.current))?.focus({preventScroll:true});
 },[editingThemes]);
 const [tagsError,setTagsError]=useState('');
 const [imagesPending,setImagesPending]=useState(false);
 const [thumbs,setThumbs]=useState<Map<string,string>>(new Map());
 const [selected,setSelected]=useState<PatternMasterItem|null>(null);
 const [quickColor,setQuickColor]=useState<PatternMasterItem|null>(null);
 const [quickTopicMaster,setQuickTopicMaster]=useState<PatternMasterItem|null>(null);
 const [exhibitionEditor,setExhibitionEditor]=useState<{master:PatternMasterItem;section?:'featured'}|null>(null);
 const [linkedSource,setLinkedSource]=useState<RelatedProductSource|null>(null);
 const [editingItems,setEditingItems]=useState<PatternVersionItem[]>([]);
 const [editorThumbs,setEditorThumbs]=useState<Map<string,string>>(new Map());
 const [next,setNext]=useState(1),[editorLoading,setEditorLoading]=useState(false);
 const [editorError,setEditorError]=useState('');
 const [importOpen,setImportOpen]=useState(false),[masterToDelete,setMasterToDelete]=useState<PatternMasterItem|null>(null);
 const [preview,setPreview]=useState<PatternVersionItem|null>(null);
 const [gridPreview,setGridPreview]=useState<{master:PatternMasterItem;versionId:string;thumbnail?:string}|null>(null);
 const [gridVersions,setGridVersions]=useState<PatternVersionItem[]|null>(null);
 const [gridVersionsFailed,setGridVersionsFailed]=useState(false);
 const [gridVersionsRetry,retryGridVersions]=useState(0);
 const previewId=preview?.patternImageAssetId;
 const previewThumbnail=previewId?(
  (gridPreview?.versionId===preview?.id?gridPreview?.thumbnail:undefined)
  ??editorThumbs.get(previewId)??thumbs.get(previewId)??cachedThumbnailUrls(apiFetch,[previewId]).get(previewId)
 ):undefined;
 const previewMaster=gridPreview?.master??page?.items.find(master=>master.id===preview?.masterId);
 const canCurate=miniappEnabled&&canManage;
 const listGuard=useRef(createLatestRequestGuard());
 const editGuard=useRef(createLatestRequestGuard());
 const searchInput=useRef<HTMLInputElement>(null);
 const exhibitionReturnFocus=useRef<{triggerId:string;previousPage:PatternPage|null}|null>(null);
 useEffect(()=>{
  const pending=exhibitionReturnFocus.current;
  if(!pending||loading||(page===pending.previousPage&&!error))return;
  exhibitionReturnFocus.current=null;
  if(document.activeElement===document.body){
   (document.getElementById(pending.triggerId)??searchInput.current)?.focus({preventScroll:true});
  }
 },[loading,page,error]);
 const dispatch=(action:Parameters<typeof reducePatternFilters>[1])=>setFilters(f=>action.type==='reset'
  ?{...reducePatternFilters(f,action),sort:defaultPatternNumberSort}:reducePatternFilters(f,action));
 const [pendingTopics,setPendingTopics]=useState<string[]>([]);
 const [pendingColors,setPendingColors]=useState<string[]>([]);
 const [resolvingTopic,setResolvingTopic]=useState(false);
 const sameIds=(a:string[],b:string[])=>a.length===b.length&&a.every(id=>b.includes(id));
 const changed=!sameIds(pendingTopics,filters.topicTagIds)||!sameIds(pendingColors,filters.colorTagIds);
 const registerFilterTag=(tag:CatalogTag)=>{
  setTopics(items=>[...items.filter(t=>t.id!==tag.id),tag]);
  setPendingTopics(ids=>ids.includes(tag.id)?ids:[...ids,tag.id]);
 };
 const resolveMissingPreset=async(name:string)=>{
  setResolvingTopic(true);
  try{registerFilterTag(await resolvePresetTopicForFilter(apiFetch,topics,name));}
  finally{setResolvingTopic(false);}
 };
 const addCustomFilter=async(name:string)=>{
  const tag=await ensureTopicTag(apiFetch,topics,name);
  setTopics(items=>[...items.filter(item=>item.id!==tag.id),tag]);
 };
 const removeCustomFilter=async(tag:CatalogTag)=>{
  const impact=await previewCustomTopicDeletion(apiFetch,tag);
  const accepted=await confirm({title:'删除自定义题材「'+tag.name+'」？',danger:true,confirmText:'删除题材',
   message:impact.affectedCount>0?'删除后将同步移除 '+impact.affectedCount+' 个花型中的该题材标签，不影响这些花型的其他题材、配色或图片。':'删除后此题材将从可选列表移除。'});
  if(!accepted)return;
  await deleteCustomTopic(apiFetch,tag,impact.affectedCount);
  setTopics(list=>list.filter(item=>item.id!==tag.id));
  setPendingTopics(ids=>ids.filter(id=>id!==tag.id));
  setFilters(current=>({...current,topicTagIds:current.topicTagIds.filter(id=>id!==tag.id),offset:0}));
  setRetry(value=>value+1);
 };
 const addCustomColorFilter=async(name:string,swatch:string)=>{
  const tag=await ensureColorTag(apiFetch,colors??[],name,swatch);
  setColors(items=>[...(items??[]).filter(item=>item.id!==tag.id),tag]);
 };
 const removeCustomColorFilter=async(tag:CatalogTag)=>{
  const affected=await previewCustomColorDeletion(apiFetch,tag);
  if(!await confirm({title:'删除自定义色系「'+tag.name+'」？',danger:true,confirmText:'删除色系',message:affected?'删除后将同步移除 '+affected+' 条色系关联记录，不影响其他标签、配色或图片。':'删除后此色系将从可选列表移除。'}))return;
  await deleteCustomColor(apiFetch,tag,affected);
  setColors(items=>(items??[]).filter(item=>item.id!==tag.id));
  setPendingColors(ids=>ids.filter(id=>id!==tag.id));
  setFilters(current=>({...current,colorTagIds:current.colorTagIds.filter(id=>id!==tag.id),offset:0}));
  setRetry(n=>n+1);
 };
 useEffect(()=>{
  const ctrl=new AbortController();
  loadCatalogTags(apiFetch,'color',ctrl.signal).then(a=>{if(!ctrl.signal.aborted)setColors(a);})
   .catch(()=>{if(!ctrl.signal.aborted)setTagsError('色系加载失败，请刷新重试。');});
  loadCatalogTags(apiFetch,'topic',ctrl.signal,true).then(a=>{if(!ctrl.signal.aborted)setTopics(a);})
   .catch(()=>{if(!ctrl.signal.aborted)setTagsError('标签加载失败，请刷新重试。');});
  return ()=>ctrl.abort();
 },[apiFetch,catalogRevision,tagRevision]);
 useEffect(()=>{
  if(!miniappEnabled)return;
  const controller=new AbortController();
  setThemeError(false);
  void loadMiniapp<ExhibitionSettings>(apiFetch,'/settings',undefined,controller.signal).then(result=>{
   if(!controller.signal.aborted)setThemes(result.themes);
  }).catch(()=>{if(!controller.signal.aborted)setThemeError(true);});
  return ()=>controller.abort();
 },[apiFetch,miniappEnabled,themeRetry]);
 useEffect(()=>{
  if(view!=='list')return;
  const ctrl=new AbortController(),rev=listGuard.current.next();
  const inPlace=themeRefreshInPlace.current;
  themeRefreshInPlace.current=false;
  setThemeListRefreshFailed(false);
  if(!inPlace){setLoading(true);setError('');setThumbs(new Map());}
  setImagesPending(true);
  const timer=setTimeout(async()=>{
   try{
    const data=await fetchPatternPage(apiFetch,filters,ctrl.signal,miniappEnabled);
    if(ctrl.signal.aborted||!listGuard.current.isCurrent(rev))return;
    const lastOffset=data.total?Math.floor((data.total-1)/data.limit)*data.limit:0;
    if(data.offset>lastOffset){themeRefreshInPlace.current=inPlace;dispatch({type:'page',offset:lastOffset});return;}
    if(inPlace&&!data.items.some(master=>master.isActive)&&document.activeElement===themeEditButton.current){
     searchInput.current?.focus({preventScroll:true});
    }
    setPage(data);setLoading(false);setError('');
    const ids=[...new Set(data.items.flatMap(m=>m.versions.map(v=>v.patternImageAssetId).filter((s):s is string=>!!s)))];
    const map=inPlace?new Map(thumbs):new Map<string,string>();
    for(const batch of chunks(ids.filter(id=>!map.has(id)),throttle)){
     try{
      const value=await imageResolver(batch,'thumbnail',ctrl.signal,{onCached:cached=>{
       if(ctrl.signal.aborted||!listGuard.current.isCurrent(rev))return;
       for(const [id,url] of cached)map.set(id,url);
       setThumbs(new Map(map));
      }});
      if(ctrl.signal.aborted||!listGuard.current.isCurrent(rev))return;
      for(const [k,v] of value)map.set(k,v);
      setThumbs(new Map(map));
     }catch{/* Each missing asset can be retried from its own row. */}
    }
    if(!ctrl.signal.aborted&&listGuard.current.isCurrent(rev))setImagesPending(false);
   }catch{
    if(!ctrl.signal.aborted&&listGuard.current.isCurrent(rev)){
     setLoading(false);setImagesPending(false);
     if(inPlace)setThemeListRefreshFailed(true);
     else setError('花型数据加载失败，请重试。');
    }
   }
  },filters.number?180:0);
  return ()=>{clearTimeout(timer);ctrl.abort();listGuard.current.cancel();};
 },[apiFetch,filters,retry,imageResolver,catalogRevision,view,miniappEnabled]);
 const refreshThemeList=()=>{
  themeRefreshInPlace.current=true;
  setRetry(value=>value+1);
 };
 const startThemeEdit=(master?:PatternMasterItem)=>{
  themeFocus.current=master?patternExhibitionTriggerId(master.id,'theme'):'';
  setThemeDrafts(new Map());
 };
 const closeThemeEdit=()=>{
  themeFocus.current='';
  setThemeDrafts(null);
  setThemeSaveError('');
 };
 const cancelThemeEdit=()=>{
  if(savingThemes)return;
  closeThemeEdit();
  if(themeSaveError){refreshThemeList();retryThemes(value=>value+1);}
 };
 const changeTheme=(master:PatternMasterItem,value:string)=>{
  if(!themeDrafts||savingThemes)return;
  const draft=themeDrafts.get(master.id);
  const expectedThemeId=draft?draft.expectedThemeId:master.exhibition?.theme?.id??null;
  const themeId=value||null;
  if(themeDrafts.size>=200&&!themeDrafts.has(master.id)&&themeId!==expectedThemeId){
   setThemeSaveError('一次最多修改 200 条花型，请先保存本批。');
   return;
  }
  const next=new Map(themeDrafts);
  if(themeId===expectedThemeId)next.delete(master.id);
  else next.set(master.id,{masterId:master.id,expectedThemeId,themeId});
  setThemeDrafts(next);
  setThemeSaveError('');
 };
 const saveThemes=async()=>{
  if(savingThemes||!themeDrafts?.size||loading)return;
  setSavingThemes(true);
  setThemeSaveError('');
  try{
   await loadMiniapp(apiFetch,'/pattern-themes',{changes:[...themeDrafts.values()]});
   closeThemeEdit();
   refreshThemeList();
   toast.success('已保存 '+themeDrafts.size+' 条花型的展出主题。');
  }catch(failure){
   setThemeSaveError(failure instanceof Error?failure.message:'操作未完成，请重试。');
  }finally{setSavingThemes(false);}
 };
 const [initialVersionId,setInitialVersionId]=useState<string>();
 const openEdit=async(master:PatternMasterItem,versionId?:string)=>{
  setInitialVersionId(versionId);
  onEditorStateChange?.(true);
  setSelected(master);setEditingItems([]);setEditorThumbs(new Map());setEditorError('');setEditorLoading(true);
  const rev=editGuard.current.next();
  try{
   const result=await fetchMasterColorways(apiFetch,master);
   if(editGuard.current.isCurrent(rev)){
    setEditingItems(result.items);setNext(result.nextColorwayNo);
    setSelected(previous=>previous?.id===master.id?{...previous,...('widthCm' in result?{widthCm:result.widthCm,heightCm:result.heightCm}:{})}:previous);
    const ids=[...new Set(result.items.map(v=>v.patternImageAssetId).filter((x):x is string=>!!x))];
    const signed=new Map<string,string>();
    for(const batch of chunks(ids,throttle)){
     try{const urls=await imageResolver(batch,'thumbnail');
      if(!editGuard.current.isCurrent(rev))return;
      for(const [k,v] of urls)signed.set(k,v);
      setEditorThumbs(new Map(signed));
     }catch{/* leave inaccessible originals as placeholders */}
    }
   }
  }catch(e){if(editGuard.current.isCurrent(rev))setEditorError(e instanceof Error?e.message:'配色编辑加载失败');}
  finally{if(editGuard.current.isCurrent(rev))setEditorLoading(false);}
 };
 const closePreview=useCallback(()=>{
  setPreview(null);
  setGridPreview(null);setGridVersions(null);setGridVersionsFailed(false);
 },[]);
 useEffect(()=>{
  if(!gridPreview)return;
  const controller=new AbortController();
  setGridVersionsFailed(false);
  void fetchMasterColorways(apiFetch,gridPreview.master,controller.signal).then(result=>{
   if(!controller.signal.aborted)setGridVersions(result.items);
  }).catch(()=>{
   if(!controller.signal.aborted)setGridVersionsFailed(true);
  });
  return ()=>controller.abort();
 },[apiFetch,gridPreview,gridVersionsRetry]);
 const saveQuickMasterTopics=(ids:string[],added:CatalogTag[])=>{
  if(!quickTopicMaster)return;
  const master=quickTopicMaster;
  const available=[...topics,...master.topicTags,...added],byId=new Map(available.map(tag=>[tag.id,tag]));
  const updated=ids.map(id=>byId.get(id)).filter((tag):tag is CatalogTag=>!!tag);
  setTopics(current=>[...current.filter(tag=>!added.some(item=>item.id===tag.id)),...added]);
  setPage(current=>current?{...current,items:current.items.map(item=>item.id===master.id?{...item,topicTags:updated}:item)}:current);
  setQuickTopicMaster(null);
  setRetry(v=>v+1);
 };
 const saveColors=async(draft:string[],master=selected)=>{
  if(!master||!colors)throw Error('花型色系未加载');
  const {colorTagIds,newColorTags,newColorHexes}=masterColorPayload(draft);
  const ids=await saveMasterColorTags(apiFetch,master.id,colorTagIds,newColorTags,newColorHexes);
  const additions=newColorTags.map((name,i)=>({id:ids[colorTagIds.length+i],name,swatch:newColorHexes?.[i]??undefined,isArchived:false}));
  const available=[...colors,...additions];
  setColors(available);setTagRevision(n=>n+1);
  const byId=new Map([...available,...(master.colorTags??[])].map(t=>[t.id,t]));
  const updated={...master,colorTags:ids.map(id=>byId.get(id)!)};
  setSelected(current=>current?.id===master.id?updated:current);
  setPage(current=>current?{...current,items:current.items.map(item=>item.id===master.id?updated:item)}:current);
  setRetry(x=>x+1);
 };
 const uploadPatternImage=async(file:File)=>onUploadPatternImage?onUploadPatternImage(file):(await uploadImageAsset(file,'product_image',{apiFetch})).id;
 const resolveUploadedThumbnail=async(assetId:string)=>{
   const urls=await imageResolver([assetId],'thumbnail');
   return urls.get(assetId);
  };
  const deleteMaster=async(master:PatternMasterItem)=>{
  await deleteWholePatternMaster(apiFetch,master.id);
  toast.success('整个花型 '+master.masterNo+' 及全部配色已删除。');
  if(page?.items.length===1&&page.offset>0)dispatch({type:'page',offset:Math.max(0,page.offset-page.limit)});
  else setRetry(x=>x+1);
 };
 return <section aria-label="V2 花型库" className="v2-pattern pattern-workspace">
  <header className="pattern-library-heading">
   <h1>花型库</h1>
   {canManage&&<div className="pattern-library-actions">
    <button type="button" onClick={()=>setImportOpen(true)} className="pattern-action pattern-action-secondary">
     <FolderOpen size={16} aria-hidden="true"/>导入花型库</button>
    {onCreateMaster&&<button onClick={onCreateMaster} type="button" className="pattern-action pattern-action-primary">
     <Plus size={17} aria-hidden="true"/>新增花型</button>}
   </div>}
  </header>
  <FilterBar className="v2-library-filters pattern-library-filterbar" role="search" aria-label="花型筛选">
   <label className="pattern-library-search" data-field-shell>
    <Search size={17} aria-hidden="true"/>
    <SearchInput embedded inputRef={searchInput} autoComplete="off" aria-label="搜索编号" placeholder="花型号/配色号" value={filters.number}
     onChange={text=>dispatch({type:'number',value:text})}/>
   </label>
   <TopicFilterDropdown topics={topics} selected={pendingTopics} showChips={false}
    onToggle={id=>setPendingTopics(ids=>reducePatternFilters({...filters,topicTagIds:ids},{type:'topic',id}).topicTagIds)} onResolveMissing={resolveMissingPreset}
    onAddCustom={canManage?addCustomFilter:undefined} onArchiveCustom={canManage?removeCustomFilter:undefined}/>
   {colors&&<MasterColorMenu options={colors} selected={pendingColors} onChange={setPendingColors} onAddCustom={canManage?addCustomColorFilter:undefined} onArchiveCustom={canManage?removeCustomColorFilter:undefined}/>}
   {miniappEnabled&&<div className="pattern-exhibition-filters">
    <select className="pattern-grid-sort" aria-label="筛选展出主题" value={filters.themeId??''} disabled={!themes}
     onChange={event=>dispatch({type:'theme',value:event.target.value})}>
     <option value="">全部主题</option>
     <option value="unassigned">未分配主题</option>
     {themes?.map(theme=><option key={theme.id} value={theme.id}>{theme.title}{theme.active?'':'（已下架）'}</option>)}
    </select>
    <select className="pattern-grid-sort" aria-label="筛选精选作品" value={filters.featured??''}
     onChange={event=>dispatch({type:'featured',value:event.target.value as NonNullable<PatternFilters['featured']>})}>
     <option value="">全部精选</option>
     <option value="selected">已选入精选</option>
     <option value="unselected">未选入精选</option>
    </select>
   </div>}
   <button type="button" className="pattern-action pattern-action-primary pattern-apply" disabled={!changed||resolvingTopic}
    onClick={()=>setFilters(current=>({...current,topicTagIds:pendingTopics,colorTagIds:pendingColors,offset:0}))}>应用筛选</button>
   {(changed||filters.number||filters.topicTagIds.length>0||filters.colorTagIds.length>0||filters.themeId||filters.featured||filters.sort!==defaultPatternNumberSort)&&
    <button type="button" aria-label="清空筛选" disabled={resolvingTopic} onClick={()=>{setPendingTopics([]);setPendingColors([]);dispatch({type:'reset'});searchInput.current?.focus();}} className="pattern-text-action pattern-library-reset">
     <X size={16} aria-hidden="true"/><span className="pattern-library-reset-label">清空筛选</span></button>}
   <div className="pattern-view-tools">
    {view==='grid'&&<select className="pattern-grid-sort" aria-label="花型排序" value={filters.sort}
     onChange={event=>dispatch({type:'sort',value:event.target.value as PatternFilters['sort']})}>
     <option value="newest">最新</option><option value="numberAsc">编号升序</option><option value="numberDesc">编号降序</option>
    </select>}
    {desktop?<SegmentedControl<'grid'|'list'> label="花型库视图" value={view} onChange={setView}
     items={viewModeItems(editingThemes)}/>:
    <div className="pattern-view-switch" role="group" aria-label="花型库视图">
     <button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16} aria-hidden="true"/>列表</button>
     <button type="button" aria-pressed={view==='grid'} disabled={editingThemes} onClick={()=>setView('grid')}><Grid2X2 size={16} aria-hidden="true"/>看图</button>
    </div>
    }
   </div>
   {canCurate&&view==='list'&&<div className="pattern-theme-tools" role="group" aria-label="展出主题批量编辑" onKeyDown={event=>{
    if(event.key==='Escape'&&editingThemes&&!savingThemes){event.preventDefault();cancelThemeEdit();}
   }}>
    {themeListRefreshFailed&&!themeSaveError&&<span role="alert" className="pattern-theme-save-error">主题列表刷新失败。
     <button type="button" onClick={refreshThemeList} className="pattern-text-action">重试刷新</button>
    </span>}
    {editingThemes?<>
     <span role="status" className="mr-auto text-xs text-slate-600">已改 {themeDrafts.size} 条</span>
     <button ref={themeCancelButton} type="button" className="pattern-action pattern-action-secondary" disabled={savingThemes} onClick={cancelThemeEdit}>取消</button>
     <button type="button" className="pattern-action pattern-action-primary" disabled={savingThemes||loading||!themeDrafts.size} onClick={()=>void saveThemes()}>
      {savingThemes?'保存中…':'保存主题'}
     </button>
     {themeSaveError&&<span role="alert" className="pattern-theme-save-error">{themeSaveError}</span>}
    </>:<button ref={themeEditButton} type="button" className="pattern-action pattern-action-secondary"
     disabled={loading||Boolean(error)||!themes||!page?.items.some(master=>master.isActive)} onClick={()=>startThemeEdit()}>
     <Pencil size={14} aria-hidden="true"/>编辑展出主题
    </button>}
   </div>}
   {!!(pendingTopics.length||pendingColors.length)&&<div className="pattern-filter-selection" role="group" aria-label="已选筛选条件">
    {!!pendingTopics.length&&<div className="pattern-filter-selection-group" role="group" aria-label="已选题材">
     <span>题材标签：</span><span className="pattern-tag-value">{resolveSelectedTopicLabels(topics,pendingTopics).map(tag=><span key={tag.id}>{tag.name}</span>)}</span>
    </div>}
    {!!pendingColors.length&&<div className="pattern-filter-selection-group" role="group" aria-label="已选色系">
     <span>花型色系：</span><span className="pattern-tag-value">{pendingColors.map(id=>{
      const tag=colors?.find(item=>item.id===id);return <span key={id}>{tag&&<Swatch {...tag}/>}{tag?.name??'色系 #'+id}</span>;
     })}</span>
    </div>}
   </div>}
  </FilterBar>
  {tagsError?<p role="status" className="text-xs text-amber-700">{tagsError}</p>:null}
  {miniappEnabled&&themeError&&<p role="alert" className="text-xs text-rose-700">主题读取失败。
   <button type="button" className="pattern-text-action ml-2" onClick={()=>retryThemes(value=>value+1)}>重试读取主题</button></p>}
  {view==='grid'?<PatternImageGrid key={JSON.stringify([filters,retry,catalogRevision])} apiFetch={apiFetch} filters={filters} resolveImages={imageResolver}
   exhibitionEnabled={miniappEnabled&&Boolean(filters.themeId||filters.featured)}
   onPreview={(master,version,thumbnail)=>{setGridPreview({master,versionId:version.id,thumbnail});setPreview(version);}}/>:<>
  {loading?<p role="status" className="p-3 text-sm text-slate-500">正在加载花型…</p>:null}
  {error?<p role="alert" className="p-3 text-sm text-rose-700">{error}
   <button type="button" onClick={()=>setRetry(n=>n+1)} className="ml-2 underline"><ActionIcon name="refresh"/>重试</button></p>:null}
  {!loading&&!error&&page?<>
   <PatternPagination label="花型列表顶部分页" page={page} onPage={offset=>dispatch({type:'page',offset})}/>
   <PatternMasterRows items={page.items} thumbnailUrls={thumbs} onShare={onShareMaster}
   onPreview={setPreview} onEdit={openEdit} onDelete={canManage?setMasterToDelete:undefined}
   onQuickColorEdit={canManage&&colors?setQuickColor:undefined}
   onQuickTopicEdit={canManage?setQuickTopicMaster:undefined} onViewProducts={master=>setLinkedSource({kind:'pattern',id:master.id,label:master.masterNo})}
   sort={filters.sort} onSort={()=>dispatch({type:'sort',value:filters.sort==='numberAsc'?'numberDesc':'numberAsc'})}
   onCreateProduct={canManage?onCreateProduct:undefined} canManage={canManage}
   showExhibition={miniappEnabled}
   onEditExhibition={canCurate?(master,section)=>{
    if(section==='theme')startThemeEdit(master);
    else setExhibitionEditor({master,section});
   }:undefined}
   themeOptions={themes??undefined}
   themeEditor={themeDrafts&&themes?{drafts:themeDrafts,onChange:changeTheme,saving:savingThemes}:undefined}
   imagesPending={imagesPending} onRetryThumbnail={resolveUploadedThumbnail}/>
   <PatternPagination page={page} onPage={offset=>dispatch({type:'page',offset})}/></>:null}</>}
  {masterToDelete&&<PatternDeleteDialog key={masterToDelete.id} apiFetch={apiFetch} kind="pattern"
   id={masterToDelete.id} label={masterToDelete.masterNo} onClose={()=>setMasterToDelete(null)}
   onDelete={()=>deleteMaster(masterToDelete)}/>}
  {quickColor&&canManage&&colors&&<ColorQuickEdit number={quickColor.masterNo} options={colors} assigned={quickColor.colorTags??[]}
   onSave={draft=>saveColors(draft,quickColor)} onClose={()=>setQuickColor(null)}/>}
  {quickTopicMaster&&canManage?<PatternTopicQuickEdit key={quickTopicMaster.id} master={quickTopicMaster}
   topics={topics} apiFetch={apiFetch} onCancel={()=>setQuickTopicMaster(null)} onSaved={saveQuickMasterTopics}/>:null}
  {selected?<>{editorLoading?<div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 text-white">正在加载配色…</div>:
   editorError?<div role="alert" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
    <div className="rounded bg-white p-5 text-sm">{editorError}
     <button type="button" onClick={()=>setSelected(null)} className="ml-3 underline"><ActionIcon name="close"/>关闭</button>
     <button type="button" onClick={()=>openEdit(selected,initialVersionId)} className="ml-3 underline"><ActionIcon name="refresh"/>重试</button>
    </div></div>:
   <PatternColorwayEditor key={selected.id} master={selected} items={editingItems} initialVersionId={initialVersionId}
    nextColorwayNo={next} topics={topics} colors={colors} apiFetch={apiFetch} canManage={canManage}
    thumbnailUrls={editorThumbs} onPreview={setPreview} onResolveThumbnail={resolveUploadedThumbnail}
    onClose={()=>{editGuard.current.cancel();setSelected(null);onEditorStateChange?.(false);}}
    onUploadPatternImage={uploadPatternImage}
    onSave={async draft=>{
     const response=await apiFetch('/api/v2/pattern-masters/'+selected.id+'/edit',{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)
     });
     const result=await response.json().catch(()=>null);
     if(!response.ok||result?.saved!==true)throw Error(result?.error||'保存结果未确认，请重新核对花型。');
     listGuard.current.cancel();
     setTagRevision(n=>n+1);
     setRetry(n=>n+1);
     toast.success('花型 '+selected.masterNo+' 已保存');
    }}/>}</>:null}
  {importOpen&&canManage?<PatternBulkImportDialog apiFetch={apiFetch} onUpload={uploadPatternImage}
   onClose={()=>setImportOpen(false)} onImported={count=>{
    toast.success('成功导入 '+count+' 张花型图片。');setRetry(n=>n+1);
   }}/>:null}
  {preview?<PatternOriginalViewer<PatternVersionItem> current={preview}
   versions={gridPreview?gridVersions??gridPreview.master.versions:selected?.id===preview.masterId&&editingItems.some(v=>v.id===preview.id)?editingItems:page?.items.find(m=>m.id===preview.masterId)?.versions??[preview]}
   thumbnail={previewThumbnail}
   resolveImages={imageResolver} onChange={setPreview} onClose={closePreview}
   details={<>
    {gridPreview&&canManage&&<div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="当前配色操作">
     <button type="button" onClick={()=>{closePreview();void openEdit(gridPreview.master,preview.id);}}
      className="v2-business-button v2-business-touch"><ActionIcon name="edit"/>编辑配色</button>
     {onCreateProduct&&<button type="button" disabled={!gridPreview.master.isActive||!preview.isActive}
      onClick={()=>onCreateProduct(gridPreview.master,preview)}
      className="v2-business-button-primary v2-business-touch"><ActionIcon name="add"/>创建产品</button>}
    </div>}
    {canCurate&&previewMaster?.isActive&&<button type="button" className="v2-business-button v2-business-touch mb-3"
     onClick={()=>setExhibitionEditor({master:previewMaster})}>小程序展出</button>}
    <PatternRelatedProducts key={preview.id} apiFetch={apiFetch} colorwayId={preview.id}/>
   </>}
   onRetryVersions={gridPreview&&gridVersionsFailed?()=>retryGridVersions(n=>n+1):undefined}/>:null}
  {linkedSource?<RelatedProductsDialog key={linkedSource.kind+':'+linkedSource.id} apiFetch={apiFetch}
   source={linkedSource} onClose={()=>setLinkedSource(null)}/>:null}
  {exhibitionEditor&&<PatternExhibitionDialog key={exhibitionEditor.master.id} apiFetch={apiFetch}
   master={exhibitionEditor.master} section={exhibitionEditor.section} onClose={changed=>{
    setExhibitionEditor(null);
    if(!changed)return;
    if(exhibitionEditor.section){
     exhibitionReturnFocus.current={triggerId:patternExhibitionTriggerId(exhibitionEditor.master.id,exhibitionEditor.section),previousPage:page};
    }
    setRetry(value=>value+1);
   }}/>}
 </section>;
}
export {PatternMasterRows,PatternColorwayEditor};

export type {PatternColorwayEditorProps} from './PatternColorwayEditor';
export default PatternLibraryV2;
