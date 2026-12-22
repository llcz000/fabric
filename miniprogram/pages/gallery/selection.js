const {request,privateRequest,restore,media,storageKey}=require('../../lib/transport');
const {message}=require('./feedback');
const {sampleThumbnail}=require('./media');
const {MAX_BAG,bagRoom,planSubmission}=require('../../lib/selection-draft');
let visibleGalleryPage;
let sendingSelection=false;
let queuedSelectionReceipt;
const emptyProfile={company:'',contact:'',phone:'',address:'',brand:'',priceBand:''};
const formFields=[
 {key:'company',label:'公司名称',placeholder:'填写公司全称',required:true,limit:160},
 {key:'contact',label:'联系人',placeholder:'填写姓名',required:true,limit:50},
 {key:'phone',label:'手机号',placeholder:'填写联系电话',required:true,type:'number',limit:24},
 {key:'address',label:'收货地址',placeholder:'省市区、街道、门牌号',required:true,long:true,limit:500},
 {key:'brand',label:'品牌名称',limit:80},
 {key:'priceBand',label:'偏好面料价格段',placeholder:'如 30–50 元/米',limit:80}
];
const bagKey=storageKey('fabric.gallery.bag');
const draftKey=storageKey('fabric.gallery.submission');
const localKey=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
const selectionKey=item=>item.selectionKey||item.productId;
const bagPhotoKey=item=>item.cardId+':'+item.productId;
async function bagThumbnails(items){
 try{
  const result=await request('/work-thumbnails','POST',{items:items.map(({cardId,productId})=>({cardId,productId}))});
  return result.items.map(item=>({...item,thumbnail:media(item.thumbnail)}));
 }catch(error){
  if(![404,405,410].includes(error.status))throw error;
  const cards=[...new Set(items.map(item=>item.cardId))];
  const legacy=await Promise.all(cards.map(async cardId=>{
   try{
    const work=await request('/works/'+cardId);
    return work.colors.map(color=>({cardId,productId:color.id,productNo:color.productNo,thumbnail:sampleThumbnail(color)}));
   }catch{return [];}
  }));
  return legacy.flat();
 }
}
function pendingSelection(){
 const draft=wx.getStorageSync(draftKey);
 if(!draft?.requestId)return null;
 if(Array.isArray(draft.entries))return draft;
 try{
  const ids=JSON.parse(draft.signature);
  if(Array.isArray(ids)&&ids.length&&ids.every(id=>typeof id==='string'&&/^[1-9][0-9]{0,19}$/.test(id))){
   return {requestId:draft.requestId,entries:ids.map(productId=>({productId,key:productId}))};
  }
 }catch{}
 return null;
}
const selection={
 selectionShown(){
  visibleGalleryPage=this;
  if(!this.data.editId){
   const saved=wx.getStorageSync(bagKey);
   if(Array.isArray(saved))this.syncBrowseBag(saved);
   this.setData({pendingCount:pendingSelection()?.entries?.length||0});
  }
  const receipt=this.deferredReceipt;
  this.deferredReceipt=null;
  if(receipt?.current())this.showSubmissionReceipt(receipt.id,receipt.recovered,receipt.count);
  else this.showQueuedSubmissionReceipt();
 },
 selectionHidden(){if(visibleGalleryPage===this)visibleGalleryPage=null;},
 addColors(work,colors){
  const picks=colors.filter(color=>!this.data.bagProducts[color.id]).map(color=>({
   productId:color.id,cardId:work.id,cardNo:work.cardNo,patternNo:work.patternNo,fabricName:work.fabricName,colorNo:color.no,
   productNo:color.productNo||'',thumbnail:sampleThumbnail(color),selectionKey:localKey()
  }));
  if(!picks.length)return;
  const accepted=picks.slice(0,bagRoom(this.data.bags));
  if(!accepted.length){wx.showToast({title:'选样册最多 '+MAX_BAG+' 个配色，先提交一部分',icon:'none'});return;}
  const final=[...new Map([...this.data.bags,...accepted].map(item=>[item.productId,item])).values()];
  this.saveBag(final);
  if(accepted.length<picks.length)wx.showToast({title:'选样册已满 '+MAX_BAG+' 个，先提交一部分',icon:'none'});
  else wx.showToast({title:'已加入选样册',icon:'success'});
 },
 saveBag(bags){
  if(!this.data.editId)wx.setStorageSync(bagKey,bags);
  this.syncBrowseBag(bags);
 },
 syncBrowseBag(bags){
  this.setBag(bags);
  const drawerColor=this.data.drawer?.color;
  if(drawerColor)this.setData({'drawer.inBag':Boolean(this.data.bagProducts[drawerColor.id])});
  if(this.data.tabPage||this.data.browsePage&&this.data.browsePage!=='order')this.getOpenerEventChannel().emit('bagChanged',bags);
 },
 setBag(bags){this.setData({bags,bagProducts:Object.fromEntries(bags.map(item=>[item.productId,true]))});},
 sampleImageError(event){
  this.imageError(event);
  const {src}=event.currentTarget.dataset;
  if(!src)return;
  const retries=this.sampleImageRetries??=new Set();
  if(retries.has(src))return;
  retries.add(src);
  return this.loadBagThumbnails();
 },
 async loadBagThumbnails(){
  const editId=this.data.editId;
  const needsThumbnail=item=>item.cardId&&!item.unavailable&&(!item.thumbnail||this.data.errorPhotos[item.thumbnail]);
  const loading=this.bagPhotoLoads??=new Set();
  const pending=this.data.bags.filter(item=>needsThumbnail(item)&&!loading.has(bagPhotoKey(item)));
  const active=()=>!this.unloaded&&this.data.tab==='bag'&&!this.data.panel&&this.data.editId===editId;
  for(let offset=0;offset<pending.length&&active();offset+=40){
   const outstanding=new Set(this.data.bags.filter(needsThumbnail).map(bagPhotoKey));
   const items=pending.slice(offset,offset+40).filter(item=>{
    const key=bagPhotoKey(item);
    return outstanding.has(key)&&!loading.has(key);
   });
   if(!items.length)continue;
   const keys=new Set(items.map(bagPhotoKey));
   for(const key of keys)loading.add(key);
   try{
    const photos=await bagThumbnails(items);
    if(!active())return;
    const byProduct=new Map(photos.map(item=>[bagPhotoKey(item),item]));
    const errors={...this.data.errorPhotos};
    let updated=false;
    const bags=this.data.bags.map(item=>{
     const key=bagPhotoKey(item);
     if(!keys.has(key)||!needsThumbnail(item))return item;
     const photo=byProduct.get(key);
     if(!photo?.thumbnail)return item;
     if(item.thumbnail)delete errors[item.thumbnail];
     updated=true;
     return {...item,productNo:photo.productNo||item.productNo||'',thumbnail:photo.thumbnail};
    });
    if(updated){
     this.setData({errorPhotos:errors});
     if(this.data.active)this.saveBag(bags);else this.setBag(bags);
    }
   }catch{}finally{for(const key of keys)loading.delete(key);}
  }
 },
 openSample(event){
  const {id}=event.currentTarget.dataset;
  const item=this.data.bags.find(color=>color.productId===id);
  if(item){
   this.dismissRemovePrompt();
   return this.openWorkDetail(item.cardId,item.productId);
  }
 },
 askRemoveSample(event){
  const {id}=event.currentTarget.dataset;
  const version=(this.removePromptVersion||0)+1;
  this.removePromptVersion=version;
  wx.createSelectorQuery().select('#sample-remove-'+id).boundingClientRect(anchor=>{
   if(!anchor||this.removePromptVersion!==version||this.data.tab!=='bag'||this.data.panel)return;
   const windowInfo=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync();
   const width=Math.min(228,windowInfo.windowWidth-24),height=94,gap=8;
   const center=anchor.left+anchor.width/2;
   const left=Math.max(12,Math.min(center-width/2,windowInfo.windowWidth-width-12));
   const above=anchor.bottom+gap+height>windowInfo.windowHeight-52;
   const top=above?anchor.top-height-gap:anchor.bottom+gap;
   this.setData({removePrompt:{id,above,style:'left:'+left+'px;top:'+Math.max(8,top)+'px;width:'+width+'px;--sample-caret-x:'+(center-left)+'px'}});
  }).exec();
 },
 dismissRemovePrompt(){
  this.removePromptVersion=(this.removePromptVersion||0)+1;
  if(this.data.removePrompt)this.setData({removePrompt:null});
 },
 confirmRemoveSample(){
  const id=this.data.removePrompt?.id;
  if(!id)return;
  this.dismissRemovePrompt();
  this.saveBag(this.data.bags.filter(item=>item.productId!==id));
 },
 currentView(){
  const {tab,panel}=this.data;
  const version=this.navigationVersion;
  return (allowHidden=false)=>!this.unloaded&&(allowHidden||!this.hidden)&&this.navigationVersion===version&&this.data.tab===tab&&this.data.panel===panel;
 },
 async begin(){
  if(this.showQueuedSubmissionReceipt())return;
  const pendingCount=pendingSelection()?.entries?.length||0;
  if((!this.data.bags.length&&!pendingCount)||this.data.checkingContact)return;
  if(sendingSelection){wx.showToast({title:'上次提交正在确认',icon:'none'});return;}
  const sameView=this.currentView();
  const touched=this.touchedProfile;
  const keepEdits=Boolean(pendingCount&&touched?.size);
  const version=(this.contactReadVersion||0)+1;this.contactReadVersion=version;
  const current=()=>sameView()&&this.contactReadVersion===version;
  this.setData({checkingContact:true,error:'',pendingCount});
  try{
   const saved={...emptyProfile,...await privateRequest('/profile')};
   if(!current())return;
   const profile={...saved};
   if(keepEdits)for(const key of touched)profile[key]=this.data.profile[key];
   else this.touchedProfile=new Set();
   const complete=formFields.every(field=>!field.required||String(profile[field.key]||'').trim());
   this.setData({profile,panel:'contact',formPurpose:'submit',contactComplete:complete,optionalOpen:!!(profile.brand||profile.priceBand),
    contactInvalid:'',contactFocused:'',error:'',checkingContact:false});
   wx.pageScrollTo({scrollTop:0,duration:0});
  }catch(error){
   if(!current())return;
   this.setData({checkingContact:false});
   if(error.message==='login_required'&&this.data.panel!=='login'){
    this.setData({panel:'login',formPurpose:'submit',error:''});return;
   }
   this.setData({error:message(error)});
  }
 },
 async login(){
  if(this.data.submitting)return;
  const current=this.currentView();
  this.setData({submitting:true,error:''});
  try{
   await restore();
   this.resetRecent();
   if(!current())return;
   if(this.data.formPurpose==='submit')await this.begin();
   else{this.setData({panel:''});await this.loadMine();}
  }catch(error){if(current())this.setData({error:message(error)});}
  finally{if(!this.unloaded)this.setData({submitting:false});}
 },
 updateField(event){
  const {key,editing}=event.currentTarget.dataset;
  const correction=this.data.contactInvalid===key?{contactInvalid:'',error:''}:{};
  if(!editing){this.touchedProfile??=new Set();this.touchedProfile.add(key);}
  this.setData({[(editing?'editRecipient.':'profile.')+key]:event.detail.value,...correction});
 },
 focusContactField(event){this.setData({contactFocused:event.currentTarget.dataset.key});},
 blurContactField(event){
  if(this.data.contactFocused===event.currentTarget.dataset.key)this.setData({contactFocused:''});
 },
 showContactError(key,error){
  this.setData({contactInvalid:key,error});
  wx.pageScrollTo({selector:'#contact-'+key,offsetTop:-24,duration:0});
 },
 toggleOptionalContact(){this.setData({optionalOpen:!this.data.optionalOpen});},
 async saveContact(){
  if(this.data.submitting)return;
  const profile=Object.fromEntries(Object.entries(this.data.profile).map(([key,value])=>[key,String(value||'').trim()]));
  const missing=formFields.find(field=>field.required&&!profile[field.key]);
  if(missing){this.showContactError(missing.key,'请填写'+missing.label);return;}
  if(!/^\+?[0-9][0-9 ()-]{5,22}[0-9]$/.test(profile.phone)){this.showContactError('phone','请填写有效手机号');return;}
  if(this.data.contactInvalid)this.setData({contactInvalid:''});
  if(this.data.formPurpose!=='submit'){
   const current=this.currentView();
   this.setData({submitting:true,error:''});
   try{await privateRequest('/profile','PUT',profile);if(current()){this.setData({panel:'',profile});wx.showToast({title:'联系信息已保存',icon:'success'});}}
   catch(error){if(current())this.setData({error:message(error)});}
   finally{if(!this.unloaded)this.setData({submitting:false});}
   return;
  }
  await this.submit(profile);
 },
 async submit(profile){
  if(this.data.submitting||sendingSelection)return;
  const current=this.currentView();
  const plan=planSubmission(pendingSelection(),this.data.bags,localKey);
  if(!plan){
   wx.removeStorageSync(draftKey);
   const empty=current()?this:visibleGalleryPage;
   if(empty&&!empty.data.editId)empty.setData({pendingCount:0});
   if(current())this.setData({error:'选样册里没有可提交的配色，请重新挑选。'});
   return;
  }
  const draft={entries:plan.entries,requestId:plan.requestId};
  wx.setStorageSync(draftKey,draft);
  sendingSelection=true;
  this.setData({submitting:true,error:'',pendingCount:draft.entries.length});
  try{
   const order=await privateRequest('/selections','POST',{profile,productIds:draft.entries.map(item=>item.productId),requestId:draft.requestId});
   this.completeSubmission(draft,order.id,current);
  }catch(error){
   if(error.message==='submission_conflict'){
    this.completeSubmission(draft,error.orderId,current,true);
   }else{
    if(['unavailable_colors','invalid_input'].includes(error.message)){
     wx.removeStorageSync(draftKey);
     const target=current()?this:visibleGalleryPage;
     if(target&&!target.data.editId)target.setData({pendingCount:0});
    }
    if(current())this.selectionError(error);
   }
  }finally{sendingSelection=false;if(!this.unloaded)this.setData({submitting:false});}
 },
 completeSubmission(draft,id,current,recovered=false){
  if(pendingSelection()?.requestId!==draft.requestId)return;
  this.touchedProfile=new Set();
  const saved=wx.getStorageSync(bagKey);
  const sent=new Map(draft.entries.map(item=>[item.productId,item.key]));
  const bags=(Array.isArray(saved)?saved:[]).filter(item=>sent.get(item.productId)!==selectionKey(item));
  wx.setStorageSync(bagKey,bags);
  wx.removeStorageSync(draftKey);
  const target=current()?this:visibleGalleryPage;
  if(target&&!target.data.editId){target.syncBrowseBag(bags);target.setData({pendingCount:0});}
  const count=draft.entries.length;
  if(current())this.showSubmissionReceipt(id,recovered,count);
  else if(current(true))this.deferredReceipt={id,recovered,count,current};
  else queuedSelectionReceipt={id,recovered,count};
 },
 showQueuedSubmissionReceipt(){
  if(!queuedSelectionReceipt||this.data.tab!=='bag'||this.data.panel)return false;
  const {id,recovered,count}=queuedSelectionReceipt;
  this.showSubmissionReceipt(id,recovered,count);
  return true;
 },
 showSubmissionReceipt(id,recovered,count){
  queuedSelectionReceipt=null;
  this.setData({panel:'',receipt:id||true,receiptRecovered:recovered,receiptCount:count});
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 openReceiptOrder(){
  const id=this.data.receipt;
  if(id && id!==true)this.openBrowsePage('order',{order:{id}},()=>{
   if(this.data.receipt===id)this.dismissReceipt();
  });
 },
 dismissReceipt(){this.setData({receipt:null});},
 selectionError(error){
  if(Array.isArray(error.productIds)){
   const ids=new Set(error.productIds);
   const bags=this.data.bags.map(item=>({...item,unavailable:ids.has(item.productId)}));
   this.setBag(bags);
   this.setData({panel:'',tab:'bag',error:message(error)});return;
  }
  this.setData({error:message(error)});
 },
 discardUnavailable(){this.saveBag(this.data.bags.filter(item=>!item.unavailable));this.setData({error:''});},
};
module.exports={selection,bagKey,emptyProfile,formFields};
