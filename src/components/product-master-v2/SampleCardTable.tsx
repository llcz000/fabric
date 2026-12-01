import {SamplePatternThumbnail} from './SamplePatternThumbnail';
import { ActionIcon } from './ActionIcon';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { sampleCardGallerySlots, type SampleCard, type SampleCardPage } from './sampleCardModel';
import {SampleCardQr,type SampleCardQrRenderer} from './SampleCardQr';
import {buildColumnVisibility,readColumnVisibility,toggleColumnVisibility,
 visibleColumns,writeColumnVisibility,type LibraryColumn} from './libraryTableChromeModel';
import {ColumnSettingsMenu,SortableHeader} from './LibraryTableChrome';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {LibraryPagination} from './LibraryPagination';
import {CardFeaturedField,CardThemeField,type CardExhibitionChange,type ExhibitionEditor} from './CardExhibitionControls';
import type {ExhibitionTheme} from './MiniappExhibition';
import {ProductPatternDialog,ProductPatternTile,type ProductPatternInfo} from './ProductPatternPreview';
import type {CatalogImageResolver} from './ProductImageTabs';
import './cardExhibitionLayout.css';

/** 编号由服务端全库排序后分页；保留操作者的列显示偏好。 */
const cardColumns:LibraryColumn<SampleCard>[]=[
 {key:'cardNo',label:'色卡编号',sortable:true},
 {key:'colorways',label:'花型配色',locked:true},
 {key:'description',label:'品名'},
 {key:'composition',label:'成分'},
 {key:'weight',label:'克重'},
 {key:'width',label:'门幅'},
 {key:'actions',label:'操作',locked:true},
];
const CARD_COLUMN_KEY='fabric.v2.library.columns.sampleCard';
const exhibitionColumns:LibraryColumn<SampleCard>[]=[
 {key:'exhibitionTheme',label:'展出主题'},{key:'exhibitionFeatured',label:'首页精选'},
];
const cardColumnWidths:Record<string,string|undefined>={
 cardNo:'160px',colorways:'360px',description:'166px',composition:undefined,weight:'100px',width:'96px',actions:'160px'
};
const exhibitionWidths:Record<string,string|undefined>={...cardColumnWidths,
 cardNo:'132px',colorways:'280px',description:'124px',composition:'106px',weight:'82px',width:'80px',actions:'140px',exhibitionTheme:'148px',exhibitionFeatured:'126px'};

function CardQrZoom({card,QrRenderer,onClose}:{card:SampleCard;QrRenderer:SampleCardQrRenderer;onClose():void}){
 const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const before=document.activeElement,dialog=ref.current;dialog?.showModal();return()=>{dialog?.close();if(before instanceof HTMLElement&&before.isConnected)before.focus();};},[]);
  return <dialog ref={ref} aria-label={'色卡二维码 '+card.cardNo} onCancel={event=>{event.preventDefault();onClose();}} className="m-auto max-w-[94vw] rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/30"><header className="mb-3 flex items-center justify-between gap-4"><h3 className="font-semibold">{card.cardNo}</h3><DialogDismissButton onClick={onClose} label="关闭二维码"/></header><div className="mx-auto w-[min(76vw,420px)] [&>svg]:h-auto [&>svg]:w-full"><QrRenderer payload={card.scanUrl??card.qrPayload} size={420}/></div><p className="mt-3 text-center text-xs text-slate-500">扫码查看花型或加入选样</p></dialog>;
}

export function SampleCardTable({page,selectedIds,onToggle,onPageAll,onPage,onConfirmReprinted,onRetire,onShare,thumbnailUrls=new Map(),thumbnailsPending=false,thumbnailsFailed=false,onRetryImages,QrRenderer=SampleCardQr,busy=false,sort='newest',onSort,exhibition,view='list',featuredOnly=false,selecting=false,resolveOriginal,galleryEnd,galleryLoading=false,galleryFailed=false}:{
 page:SampleCardPage;selectedIds:readonly string[];onToggle(id:string,selected:boolean):void;
 onPageAll(selected:boolean):void;onPage(offset:number):void;
 onConfirmReprinted?(card:SampleCard):void;onRetire?(card:SampleCard):void;onViewPatterns?(card:SampleCard):void;
 onShare?(card:SampleCard):void;
 thumbnailUrls?:Map<string,string>;thumbnailsPending?:boolean;thumbnailsFailed?:boolean;onRetryImages?():void;
 QrRenderer?:SampleCardQrRenderer;busy?:boolean;sort?:'newest'|'numberAsc'|'numberDesc';onSort?():void;
 view?:'list'|'grid';featuredOnly?:boolean;selecting?:boolean;resolveOriginal?:CatalogImageResolver;
 galleryEnd?:React.ReactNode;galleryLoading?:boolean;galleryFailed?:boolean;
 exhibition?:{themes:ExhibitionTheme[];ready:boolean;onSave(card:SampleCard,change:CardExhibitionChange):void;onOpen(editor:ExhibitionEditor):void};
}){
 const [qrCard,setQrCard]=useState<SampleCard|null>(null);
 const [pattern,setPattern]=useState<{item:ProductPatternInfo;card:SampleCard;thumbnail?:string}|null>(null);
 const closePattern=useCallback(()=>setPattern(null),[]);
 const [visibility,setVisibility]=useState(()=>readColumnVisibility([...cardColumns,...exhibitionColumns],CARD_COLUMN_KEY));
 const columns=exhibition?[...cardColumns.slice(0,3),...exhibitionColumns,...cardColumns.slice(3)]:cardColumns;
 const widths=exhibition?exhibitionWidths:cardColumnWidths;
 const shown=visibleColumns(columns,visibility);
 const rows=page.items;
 const toggleVisibility=(key:string)=>setVisibility(current=>{
  const next=toggleColumnVisibility(columns,current,key);
  writeColumnVisibility(CARD_COLUMN_KEY,next);
  return next;
 });
 const resetVisibility=()=>{
  const next=buildColumnVisibility(columns);
  writeColumnVisibility(CARD_COLUMN_KEY,next);
  setVisibility(next);
 };
 const reprint=(c:SampleCard)=>c.needsReprint&&<div className="card-reprint">
  <span>需重新打印</span>
  {onConfirmReprinted&&<button type="button" disabled={busy} className="card-text-action"
   aria-label={'标记已重新打印 '+c.cardNo} onClick={()=>onConfirmReprinted(c)}><ActionIcon name="check"/>标记已重新打印</button>}
 </div>;
 const thumbnail=(c:SampleCard,color?:NonNullable<SampleCard['colorways']>[number])=><SamplePatternThumbnail label={color?c.masterNo+'-'+color.colorwayNo:c.cardNo}
  assetId={color?.patternImageAssetId} url={color?.patternImageAssetId?thumbnailUrls.get(color.patternImageAssetId):undefined} pending={thumbnailsPending} failed={thumbnailsFailed}/>;
 const colors=(c:SampleCard)=><>
  <div className="v2-sample-colorways" aria-label={'色卡配色 '+c.cardNo}>
   {c.colorways?.map(color=><figure key={color.productId} className="v2-sample-tile">
    {thumbnail(c,color)}<figcaption>{c.masterNo+'-'+color.colorwayNo}</figcaption>
    {exhibition&&c.exhibition?.featured&&c.exhibition.themeActive&&color.productId===c.exhibition.coverProductId&&
     <button type="button" disabled={busy} className="card-cover-mark"
      aria-label={'更换首页封面 '+c.cardNo} onClick={()=>exhibition.onOpen({kind:'cover',card:c})}>首页封面</button>}
   </figure>)}
  </div>
  {!c.colorways?.length&&<span className="card-text-muted">暂无关联配色</span>}
 </>;
 const themeField=(c:SampleCard)=><>
    {exhibition&&c.exhibition&&<CardThemeField card={c} themes={exhibition.themes} disabled={busy||!exhibition.ready||!c.isActive}
     onChange={themeId=>exhibition.onSave(c,{themeId})}/>}
 </>;
 const featuredField=(c:SampleCard)=><>
    {exhibition&&c.exhibition&&<CardFeaturedField card={c} disabled={busy||!exhibition.ready||!c.isActive}
     onToggle={featured=>{if(featured&&!c.exhibition?.themeActive)exhibition.onOpen({card:c,kind:'theme'});
      else exhibition.onSave(c,{featured});}} onCover={()=>exhibition.onOpen({card:c,kind:'cover'})}/>}
 </>;
 const actions=(c:SampleCard)=><div className="card-entry-actions" aria-label={'色卡操作 '+c.cardNo}>
    <button type="button" aria-label={'放大色卡二维码 '+c.cardNo} onClick={()=>setQrCard(c)} className="v2-icon-button" title="查看二维码"><ActionIcon name="qr"/></button>
    {onShare&&<button type="button" disabled={busy||!c.isActive} className="v2-icon-button" title="分享花型产品" aria-label={'分享花型产品 '+c.cardNo} onClick={()=>onShare(c)}><ActionIcon name="share"/></button>}
    {onRetire&&<button type="button" disabled={busy} className="v2-icon-button v2-icon-danger" title="删除色卡" aria-label={'删除色卡 '+c.cardNo} onClick={()=>onRetire(c)}><ActionIcon name="delete"/></button>}
 </div>;
 const selection=(c:SampleCard)=><input type="checkbox" aria-label={'选择色卡 '+c.cardNo} checked={selectedIds.includes(c.id)}
  disabled={busy} onChange={event=>onToggle(c.id,event.target.checked)}/>;
 const renderCell=(c:SampleCard,key:string)=>{
  switch(key){
   case 'cardNo':return <td data-card-field="cardNo" className="px-3 py-3"><div className="card-table-code">{c.cardNo}</div>{reprint(c)}</td>;
   case 'colorways':return <td data-card-field="colorways" className="px-3 py-3">{colors(c)}</td>;
   case 'exhibitionTheme':return <td data-card-field="exhibitionTheme" className="px-3 py-3"><span className="card-mobile-label">展出主题</span>{themeField(c)}</td>;
   case 'exhibitionFeatured':return <td data-card-field="exhibitionFeatured" className="px-3 py-3"><span className="card-mobile-label">首页精选</span>{featuredField(c)}</td>;
   case 'description':return <td data-card-field="description" className="max-w-[166px] truncate px-3 py-3" title={c.description}>{c.description}</td>;
   case 'composition':return <td data-card-field="composition" className="break-words px-3 py-3">{c.composition||'—'}</td>;
   case 'weight':return <td data-card-field="weight" className="whitespace-nowrap px-3 py-3">{c.weightValue===null?'—':c.weightValue+' '+c.weightUnit}</td>;
   case 'width':return <td data-card-field="width" className="whitespace-nowrap px-3 py-3">{c.widthValue===null?'—':c.widthValue+' cm'}</td>;
   case 'actions':return <td data-card-field="actions" className="col-actions whitespace-nowrap px-3 py-3">{actions(c)}</td>;
   default:return null;
  }
 };
 const all=rows.length>0&&rows.every(c=>selectedIds.includes(c.id));
 const pageSelection=<input type="checkbox" aria-label={view==='grid'?'选择已加载色卡':'选择本页色卡'} checked={all} disabled={busy||!rows.length} onChange={event=>onPageAll(event.target.checked)}/>;
 const hasPages=view==='list'&&page.total>page.limit;
 const summary=<span className="card-page-summary">共 {page.total} 张色卡
  {view==='grid'&&selecting&&rows.length>0&&<label>{pageSelection}全选已加载</label>}</span>;
 return <section className={'card-library-results v2-card-data '+(exhibition?'v2-card-exhibition':'')} data-selecting={selecting||undefined}>
  {pattern&&resolveOriginal&&<ProductPatternDialog key={pattern.item.productNo} item={pattern.item} thumbnail={pattern.thumbnail}
    resolveImages={resolveOriginal} onClose={closePattern}
    details={<><dt className="text-slate-500">色卡编号</dt><dd>{pattern.card.cardNo}</dd></>}
    actions={<>
     <button type="button" className="v2-business-button v2-business-touch" onClick={()=>setQrCard(pattern.card)}>二维码</button>
     {onShare&&pattern.card.isActive&&<button type="button" disabled={busy} className="v2-business-button v2-business-touch"
      onClick={()=>onShare(pattern.card)}>分享色卡</button>}
    </>}/>}
  {qrCard&&<CardQrZoom card={qrCard} QrRenderer={QrRenderer} onClose={()=>setQrCard(null)}/>}
  {view==='list'&&<div className="v2-library-toolbar card-column-toolbar">
   <ColumnSettingsMenu columns={columns} visibility={visibility}
    onToggle={toggleVisibility} onReset={resetVisibility}/>
  </div>}
  {hasPages?<LibraryPagination label="色卡列表顶部分页" page={page} onPage={onPage} summary={summary} disabled={busy} className="card-results-summary"/>:
   <div className="card-results-summary">{summary}</div>}
  {thumbnailsFailed&&onRetryImages&&<button type="button" className="card-text-action m-3" onClick={onRetryImages}>重试缩略图</button>}
  {view==='list'?<div className="overflow-x-auto" role="region" aria-label="色卡列表，可横向滚动" tabIndex={0}>
   <table className={'v2-library-table w-full border-collapse text-left text-xs '+(exhibition?'min-w-[1260px]':'min-w-[1160px]')}>
    <colgroup>
     {selecting&&<col style={{width:'44px'}}/>}
     {shown.map(column=><col key={column.key} style={widths[column.key]?{width:widths[column.key]}:undefined}/>)}
    </colgroup>
    <thead className="card-table-heading"><tr>
     {selecting&&<th className="w-10 px-3 py-2.5">{pageSelection}</th>}
     {shown.map(column=><SortableHeader key={column.key} column={{...column,sortable:column.key==='cardNo'&&Boolean(onSort)}} sort={sort==='newest'?null:{key:'cardNo',direction:sort==='numberAsc'?'asc':'desc'}} onSort={()=>onSort?.()} className={'px-3 py-2.5 font-semibold '+(column.key==='actions'?'col-actions whitespace-nowrap':'')}/>)}
    </tr></thead>
    <tbody>{rows.map(c=><tr key={c.id} data-qr-payload={c.qrPayload} className="v2-library-row card-table-row">
     {selecting&&<td data-card-field="selection" className="px-3 py-3">{selection(c)}</td>}
     {shown.map(column=><React.Fragment key={column.key}>{renderCell(c,column.key)}</React.Fragment>)}
    </tr>)}</tbody>
   </table>
  </div>:<ul className="pattern-image-grid card-gallery-grid" aria-label="色卡平铺">
   {rows.flatMap(card=>sampleCardGallerySlots(card,featuredOnly).map((color,index)=>{
    const productNo=color?card.masterNo+'-'+color.colorwayNo+'-'+card.fabricNo:card.cardNo;
    const assetId=color?.patternImageAssetId??null;
    const selected=selecting&&selectedIds.includes(card.id);
    return <li key={card.id+':'+(color?.productId??'empty')} className="pattern-image-tile card-gallery-tile" data-selected={selected||undefined}>
     <ProductPatternTile productNo={productNo} assetId={assetId}
      thumbnail={assetId?(thumbnailUrls.get(assetId)??(thumbnailsPending?undefined:null)):null}
      placeholder={color?undefined:featuredOnly?'暂无可用精选配色':'暂无关联配色'}
      onOpen={image=>setPattern({card,thumbnail:image,item:{productNo,patternImageAssetId:assetId,fabricName:card.description,
       composition:card.composition,weightValue:card.weightValue,weightUnit:card.weightUnit,widthCm:card.widthValue}})}/>
     {selecting&&index===0&&<label className="card-gallery-selection">{selection(card)}</label>}
    </li>;
   }))}
  </ul>}
  {!rows.length&&!galleryLoading&&!galleryFailed&&<p className="card-library-empty">{busy?'加载中…':'没有匹配的色卡'}</p>}
  {galleryEnd}
  {hasPages&&<LibraryPagination label="色卡分页" page={page} onPage={onPage} summary={<>共 {page.total} 张色卡</>} disabled={busy} className="mt-auto border-t border-slate-200 px-3 py-2"/>}
 </section>;
}

