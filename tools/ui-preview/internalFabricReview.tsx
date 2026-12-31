import {relatedProductsPreview,relatedProductImagesPreview,markPreviewProductOrdered,hasPreviewProductOrder} from './fixtures/relatedProducts';
import {FabricProductsDialog} from '../../src/components/product-master-v2/FabricProductsDialog';
import {ProductCatalogV2} from '../../src/components/product-master-v2/ProductCatalogV2';
import {ProductCatalogWorkspaceV2} from '../../src/components/product-master-v2/ProductCatalogWorkspaceV2';
import {ToastProvider} from '../../src/components/ui/Toast';
import type {CatalogProduct} from '../../src/components/product-master-v2/catalogModel';
import {ProductEditorV2} from '../../src/components/product-master-v2/ProductEditorV2';
import {uploadImageAsset} from '../../src/lib/imageAssets';
import {FabricImportV2} from '../../src/components/product-master-v2/FabricImportV2';
import importPreview from './fixtures/fabricImportReview.json';
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/index.css';
import '../../src/components/product-master-v2/v2Experience.css';
import FabricLibraryV2 from '../../src/components/product-master-v2/FabricLibraryV2';
import {ConfirmProvider} from '../../src/components/ui/ConfirmDialog';
import {V2Shell} from '../../src/components/product-master-v2/V2Shell';
import {V2DocumentLookupContext} from '../../src/components/product-master-v2/useV2Identity';
import type {FabricCatalogItem} from '../../src/components/product-master-v2/fabricModel';

const isAdmin=!new URLSearchParams(location.search).has('sales');
const samples:FabricCatalogItem[]=[
{id:'1',fabricNo:'F018',fabricName:'轻薄印花雪纺',composition:'聚酯纤维 100%',weightValue:80,weightUnit:'gsm',widthValue:145,remark:'适合裙装、衬衫',price:18.5,isActive:true,productCount:5},
{id:'2',fabricNo:'F032',fabricName:'高密棉麻',composition:'棉 65% / 亚麻 35%',weightValue:16.5,weightUnit:'mm',widthValue:148,remark:null,price:28,isActive:true,productCount:2},
{id:'3',fabricNo:'F036',fabricName:'柔软仿真丝斜纹绸',composition:'涤纶 92% / 氨纶 8%',weightValue:null,weightUnit:null,widthValue:150,remark:'旧面料待清理',price:null,isActive:true,productCount:0}
];
if(new URLSearchParams(location.search).has('pagination'))samples.push(...Array.from({length:99},(_,i)=>({
 ...samples[0],id:String(i+4),fabricNo:'P'+String(i+1).padStart(3,'0')
})));
const editedProducts=new Map<string,Partial<CatalogProduct>>();
const productWorkspace=new URLSearchParams(location.search).has('productWorkspace');
const apiFetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
 const url=new URL(String(input),location.href);
 const impact=/^\/api\/v2\/products\/(\d+)\/deletion-impact$/.exec(url.pathname);
 if(impact){
  const sessions=impact[1]==='3'?[{id:'29',customerReference:'样例选样客户'}]:[];
  return Response.json({orderBlocked:hasPreviewProductOrder(impact[1]),sampleCount:sessions.length,sessions});
 }
 if(url.pathname==='/api/image-assets/access-urls')return relatedProductImagesPreview(init);
 const product=/^\/api\/v2\/products\/(\d+)$/.exec(url.pathname);
 if(product&&productWorkspace){
  const catalogUrl=new URL('/api/v2/products',url);
  catalogUrl.searchParams.set('fabricId','1');catalogUrl.searchParams.set('productId',product[1]);
  const {items}=await (await relatedProductsPreview(catalogUrl)).json();
  if(!items.length)return new Response(null,{status:404});
  if(init?.method==='PATCH'){
   const update=JSON.parse(String(init.body));
   editedProducts.set(product[1],{remark:update.remark,rowVersion:'2'});
  }
  return Response.json({...items[0],...editedProducts.get(product[1]),images:{fabricDisplay:[],detail:[],aiEffect:[]}});
 }
 if(url.pathname==='/api/v2/products'){
  if(location.search.includes('products=1')&&!url.searchParams.has('fabricId'))url.searchParams.set('fabricId','1');
  const response=await relatedProductsPreview(url,init);
  if(!productWorkspace)return response;
  const data=await response.json();
  return Response.json({...data,items:data.items.map((item:CatalogProduct)=>({...item,...editedProducts.get(item.id)}))});
 }
 if(url.pathname==='/api/v2/tags')return Response.json({items:[]});
 if(url.pathname.endsWith('/fabrics/import/preview')){
  const payload=JSON.parse(String(init?.body));
  if(Object.keys(payload.options).some(k=>!['filename','defaultWeightUnit'].includes(k)))throw Error('Unexpected column configuration');
  return Response.json(importPreview);
 }
 const editing=/^\/api\/v2\/fabrics\/(\d+)$/.exec(url.pathname);
 if(editing&&init?.method==='PATCH'){
  const row=samples.find(item=>item.id===editing[1]);if(!row)return new Response(null,{status:404});
  const patch=JSON.parse(String(init.body));if(!isAdmin&&'price' in patch)return new Response(null,{status:403});
  Object.assign(row,patch);const {price,...safe}=row;return Response.json(isAdmin?{...safe,price}:safe);
 }
 if(!url.pathname.endsWith('/api/v2/fabrics/catalog'))return new Response('Local demo only',{status:404});
 const query=(url.searchParams.get('query')||'').toLowerCase();
 const no=(url.searchParams.get('fabricNo')||'').toLowerCase();
 const name=(url.searchParams.get('fabricName')||'').toLowerCase();
 const comp=(url.searchParams.get('composition')||'').toLowerCase();
 const inactive=url.searchParams.get('includeInactive')==='true';
 const matches=samples.filter(x=>(inactive||x.isActive)&&(!query||[x.fabricNo,x.fabricName,x.composition??''].some(v=>v.toLowerCase().includes(query)))&&x.fabricNo.toLowerCase().includes(no)&&x.fabricName.toLowerCase().includes(name)&&(x.composition??'').toLowerCase().includes(comp));
 const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||50);
 return Response.json({items:matches.slice(offset,offset+limit).map(({price,...item})=>isAdmin?{...item,price}:item),total:matches.length,limit,offset});
}) as typeof fetch;

function Screen(){
 const [message,setMessage]=useState('');
 const [linked,setLinked]=useState<FabricCatalogItem|null>(null);
 const content=<ConfirmProvider>
  {productWorkspace?<ToastProvider><ProductCatalogWorkspaceV2 apiFetch={apiFetch} canManage/></ToastProvider>:
  new URLSearchParams(location.search).has('imageUpload')?<ProductEditorV2 mode="edit" productId="1" apiFetch={fetch} canManage
   onCancel={()=>{}} onSaved={()=>setMessage('产品图片已保存')}
   onUploadImage={async file=>(await uploadImageAsset(file,'product_image',{apiFetch:fetch})).id}/>:location.search.includes('products=1')?<ProductCatalogV2 apiFetch={apiFetch} canManage initialView={location.search.includes('catalogGrid=1')?undefined:'list'} allowExport={false} onEdit={item=>setMessage('编辑 '+item.productNo)}
   onDeleteRequest={location.search.includes('orderStatusReview=1')?async item=>{
    markPreviewProductOrdered(item.id);
    throw Object.assign(Error('该产品仍被已保存单据引用，无法删除。'),{status:409,code:'ORDER_REFERENCE'});
   }:undefined}/>:location.search.includes('import=1')?<FabricImportV2 apiFetch={apiFetch} canManage onCancel={()=>{location.href='/tools/ui-preview/entries/ui-ux-internal-fabrics.html';}}/>:<FabricLibraryV2 apiFetch={apiFetch} canManage canViewPrice={isAdmin} allowExport onImport={()=>setMessage('本机演示：不会读取 Excel')}
   onViewProducts={setLinked}/>}
  {linked?<FabricProductsDialog key={linked.id} apiFetch={apiFetch} fabric={linked} onClose={()=>setLinked(null)}/>:null}
  {message?<p role="status" className="mx-5 text-sm text-slate-500">{message}</p>:null}
 </ConfirmProvider>;
 return location.search.includes('catalogGrid=1')?
  <V2Shell actor={{id:'1',username:'review',displayName:'本机预览',role:'admin'}} view="products" onNavigate={()=>{}} onLogout={()=>{}}>
   {content}
  </V2Shell>:<div className="v2-shell">{content}</div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><V2DocumentLookupContext.Provider
 value={!new URLSearchParams(location.search).has('sales')}><Screen/></V2DocumentLookupContext.Provider></React.StrictMode>);
