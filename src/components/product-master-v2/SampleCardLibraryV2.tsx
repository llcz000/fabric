import {SearchInput,Button,Checkbox,IconButton,Select} from '../ui/fabric';
import {SegmentedControl,useDesktopControls,viewModeItems,FilterBar} from '../ui/fabric/Workspace';
import {CardShareDialog} from '../customer-share/CardShareDialog';
import { ActionIcon } from './ActionIcon';
import {LayoutGrid,List,Search} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {resolveImageUrls} from './catalogModel';
import type {CatalogImageResolver} from './ProductImageTabs';
import {useConfirm} from '../ui/ConfirmDialog';
import { sampleCardGallerySlots, fetchSampleCardPage, exportSampleCards, retireSampleCard, confirmSampleCardReprinted, toggleCardSelection, setPageSelection, type SampleCard, type SampleCardPage } from './sampleCardModel';
import {SampleCardQr,type SampleCardQrRenderer} from './SampleCardQr';
import {SampleCardTable} from './SampleCardTable';
import {GalleryPageEnd,useGalleryPages} from './GalleryPageLoading';
import {defaultPatternNumberSort,type PatternNumberSort} from '../../lib/patternNumberOrder';
const button='v2-card-secondary';
const cardPageSize=50;
const emptyPage:SampleCardPage={items:[],total:0,limit:cardPageSize,offset:0};

export interface SampleCardLibraryV2Props{
 shareEnabled?:boolean;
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
export function SampleCardLibraryV2({apiFetch,QrRenderer=SampleCardQr,onDownload=download,shareEnabled=false,resolveThumbnails,resolvePatternImages,initialQuery='',initialView='grid'}:SampleCardLibraryV2Props){
 const desktop=useDesktopControls();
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
 const loadPage=useCallback((pageOffset:number,signal:AbortSignal)=>
  fetchSampleCardPage(apiFetch,query,pageOffset,cardPageSize,signal,needsReprint,sort),
 [apiFetch,query,needsReprint,sort,refresh]);
 const gallery=useGalleryPages(loadPage,view==='grid');
 const page=view==='grid'?gallery.page??emptyPage:listPage;
 const thumbnailScope=view==='grid'?loadPage:listPage;
 const thumbnailCache=useRef<{scope:typeof thumbnailScope;retry:number;resolved:Set<string>;urls:Map<string,string>}|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  if(thumbnailCache.current?.scope!==thumbnailScope||thumbnailCache.current.retry!==imageRetry){
   thumbnailCache.current={scope:thumbnailScope,retry:imageRetry,resolved:new Set(),urls:new Map()};
   setThumbnailUrls(new Map());
  }
  const cache=thumbnailCache.current;
  const ids=[...new Set(page.items.flatMap(card=>sampleCardGallerySlots(card).flatMap(color=>color?.patternImageAssetId?[color.patternImageAssetId]:[])))]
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
 },[apiFetch,page,imageRetry,resolveThumbnails,thumbnailScope]);
 const request=useRef(0);
 const lastQuery=useRef('');
 const searchRef=useRef<HTMLInputElement|null>(null);
 const clearSearch=()=>{setQuery('');setOffset(0);searchRef.current?.focus();};
 useEffect(()=>{
  if(view!=='list')return;
  const epoch=++request.current,abort=new AbortController();setBusy(true);setError('');
  // Clear prior rows when changing filters so a late click cannot select invisible stale results.
  const key=JSON.stringify([query,offset,needsReprint,sort]);
  if(lastQuery.current!==key){lastQuery.current=key;setListPage({...emptyPage,offset});}
  void loadPage(offset,abort.signal).then(p=>{
   if(epoch!==request.current)return;
   if(offset>0&&!p.items.length){setOffset(Math.max(0,(Math.ceil(p.total/p.limit)-1)*p.limit));return;}
   setListPage(p);setBusy(false);
  }).catch(e=>{if(epoch===request.current&&!abort.signal.aborted){setError(e instanceof Error?e.message:'加载失败');setBusy(false);}});
  return ()=>{abort.abort();request.current++;};
 },[loadPage,query,offset,needsReprint,sort,view]);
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
 const SortSelect=desktop?Select:'select';
 const cycleSort=()=>{setSort(value=>value==='numberDesc'?'numberAsc':value==='numberAsc'?'newest':'numberDesc');setOffset(0);};
 return <main className="v2-card-library card-library-layout">
  <header className="card-library-heading">
   <h1>实体色卡</h1>
   {!selecting&&desktop&&<Button variant="secondary" onClick={()=>{setNotice('');setSelecting(true);}}><ActionIcon name="download"/>导出 Excel</Button>}
   {!selecting&&!desktop&&<button type="button" className={button} onClick={()=>{setNotice('');setSelecting(true);}}><ActionIcon name="download"/>导出 Excel</button>}
  </header>
  <div className="card-library-filters">
   <FilterBar className="card-library-filter-row" role="search" aria-label="色卡筛选">
    <div className={desktop?"fu-search card-filter-search":"card-library-search"}>
     <Search size={16} aria-hidden="true"/>
     <SearchInput embedded inputRef={searchRef} aria-label="查找色卡" className={desktop?undefined:"card-search-field"} value={query} maxLength={100}
      placeholder="色卡编号、花型号或面料" onChange={text=>{setQuery(text);setOffset(0);}}
      onKeyDown={e=>{if(e.key==='Escape'&&query){e.preventDefault();clearSearch();}}}/>
     {query&&desktop?<IconButton label="清空色卡搜索" variant="quiet" onClick={clearSearch}><ActionIcon name="close"/></IconButton>:query?<button type="button" aria-label="清空色卡搜索" title="清空搜索" className="v2-card-clear" onClick={clearSearch}><ActionIcon name="close"/></button>:null}
    </div>
    {desktop?<Checkbox checked={needsReprint} onChange={e=>{setNeedsReprint(e.target.checked);setOffset(0);}}>只看需重新打印</Checkbox>:
    <label className="card-print-filter"><input type="checkbox" aria-label="只看需重新打印"
     checked={needsReprint} onChange={e=>{setNeedsReprint(e.target.checked);setOffset(0);}}/>只看需重新打印</label>}
    {view==='list'?<button type="button" className={button+' card-order-compact'} disabled={busy||acting||exporting}
     aria-label={'色卡编号排序：'+(sort==='numberAsc'?'升序':sort==='numberDesc'?'降序':'默认')} onClick={cycleSort}>
     {sort==='numberAsc'?'编号 ↑':sort==='numberDesc'?'编号 ↓':'编号排序'}</button>:<SortSelect className="card-filter-select" aria-label="色卡编号排序" value={sort}
     onChange={event=>{setSort(event.target.value as typeof sort);setOffset(0);}}>
     <option value="newest">最近新增</option><option value="numberAsc">编号升序</option><option value="numberDesc">编号降序</option>
    </SortSelect>}
    {desktop?<SegmentedControl<'grid'|'list'> label="色卡视图" value={view} items={viewModeItems()} className="ml-auto"
     onChange={next=>{if(next==='grid'&&view==='list'){setBusy(false);setError('');}setView(next);}}/>:
    <div className="card-view-options" role="group" aria-label="色卡视图">
     <button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16} aria-hidden="true"/>列表</button>
     <button type="button" aria-pressed={view==='grid'} onClick={()=>{if(view==='list'){setBusy(false);setError('');setView('grid');}}}><LayoutGrid size={15} aria-hidden="true"/>看图</button>
    </div>}
   </FilterBar>
   {selecting&&<div className="card-export-controls" role="group" aria-label="导出 Excel">
    <span role="status">已选 {selectedIds.length} 张</span>
    <button type="button" disabled={!selectedIds.length||exporting} className="v2-business-button-primary v2-business-touch"
     onClick={()=>void exportSelected()}><ActionIcon name="download"/>{exporting?'导出中…':'下载 Excel'}</button>
    <button type="button" disabled={exporting} className={button} onClick={()=>{setSelectedIds([]);setSelecting(false);}}>取消导出</button>
   </div>}
  </div>
  {error?<p role="alert" className="text-xs text-rose-700">{error}</p>:null}
  {notice?<p role="status" className="card-operation-notice">{notice}</p>:null}
  <SampleCardTable sort={sort} onSort={cycleSort} page={page} view={view} selecting={selecting} resolveOriginal={resolveOriginal} selectedIds={selectedIds} busy={busy||exporting||acting} QrRenderer={QrRenderer}
   galleryLoading={gallery.loading} galleryFailed={gallery.failed}
   galleryEnd={view==='grid'?<GalleryPageEnd {...gallery} paused={exporting||acting}
    errorText="色卡加载失败，请重试。"/>:undefined}
   onToggle={(id,value)=>setSelectedIds(old=>toggleCardSelection(old,id,value))}
   onPageAll={value=>setSelectedIds(old=>setPageSelection(old,page.items,value))}
   onShare={shareEnabled?setSharingCard:undefined} thumbnailUrls={thumbnailUrls} thumbnailsPending={imagesPending} thumbnailsFailed={imagesFailed} onRetryImages={()=>setImageRetry(n=>n+1)} onConfirmReprinted={card=>void markPrinted(card)} onRetire={card=>void retire(card)} onPage={setOffset}/>
  {sharingCard&&<CardShareDialog key={sharingCard.id} card={sharingCard} apiFetch={apiFetch} onClose={()=>setSharingCard(null)}/>}
 </main>;
}
export {SampleCardQr,SampleCardTable};
export {createCardQrMatrix} from './SampleCardQr';
export type {SampleCardQrRenderer} from './SampleCardQr';
