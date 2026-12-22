const {sampleThumbnail,imageSize}=require('./media');

// Shared only by pages in this running mini program. Never use the bag or login
// storage keys for history. The public detail endpoint rechecks the exact pair.
const limit=30;
let entries=[];
let paused=false;
let revision=0;

function remember(item){
 if(paused||!item?.cardId||!item.productId||!item.productNo)return;
 entries=[item,...entries.filter(row=>row.productId!==item.productId)].slice(0,limit);
}

module.exports={
 stageRecent(work,color){
  if(this.unloaded||this.hidden||paused||!work?.id||!color?.id)return;
  this.pendingRecent={revision,item:{cardId:work.id,productId:color.id,productNo:color.productNo,
   fabricName:work.fabricName,thumbnail:sampleThumbnail(color)||''}};
 },
 finishRecent(){
  const pending=this.pendingRecent;
  this.pendingRecent=null;
  if(pending?.revision===revision)remember(pending.item);
 },
 previewRecent(position){
  if(this.data.panel==='comparison'){
   const member=this.data.comparison?.members[position];
   if(member)remember({cardId:member.cardId,productId:member.productId,productNo:member.productNo,
    fabricName:member.fabricName,thumbnail:imageSize(member.photo,'thumb')});
  }else if(this.data.drawerVisible||this.data.panel==='detail')this.finishRecent();
 },
 openRecent(){this.openBrowsePage('recent',{});},
 refreshRecent(){
  if(this.data.panel==='recent')this.setData({recentItems:entries,recentPaused:paused,recentManaging:!!entries.length&&!!this.data.recentManaging});
  else if(this.data.tab==='mine')this.setData({recentCount:entries.length,recentPaused:paused});
 },
 manageRecent(){this.setData({recentManaging:!this.data.recentManaging});},
 toggleRecent(){
  paused=!paused;revision++;
  this.refreshRecent();
 },
 removeRecent(event){
  entries=entries.filter(item=>item.productId!==event.currentTarget.dataset.id);
  revision++;
  this.refreshRecent();
 },
 resetRecent(){
  entries=[];revision++;
  this.refreshRecent();
 },
 clearRecent(){
  wx.showModal({title:'清空最近浏览？',content:'选样册和历史选样会保留。',confirmText:'清空',
   success:result=>{if(result.confirm&&!this.unloaded)this.resetRecent();}});
 },
 revisit(event){
  const item=entries.find(row=>row.productId===event.currentTarget.dataset.id);
  if(item)this.openWorkDetail(item.cardId,item.productId);
 }
};
