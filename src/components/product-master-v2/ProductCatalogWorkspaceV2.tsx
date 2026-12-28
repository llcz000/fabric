import './productWorkspace.css';
import React,{useState} from 'react';
import type {CatalogImageResolver} from './ProductImageTabs';
import {ProductCatalogV2} from './ProductCatalogV2';
import {ProductEditorV2} from './ProductEditorV2';
import {ProductBatchCreateV2} from './ProductBatchCreateV2';
import type {ImageRole} from './productEditorModel';
import type {CatalogProduct} from './catalogModel';
import {useToast} from '../ui/Toast';

/** Product library list and editor workflow in the V2 workbench. */
export interface ProductCatalogWorkspaceV2Props{
 apiFetch:typeof fetch;canManage?:boolean;
 resolveImages?:CatalogImageResolver;
 onUploadImage?(file:File,role:ImageRole):Promise<string>;
 onDeleteProduct?(product:CatalogProduct):Promise<void>;
 onEditorStateChange?(active:boolean):void;
 onShare?(product:CatalogProduct):void;
 onPatternLibrary?():void;onFabricLibrary?():void;
 initialPatternId?:string;initialPatternNo?:string;initialBatchMasterId?:string;onExitPrefill?():void;
}
type View={type:'list'}|{type:'batch'}|{type:'edit';id:string};
export function ProductCatalogWorkspaceV2({apiFetch,canManage=false,onUploadImage,
 onPatternLibrary,onFabricLibrary,onDeleteProduct,onEditorStateChange,onShare,resolveImages,initialPatternId,initialPatternNo,initialBatchMasterId,onExitPrefill}:ProductCatalogWorkspaceV2Props){
 const [view,setView]=useState<View>(()=>canManage&&(initialBatchMasterId||initialPatternId&&initialPatternNo)?{type:'batch'}:{type:'list'});
 const [catalogView,setCatalogView]=useState<'grid'|'list'>('grid');
 const [refresh,setRefresh]=useState(0);
 const toast=useToast();
 const leave=()=>{
  onEditorStateChange?.(false);
  if((initialBatchMasterId||initialPatternId)&&onExitPrefill){onExitPrefill();return;}
  setView({type:'list'});
 };
 if(view.type==='batch')return <ProductBatchCreateV2 apiFetch={apiFetch} initialMasterId={initialBatchMasterId}
  initialPatternId={initialPatternId} initialPatternNo={initialPatternNo} onUploadImage={onUploadImage} onCancel={leave}
  onSaved={result=>{
   toast.success('已新增 '+result.created.length+' 个产品'+(result.skipped.length?'，跳过 '+result.skipped.length+' 个已有组合':''));
   leave();
  }}/>;
 if(view.type==='edit')return <ProductEditorV2 key={view.id} apiFetch={apiFetch}
  mode="edit" productId={view.id} canManage={canManage}
  onUploadImage={onUploadImage} onPatternLibrary={onPatternLibrary} onFabricLibrary={onFabricLibrary}
  onCancel={leave} onSaved={item=>{toast.success('产品已保存 '+item.productNo);leave();}}/>;
 return <ProductCatalogV2 initialView={catalogView} onViewChange={setCatalogView} key={refresh} apiFetch={apiFetch} canManage={canManage} resolveImages={resolveImages} onShare={onShare}
  onCreate={canManage?()=>{setView({type:'batch'});onEditorStateChange?.(true);}:undefined}
  onEdit={canManage?(item:CatalogProduct)=>{setView({type:'edit',id:item.id});onEditorStateChange?.(true);}:undefined}
  onDeleteRequest={canManage&&onDeleteProduct?async item=>{await onDeleteProduct(item);setRefresh(n=>n+1);}:undefined}/>;
}
export default ProductCatalogWorkspaceV2;
