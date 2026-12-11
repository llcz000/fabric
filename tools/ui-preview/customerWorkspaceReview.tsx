import React from 'react';
import '../../src/components/customers/customerWorkspace.css';
import {CustomerWorkspace} from '../../src/components/customers/CustomerWorkspace';
import {emptyCustomerProfile,type CustomerDTO} from '../../src/components/customers/customerModel';
import {ConfirmProvider} from '../../src/components/ui/ConfirmDialog';
import {V2Shell} from '../../src/components/product-master-v2/V2Shell';
import V2DocumentPrintView from '../../src/components/document-product-selector/V2DocumentPrintView';
import {buildDocumentPrintModel} from '../../src/lib/documentPrintModel';
const documentHistory=new URLSearchParams(location.search).has('documentHistory');
const state={selections:2,previewSelections:null as number|null,documents:{sample:0,bulk:0,deposit:0},previewDocuments:null as {sample:number;bulk:number;deposit:number}|null,deletes:0,deleted:false,profile:{...emptyCustomerProfile(),displayName:'林女士客户',contacts:[{name:'林女士',phone:null,wechat:null}],region:'浙江省杭州市西湖区文一路88号3幢201室'},rowVersion:'1',created:[] as CustomerDTO[]};
Object.assign(window,{customerQa:state});
const dto=()=>({id:'1',profile:state.profile,rowVersion:state.rowVersion,ownerUserId:'1',archived:false,canEdit:true,canDelete:true,canManageAccess:true,canTransferOwner:true,access:[]});
const fake:typeof fetch=async(input,init)=>{
 const u=new URL(String(input),location.href),p=u.pathname;
 if(p.endsWith('/access/me'))return Response.json({id:'1',username:'admin',displayName:'预览管理员',role:'admin'});
 if(p.endsWith('/capability'))return Response.json({enabled:true});
 if(p.endsWith('/deletion-info'))return Response.json({sessions:state.previewSelections??state.selections,...(state.previewDocuments??state.documents)});
 if(p.endsWith('/activity')){
  const items=documentHistory?[
   {kind:'document',id:'91',summary:'XS-本单-91',documentType:'bulk',amount:'120',occurredOn:'2026-10-20'},
   {kind:'document',id:'92',summary:'XS-关联-92'},
  ]:[];
  return Response.json({items,total:items.length,limit:20,offset:0,salesAmount:documentHistory?'120':'0'});
 }
 if(p.endsWith('/documents/91/print-model'))return Response.json(buildDocumentPrintModel({
  type:'sales',docNo:'XS-本单-91',date:'2026-10-20',customerName:state.profile.displayName,
  companyName:'Fabric 预览',companyAddress:'',companyPhone:'',defaultTerms:'',depositTerms:'',terms:'',
  issuer:'预览业务员',receiver:'',receiverPhone:'',receiverAddress:'',
  totalMeters:10,totalPieces:1,totalAmount:120,receivableAmount:120,deposit:0,deductionMeters:0,
  items:[{itemNo:'G0008',colorNo:'1',productName:'演示印花面料',meters:10,unitPrice:12,amount:120,rollValues:[10]}],
 }));
 if(p.endsWith('/customers/1')){
  if(init?.method==='DELETE'){state.deletes++;if(state.selections>0)return Response.json({code:'customer_has_selections',selectionCount:state.selections},{status:409});const count=state.documents.sample+state.documents.bulk+state.documents.deposit;if(count>0)return Response.json({code:'customer_has_documents',documentCount:count},{status:409});state.deleted=true;return Response.json({deleted:true});}
  if(init?.method==='PATCH'){
   const profile=JSON.parse(String(init.body)).profile;
   if(profile.displayName==='已用客户名称')return Response.json({code:'customer_name_taken'},{status:409});
   state.profile=profile;state.rowVersion=String(Number(state.rowVersion)+1);
  }
  return Response.json(dto());
 }
 if(p.endsWith('/customers')){
  const items=state.deleted?[...state.created]:[dto(),...state.created];
  if(init?.method==='POST'){
   const {profile}=JSON.parse(String(init.body));
   if(items.some(item=>item.profile.displayName===profile.displayName))return Response.json({code:'customer_name_taken'},{status:409});
   const customer={...dto(),id:String(state.created.length+2),profile,rowVersion:'1'};
   state.created.push(customer);
   return Response.json(customer,{status:201});
  }
  return Response.json({items,total:items.length,limit:20,offset:0});
 }
 if(p.endsWith('/tags'))return Response.json({items:[]});
 if(p.endsWith('/fabrics'))return Response.json({items:[],total:0,limit:20,offset:0});
 return Response.json({}, {status:404});
};
export function CustomerWorkspaceReview(){
 const [documentId,setDocumentId]=React.useState<string|null>(null);
 const actor=documentHistory?{id:'1',username:'sales',displayName:'预览业务员',role:'sales' as const}:{id:'1',username:'admin',displayName:'预览管理员',role:'admin' as const};
 return <V2Shell actor={actor} view="customers" onNavigate={()=>{}} onLogout={()=>{}}><ConfirmProvider>
  {documentId?<V2DocumentPrintView apiFetch={fake} documentId={documentId} onBack={()=>setDocumentId(null)}/>:<CustomerWorkspace apiFetch={fake} onOpenDocument={documentHistory?setDocumentId:undefined}/>}
 </ConfirmProvider></V2Shell>;
}
