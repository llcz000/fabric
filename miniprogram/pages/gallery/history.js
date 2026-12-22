const {request,privateRequest,media}=require('../../lib/transport');
const {message}=require('./feedback');
const {bagKey,emptyProfile,formFields}=require('./selection');
const orderSummary=order=>({id:order.id,date:order.date,count:order.count??order.items?.length??0,prepared:Boolean(order.prepared||order.started)});
module.exports={
 orderSummary,
 async loadMine(){
  const version=(this.mineVersion||0)+1;this.mineVersion=version;
  this.historyVersion=(this.historyVersion||0)+1;
  const sameView=this.currentView();
  const current=()=>this.mineVersion===version&&sameView();
  this.setData({mineReady:false,mineLoading:true,mineLoadError:'',historyMore:false,historyLoaded:false,historyLoading:false,historyError:'',orderHistory:[]});
  try{
   const profile=await privateRequest('/profile');
   if(!current())return;
   this.setData({profile:{...emptyProfile,...profile},mineReady:true});
   await this.loadHistory(false);
  }catch(error){if(current())this.setData({mineLoadError:error.message==='login_required'?'':message(error)});}
  finally{if(!this.unloaded&&this.mineVersion===version)this.setData({mineLoading:false});}
 },
 openMineLogin(){this.setData({panel:'login',formPurpose:'mine',error:''});},
 toggleCompanyContact(){
  const open=!this.data.companyContactOpen;
  this.setData({companyContactOpen:open});
  if(open)return this.loadCompanyContact();
  this.companyContactVersion++;
 },
 async loadCompanyContact(){
  const version=(this.companyContactVersion||0)+1;this.companyContactVersion=version;
  this.setData({companyContact:null,companyContactLoading:true,companyContactError:''});
  try{
   const contact=await request('/company-contact');
   if(this.companyContactVersion!==version||!this.data.companyContactOpen)return;
   const display={...contact,phoneLabel:/^(?:\+?86[ -]?)?1\d{10}$/.test(contact.phone)?'手机号':'联系电话',
    codes:[{name:'微信',image:media(contact.wechatQr)},{name:'小红书',image:media(contact.xiaohongshuQr)}].filter(item=>item.image)};
   this.setData({companyContact:display,companyContactLoading:false});
  }catch(error){
   if(this.companyContactVersion===version&&this.data.companyContactOpen)this.setData({companyContactLoading:false,companyContactError:'暂时没能加载联系方式，请再试一次。'});
  }
 },
 async loadHistory(append){
  if(append&&this.data.historyLoading)return;
  const tab=this.data.tab;
  const version=(this.historyVersion||0)+1;this.historyVersion=version;
  const current=()=>!this.unloaded&&this.historyVersion===version&&this.data.tab===tab;
  const page=append?this.historyPage+1:1;
  this.setData({historyLoading:true,historyError:'',historyAppendFailed:false});
  try{
   const result=await privateRequest('/selections?page='+page+'&view=summary');
   if(!current())return;
   this.historyPage=page;
   this.setData({orderHistory:(append?this.data.orderHistory:[]).concat(result.items.map(orderSummary)),historyMore:result.more,historyLoaded:true});
  }catch(error){if(current())this.setData({historyError:message(error),historyAppendFailed:append});}
  finally{if(current())this.setData({historyLoading:false});}
 },
 retryHistory(){return this.loadHistory(Boolean(this.data.historyAppendFailed));},
 editProfile(){
  this.setData({panel:'contact',formPurpose:'profile',optionalOpen:true,contactInvalid:'',contactFocused:'',error:''});
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 openOrder(event){
  const order=this.data.orderHistory.find(item=>item.id===event.currentTarget.dataset.id);
  if(order)this.openBrowsePage('order',{order});
 },
 async showOrder(order){
  const version=(this.orderVersion||0)+1;this.orderVersion=version;
  const summary={...order,items:[]};
  this.setData({panel:'order',order:summary,orderLoading:true,orderError:'',errorPhotos:{}});
  wx.pageScrollTo({scrollTop:0,duration:0});
  try{
   const fresh=await privateRequest('/selections/'+order.id);
   if(this.orderVersion!==version||this.data.panel!=='order')return;
   const loaded={...fresh,items:fresh.items.map(item=>({...item,thumbnail:media(item.thumbnail)}))};
   this.setData({order:loaded,orderLoading:false});
   this.getOpenerEventChannel().emit('orderChanged',fresh);
  }catch(error){
   if(this.orderVersion===version&&this.data.panel==='order')this.setData({orderLoading:false,orderError:error.message==='not_found'?'这张选样单已无法查看。':'选样单暂时没加载出来，请再试一次。'});
  }
 },
 retryOrder(){return this.showOrder(this.data.order);},
 editOrder(){
  const order=this.data.order;
  if(this.data.orderLoading||this.data.orderError||order.started||order.prepared)return;
  const {contact,phone,address}=order.profile;
  this.setBag(order.items);
  this.setData({tab:'bag',panel:'',editId:order.id,editRevision:order.revision,editVersion:order.selectionVersion,
   editRecipient:{contact,phone,address},contactInvalid:'',contactFocused:'',error:''});
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 resetEdit(){
  const saved=wx.getStorageSync(bagKey);
  this.setBag(Array.isArray(saved)?saved:[]);
  this.setData({editId:null,editRecipient:null,contactInvalid:'',contactFocused:'',error:''});
 },
 cancelEdit(){
  const order=this.data.order;
  this.resetEdit();
  this.setData({tab:'mine'});
  return this.showOrder(order);
 },
 async saveEdit(){
  if(this.data.submitting||!this.data.bags.length)return;
  const recipient=Object.fromEntries(Object.entries(this.data.editRecipient).map(([key,value])=>[key,String(value||'').trim()]));
  const missing=formFields.find(field=>field.key in recipient&&!recipient[field.key]);
  if(missing){this.showContactError(missing.key,'请填写'+missing.label);return;}
  if(!/^\+?[0-9][0-9 ()-]{5,22}[0-9]$/.test(recipient.phone)){this.showContactError('phone','请填写有效手机号');return;}
  this.setData({submitting:true,contactInvalid:'',error:''});
  try{
   const result=await privateRequest('/selections/'+this.data.editId,'PUT',{revision:this.data.editRevision,selectionVersion:this.data.editVersion,...recipient,
    productIds:this.data.bags.map(item=>item.productId)});
   if(this.unloaded)return;
   const order={...this.data.order,items:this.data.bags,profile:{...this.data.order.profile,...recipient},revision:result.revision};
   this.resetEdit();this.setData({tab:'mine'});
   wx.showToast({title:'选样单已更新',icon:'success'});
   await this.showOrder(order);
  }catch(error){if(!this.unloaded)this.selectionError(error);}
  finally{if(!this.unloaded)this.setData({submitting:false});}
 }
};
