import {Button,SearchInput} from '../ui/fabric';
import {SegmentedControl,useDesktopControls,viewModeItems,DataTable,FilterBar} from '../ui/fabric/Workspace';
import './patternWorkspace.css';
import {ActionIcon} from './ActionIcon';
import {CatalogExportButton} from './CatalogExportButton';
import {useV2LeaveProtection} from './useV2LeaveProtection';
import {readV2Route,v2Route} from './v2Navigation';
import React,{useEffect,useLayoutEffect,useRef,useState,useCallback,useContext} from 'react';
import {createPortal} from 'react-dom';
import {V2DocumentLookupContext} from './useV2Identity';
import {Grid2X2,List,Plus,Search,Images,RotateCcw} from 'lucide-react';
import {LibraryPagination} from './LibraryPagination';
import {ProductImageTabs,type CatalogImageResolver} from './ProductImageTabs';
import {ProductCatalogGrid} from './ProductCatalogGrid';
import {ProductPatternDialog} from './ProductPatternPreview';
import {PatternPreviewDialog} from './PatternPreviewDialog';
import {ProductTryOnDialog} from './ProductTryOnDialog';
import {SampleCardPatternsDialog} from './SampleCardPatternsDialog';
import type {CatalogDeletionImpact,CatalogFilters,CatalogPage,CatalogProduct} from './catalogModel';
import {
 emptyCatalogFilters,reduceCatalogFilters,fetchCatalogPage,fetchCatalogDeletionImpact,buildCatalogUrl,
 resolveImageUrls,getCatalogProductImages,createLatestRequestGuard
} from './catalogModel';
import {nextSortState,sortRows,type LibraryColumn,type SortState} from './libraryTableChromeModel';
import {SortableHeader} from './LibraryTableChrome';
import {defaultPatternNumberSort} from '../../lib/patternNumberOrder';

// Limit name and note widths. Composition receives the remaining space.
const columnWidths:Record<string,string>={
 image:'60px',productNo:'clamp(112px,12%,146px)',fabricName:'clamp(80px,10%,156px)',
 weight:'72px',width:'86px',images:'clamp(74px,14%,178px)',remark:'8%',card:'clamp(86px,10%,128px)',
};
const productColumns:LibraryColumn<CatalogProduct>[]=[
 {key:'image',label:'花型图',locked:true},
 {key:'productNo',label:'货号',sortable:true,value:row=>row.productNo},
 {key:'fabricName',label:'品名',sortable:true,value:row=>row.fabricName??''},
 {key:'composition',label:'成分',sortable:true,value:row=>row.composition??''},
 {key:'weight',label:'克重',sortable:true,value:row=>row.weightValue},
 {key:'width',label:'门幅 / cm',sortable:true,value:row=>row.widthCm},
 {key:'images',label:'图片数量'},
 {key:'remark',label:'备注',sortable:true,value:row=>row.remark??''},
 {key:'card',label:'关联色卡',sortable:true,value:row=>row.sampleCard?.cardNo??''},
 {key:'actions',label:'操作',locked:true},
];
const neutral='rounded-lg border border-[#c3c6d7] bg-white text-[#434655]';
const display=(s:string|null|undefined)=>s&&s.trim()?s:'—';
// Render table tips outside scroll/sticky containers, so first-row and right-edge tips cannot be clipped.
function CatalogTableTip({target,onDismiss}:{target:HTMLElement;onDismiss:()=>void}){
 const tip=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const place=()=>{
   const node=tip.current;
   if(!node||!target.isConnected)return;
   const rect=target.getBoundingClientRect(),size=node.getBoundingClientRect();
   const left=Math.max(8,Math.min(rect.left+(rect.width-size.width)/2,window.innerWidth-size.width-8));
   const top=rect.top-size.height-6>=8?rect.top-size.height-6:Math.min(rect.bottom+6,window.innerHeight-size.height-8);
   node.style.left=left+'px';node.style.top=Math.max(8,top)+'px';
  };
  place();window.addEventListener('resize',onDismiss);window.addEventListener('scroll',onDismiss,true);
  return ()=>{window.removeEventListener('resize',onDismiss);window.removeEventListener('scroll',onDismiss,true);};
 },[target,onDismiss]);
 return createPortal(<div ref={tip} role="tooltip" className="prd-floating-tip">{target.dataset.prdTip}</div>,document.body);
}

export interface CatalogV2TableProps{
 page:CatalogPage;
 patternUrls:Map<string,string>;
 onPatternPreview(product:CatalogProduct):void;
 onProductImages(product:CatalogProduct):void;
 onPage(offset:number):void;
 canManage?:boolean;
 onEdit?(product:CatalogProduct):void;
 onDeleteRequest?(product:CatalogProduct):void;
 onRemark?(product:CatalogProduct):void;
 onShare?(product:CatalogProduct):void;
  onCard?(product:CatalogProduct):void;
  onTryOn?(product:CatalogProduct):void;
 updating?:boolean;
 numberSort?:CatalogFilters['sort'];onNumberSort?(sort:CatalogFilters['sort']):void;
}
export function CatalogV2Table({
  page,patternUrls,onPatternPreview,onProductImages,onPage,canManage=false,onEdit,onDeleteRequest,onRemark,onShare,onCard,onTryOn,updating=false,numberSort,onNumberSort
}:CatalogV2TableProps){
 const [sort,setSort]=useState<SortState|null>(null);
 const [tipTarget,setTipTarget]=useState<HTMLElement|null>(null);
 const dismissTip=useCallback(()=>setTipTarget(null),[]);
 const showTip=(target:EventTarget|null)=>{
  const item=target instanceof Element?target.closest<HTMLElement>('[data-prd-tip]'):null;
  setTipTarget(item?.dataset.prdTip?item:null);
 };
 const rows=sortRows(page.items,sort,productColumns);
 const headerSort=sort??(numberSort?{key:'productNo',direction:numberSort==='numberAsc'?'asc' as const:'desc' as const}:null);
 const actionCount=1+Number(!!onShare)+Number(canManage&&!!onTryOn)+Number(canManage&&!!onEdit)+Number(canManage&&!!onDeleteRequest);
 const actionsWidth=Math.max(64,actionCount*44+8);
 const toggleSort=(key:string)=>{
  if(key==='productNo'){setSort(null);onNumberSort?.(numberSort==='numberDesc'?'numberAsc':numberSort==='numberAsc'?undefined:defaultPatternNumberSort);}
  else setSort(current=>nextSortState(current,key));
 };
 const renderCell=(product:CatalogProduct,key:string)=>{
  const picture=product.patternImageAssetId?patternUrls.get(product.patternImageAssetId):undefined;
  const imageCount=product.imageCounts;
  switch(key){
   case 'image':return <td className="px-3 py-2 text-center">
    {picture?<button type="button" disabled={updating} onClick={()=>onPatternPreview(product)}
     aria-label={'查看花型原图 '+product.productNo}
     className="inline-flex rounded border border-[#e2e1ee] focus-visible:outline-2 focus-visible:outline-[#346ef6]">
     <img src={picture} alt={'花型 '+product.masterNo+' 配色'+product.colorwayNo}
      loading="lazy" className="h-12 w-12 rounded object-contain"/></button>:
     <span className="inline-flex h-12 w-12 items-center justify-center rounded bg-[#f3f2ff] text-[10px] text-[#737686]"
      aria-label={product.patternImageAssetId?'图片暂不可用':'待上传花型图'}>{product.patternImageAssetId?'图片不可用':'待上传'}</span>}
   </td>;
   case 'productNo':return <td className="px-3 py-2 font-semibold text-[#003ea7]">{product.productNo}</td>;
   case 'fabricName':return <td className="px-3 py-2"><span className="prd-table-text block">{display(product.fabricName)}</span></td>;
   case 'composition':return <td className="min-w-0 px-3 py-2">
    <span className="prd-table-text block min-w-0">{display(product.composition)}</span>
   </td>;
   case 'weight':return <td className="whitespace-nowrap px-3 py-2">{product.weightValue===null?'—':product.weightValue+' '+(product.weightUnit??'')}</td>;
   case 'width':return <td className="px-3 py-2">{product.widthCm??'—'}</td>;
   case 'images':return <td className="prd-counts px-3 py-2 text-center text-[11px] text-[#434655]">
    <span className={!imageCount.fabricDisplay?'text-slate-400':''}>大图 {imageCount.fabricDisplay}</span><i> · </i><span className={!imageCount.detail?'text-slate-400':''}>细节 {imageCount.detail}</span><i> · </i><span className={!imageCount.aiEffect?'text-slate-400':''}>效果 {imageCount.aiEffect}</span></td>;
   case 'remark':return <td className="min-w-0 px-3 py-2">
    {product.remark.trim()&&onRemark?<button type="button" disabled={updating} onClick={()=>onRemark(product)}
     title={product.remark}
     aria-label={'查看完整备注 '+product.productNo}
     className="block min-w-0 max-w-full truncate text-left hover:text-[#0053da] focus-visible:underline">{product.remark}</button>:
     product.remark.trim()?<span title={product.remark} className="block min-w-0 max-w-full truncate">{product.remark}</span>:
     <span className="text-slate-400">—</span>}
   </td>;
   case 'card':return <td className="px-3 py-2">
    <div className="min-w-0">
      {product.sampleCard?<>
       {onCard?<button type="button" disabled={updating} className="prd-table-text block max-w-full text-left text-[#0053da] underline" onClick={()=>onCard(product)} aria-label={'查看关联色卡 '+product.sampleCard.cardNo}>{product.sampleCard.cardNo}</button>:
        <span className="prd-table-text block">{product.sampleCard.cardNo}</span>}
       {product.sampleCard.needsReprint&&<span className="mt-1 block text-[11px] text-amber-700">需重新打印</span>}
      </>:<span className="text-slate-500">{product.sampleCard===null?'色卡待补齐':'关联待读取'}</span>}
    </div>
   </td>;
   case 'actions':return <td className="col-actions px-3 py-2 text-center"><div className="inline-flex items-center gap-2 whitespace-nowrap">
    <button type="button" disabled={updating} className="v2-icon-button" data-prd-tip="查看产品图"
     onClick={()=>onProductImages(product)} aria-label={'查看产品图 '+product.productNo}><Images size={17} aria-hidden="true"/></button>
    {onShare&&<button type="button" disabled={updating} className="v2-icon-button" data-prd-tip="分享花型产品" aria-label={'分享花型产品 '+product.productNo} onClick={()=>onShare(product)}><ActionIcon name="share"/></button>}
    {canManage&&onTryOn?<button type="button" disabled={updating} className="rounded border border-[#c3c6d7] px-2 py-1 text-[11px] text-[#0053da]" data-prd-tip="选择模特并准备换装素材" onClick={()=>onTryOn(product)}>换装</button>:null}
    {canManage&&onEdit?<button type="button" disabled={updating} onClick={()=>onEdit(product)}
     className="v2-icon-button" aria-label="编辑" data-prd-tip="编辑产品"><ActionIcon name="edit"/></button>:null}
    {canManage&&onDeleteRequest?<button type="button" disabled={updating} onClick={()=>onDeleteRequest(product)}
     className={'v2-icon-button'+(product.hasOrderReference?' text-slate-500':' v2-icon-danger')}
     aria-label={product.hasOrderReference?'查看删除限制':'删除'}
     data-prd-tip={product.hasOrderReference?'已开单，查看删除限制':'删除产品'}><ActionIcon name="delete"/></button>:null}
   </div></td>;
   default:return null;
  }
 };
 return <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-[#c3c6d7] bg-white">
  <LibraryPagination label="产品列表顶部分页" page={page} onPage={onPage} summary={<>共 {page.total} 条产品 · 每页 {page.limit} 条</>} disabled={updating} className="border-b border-slate-200 px-3 py-2"/>
  <div className="prd-table-wrap overflow-x-auto" role="region" aria-label="产品列表"
   onMouseOver={e=>showTip(e.target)} onMouseLeave={dismissTip} onMouseOut={e=>showTip(e.relatedTarget)}
   onFocus={e=>showTip(e.target)} onBlur={dismissTip} onKeyDown={e=>{if(e.key==='Escape')dismissTip();}}>
   <DataTable className="v2-library-table prd-table w-full border-collapse text-left text-xs text-[#191b24]">
    <colgroup>{productColumns.map(column=><col key={column.key} style={{width:column.key==='actions'?actionsWidth:columnWidths[column.key]}}/>)}</colgroup>
    <thead><tr className="border-b border-[#c3c6d7] bg-[#f3f4fa] text-[#434655]">
     {productColumns.map(column=><SortableHeader key={column.key} column={column} sort={headerSort} onSort={toggleSort}
      className={'px-3 py-3 font-medium '+(['image','images'].includes(column.key)?'text-center ':'')+(column.key==='actions'?'col-actions':'')}/>)}
    </tr></thead>
     <tbody>
    {rows.map(product=>
     <tr key={product.id} className="v2-library-row border-b border-[#ededf9] hover:bg-[#f8f9ff]">
      {productColumns.map(column=><React.Fragment key={column.key}>{renderCell(product,column.key)}</React.Fragment>)}
     </tr>)}
    </tbody>
   </DataTable>
   {!rows.length?<div className="px-4 py-16 text-center text-sm text-slate-500">没有匹配的产品，请调整或清空筛选条件。</div>:null}
  </div>
  {tipTarget&&<CatalogTableTip target={tipTarget} onDismiss={dismissTip}/>}
  <LibraryPagination label="产品分页" page={page} onPage={onPage} summary={<>共 {page.total} 条产品 · 每页 {page.limit} 条</>} disabled={updating} className="mt-auto border-t border-slate-200 px-3 py-2"/>
 </div>;
}
export function CatalogDeleteConfirmation({product,onCancel,onConfirm,busy=false,error='',impact,checking=false,checkFailed=false,onRecheck}:{
 product:CatalogProduct;onCancel():void;onConfirm():void;busy?:boolean;error?:string;impact?:CatalogDeletionImpact;
 checking?:boolean;checkFailed?:boolean;onRecheck?():void;
}){
 const canQueryDocuments=useContext(V2DocumentLookupContext);
 const orderBlocked=impact?.orderBlocked===true,sampleCount=impact?.sampleCount??0;
 const blocked=orderBlocked||sampleCount>0,canConfirm=!blocked&&!checking&&!checkFailed;
 const cancel=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDialogElement>(null),latest=useRef({busy,onCancel});
 latest.current={busy,onCancel};
 useEffect(()=>{
  const before=document.activeElement instanceof HTMLElement?document.activeElement:null;
  dialog.current?.showModal();cancel.current?.focus();
  const keydown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();if(!latest.current.busy)latest.current.onCancel();}
   if(event.key==='Tab'){
    const buttons=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]')??[]);
    if(!buttons.length){event.preventDefault();dialog.current?.focus();}
    else if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons.at(-1)?.focus();}
    else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){event.preventDefault();buttons[0]?.focus();}
   }
  };
  document.addEventListener('keydown',keydown);
  return ()=>{document.removeEventListener('keydown',keydown);dialog.current?.close();before?.focus();};
 },[]);
 useEffect(()=>{if(busy)dialog.current?.focus();else cancel.current?.focus();},[busy]);
 return <dialog ref={dialog} tabIndex={-1} data-v2-delete-dialog role="alertdialog" aria-modal="true" aria-label={blocked?'产品删除限制':'确认删除产品'}
  onCancel={event=>{event.preventDefault();if(!busy)onCancel();}}
  className="fixed inset-0 m-auto w-[calc(100%-24px)] max-w-md rounded-xl bg-white p-5 text-[#191b24] shadow-2xl">
   <h2 className="mb-3 text-lg font-semibold">{blocked?'产品无法删除':'确认删除产品？'}</h2>
   <p className="break-words text-sm">货号：<strong>{product.productNo}</strong></p>
   {canConfirm&&<p className="my-3 text-xs text-slate-600">删除仅移除该产品及图片关联，不影响花型、面料或共享图片。</p>}
   {checking&&<p role="status" className="mt-3 text-sm text-slate-700">正在核对删除限制…</p>}
   {checkFailed&&<p role="alert" className="mt-3 text-sm text-rose-700">删除限制读取失败。 <button type="button" className="underline" onClick={onRecheck}>重试</button></p>}
   {error&&<p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
   {orderBlocked&&<>
    <p className="mt-3 text-sm text-slate-700">该产品仍被已保存单据引用。</p>
    {canQueryDocuments?<a href={v2Route('documents',{productId:product.id,refNo:product.productNo})}
     target="_blank" rel="noopener" className="mt-3 inline-block text-sm text-[#0053da] underline">查看关联单据</a>:
     <p className="mt-3 text-sm text-slate-700">请联系管理员核对关联单据。</p>}
   </>}
   {sampleCount>0&&<div className="mt-3 space-y-2 text-sm text-slate-700">
    <p>该产品仍在 {sampleCount} 张选样单中。请先从关联选样中移除该产品。</p>
    {impact?.sessions.length?<ul className="max-h-48 list-disc space-y-1 overflow-auto pl-5">
     {impact.sessions.map(session=><li key={session.id}><a href={v2Route('samples',{sessionId:session.id})} target="_blank" rel="noopener"
      className="inline-flex break-words text-[#0053da] underline max-md:min-h-11 max-md:items-center">{session.customerReference}（选样 {session.id}）</a></li>)}
    </ul>:null}
    {sampleCount>(impact?.sessions.length??0)&&<p>请联系有权限的同事处理其余关联选样。</p>}
   </div>}
   <div className="mt-5 flex justify-end gap-2">
    {blocked&&<button type="button" className="rounded border border-slate-300 px-4 py-2 text-sm max-md:min-h-11" onClick={onRecheck}>重新核对</button>}
    <button ref={cancel} type="button" disabled={busy} onClick={onCancel} className="rounded border border-slate-300 px-4 py-2 text-sm max-md:min-h-11"><ActionIcon name="close"/>{blocked?'关闭':'取消'}</button>
    {canConfirm&&<button type="button" disabled={busy} onClick={onConfirm} className="rounded bg-rose-700 px-4 py-2 text-sm text-white"><ActionIcon name="delete"/>{busy?'正在删除…':'确认删除'}</button>}
   </div>
 </dialog>;
}
export interface ProductCatalogV2Props{
 apiFetch:typeof fetch;canManage?:boolean;allowExport?:boolean;initialView?:'list'|'grid';onViewChange?(view:'list'|'grid'):void;
 resolveImages?:CatalogImageResolver;
 onCreate?():void;
 onEdit?(product:CatalogProduct):void;
 onDeleteRequest?(product:CatalogProduct):Promise<void>|void;
 onShare?(product:CatalogProduct):void;
 onTryOn?(product:CatalogProduct):void;
}
/** P4 isolated component: deliberately not mounted over legacy ProductLibrary. */
export function ProductCatalogV2({apiFetch,canManage=false,allowExport=true,initialView='grid',onViewChange,onCreate,onEdit,onDeleteRequest,onShare,onTryOn,resolveImages}:ProductCatalogV2Props){
 const imageResolver=useCallback<CatalogImageResolver>((ids,variant,signal,options)=>resolveImages?resolveImages(ids,variant,signal,options):resolveImageUrls(apiFetch,ids,variant,signal,options),[apiFetch,resolveImages]);
 const [linkedPreview]=useState(()=>typeof window!=='undefined'&&readV2Route(window.location.hash).params.get('preview')==='1');
 const [referenceNo]=useState(()=>typeof window==='undefined'?'':readV2Route(window.location.hash).params.get('refNo')?.slice(0,160)??'');
 const [filters,setFilters]=useState<CatalogFilters>(()=>{
  const route=readV2Route(typeof window==='undefined'?'':window.location.hash),q=route.params;
  if(route.view!=='products')return {...emptyCatalogFilters,sort:defaultPatternNumberSort};
  const offset=Number(q.get('offset')??0),limit=Number(q.get('limit')??50);
   const association=q.get('cardAssociation');
   const sort=q.get('sort');
   const id=q.get('productId')??'';
   const productId=/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n?id:undefined;
   return {...emptyCatalogFilters,productId,sort:sort==='default'?undefined:sort==='numberAsc'?'numberAsc':defaultPatternNumberSort,productNo:q.get('productNo')??'',fabricName:q.get('fabricName')??'',cardAssociation:association==='linked'||association==='unlinked'?association:'all',status:q.get('status')==='all'?'all':'active',offset:Number.isSafeInteger(offset)&&offset>=0?offset:0,limit:Number.isInteger(limit)&&limit>0&&limit<=100?limit:50};
 });
 useEffect(()=>{if(typeof window!=='undefined'&&readV2Route(window.location.hash).view==='products'){
  const query=buildCatalogUrl('/api/v2/products',filters).split('?')[1];
  window.history.replaceState(window.history.state,'',v2Route('products',{...Object.fromEntries(new URLSearchParams(query)),sort:filters.sort??'default',refNo:filters.productId?referenceNo:'',preview:filters.productId&&linkedPreview?'1':''}));
 }},[filters,referenceNo,linkedPreview]);
 const loadGridPage=useCallback((offset:number,signal:AbortSignal)=>fetchCatalogPage(apiFetch,{...filters,offset},signal),[apiFetch,filters]);
 const [page,setPage]=useState<CatalogPage|null>(null),[busy,setBusy]=useState(false);
 const [gridTotal,setGridTotal]=useState<number>();
 useEffect(()=>setGridTotal(undefined),[filters]);
 const desktop=useDesktopControls();
 const [view,setView]=useState<'list'|'grid'>(linkedPreview&&filters.productId?'grid':initialView);
 const [openProductId,setOpenProductId]=useState(linkedPreview?filters.productId:undefined);
 const [failure,setFailure]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(typeof window==='undefined'||view!=='list')return;
  const reload=()=>setRetry(n=>n+1);
  window.addEventListener('focus',reload);
  return()=>window.removeEventListener('focus',reload);
 },[view]);
 const [thumbnailUrls,setThumbnailUrls]=useState<Map<string,string>>(new Map());
 const [originalPreview,setOriginalPreview]=useState<{item:CatalogProduct;thumbnail?:string}|null>(null);
 const [productImagesItem,setProductImagesItem]=useState<CatalogProduct|null>(null);
 const [viewerError,setViewerError]=useState('');
 const closeOriginal=useCallback(()=>setOriginalPreview(null),[]);
 const openOriginal=useCallback((item:CatalogProduct,thumbnail?:string)=>{
  setOpenProductId(undefined);
  setOriginalPreview({item,thumbnail});
 },[]);
 const [viewerImages,setViewerImages]=useState<{fabricDisplay:string[];detail:string[];aiEffect:string[]}|null>(null);
 const [remark,setRemark]=useState<CatalogProduct|null>(null);
  const [viewingCard,setViewingCard]=useState<CatalogProduct|null>(null);
 const [pendingDelete,setPendingDelete]=useState<CatalogProduct|null>(null);
 const [tryOn,setTryOn]=useState<CatalogProduct|null>(null);
 const [deleteBusy,setDeleteBusy]=useState(false),[deleteError,setDeleteError]=useState('');
 const [impact,setImpact]=useState<CatalogDeletionImpact>();
 const [checkFailed,setCheckFailed]=useState(false),[checkRevision,setCheckRevision]=useState(0);
 const recheck=()=>{setImpact(undefined);setCheckFailed(false);setCheckRevision(n=>n+1);};
 useEffect(()=>{
  if(!pendingDelete)return;
  const controller=new AbortController();
  fetchCatalogDeletionImpact(apiFetch,pendingDelete.id,controller.signal).then(value=>{
   if(!controller.signal.aborted)setImpact(value);
  }).catch(()=>{if(!controller.signal.aborted)setCheckFailed(true);});
  return ()=>controller.abort();
 },[apiFetch,pendingDelete,checkRevision]);
 const deleting=useRef(false);useV2LeaveProtection(false,deleteBusy);
 const confirmDelete=async()=>{
  if(!pendingDelete||!onDeleteRequest||!impact||impact.orderBlocked||impact.sampleCount>0||deleting.current)return;
  deleting.current=true;setDeleteBusy(true);setDeleteError('');
  try{await onDeleteRequest(pendingDelete);setPendingDelete(null);setOriginalPreview(null);setRetry(n=>n+1);}
  catch(e){
   setDeleteError(e instanceof Error?e.message:'产品删除失败，请重试');
   if(e instanceof Error&&'status' in e&&e.status===409){recheck();setRetry(n=>n+1);}
  }
  finally{deleting.current=false;setDeleteBusy(false);}
 };
 const listGuard=useRef(createLatestRequestGuard());
 const viewerGuard=useRef(createLatestRequestGuard());
 const closeViewer=useCallback(()=>{viewerGuard.current.cancel();setProductImagesItem(null);setViewerImages(null);setViewerError('');},[]);
 const dispatch=(action:Parameters<typeof reduceCatalogFilters>[1])=>setFilters(f=>action.type==='reset'
  ?{...reduceCatalogFilters(f,action),sort:defaultPatternNumberSort}:reduceCatalogFilters(f,action));
 useEffect(()=>{
  if(view!=='list')return;
  const controller=new AbortController(),ticket=listGuard.current.next();
  setBusy(true);setFailure('');
  // Compact debounce applies to both text inputs; non-text filters use the same latest-only protection.
  const delay=filters.productNo||filters.fabricName?220:0;
  const timer=setTimeout(async()=>{
   try{
    const result=await fetchCatalogPage(apiFetch,filters,controller.signal);
    if(controller.signal.aborted||!listGuard.current.isCurrent(ticket))return;
    setPage(result);setThumbnailUrls(new Map());setBusy(false);
    const ids=result.items.map(x=>x.patternImageAssetId).filter((x):x is string=>Boolean(x));
    if(ids.length){
     try{
      const urls=await imageResolver(ids,'thumbnail',controller.signal,{onCached:cached=>{
       if(!controller.signal.aborted&&listGuard.current.isCurrent(ticket))setThumbnailUrls(cached);
      }});
      if(!controller.signal.aborted&&listGuard.current.isCurrent(ticket))setThumbnailUrls(urls);
     }catch{/* An inaccessible asset must be a non-clickable placeholder, not a fake image. */}
    }
   }catch{
    if(!controller.signal.aborted&&listGuard.current.isCurrent(ticket)){setFailure('产品加载失败，请重试。');setBusy(false);}
   }
  },delay);
  return ()=>{clearTimeout(timer);controller.abort();listGuard.current.cancel();};
 },[view,filters,retry,apiFetch,imageResolver]);
 useEffect(()=>{
  if(!productImagesItem)return;
  const controller=new AbortController(),ticket=viewerGuard.current.next();
  setViewerError('');setViewerImages(null);
  void getCatalogProductImages(apiFetch,productImagesItem.id,controller.signal).then(detail=>{
   if(!controller.signal.aborted&&viewerGuard.current.isCurrent(ticket))setViewerImages(detail.images);
  }).catch(()=>{
   if(!controller.signal.aborted&&viewerGuard.current.isCurrent(ticket))
    setViewerError('图片加载失败，请关闭后重试。');
  });
  return ()=>{controller.abort();viewerGuard.current.cancel();};
 },[productImagesItem,apiFetch]);
 const beginDelete=onDeleteRequest?((item:CatalogProduct)=>{
  setDeleteError('');setImpact(undefined);setCheckFailed(false);setPendingDelete(item);
 }):undefined;
 const viewTryOn=onTryOn??setTryOn;
 const activeProduct=originalPreview?.item;
 const total=view==='grid'?gridTotal:busy||failure?undefined:page?.total;
 return <section className="prd-library v2-catalog flex min-h-[520px] flex-col gap-3 bg-[#faf8ff] p-3 text-[#191b24] sm:p-5" aria-label="V2 产品库">
  <div className="v2-catalog-toolbar">
   <h1 className="text-xl font-semibold tracking-tight">产品库 {total!==undefined&&<small>{total} 款</small>}</h1>
   <div className="v2-catalog-actions">
   {allowExport?<CatalogExportButton apiFetch={apiFetch} listUrl={buildCatalogUrl("/api/v2/products",filters)} filename="产品资料.xlsx"/>:null}
   {canManage&&onCreate?<Button type="button" onClick={onCreate}>
    <Plus size={16}/>新增产品</Button>:null}
   </div>
  </div>
  {filters.productId&&<p className="text-sm text-slate-600">正在查看关联产品{referenceNo?' '+referenceNo:''}</p>}
  <FilterBar role="search" aria-label="产品筛选" className="v2-catalog-filters v2-library-filters sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-[#c3c6d7] bg-white p-2.5 text-xs">
   <div className="flex min-w-0 gap-2 max-sm:w-full">
    <label className="relative min-w-0 max-sm:flex-1"><span className="sr-only">货号</span>
    <Search className="absolute left-2 top-2 text-[#737686]" size={14}/>
    <SearchInput embedded searchType="text" aria-label="货号" value={filters.productNo} onChange={text=>dispatch({type:'productNo',value:text})}
     placeholder="请输入货号" className="h-8 w-36 rounded-lg border border-[#c3c6d7] pl-7 pr-2 outline-[#346ef6] max-sm:!w-full" /></label>
    <label className="min-w-0 max-sm:flex-1"><span className="sr-only">品名</span>
    <SearchInput embedded searchType="text" aria-label="品名" value={filters.fabricName} onChange={text=>dispatch({type:'fabricName',value:text})}
     placeholder="请输入品名" className="h-8 w-36 rounded-lg border border-[#c3c6d7] px-2 outline-[#346ef6] max-sm:!w-full" /></label>
   </div>
   <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
    <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
     <select aria-label="色卡关联" value={filters.cardAssociation??'all'} onChange={e=>dispatch({type:'cardAssociation',value:e.target.value as 'all'|'linked'|'unlinked'})} className="h-8 rounded-lg border border-[#c3c6d7] bg-white px-2">
      <option value="all">关联色卡 · 全部</option><option value="linked">已关联色卡</option><option value="unlinked">未关联色卡</option>
     </select>
    </label>
    <Button variant="quiet" type="button" onClick={()=>dispatch({type:'reset'})} aria-label="清空筛选" className="max-md:min-h-11 max-sm:min-w-11 max-sm:justify-center">
     <RotateCcw size={15} aria-hidden="true"/><span className="max-sm:sr-only">清空筛选</span></Button>
   </div>
   <div className="ml-auto flex items-center gap-3">
    <label className="inline-flex items-center gap-1">
     <span className="sr-only">货号排序</span>
     <select aria-label="货号排序" value={filters.sort??''} onChange={event=>dispatch({type:'sort',value:(event.target.value||undefined) as CatalogFilters['sort']})}
      className="h-8 rounded-lg border border-[#c3c6d7] bg-white px-2">
      <option value="">原顺序</option><option value="numberAsc">花型号升序</option><option value="numberDesc">花型号降序</option>
     </select>
    </label>
    {desktop?<SegmentedControl<'grid'|'list'> label="产品库视图" value={view} items={viewModeItems()}
     onChange={next=>{setView(next);onViewChange?.(next);}}/>:
    <div className="pattern-view-switch max-sm:ml-auto" role="group" aria-label="产品库视图">
     <button type="button" aria-pressed={view==='list'} onClick={()=>{setView('list');onViewChange?.('list');}}><List size={16} aria-hidden="true"/>列表</button>
     <button type="button" aria-pressed={view==='grid'} onClick={()=>{setView('grid');onViewChange?.('grid');}}><Grid2X2 size={16} aria-hidden="true"/>看图</button>
    </div>}
   </div>
  </FilterBar>

  {view==='grid'?<ProductCatalogGrid key={JSON.stringify([filters,retry])}
   loadPage={loadGridPage} onTotal={setGridTotal} batchSize={filters.limit} searchDelay={filters.productNo||filters.fabricName?220:0}
   imageResolver={imageResolver} onPreview={openOriginal} openProductId={openProductId} paused={!!activeProduct}/>:<>
   {busy&&<div className="v2-catalog-status" role="status">{page?'正在更新产品…':'正在查找产品…'}</div>}
   {failure?<div role="alert" className="rounded-lg border border-rose-200 bg-white p-4 text-sm text-rose-700">
   {failure}<button type="button" onClick={()=>setRetry(n=>n+1)} className="ml-3 underline"><ActionIcon name="refresh"/>重试</button></div>:null}
   <div className="v2-catalog-viewport" aria-busy={busy} data-updating={busy}>
   {page?<CatalogV2Table numberSort={filters.sort} onNumberSort={value=>dispatch({type:'sort',value})} updating={busy||Boolean(failure)} page={page} patternUrls={thumbnailUrls}
   onPatternPreview={item=>openOriginal(item,item.patternImageAssetId?thumbnailUrls.get(item.patternImageAssetId):undefined)}
   onProductImages={setProductImagesItem}
   onPage={offset=>dispatch({type:'page',offset})} onRemark={setRemark}
     onCard={item=>setViewingCard(item)}
    canManage={canManage} onShare={onShare} onTryOn={viewTryOn} onEdit={onEdit} onDeleteRequest={beginDelete}/>:<div className="v2-catalog-skeleton" aria-hidden="true"/>}
   </div>
  </>}
  {activeProduct&&<ProductPatternDialog key={activeProduct.id} item={activeProduct} thumbnail={originalPreview?.thumbnail}
   resolveImages={imageResolver} onClose={closeOriginal}
   details={activeProduct.sampleCard&&<>
    <dt className="text-slate-500">色卡编号</dt>
    <dd><button type="button" className="text-left text-blue-800 underline" onClick={()=>setViewingCard(activeProduct)}>
     {activeProduct.sampleCard.cardNo}</button>{activeProduct.sampleCard.needsReprint&&<span className="block text-xs text-amber-700">需重新打印</span>}</dd>
   </>}
   actions={<>
    <button type="button" className="v2-business-button v2-business-touch" onClick={()=>setProductImagesItem(activeProduct)}>查看产品图</button>
    {canManage&&onEdit&&<button type="button" className="v2-business-button v2-business-touch" onClick={()=>{closeOriginal();onEdit(activeProduct);}}>编辑</button>}
    {canManage&&<>
      <button type="button" className="v2-business-button v2-business-touch" onClick={()=>viewTryOn(activeProduct)}>换装</button>
      {beginDelete&&<button type="button" className="v2-business-button v2-business-touch prd-danger"
       onClick={()=>beginDelete(activeProduct)}>{activeProduct.hasOrderReference?'查看删除限制':'删除产品'}</button>}
    </>}
   </>}/> }
  {tryOn&&<ProductTryOnDialog product={tryOn} apiFetch={apiFetch} onClose={()=>setTryOn(null)} onSaved={()=>{if(view==='list')setRetry(n=>n+1);}}/>}
  {pendingDelete&&onDeleteRequest?<CatalogDeleteConfirmation product={pendingDelete}
    busy={deleteBusy} error={deleteError} impact={impact} checking={!impact&&!checkFailed} checkFailed={checkFailed} onRecheck={()=>{setDeleteError('');recheck();}} onCancel={()=>{if(!deleting.current)setPendingDelete(null);}}
    onConfirm={()=>void confirmDelete()}/>:null}
  {remark?<PatternPreviewDialog title={'产品备注 · '+remark.productNo} onClose={()=>setRemark(null)}>
   <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{remark.remark}</p>
  </PatternPreviewDialog>:null}
  {viewingCard?.sampleCard&&<SampleCardPatternsDialog card={{id:viewingCard.sampleCard.id,cardNo:viewingCard.sampleCard.cardNo,masterId:viewingCard.masterId,fabricId:viewingCard.fabricId}} apiFetch={apiFetch} onClose={()=>setViewingCard(null)}/>}
  {productImagesItem&&<PatternPreviewDialog title={'产品图片 · '+productImagesItem.productNo} onClose={closeViewer}>
   {viewerError?<p role="alert" className="text-sm text-rose-700">{viewerError}</p>:
    viewerImages?<ProductImageTabs key={productImagesItem.id} images={viewerImages} resolveImages={imageResolver}/>:
     <p className="text-center text-slate-500">正在加载图片资料…</p>}
  </PatternPreviewDialog>}
 </section>;
}
export default ProductCatalogV2;
