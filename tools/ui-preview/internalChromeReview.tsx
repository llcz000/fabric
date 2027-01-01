import V2InventoryWorkspace from '../../src/components/product-master-v2/V2InventoryWorkspace';
import '../../src/components/product-master-v2/productWorkspace.css';
import {ProductImageTabs} from '../../src/components/product-master-v2/ProductEditorImageTabs';
import type {EditorImages,ImageRole} from '../../src/components/product-master-v2/productEditorModel';
import V2MemberManager from '../../src/components/product-master-v2/V2MemberManager';
import CompanyProfileEditor from '../../src/components/CompanyProfileEditor';
import type {CompanyProfile} from '../../src/types';
import {COMPANY_IMAGE_ROLES} from '../../src/lib/companyImageRoles';
import {ToastProvider} from '../../src/components/ui/Toast';
import {ConfirmProvider} from '../../src/components/ui/ConfirmDialog';
import a from './assets/miniapp/fabric-a.webp';
import b from './assets/miniapp/fabric-b.webp';
import c from './assets/miniapp/detail.webp';
import d from './assets/miniapp/look.webp';

function Media(){
 const [images,set]=useState<EditorImages>({fabricDisplay:['a','b'],detail:['c'],aiEffect:['d']});
 const [role,change]=useState<ImageRole>('fabricDisplay');
 const [urls]=useState(()=>new Map(Object.entries({a,b,c,d})));
 React.useEffect(()=>()=>urls.forEach(url=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url);}),[urls]);
 const replace=(list:string[])=>set({...images,[role]:list});
 return <ProductImageTabs images={images} activeRole={role} onRole={change} urls={urls} canManage
  onRemove={id=>replace(images[role].filter(x=>x!==id))}
  onMove={(from,to)=>{const list=images[role].slice();list.splice(to,0,...list.splice(from,1));replace(list);}}
  onFiles={(files,index)=>{
   const list=images[role].slice();
   const ids=files.slice(0,index==null?10-list.length:1).map(file=>{
    const id=crypto.randomUUID();urls.set(id,URL.createObjectURL(file));return id;
   });
   list.splice(index??list.length,index==null?0:1,...ids);replace(list);
  }}/>;
}
const members=[{id:'1',username:'sample',display_name:'预览成员',role:'sales',is_active:1}];
const mockMembers:typeof fetch=async(input,init)=>{
 const path=String(input),v=JSON.parse(String(init?.body??'{}'));
 if(path.endsWith('/members')&&init?.method==='POST'){
  members.push({id:String(members.length+1),username:v.username,display_name:v.displayName,role:v.role,is_active:1});
 }
 const member=members.find(m=>path.endsWith('/'+m.id));
 if(member&&init?.method==='PATCH'){
  member.username=v.username??member.username;member.display_name=v.displayName??member.display_name;
  member.role=v.role??member.role;member.is_active=Number(v.isActive??member.is_active);
 }
 return Response.json({members});
};
function Settings({mode}:{mode:string}){
 const [profile,set]=useState<CompanyProfile>({name:'示例面料公司',logoText:'Fabric',logoType:'text',phone:'',address:'杭州',defaultTerms:'',depositTerms:'',issuerLabel:'开单人',receiverLabel:'收货人',miniappContact:{contactName:'示例联系人',mobile:'13800000000',wechat:'',introduction:'原创印花面料设计与供应。'},companyImages:Object.fromEntries(COMPANY_IMAGE_ROLES.map(role=>[role,{role,source:'asset',assetId:role,displayUrl:a}])) as CompanyProfile['companyImages']});
 return <ToastProvider><ConfirmProvider><main className="p-4">
  {mode==='media'?<div className="prd-form"><Media/></div>:mode==='members'?<V2MemberManager apiFetch={mockMembers}/>:
   <CompanyProfileEditor manageStatement profile={profile} onSave={async value=>set(value)} apiFetch={async()=>new Response(null,{status:403})}/>}
 </main></ConfirmProvider></ToastProvider>;
}
const mode=['media','members','company'].find(name=>new URLSearchParams(location.search).has(name));
import {CustomerWorkspaceReview} from './customerWorkspaceReview';
import {DocumentBrowserReview,DocumentPickerReview,DocumentStatsReview} from './documentBrowserReview';
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/index.css';
import '../../src/components/product-master-v2/v2Experience.css';
import {ColumnSettingsMenu,SortableHeader} from '../../src/components/product-master-v2/LibraryTableChrome';
import {buildColumnVisibility,readColumnVisibility,writeColumnVisibility,visibleColumns,sortRows,nextSortState,type LibraryColumn,type SortState} from '../../src/components/product-master-v2/libraryTableChromeModel';

type R={id:string;name:string;weight:number};
const DATA:R[]=[{id:'B2',name:'细棉',weight:90},{id:'A1',name:'雪纺',weight:75}];
const columns:LibraryColumn<R>[]=[
 {key:'id',label:'品号',sortable:true,value:r=>r.id,locked:true},
 {key:'name',label:'品名'},
 {key:'weight',label:'克重',sortable:true,value:r=>r.weight},
 {key:'actions',label:'操作',locked:true}
];
const storage='fabric.ui.qa.columns';
function App(){
 const [sort,setSort]=useState<SortState|null>(null);
 const [visibility,setVisibility]=useState(()=>readColumnVisibility(columns,storage));
 const shown=visibleColumns(columns,visibility);
 const rows=sortRows(DATA,sort,columns);
 const toggle=(key:string)=>setVisibility(cur=>{const next={...cur,[key]:!cur[key]};writeColumnVisibility(storage,next);return next;});
 const reset=()=>{const next=buildColumnVisibility(columns);writeColumnVisibility(storage,next);setVisibility(next);};
 return <main style={{padding:24,maxWidth:950,margin:'auto',fontFamily:'system-ui'}} aria-label="内部列表操作验收">
  <h1 style={{fontSize:22}}>列设置组件 · 独立交互验收</h1><p>这是实际管理组件的本机测试夹具，使用模拟行，不连接业务服务。</p>
  <button type="button" aria-label="页面其它操作" id="other-action">页面其它操作</button>
  <div style={{padding:'15px 0'}}>
   <ColumnSettingsMenu columns={columns} visibility={visibility} onToggle={toggle} onReset={reset}/>
  </div>
  <table style={{width:'100%',borderCollapse:'collapse'}}>
   <thead><tr>{shown.map(c=><SortableHeader key={c.key} column={c} sort={sort} onSort={key=>setSort(cur=>nextSortState(cur,key))}/>)}</tr></thead>
   <tbody>{rows.map(r=><tr key={r.id}>{shown.map(c=><td key={c.key} data-column={c.key} style={{padding:12,borderBottom:'1px solid #ddd'}}>{c.key==='id'?r.id:c.key==='name'?r.name:c.key==='weight'?r.weight:'查看'}</td>)}</tr>)}</tbody>
  </table>
 </main>;
}
const inventoryPreview:typeof fetch=async url=>Response.json(String(url).endsWith('/ledger')?
 [{product_name:'人丝顺纡绉',total_in_rolls:2,total_in_meters:80,total_out_rolls:1,total_out_meters:40,remaining_rolls:1,remaining_meters:40}]:[]);
createRoot(document.getElementById('root')!).render(<React.StrictMode>{location.search==='?inventory'?
 <ToastProvider><ConfirmProvider><V2InventoryWorkspace apiFetch={inventoryPreview}/></ConfirmProvider></ToastProvider>:mode?<Settings mode={mode}/>:location.search.includes('documentPicker')?<DocumentPickerReview/>:location.search.includes('documents')?<DocumentBrowserReview/>:location.search.includes('stats')?<DocumentStatsReview/>:location.search.includes('customers')?<CustomerWorkspaceReview/>:<App/>}</React.StrictMode>);
