import {CardShareDialog} from '../customer-share/CardShareDialog';
import { ActionIcon } from './ActionIcon';
import {LayoutGrid,List,Search} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {resolveImageUrls} from './catalogModel';
import type {CatalogImageResolver} from './ProductImageTabs';
import {useConfirm} from '../ui/ConfirmDialog';
import { sampleCardGallerySlots, fetchSampleCardPage, exportSampleCards, retireSampleCard, confirmSampleCardReprinted, toggleCardSelection, setPageSelection, type SampleCard, type SampleCardPage,type ExhibitionFilters } from './sampleCardModel';
import {SampleCardQr,type SampleCardQrRenderer} from './SampleCardQr';
import {SampleCardCreateDialog} from './SampleCardCreateDialog';
import {SampleCardTable} from './SampleCardTable';
import {CardExhibitionDialog,type CardExhibitionChange,type ExhibitionEditor} from './CardExhibitionControls';
import {loadMiniapp} from './MiniappWorkspace';
import type {ExhibitionSettings} from './MiniappExhibition';
import {useV2LeaveProtection} from './useV2LeaveProtection';
import {GalleryPageEnd,useGalleryPages} from './GalleryPageLoading';
import {defaultPatternNumberSort,type PatternNumberSort} from '../../lib/patternNumberOrder';
const button='v2-card-secondary';
const cardPageSize=50;
const emptyPage:SampleCardPage={items:[],total:0,limit:cardPageSize,offset:0};

export interface SampleCardLibraryV2Props{
 shareEnabled?:boolean;
 miniappEnabled?:boolean;
 initialQuery?:string;
 initialView?:'list'|'grid';
 resolveThumbnails?:(ids:string[],signal?:AbortSignal)=>Promise<Map<string,string>>;
 resolvePatternImages?:CatalogImageResolver;
 apiFetch:typeof fetch;QrRenderer?:SampleCardQrRenderer;
 onDownload?(blob:Blob,filename:string):void;
}

function download(blob:Blob,filename:string){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/** Standalone page. Assembly must supply the existing authenticated fetch; server still authorizes every call. */
export function SampleCardLibraryV2({apiFetch,QrRenderer=SampleCardQr,onDownload=download,shareEnabled=false,miniappEnabled=false,resolveThumbnails,resolvePatternImages,initialQuery='',initialView='grid'}:SampleCardLibraryV2Props){
 const confirm=useConfirm();
 const resolveOriginal=useCallback<CatalogImageResolver>(
  (ids,variant,signal)=>resolvePatternImages?resolvePatternImages(ids,variant,signal):resolveImageUrls(apiFetch,ids,variant,signal),[apiFetch,resolvePatternImages]);
 const [sharingCard,setSharingCard]=useState<SampleCard|null>(null);
 const [thumbnailUrls,setThumbnailUrls]=useState(new Map<string,string>()),[imageRetry,setImageRetry]=useState(0),[imagesPending,setImagesPending]=useState(false),[imagesFailed,setImagesFailed]=useState(false);
 const [query,setQuery]=useState(initialQuery),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0);
 const [sort,setSort]=useState<'newest'|PatternNumberSort>(defaultPatternNumberSort);
 const [needsReprint,setNeedsReprint]=useState(false),[acting,setActing]=useState(false);
 const [listPage,setListPage]=useState<SampleCardPage>(emptyPage);
 const [selectedIds,setSelectedIds]=useState<string[]>([]),[busy,setBusy]=useState(false),[exporting,setExporting]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [selecting,setSelecting]=useState(false),[view,setView]=useState(initialView);
 const [exhibitionTheme,setExhibitionTheme]=useState(''),[exhibitionFeatured,setExhibitionFeatured]=useState<ExhibitionFilters['featured']>('');
 const featuredOnly=view==='grid'&&miniappEnabled&&(exhibitionFeatured==='selected'||exhibitionFeatured==='displayed');
 const [settings,setSettings]=useState<ExhibitionSettings|null>(null),[settingsError,setSettingsError]=useState(''),[settingsRetry,setSettingsRetry]=useState(0);
 const [exhibitionEditor,setExhibitionEditor]=useState<ExhibitionEditor|null>(null),[exhibitionError,setExhibitionError]=useState('');
 const [editingExhibition,setEditingExhibition]=useState(false);
 const editLock=useRef(false);
 const loadPage=useCallback((pageOffset:number,signal:AbortSignal)=>
  fetchSampleCardPage(apiFetch,query,pageOffset,cardPageSize,signal,needsReprint,sort,miniappEnabled?{theme:exhibitionTheme,featured:exhibitionFeatured}:undefined),
 [apiFetch,query,needsReprint,sort,miniappEnabled,exhibitionTheme,exhibitionFeatured,refresh]);
 const gallery=useGalleryPages(loadPage,view==='grid');
 const page=view==='grid'?gallery.page??emptyPage:listPage;
 const thumbnailScope=view==='grid'?loadPage:listPage;
 const thumbnailCache=useRef<{scope:typeof thumbnailScope;retry:number;resolved:Set<string>;urls:Map<string,string>}|null>(null);
 useV2LeaveProtection(false,editingExhibition);
 useEffect(()=>{
  if(!miniappEnabled)return;
  const controller=new AbortController();
  void loadMiniapp<ExhibitionSettings>(apiFetch,'/settings',undefined,controller.signal).then(value=>{
   if(!controller.signal.aborted){setSettings(value);setSettingsError('');}
  }).catch(error=>{if(!controller.signal.aborted)setSettingsError(error instanceof Error?error.message:'主题读取失败。');});
  return ()=>controller.abort();
 },[apiFetch,miniappEnabled,settingsRetry]);
 useEffect(()=>{
  const controller=new AbortController();
  if(thumbnailCache.current?.scope!==thumbnailScope||thumbnailCache.current.retry!==imageRetry){
   thumbnailCache.current={scope:thumbnailScope,retry:imageRetry,resolved:new Set(),urls:new Map()};
   setThumbnailUrls(new Map());
  }
  const cache=thumbnailCache.current;
  const ids=[...new Set(page.items.flatMap(card=>sampleCardGallerySlots(card,featuredOnly).flatMap(color=>color?.patternImageAssetId?[color.patternImageAssetId]:[])))]
   .filter(id=>!cache.resolved.has(id));
  setImagesPending(ids.length>0);setImagesFailed(false);
  void (async()=>{
   for(let i=0;i<ids.length;i+=100){
    const batch=ids.slice(i,i+100);
    const urls=await (resolveThumbnails?resolveThumbnails(batch,controller.signal):resolveImageUrls(apiFetch,batch,'thumbnail',controller.signal));
    if(controller.signal.aborted)return;
    batch.forEach(id=>cache.resolved.add(id));
    urls.forEach((url,id)=>cache.urls.set(id,url));
    setThumbnailUrls(new Map(cache.urls));
   }
  })().catch(()=>{
   if(!controller.signal.aborted)setImagesFailed(true);
  }).finally(()=>{
   if(!controller.signal.aborted)setImagesPending(false);
  });
  return ()=>controller.abort();
 },[apiFetch,page,imageRetry,resolveThumbnails,featuredOnly,thumbnailScope]);
 const request=useRef(0);
 const lastQuery=useRef('');
 const searchRef=useRef<HTMLInputElement|null>(null);
 const clearSearch=()=>{setQuery('');setOffset(0);searchRef.current?.focus();};
 useEffect(()=>{
  if(view!=='list')return;
  const epoch=++request.current,abort=new AbortController();setBusy(true);setError('');
  // Clear prior rows when changing filters so a late click cannot select invisible stale results.
  const key=JSON.stringify([query,offset,needsReprint,sort,miniappEnabled,exhibitionTheme,exhibitionFeatured]);
  if(lastQuery.current!==key){lastQuery.current=key;setListPage({...emptyPage,offset});}
  void loadPage(offset,abort.signal).then(p=>{
   if(epoch!==request.current)return;
   if(offset>0&&!p.items.length){setOffset(Math.max(0,(Math.ceil(p.total/p.limit)-1)*p.limit));return;}
   setListPage(p);setBusy(false);
  }).catch(e=>{if(epoch===request.current&&!abort.signal.aborted){setError(e instanceof Error?e.message:'加载失败');setBusy(false);}});
  return ()=>{abort.abort();request.current++;};
 },[loadPage,query,offset,needsReprint,sort,miniappEnabled,exhibitionTheme,exhibitionFeatured,view]);
 function openExhibitionEditor(editor:ExhibitionEditor){
  setExhibitionError('');setExhibitionEditor(editor);
 }
 async function saveExhibition(card:SampleCard,change:CardExhibitionChange){
  if(editLock.current||busy||acting||exporting)return false;
  if(change.themeId===null&&card.exhibition?.featured&&!await confirm({title:'移出小程序展出？',
   message:'清除主题会同时取消这张色卡的首页精选。',confirmText:'移出展出',danger:true}))return false;
  if(editLock.current)return false;
  editLock.current=true;setEditingExhibition(true);setExhibitionError('');setError('');setNotice('');
  try{
   await loadMiniapp(apiFetch,'/card/'+card.id,change,undefined,'PATCH');
   setNotice('展出设置已保存');setRefresh(value=>value+1);return true;
  }catch(error){
   const message=error instanceof Error?error.message:'展出设置保存失败。';
   if(exhibitionEditor)setExhibitionError(message);
   else setError(message);
   return false;
  }finally{editLock.current=false;setEditingExhibition(false);}
 }
 const markPrinted=async(card:SampleCard)=>{
  if(acting||!card.needsReprint)return;
  setActing(true);setError('');
  try{await confirmSampleCardReprinted(apiFetch,card);setNotice('已标记重新打印：'+card.cardNo);setRefresh(x=>x+1);}
  catch(e){setError(e instanceof Error?e.message:'操作失败，请刷新后重试');setRefresh(x=>x+1);}
  finally{setActing(false);}
 };
 const retire=async(card:SampleCard)=>{
  if(acting)return;
  const ok=await confirm({title:'删除色卡？',message:'色卡 '+card.cardNo+' 删除后旧二维码永久作废，历史选样记录会保留。',confirmText:'确认删除',danger:true});
  if(!ok)return;
  setActing(true);setError('');
  try{await retireSampleCard(apiFetch,card.id);setSelectedIds(x=>x.filter(id=>id!==card.id));setNotice('色卡已删除，旧二维码永久作废：'+card.cardNo);setOffset(0);setRefresh(x=>x+1);}
  catch(e){setError(e instanceof Error?e.message:'删除失败，请重试');}
  finally{setActing(false);}
 };
 const exportSelected=async()=>{
  if(exporting||!selectedIds.length)return;setExporting(true);setError('');
  const exactIds=[...selectedIds];
  try{onDownload(await exportSampleCards(apiFetch,exactIds),'sample-cards.xlsx');setNotice('已导出 '+exactIds.length+' 张所选色卡');setSelectedIds([]);setSelecting(false);}
  catch(e){setError(e instanceof Error?e.message:'导出失败');}finally{setExporting(false);}
 };
 const cycleSort=()=>{setSort(value=>value==='numberDesc'?'numberAsc':value==='numberAsc'?'newest':'numberDesc');setOffset(0);};
 return <main className="v2-card-library card-library-layout">
  <header className="card-library-heading">
   <h1>实体色卡</h1>
   {!selecting&&<button type="button" className={button} onClick={()=>{setNotice('');setSelecting(true);}}><ActionIcon name="download"/>导出 Excel</button>}
  </header>
  <div className="card-library-filters">
   <div className="card-library-filter-row" role="search" aria-label="色卡筛选">
    <div className="card-library-search">
     <Search size={16} aria-hidden="true"/>
     <input ref={searchRef} type="search" aria-label="查找色卡" className="card-search-field" value={query} maxLength={100}
      placeholder="色卡编号、花型号或面料" onChange={e=>{setQuery(e.target.value);setOffset(0);}}
      onKeyDown={e=>{if(e.key==='Escape'&&query){e.preventDefault();clearSearch();}}}/>
     {query?<button type="button" aria-label="清空色卡搜索" title="清空搜索" className="v2-card-clear" onClick={clearSearch}><ActionIcon name="close"/></button>:null}
    </div>
    {miniappEnabled&&<div className="card-exhibition-filters" role="group" aria-label="展出筛选">
     <select aria-label="筛选展出主题" className="card-filter-select" value={exhibitionTheme} onChange={event=>{setExhibitionTheme(event.target.value);setOffset(0);}}>
      <option value="">全部主题</option><option value="unassigned">未分配主题</option><option value="inactive">主题已停用</option>
      {settings?.themes.filter(theme=>theme.active).map(theme=><option key={theme.id} value={theme.id}>{theme.title}</option>)}
     </select>
     <select aria-label="筛选首页精选" className="card-filter-select" value={exhibitionFeatured}
      onChange={event=>{setExhibitionFeatured(event.target.value as ExhibitionFilters['featured']);setOffset(0);}}>
      <option value="">全部精选状态</option><option value="selected">已选入精选</option><option value="displayed">首页展示中</option><option value="unselected">未选入精选</option>
     </select>
    </div>}
    <label className="card-print-filter"><input type="checkbox" aria-label="只看需重新打印"
     checked={needsReprint} onChange={e=>{setNeedsReprint(e.target.checked);setOffset(0);}}/>只看需重新打印</label>
    {view==='list'?<button type="button" className={button+' card-order-compact'} disabled={busy||acting||exporting}
     aria-label={'色卡编号排序：'+(sort==='numberAsc'?'升序':sort==='numberDesc'?'降序':'默认')} onClick={cycleSort}>
     {sort==='numberAsc'?'编号 ↑':sort==='numberDesc'?'编号 ↓':'编号排序'}</button>:<select className="card-filter-select" aria-label="色卡编号排序" value={sort}
     onChange={event=>{setSort(event.target.value as typeof sort);setOffset(0);}}>
     <option value="newest">最近新增</option><option value="numberAsc">编号升序</option><option value="numberDesc">编号降序</option>
    </select>}
    <div className="card-view-options" role="group" aria-label="色卡视图">
     <button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16} aria-hidden="true"/>列表</button>
     <button type="button" aria-pressed={view==='grid'} onClick={()=>{if(view==='list'){setBusy(false);setError('');setView('grid');}}}><LayoutGrid size={15} aria-hidden="true"/>看图</button>
    </div>
   </div>
   {selecting&&<div className="card-export-controls" role="group" aria-label="导出 Excel">
    <span role="status">已选 {selectedIds.length} 张</span>
    <button type="button" disabled={!selectedIds.length||exporting} className="v2-business-button-primary v2-business-touch"
     onClick={()=>void exportSelected()}><ActionIcon name="download"/>{exporting?'导出中…':'下载 Excel'}</button>
    <button type="button" disabled={exporting} className={button} onClick={()=>{setSelectedIds([]);setSelecting(false);}}>取消导出</button>
   </div>}
  </div>
  {error?<p role="alert" className="text-xs text-rose-700">{error}</p>:null}
  {settingsError&&miniappEnabled&&<p role="alert" className="text-xs text-rose-700">{settingsError} <button type="button" className={button} onClick={()=>setSettingsRetry(value=>value+1)}>重试读取主题</button></p>}
  {notice?<p role="status" className="card-operation-notice">{notice}</p>:null}
  <SampleCardTable sort={sort} onSort={cycleSort} page={page} view={view} featuredOnly={featuredOnly} selecting={selecting} resolveOriginal={resolveOriginal} selectedIds={selectedIds} busy={busy||exporting||acting||editingExhibition} QrRenderer={QrRenderer}
   galleryLoading={gallery.loading} galleryFailed={gallery.failed}
   galleryEnd={view==='grid'?<GalleryPageEnd {...gallery} paused={exporting||acting||editingExhibition}
    errorText="色卡加载失败，请重试。"/>:undefined}
   exhibition={miniappEnabled?{themes:settings?.themes??[],ready:Boolean(settings),onSave:(card,change)=>void saveExhibition(card,change),onOpen:openExhibitionEditor}:undefined}
   onToggle={(id,value)=>setSelectedIds(old=>toggleCardSelection(old,id,value))}
   onPageAll={value=>setSelectedIds(old=>setPageSelection(old,page.items,value))}
   onShare={shareEnabled?setSharingCard:undefined} thumbnailUrls={thumbnailUrls} thumbnailsPending={imagesPending} thumbnailsFailed={imagesFailed} onRetryImages={()=>setImageRetry(n=>n+1)} onConfirmReprinted={card=>void markPrinted(card)} onRetire={card=>void retire(card)} onPage={setOffset}/>
  {sharingCard&&<CardShareDialog key={sharingCard.id} card={sharingCard} apiFetch={apiFetch} onClose={()=>setSharingCard(null)}/>}
  {exhibitionEditor&&<CardExhibitionDialog editor={exhibitionEditor} themes={settings?.themes??[]} apiFetch={apiFetch} busy={editingExhibition}
   error={exhibitionError} onSave={change=>saveExhibition(exhibitionEditor.card,change)} onClose={()=>setExhibitionEditor(null)}/>}
 </main>;
}
export {SampleCardQr,SampleCardCreateDialog,SampleCardTable};
export {createCardQrMatrix} from './SampleCardQr';
export type {SampleCardQrRenderer} from './SampleCardQr';
export {NumberCandidates} from './SampleCardCreateDialog';
