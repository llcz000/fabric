// AC-163
import test,{after,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {act,create,type ReactTestRenderer} from 'react-test-renderer';
import {SampleBusinessWorkspaceV2} from '../product-master-v2/SampleBusinessWorkspaceV2';
import {CustomerPicker} from '../ui/fabric/Workspace';
import {CardPhotoInput} from '../product-master-v2/CardPhotoInput';
import {emptyCustomerProfile,type InitialSampleSelection} from './customerModel';

const NativeChannel=globalThis.MessageChannel,channels:MessageChannel[]=[];
globalThis.MessageChannel=class extends NativeChannel{constructor(){super();channels.push(this);}};
after(()=>{channels.forEach(channel=>{channel.port1.close();channel.port2.close();});globalThis.MessageChannel=NativeChannel;});
Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{value:true,configurable:true});

const token='SCAN_FIXTURE_FIRST_CARD_TOKEN_12345';
const product={id:'21',productNo:'G0001-1-F018',patternNo:'G0001-1',colorwayNo:1,patternImageAssetId:null};
const card={id:'44',cardNo:'G0001-F018',fabricName:'丝绸',composition:'桑蚕丝',weightValue:'16',weightUnit:'mm',widthCm:'140',products:[product]};
const session={id:'8',customerReference:'客户甲',status:'open',canManage:true};
const atomicPath='/api/v2/customers/with-sample-session';
type Write={path:string;body:{customerId:string;initialSelection:InitialSampleSelection;requestId:string}};
function assertAtomicWrite(writes:Write[],initialSelection:InitialSampleSelection){
 assert.equal(writes.length,1);
 const [{path,body}]=writes;
 const {requestId,...payload}=body;
 assert.match(requestId,/^[a-f0-9-]{36}$/i);
 assert.deepEqual({path,payload},{path:atomicPath,payload:{customerId:'1',initialSelection}});
}

async function directory(t:TestContext,{loseFirstWriteReply=false}={}){
 const events=new EventTarget();
 const globals=new Map<string,unknown>([
  ['document',{activeElement:null,addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)}],
  ['HTMLElement',class{}],
  ['window',Object.assign(new EventTarget(),{matchMedia:()=>({matches:false})})],
  ['requestAnimationFrame',(callback:FrameRequestCallback)=>{callback(0);return 1;}],
 ]);
 const old=new Map([...globals.keys()].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value] of globals)Object.defineProperty(globalThis,name,{value,configurable:true});
 let renderer:ReactTestRenderer|undefined;
 t.after(async()=>{
  try{await act(async()=>renderer?.unmount());}
  finally{for(const [name,descriptor] of old)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else Reflect.deleteProperty(globalThis,name);}
 });
 const writes:Write[]=[];
 const customer={id:'1',profile:{...emptyCustomerProfile(),displayName:'客户甲'},ownerUserId:'2',rowVersion:'1',
  archived:false,canEdit:true,canManageAccess:true,access:[]};
 const api:typeof fetch=async(input,init)=>{
  const path=new URL(String(input),'http://fixture').pathname;
  if(init?.method==='POST'){
   assert.equal(path,atomicPath);
   writes.push({path,body:JSON.parse(String(init.body))});
   if(loseFirstWriteReply&&writes.length===1)throw Error('response lost after dispatch');
   return Response.json({customer,session});
  }
  if(path==='/api/v2/customers/capability')return Response.json({enabled:true});
  if(path==='/api/v2/customers')return Response.json({items:[customer],total:1,offset:0,limit:20});
  if(path.endsWith('/available-cards')||path.endsWith('/sessions/8/cards'))return Response.json({items:[card],total:1,offset:0,limit:20});
  if(path.endsWith('/sessions/8')){
   const first=writes[0]?.body.initialSelection;
   const scanned=first&&'cardToken' in first;
   const item={id:'31',productId:product.id,current:{...product,patternNo:'G0001',fabricName:card.fabricName},
    sources:[{cardId:card.id,cardNo:card.cardNo,retired:false,firstScanEventId:scanned?'1':null,...(!scanned?{firstManualEventId:'1'}:{})}]};
   return Response.json({session,items:[item],total:1,selectedCardCount:1,offset:0,limit:100});
  }
  return Response.json({items:[],total:0,limit:20,offset:0});
 };
 await act(async()=>{renderer=create(React.createElement(SampleBusinessWorkspaceV2,{apiFetch:api}),{createNodeMock:element=>
  element.type==='dialog'?{showModal(){},close(){}}:null});});
 const root=renderer!.root;
 async function click(label:string){
  const button=root.findAllByType('button').find(node=>node.children.includes(label)||
   node.findAllByType('span').some(span=>span.children.includes(label)));
  assert(button,'Missing button: '+label);
  assert(!button.props.disabled,'Disabled button: '+label);
  await act(async()=>button.props.onClick());
 }
 async function chooseCustomer(){
  await click('新建选样单');
  const picker=()=>root.findByType(CustomerPicker);
  assert.equal(picker().props.rows[0].id,'1');
  await act(async()=>picker().props.onSelect('1'));
  assert.equal(picker().props.selectedId,'1');assert.deepEqual(writes,[]);
  await act(async()=>picker().props.onConfirm());
  assert(root.findByProps({'aria-label':'选样工作台'}));
 }
 return {root,click,chooseCustomer,writes};
}

test('customer choice, invalid scan and leaving do not create an order; a first valid scan writes it atomically',async t=>{
 const {root,click,chooseCustomer,writes}=await directory(t);
 await chooseCustomer();
 assert.deepEqual(writes,[]);
 await act(async()=>root.findByType(CardPhotoInput).props.onDecoded('invalid'));
 assert.deepEqual(writes,[]);
 await click('返回列表');
 assert.deepEqual(writes,[]);
 await chooseCustomer();
 await act(async()=>root.findByType(CardPhotoInput).props.onDecoded(token));
 assertAtomicWrite(writes,{cardToken:token});
 assert.equal(root.findByProps({'aria-label':'配色 G0001-1'}).props.checked,true);
});

test('repeat scan while first write is unresolved is ignored and explicit retry reuses its request id',async t=>{
 const {root,click,chooseCustomer,writes}=await directory(t,{loseFirstWriteReply:true});
 await chooseCustomer();
 await act(async()=>{
  const decode=root.findByType(CardPhotoInput).props.onDecoded;
  decode(token);
  decode(token);
 });
 assertAtomicWrite(writes,{cardToken:token});
 await click('重试保存');
 assert.equal(writes.length,2);
 assert.deepEqual(writes[1],writes[0]);
 assert.equal(root.findByProps({'aria-label':'配色 G0001-1'}).props.checked,true);
});

test('previewing, ticking and cancelling visual choices do not create an order; confirming creates the exact subset',async t=>{
 const {root,click,chooseCustomer,writes}=await directory(t);
 await chooseCustomer();
 const candidate=()=>root.findByProps({'aria-label':'配色 '+product.productNo});
 await click('看图选样');
 assert.equal(candidate().props.checked,false);
 await act(async()=>candidate().props.onChange({target:{checked:true}}));
 assert.deepEqual(writes,[]);
 await act(async()=>root.findByProps({'aria-label':'关闭看图选样'}).props.onClick());
 assert.deepEqual(writes,[]);
 await click('看图选样');
 assert.equal(candidate().props.checked,false);
 await act(async()=>candidate().props.onChange({target:{checked:true}}));
 assert.deepEqual(writes,[]);
 await click('加入选样');
 assertAtomicWrite(writes,{cardId:card.id,productIds:[product.id]});
 assert.equal(root.findByProps({'aria-label':'配色 G0001-1'}).props.checked,true);
});
