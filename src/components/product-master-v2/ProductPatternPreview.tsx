import {PatternTile} from './PatternTile';
import type {ReactNode} from 'react';
import type {CatalogProduct} from './catalogModel';
import type {CatalogImageResolver} from './ProductImageTabs';
import {PatternThumbnail} from './PatternThumbnail';
import {PatternOriginalImage,PatternPreviewDialog,PatternPreviewLayout} from './PatternPreviewDialog';
import {v2Route} from './v2Navigation';

const display=(text:string|null)=>text?.trim()?text:'—';

export function ProductDetailsLink({item,children}:{item:Pick<CatalogProduct,'id'|'productNo'>;children:ReactNode}){
 return <a target="_blank" rel="noopener" className="inline-flex min-h-10 items-center text-blue-800 underline underline-offset-2 max-md:min-h-11"
  href={v2Route('products',{productId:item.id,refNo:item.productNo,status:'all',preview:'1'})}>{children}</a>;
}

export function ProductPatternTile({productNo,fabricName,assetId,thumbnail,onOpen,placeholder,onRetry,selected,selectionLabel,controls}:{
 productNo:string;fabricName:string;assetId:string|null;thumbnail?:string|null;onOpen(thumbnail?:string):void;
 selected?:boolean;selectionLabel?:string;controls?:ReactNode;
 placeholder?:string;onRetry?():Promise<string|undefined>;
}){
 return <PatternTile code={productNo} fabricName={fabricName} selected={selected} selectionLabel={selectionLabel} controls={controls} image={
  <PatternThumbnail layout="grid" alt={productNo} openLabel={'查看产品花型 '+productNo} hasImage={!!assetId}
   pending={!!assetId&&thumbnail===undefined} url={thumbnail??undefined} placeholder={placeholder}
   openOnPlaceholder onOpen={onOpen} onRetry={onRetry}/>
 }/>;
}

export type ProductPatternInfo=Pick<CatalogProduct,
 'productNo'|'patternImageAssetId'|'fabricName'|'composition'|'weightUnit'> & {
 weightValue:number|string|null;widthCm:number|string|null;remark?:string;masterNo?:string;colorwayNo?:number;fabricNo?:string;
 };

export function ProductPatternDialog({item,resolveImages,onClose,thumbnail,details,actions,title,closeLabel}:{
 item:ProductPatternInfo;resolveImages:CatalogImageResolver;onClose():void;thumbnail?:string;
 details?:ReactNode;actions?:ReactNode;title?:string;closeLabel?:string;
}){
 return <PatternPreviewDialog title={title??'花型原图 · '+item.productNo} heading={item.productNo} closeLabel={closeLabel} onClose={onClose}>
  <PatternPreviewLayout details={<>
   <h3 className="text-base font-semibold">{display(item.fabricName)}</h3>
   <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
    {item.masterNo&&item.colorwayNo&&<><dt className="text-slate-500">花型配色</dt><dd>{item.masterNo}-{item.colorwayNo}</dd></>}
    {item.fabricNo&&<><dt className="text-slate-500">面料品号</dt><dd>{item.fabricNo}</dd></>}
    <dt className="text-slate-500">成分</dt><dd>{display(item.composition)}</dd>
    <dt className="text-slate-500">克重</dt><dd>{item.weightValue===null?'—':item.weightValue+' '+(item.weightUnit??'')}</dd>
    <dt className="text-slate-500">门幅</dt><dd>{item.widthCm===null?'—':item.widthCm+' cm'}</dd>
    {details}
    {item.remark?.trim()&&<><dt className="text-slate-500">备注</dt><dd className="whitespace-pre-wrap">{item.remark}</dd></>}
   </dl>
   {actions&&<div className="mt-4 flex flex-wrap items-start gap-2">{actions}</div>}
  </>}>
   <PatternOriginalImage key={item.patternImageAssetId} assetId={item.patternImageAssetId}
    imageLabel="当前配色花型原图" thumbnail={thumbnail} resolveImages={resolveImages}/>
  </PatternPreviewLayout>
 </PatternPreviewDialog>;
}
