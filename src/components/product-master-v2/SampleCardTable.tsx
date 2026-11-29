import {SamplePatternThumbnail} from './SamplePatternThumbnail';
import { ActionIcon } from './ActionIcon';
import React, { useEffect, useRef, useState } from 'react';
import { type SampleCard, type SampleCardPage } from './sampleCardModel';
import {SampleCardQr,type SampleCardQrRenderer} from './SampleCardQr';
import {buildColumnVisibility,readColumnVisibility,toggleColumnVisibility,
 visibleColumns,writeColumnVisibility,type LibraryColumn} from './libraryTableChromeModel';
import {ColumnSettingsMenu,SortableHeader} from './LibraryTableChrome';
import {DialogDismissButton} from '../ui/DialogDismissButton';
import {LibraryPagination} from './LibraryPagination';
import {CardFeaturedField,CardThemeField,type CardExhibitionChange,type ExhibitionEditor} from './CardExhibitionControls';
import type {ExhibitionTheme} from './MiniappExhibition';

const border='rounded-lg border border-[#c3c6d7] bg-white';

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
  return <dialog ref={ref} aria-label={'色卡二维码 '+card.cardNo} onCancel={event=>{event.preventDefault();onClose();}} className="m-auto max-w-[94vw] rounded-xl border bg-white p-5 shadow-xl backdrop:bg-black/30"><header className="mb-3 flex items-center justify-between gap-4"><h3 className="font-semibold">{card.cardNo}</h3><DialogDismissButton onClick={onClose} label="关闭二维码"/></header><div className="mx-auto w-[min(76vw,420px)] [&>svg]:h-auto [&>svg]:w-full"><QrRenderer payload={card.scanUrl??card.qrPayload} size={420}/></div><p className="mt-3 text-center text-xs text-slate-500">扫码查看花型或加入选样</p></dialog>;
}

export function SampleCardTable({page,selectedIds,onToggle,onPageAll,onPage,onConfirmReprinted,onRetire,onShare,thumbnailUrls=new Map(),thumbnailsPending=false,thumbnailsFailed=false,onRetryImages,QrRenderer=SampleCardQr,busy=false,sort='newest',onSort,exhibition}:{
 page:SampleCardPage;selectedIds:readonly string[];onToggle(id:string,selected:boolean):void;
 onPageAll(selected:boolean):void;onPage(offset:number):void;
 onConfirmReprinted?(card:SampleCard):void;onRetire?(card:SampleCard):void;onViewPatterns?(card:SampleCard):void;
 onShare?(card:SampleCard):void;
 thumbnailUrls?:Map<string,string>;thumbnailsPending?:boolean;thumbnailsFailed?:boolean;onRetryImages?():void;
 QrRenderer?:SampleCardQrRenderer;busy?:boolean;sort?:'newest'|'numberAsc'|'numberDesc';onSort?():void;
 exhibition?:{themes:ExhibitionTheme[];ready:boolean;onSave(card:SampleCard,change:CardExhibitionChange):void;onOpen(editor:ExhibitionEditor):void};
}){
 const [qrCard,setQrCard]=useState<SampleCard|null>(null);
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
 const renderCell=(c:SampleCard,key:string)=>{
  switch(key){
   case 'cardNo':return <td data-card-field="cardNo" className="px-3 py-3"><div className="font-mono font-semibold text-[#0053da]">{c.cardNo}</div>
    {c.needsReprint===true?<span className="mt-1 inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800">需重新打印</span>:null}
    <div className="mt-2 flex flex-wrap items-center gap-2">
     {c.needsReprint===true&&onConfirmReprinted?<button type="button" disabled={busy} className="text-xs text-[#0053da] hover:underline disabled:opacity-50"
      aria-label={'标记已重新打印 '+c.cardNo} onClick={()=>onConfirmReprinted(c)}><ActionIcon name="check"/>标记已重新打印</button>:null}
    </div>
   </td>;
   case 'colorways':return <td data-card-field="colorways" className="px-3 py-3"><div className="v2-sample-colorways" aria-label={'色卡配色 '+c.cardNo}>{c.colorways?.map(color=>{const label=c.masterNo+'-'+color.colorwayNo;return <figure key={color.productId} className="v2-sample-tile"><SamplePatternThumbnail label={label} assetId={color.patternImageAssetId} url={color.patternImageAssetId?thumbnailUrls.get(color.patternImageAssetId):undefined} pending={thumbnailsPending} failed={thumbnailsFailed}/><figcaption>{label}</figcaption>
    {exhibition&&c.exhibition?.featured&&c.exhibition.themeActive&&color.productId===c.exhibition.coverProductId&&<button type="button"
     disabled={busy} className="mx-auto block rounded bg-blue-50 px-1.5 py-0.5 text-xs text-[#0053da] hover:bg-blue-100"
     aria-label={'更换首页封面 '+c.cardNo} onClick={()=>exhibition.onOpen({kind:'cover',card:c})}>首页封面</button>}
   </figure>;})}</div>{!c.colorways?.length&&<span className="text-xs text-slate-500">暂无关联配色</span>}{thumbnailsFailed&&onRetryImages&&<button type="button" className="mt-2 text-xs text-blue-700 underline" onClick={onRetryImages}>重试图片</button>}</td>;
   case 'exhibitionTheme':return <td data-card-field="exhibitionTheme" className="px-3 py-3">
    <span className="mb-1 block text-xs text-slate-600 min-[601px]:hidden">展出主题</span>
    {exhibition&&c.exhibition&&<CardThemeField card={c} themes={exhibition.themes} disabled={busy||!exhibition.ready||!c.isActive}
     onChange={themeId=>exhibition.onSave(c,{themeId})}/>}
   </td>;
   case 'exhibitionFeatured':return <td data-card-field="exhibitionFeatured" className="px-3 py-3">
    <span className="mb-1 block text-xs text-slate-600 min-[601px]:hidden">首页精选</span>
    {exhibition&&c.exhibition&&<CardFeaturedField card={c} disabled={busy||!exhibition.ready||!c.isActive}
     onToggle={featured=>{if(featured&&!c.exhibition?.themeActive)exhibition.onOpen({card:c,kind:'theme'});
      else exhibition.onSave(c,{featured});}} onCover={()=>exhibition.onOpen({card:c,kind:'cover'})}/>}
   </td>;
   case 'description':return <td data-card-field="description" className="max-w-[166px] truncate px-3 py-3" title={c.description}>{c.description}</td>;
   case 'composition':return <td data-card-field="composition" className="break-words px-3 py-3">{c.composition||'—'}</td>;
   case 'weight':return <td data-card-field="weight" className="whitespace-nowrap px-3 py-3">{c.weightValue===null?'—':c.weightValue+' '+c.weightUnit}</td>;
   case 'width':return <td data-card-field="width" className="whitespace-nowrap px-3 py-3">{c.widthValue===null?'—':c.widthValue+' cm'}</td>;
   case 'actions':return <td data-card-field="actions" className="col-actions whitespace-nowrap px-3 py-3">
    <div className="flex flex-nowrap items-center justify-end gap-2" style={{gap:8}} aria-label={'色卡操作 '+c.cardNo}>
    <button type="button" aria-label={'放大色卡二维码 '+c.cardNo} onClick={()=>setQrCard(c)} className="v2-icon-button" title="查看二维码"><ActionIcon name="qr"/></button>
    {onShare&&<button type="button" disabled={busy||!c.isActive} className="v2-icon-button" title="分享花型产品" aria-label={'分享花型产品 '+c.cardNo} onClick={()=>onShare(c)}><ActionIcon name="share"/></button>}
    {onRetire?<button type="button" disabled={busy} className="v2-icon-button v2-icon-danger" title="删除色卡"
     aria-label={'删除色卡 '+c.cardNo} onClick={()=>onRetire(c)}><ActionIcon name="delete"/></button>:null}
    </div>
   </td>;
   default:return null;
  }
 };
 const all=rows.length>0&&rows.every(c=>selectedIds.includes(c.id));
 return <section className={border+' v2-card-data overflow-hidden '+(exhibition?'v2-card-exhibition':'')}>
  {qrCard&&<CardQrZoom card={qrCard} QrRenderer={QrRenderer} onClose={()=>setQrCard(null)}/>}
  <div className="v2-library-toolbar" style={{justifyContent:'flex-end'}}>
   <ColumnSettingsMenu columns={columns} visibility={visibility}
    onToggle={toggleVisibility} onReset={resetVisibility}/>
  </div>
  <LibraryPagination label="色卡列表顶部分页" page={page} onPage={onPage} summary={<>共 {page.total} 张色卡</>} disabled={busy} className="border-b border-slate-200 px-3 py-2"/>
  <div className="overflow-x-auto" role="region" aria-label="色卡列表，可横向滚动" tabIndex={0}>
   <table className={'v2-library-table w-full border-collapse text-left text-xs '+(exhibition?'min-w-[1260px]':'min-w-[1160px]')}>
    <colgroup>
     <col style={{width:'44px'}}/>
     {shown.map(column=><col key={column.key} style={widths[column.key]?{width:widths[column.key]}:undefined}/>)}
    </colgroup>
    <thead className="border-b border-[#c3c6d7] bg-[#fbfcfd]"><tr>
     <th className="w-10 px-3 py-2.5"><input type="checkbox" aria-label="选择本页色卡" checked={all}
      disabled={busy||!rows.length} onChange={e=>onPageAll(e.target.checked)}/></th>
     {shown.map(column=><SortableHeader key={column.key} column={{...column,sortable:column.key==='cardNo'&&Boolean(onSort)}} sort={sort==='newest'?null:{key:'cardNo',direction:sort==='numberAsc'?'asc':'desc'}} onSort={()=>onSort?.()} className={'px-3 py-2.5 font-semibold '+(column.key==='actions'?'col-actions whitespace-nowrap':'')}/>)}
    </tr></thead>
    <tbody>{rows.map(c=><tr key={c.id} data-qr-payload={c.qrPayload} className="v2-library-row border-b border-[#e2e8f0] last:border-0 hover:bg-[#fbfcfd]">
     <td data-card-field="selection" className="px-3 py-3"><input type="checkbox" aria-label={'选择色卡 '+c.cardNo} checked={selectedIds.includes(c.id)}
      disabled={busy} onChange={e=>onToggle(c.id,e.target.checked)}/></td>
     {shown.map(column=><React.Fragment key={column.key}>{renderCell(c,column.key)}</React.Fragment>)}
    </tr>)}</tbody>
   </table>
   {!rows.length?<p className="py-12 text-center text-xs text-slate-500">{busy?'加载中…':'没有匹配的色卡'}</p>:null}
  </div>
  <LibraryPagination label="色卡分页" page={page} onPage={onPage} summary={<>共 {page.total} 张色卡</>} disabled={busy} className="mt-auto border-t border-slate-200 px-3 py-2"/>
 </section>;
}

