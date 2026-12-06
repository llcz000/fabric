const {request,privateRequest,restore,media}=require('../../lib/transport');
const {cardIndex,nextPosition,featuredLayout,dragPosition,swipeDirection}=require('../../lib/gallery-carousel');
const {themePaletteStyle}=require('../../lib/theme-palette');
const turnDuration=460;
const drawerDuration=280;
const detailOpenDuration=320;
const detailCloseDuration=260;
const detailPaintBuffer=24;
const fabricSearchDelay=250;
const autoplayDelay=4400;
const pendingBrowsePages=new Map();
let browsePageSequence=0;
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
const effectKind={key:'effect',title:'成衣效果图'};
const imageKinds=[{key:'display',title:'面料大图'},{key:'detail',title:'面料细节'},effectKind];
const spotlightKinds=[imageKinds[1],imageKinds[0],effectKind];
const bagKey='fabric.gallery.bag';
const draftKey='fabric.gallery.submission';
const localKey=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
const selectionKey=item=>item.selectionKey||item.productId;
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
const label={
 gallery_unavailable:'展厅暂未开放，请稍后再来',
 network:'网络连接失败，请重试',login_required:'请先用微信登录',login_unavailable:'微信登录暂不可用，请重试',unavailable_colors:'部分配色已下架，请核对后继续',
 invalid_input:'请检查公司名称、联系人、手机号和收货地址',preparation_started:'样布已经备好啦。如需调整，请联系我们。',
 selection_conflict:'这张选样单刚有更新，请重新打开后再调整。',submission_conflict:'该次提交已发生变化，请先在历史选样中核对',
 not_found:'当前作品已下架',sample_color_unavailable:'此配色已下架',staff_unavailable:'选样暂不可提交，请稍后重试'
};
const message=error=>label[error.message]||'暂时无法完成，请重试';
const emptyFilters=()=>({tags:{},fabrics:{}});
const filterCount=filters=>Object.keys(filters.tags).length+Object.keys(filters.fabrics).length;
function bagGroups(items){
 const cards=new Map();
 for(const product of items){
  if(!cards.has(product.cardId))cards.set(product.cardId,{id:product.cardId,cardNo:product.cardNo,fabricName:product.fabricName,colors:[]});
  cards.get(product.cardId).colors.push(product);
 }
 return Array.from(cards.values());
}
function enrich(work){return {...work,cover:media(work.cover)};}
function imageSize(url,size){return url?url+(url.includes('?')?'&':'?')+'size='+size:'';}
function sampleThumbnail(color){
 const path=color.display?.find(Boolean)||color.detail?.find(Boolean)||color.effect?.find(Boolean);
 return imageSize(path&&(path.startsWith('https://')||path.startsWith('http://')?path:media(path)),'thumb');
}
function coverColorIndex(work,summary){
 const index=work.colors.findIndex(color=>color.id===(summary.coverProductId||work.coverProductId)||
  [...color.display,...color.effect].some(src=>media(src)===summary.cover));
 return index>=0?index:Math.max(0,work.colors.findIndex(color=>color.display.length));
}
function colorView(work,index){
 const color=work.colors[index];
 const sections=imageKinds.map(kind=>{
  const images=color[kind.key].map(media);
  return {...kind,images,previews:images.map(url=>imageSize(url,'view'))};
 }).filter(kind=>kind.images.length);
 return {color,colorIndex:index,sections};
}
function drawerColorView(work,index,bags,previousKind){
 const {color,colorIndex,sections}=colorView(work,index);
 const slides=[];
 const groups=color.effect.length?sections:[...sections,{...effectKind,images:[]}];
 const categories=groups.map(category=>{
  const start=slides.length;
  category.images.forEach((url,index)=>slides.push({url,preview:category.previews[index],category:category.key,index,key:category.key+'-'+index}));
  return {...category,start,thumbs:category.images.map(url=>imageSize(url,'detail-thumb'))};
 });
 const category=categories.find(section=>section.key===previousKind)||categories[0];
 return {color,colorIndex,categories,slides,kind:category?.key||'',images:category?.images||[],thumbs:category?.thumbs||[],
  imageIndex:0,slideIndex:category?.images.length?category.start:0,
  otherColorEffects:!color.effect.length&&work.colors.some(entry=>entry.effect.length),
  inBag:bags.some(item=>item.productId===color.id)};
}
function spotlightMeasure(value,unit){
 const number=Number(value);
 return unit&&Number.isFinite(number)&&number>0?number+unit:'未标注';
}
function spotlightDimensions(width,height){
 const natural=100*Number(height)/Number(width);
 const imageRatio=Number.isFinite(natural)&&natural>0?natural:0;
 return {imageRatio,ratio:Math.min(imageRatio,116)};
}
function spotlightView(value){
 if(!value?.members.length)return null;
 const members=value.members.map(item=>{
  const photos={display:media(item.photos?.display),detail:media(item.photos?.detail)};
  const selected=item.slides?.length?item.slides:spotlightKinds.flatMap(({key})=>{
   const url=item.photos?.[key];
   return url?[{id:key,kind:key,url,cover:item.covers?.[key]}]:[];
  });
  const slides=spotlightKinds.flatMap(({key,title})=>selected.filter(slide=>slide.kind===key)
   .map(slide=>({...slide,title,cover:media(slide.cover||slide.url),url:media(slide.url),
    ...spotlightDimensions(slide.width,slide.height)})));
  return {...item,photos,slides,previews:slides.map(slide=>slide.url),
   compositionLabel:item.composition?.trim()||'未标注',
   weightLabel:spotlightMeasure(item.weight,item.weightUnit),widthLabel:spotlightMeasure(item.width,' cm')};
 });
 const kinds=spotlightKinds.flatMap(kind=>{
  const start=members[0].slides.findIndex(slide=>slide.kind===kind.key);
  return start>=0?[{...kind,start}]:[];
 });
 const fabricName=value.mode==='recommend'?members[0].fabricName:'';
 const title=value.title||fabricName;
 const parts=title.match(/^(.+?)\s*[｜|]\s*(.+)$/);
 const headline=parts?.[2]===fabricName?parts[1]:title;
 const notes=(value.note||'').match(/[^。！？\r\n]+[。！？]*|[。！？]+/g)?.map(line=>line.trim()).filter(Boolean)||[];
 return {...value,headline,subheading:headline===fabricName?'':fabricName,
  notes:notes.map((text,id)=>({id,text})),kinds,selected:0,slideIndex:0,frameIndex:0,members};
}
function comparisonMember(work,color){
 return {productId:color.id,productNo:color.productNo,cardId:work.id,cardNo:work.cardNo,patternNo:work.patternNo,colorNo:color.no,
  fabricId:work.fabricId,fabricName:work.fabricName,composition:work.composition,weight:work.weight,weightUnit:work.weightUnit,
  available:color.available,photos:{display:color.display[0]||null,detail:color.detail[0]||null}};
}
Page({
 data:{
  tab:'home',panel:'',browsePage:'',tabPage:false,nav:[{id:'home',name:'发现'},{id:'works',name:'作品集'},{id:'bag',name:'选样册'},{id:'mine',name:'我的'}],
  featured:[],featuredCoverRatios:{},themes:[],themeSlide:0,spotlight:null,spotlightCue:false,comparison:null,current:0,featuredCards:[],drawer:null,drawerVisible:false,visible:false,active:false,autoplayPaused:false,
 subjects:[],q:'',searchTerm:'',worksSearchFocused:false,themeSearchOpen:false,theme:'',themeTitle:'',fabricTitle:'',filters:emptyFilters(),filterCount:0,filtersOpen:false,filtersVisible:false,showThemeWall:true,works:[],more:false,listLoaded:false,loading:false,
 profile:{...emptyProfile},formFields,bags:[],bagGroups:[],bagProducts:{},removePrompt:null,error:'',orderHistory:[],historyMore:false,errorPhotos:{}
 },
 onLoad(options={}){
  this.viewportWidth=wx.getWindowInfo?wx.getWindowInfo().windowWidth:375;
  const bags=wx.getStorageSync(bagKey);
  this.setBag(Array.isArray(bags)?bags:[]);
  const entry=pendingBrowsePages.get(options.browse);
  if(entry){
   pendingBrowsePages.delete(options.browse);
   return this.loadBrowsePage(entry);
  }
  this.observer=this.createIntersectionObserver();
  wx.nextTick(()=>this.observer.relativeToViewport().observe('#featured-stage',entry=>{this.setData({visible:entry.intersectionRatio>.25});this.autoplay();}));
 },
 onShow(){
  this.hidden=false;
  visibleGalleryPage=this;
  if(!this.data.editId){
   const saved=wx.getStorageSync(bagKey);
   if(Array.isArray(saved))this.syncBrowseBag(saved);
   this.setData({pendingCount:pendingSelection()?.entries?.length||0});
  }
  const receipt=this.deferredReceipt;
  this.deferredReceipt=null;
  if(receipt?.current())this.showSubmissionReceipt(receipt.id,receipt.recovered);
  else this.showQueuedSubmissionReceipt();
  const returning=this.returningFromBrowse;
  this.returningFromBrowse=false;
  this.setData({active:true});this.autoplay();
  if(this.data.tab==='home'&&!this.data.browsePage&&!returning)void this.loadHome();
  if(this.data.tab==='bag'&&!this.data.panel)void this.loadBagThumbnails();
  if(this.reloadMineOnShow&&this.data.tab==='mine'&&!this.data.panel)void this.loadMine();
  this.reloadMineOnShow=false;
 },
 onHide(){
  this.hidden=true;
  this.contactReadVersion=(this.contactReadVersion||0)+1;
  this.reloadMineOnShow=this.data.mineLoading&&!this.data.mineReady;
  if(visibleGalleryPage===this)visibleGalleryPage=null;
  this.setData({active:false,checkingContact:false});
  this.stopCarousel();
 },
 onUnload(){
  this.unloaded=true;
  if(visibleGalleryPage===this)visibleGalleryPage=null;
  this.observer&&this.observer.disconnect();this.stopCarousel();
  this.spotlightObserver?.disconnect();
  clearTimeout(this.drawerEnter);clearTimeout(this.drawerExit);
  this.drawerOpening=false;
  this.pendingDrawer=null;
  this.drawerVersion=(this.drawerVersion||0)+1;
  this.detailVersion=(this.detailVersion||0)+1;
  this.orderVersion=(this.orderVersion||0)+1;
  this.listVersion=(this.listVersion||0)+1;
  this.comparisonVersion=(this.comparisonVersion||0)+1;
  clearTimeout(this.filterEnter);clearTimeout(this.filterExit);clearTimeout(this.fabricSearchTimer);
 },
 openBrowsePage(view,params){
  if(this.openingBrowsePage)return;
  const key=String(++browsePageSequence);
  const {tab,editId,bags}=this.data;
  pendingBrowsePages.set(key,{view,params,tab,editId,bags:editId?bags:null});
  this.openingBrowsePage=true;
  this.returningFromBrowse=true;
  // The same layout is mounted as a separate page so WeChat can restore its opener.
  wx.navigateTo({url:'/pages/gallery/index?browse='+key,events:{bagChanged:bags=>this.syncBrowseBag(bags),orderChanged:order=>{
   this.setData({orderHistory:this.data.orderHistory.map(item=>item.id===order.id?order:item)});
  }},
   fail:()=>{
    pendingBrowsePages.delete(key);
    this.returningFromBrowse=false;
    wx.showToast({title:'暂时无法打开，请重试',icon:'none'});
   },
   complete:()=>{this.openingBrowsePage=false;}
  });
 },
 loadBrowsePage({view,params,tab,editId,bags}){
  if(view==='tab'){
   this.setData({tabPage:true,themes:params.themes});
   return this.activateTab(params.tab,params.worksSearchFocused);
  }
  this.setData({browsePage:view,tab,editId:editId||null});
  if(editId)this.setBag(bags);
  if(view==='detail')return this.loadDetail(params.id,params.productId);
  if(view==='comparison')return this.showComparison(params.source,params.views);
  if(view==='order'){
   wx.setNavigationBarTitle({title:'选样单详情'});
   return this.showOrder(params.order);
  }
  return this.showBrowseList(params);
 },
 showTab(event){this.activateTab(event.currentTarget.dataset.tab);},
 openDiscoverySearch(){this.activateTab('works',true);},
 activateTab(tab,worksSearchFocused=false){
  this.navigationVersion=(this.navigationVersion||0)+1;
  if(this.data.tabPage&&tab==='home'){wx.navigateBack({delta:1});return;}
  if(!this.data.tabPage&&!this.data.browsePage&&tab!=='home'){
   this.openBrowsePage('tab',{tab,worksSearchFocused,themes:this.data.themes});
   return;
  }
  this.dismissRemovePrompt();
  this.stopCarousel();
  if(this.data.filtersOpen)this.closeFilters();
  this.setData({tab,panel:'',drawer:null,receipt:null,companyContactOpen:false,worksSearchFocused,error:'',checkingContact:false});
  this.autoplay();
  if(tab==='home')void this.loadHome();
  if(tab==='works')this.openWorksHome();
  if(tab==='bag'){this.showQueuedSubmissionReceipt();void this.loadBagThumbnails();}
  if(tab==='mine')void this.loadMine();
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 async loadHome(){
  try{
   const response=await request('/home');
   const featured=response.featured.map(enrich);
   const selected=this.data.featured[this.data.current];
   const current=Math.max(0,featured.findIndex(work=>selected&&(work.coverProductId||work.id)===(selected.coverProductId||selected.id)));
   const chosenTheme=this.data.themes[this.data.themeSlide]?.id;
   const themes=response.themes.map(theme=>({...theme,cover:media(theme.cover),paletteStyle:themePaletteStyle(theme.title)}));
   const themeSlide=Math.max(0,themes.findIndex(theme=>theme.id===chosenTheme));
   this.stopCarousel();
   this.featuredCenter=current;
   const covers=new Set(featured.map(item=>item.cover));
   this.featuredLoaded=new Map([...(this.featuredLoaded||[])].filter(([,cover])=>covers.has(cover)));
   const featuredCoverRatios=Object.fromEntries(Object.entries(this.data.featuredCoverRatios).filter(([cover])=>covers.has(cover)));
   this.setData({featured,featuredCoverRatios,themes,themeSlide,spotlight:spotlightView(response.spotlight),current,error:'',
    featuredCards:featuredLayout(featured,current,current,this.featuredLoaded)},()=>this.watchSpotlightCue());
   this.autoplay();
  }catch(error){this.setData({error:message(error)});}
 },
 resetSearch(){this.setData({theme:'',themeTitle:'',themeSearchOpen:false,fabricTitle:'',q:'',searchTerm:'',filters:emptyFilters(),filterCount:0,works:[],more:false,listLoaded:false,worksError:'',worksAppendFailed:false});},
 openWorksHome(){
  this.listVersion=(this.listVersion||0)+1;
  this.resetSearch();
  this.setData({showThemeWall:true,loading:false,error:''});
  if(!this.data.themes.length)void this.loadHome();
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 themeChanged(event){
  if(event.detail.source==='touch')this.setData({themeSlide:event.detail.current});
 },
 locateTheme(event){
  const index=this.data.themes.findIndex(theme=>theme.id===event.currentTarget.dataset.id);
  if(index<0)return;
  this.setData({themeSlide:index},()=>wx.pageScrollTo({selector:'#home-theme-heading',duration:320}));
 },
 openTheme(event){
  const {id,title}=event.currentTarget.dataset;
  this.openBrowseList({theme:id,themeTitle:title});
 },
 openSpotlightWork(){
  const member=this.data.spotlight?.members[0];
  if(member)this.openWorkDetail(member.cardId,member.productId);
 },
 watchSpotlightCue(){
  this.spotlightObserver?.disconnect();
  this.spotlightObserver=null;
  if(this.data.spotlight?.mode!=='recommend'||this.data.spotlightCue||this.unloaded)return;
  const observer=this.createIntersectionObserver({thresholds:[0.5]});
  this.spotlightObserver=observer;
  observer.relativeToViewport().observe('#spotlight-more',({intersectionRatio})=>{
   if(this.spotlightObserver!==observer||intersectionRatio<0.5)return;
   observer.disconnect();
   this.spotlightObserver=null;
   this.setData({spotlightCue:true});
  });
 },
 openSpotlightFabric(){
  const fabric=this.data.spotlight?.members[0];
  if(!fabric)return;
  this.openBrowseList({filters:{tags:{},fabrics:{[fabric.fabricId]:fabric.fabricName}},filterCount:1,fabricTitle:fabric.fabricName});
 },
 openBrowseList(params){
  if(!this.data.editId){this.openBrowsePage('list',params);return;}
  this.stopCarousel();this.resetSearch();void this.showBrowseList(params);
  this.autoplay();wx.pageScrollTo({scrollTop:0,duration:0});
 },
 showBrowseList(params){
  this.setData({tab:'works',showThemeWall:false,...params});
  return this.loadWorks(false);
 },
 openFilters(){
  if(this.data.filtersOpen)return;
  this.setData({filtersOpen:true,filtersVisible:false,fabricQuery:'',fabricOptions:[],fabricsMore:false},()=>{
   this.filterEnter=setTimeout(()=>{if(!this.filterExit)this.setData({filtersVisible:true});},24);
  });
  this.setFilterDraft(this.data.filters);
  if(!this.data.subjects.length)void this.loadSubjects();
  void this.findFabrics();
 },
 closeFilters(){this.finishFilters(false);},
 finishFilters(apply){
  if(!this.data.filtersOpen||this.filterExit)return;
  clearTimeout(this.filterEnter);clearTimeout(this.fabricSearchTimer);
  this.fabricSearchVersion=(this.fabricSearchVersion||0)+1;
  const {draftFilters,draftCount}=this.data;
  this.setData({filtersVisible:false});
  this.filterExit=setTimeout(()=>{
   this.filterExit=null;
   this.setData({filtersOpen:false,fabricsLoading:false},()=>{
    if(apply&&this.data.tab==='works'&&!this.data.panel)this.showFilterResults(draftFilters,draftCount);
   });
  },drawerDuration);
 },
 showFilterResults(filters,filterCount){
  const {q,editId,browsePage}=this.data;
  const searchTerm=q.trim();
  if(!searchTerm&&!filterCount){this.openWorksHome();return;}
  const params={q,searchTerm,filters,filterCount,theme:'',themeTitle:'',fabricTitle:''};
  if(editId||browsePage==='filters'){
   void this.showBrowseList(params);
   return;
  }
  this.openBrowsePage('filters',params);
 },
 async loadSubjects(){
  if(this.data.subjectsLoading)return;
  this.setData({subjectsLoading:true,subjectsError:''});
  try{this.setData({subjects:await request('/tags')});}
  catch(error){this.setData({subjectsError:message(error)});}
  finally{this.setData({subjectsLoading:false});}
 },
 fabricQueryInput(event){
  clearTimeout(this.fabricSearchTimer);
  this.fabricSearchVersion=(this.fabricSearchVersion||0)+1;
  this.setData({fabricQuery:event.detail.value,fabricOptions:[],fabricsMore:false,fabricsError:'',fabricsLoading:true});
  this.fabricSearchTimer=setTimeout(()=>this.findFabrics(),fabricSearchDelay);
 },
 findFabrics(){
  clearTimeout(this.fabricSearchTimer);
  if(this.data.filtersOpen&&!this.filterExit)void this.loadFabricOptions(false);
 },
 moreFabrics(){void this.loadFabricOptions(true);},
 async loadFabricOptions(append){
  if(append&&this.data.fabricsLoading)return;
  const version=(this.fabricSearchVersion||0)+1;
  this.fabricSearchVersion=version;
  const page=append?this.fabricPage+1:1;
  const q=append?this.fabricSearchQuery:this.data.fabricQuery.trim();
  this.setData({fabricsLoading:true,fabricsError:'',...(append?{}:{fabricOptions:[],fabricsMore:false})});
  try{
   const result=await request('/fabrics?q='+encodeURIComponent(q)+'&page='+page);
   if(this.fabricSearchVersion!==version)return;
   this.fabricPage=page;this.fabricSearchQuery=q;
   this.setData({fabricOptions:(append?this.data.fabricOptions:[]).concat(result.items),fabricsMore:result.more});
  }catch(error){if(this.fabricSearchVersion===version)this.setData({fabricsError:message(error)});}
  finally{if(this.fabricSearchVersion===version)this.setData({fabricsLoading:false});}
 },
 setFilterDraft(draftFilters){
  const chosenFabrics=Object.entries(draftFilters.fabrics).map(([id,name])=>({id,name}));
  this.setData({draftFilters,chosenFabrics,draftCount:filterCount(draftFilters)});
 },
 toggleFilter(event){
  const {group,id,name}=event.currentTarget.dataset;
  const draft=this.data.draftFilters;
  const values={...draft[group]};
  if(values[id])delete values[id];
  else values[id]=name;
  this.setFilterDraft({...draft,[group]:values});
 },
 resetFilters(){this.setFilterDraft(emptyFilters());},
 applyFilters(){this.finishFilters(true);},
 searchInput(event){this.setData({q:event.detail.value});},
 blurWorksSearch(){if(this.data.worksSearchFocused)this.setData({worksSearchFocused:false});},
 toggleThemeSearch(){
  if(!this.data.theme)return;
  const open=!this.data.themeSearchOpen;
  this.setData({themeSearchOpen:open,worksSearchFocused:open,q:this.data.searchTerm});
 },
 clearThemeSearch(){
  if(!this.data.theme)return;
  this.setData({q:''});
  if(this.data.searchTerm)return this.applySearch();
 },
 search(){this.blurWorksSearch();return this.applySearch();},
 applySearch(){
  const searchTerm=this.data.q.trim();
  if(this.data.theme){
   this.setData({q:searchTerm,searchTerm});
   wx.pageScrollTo({scrollTop:0,duration:0});
   return this.loadWorks(false);
  }
  if(!searchTerm&&!this.data.filterCount){this.openWorksHome();return;}
  this.setData({searchTerm,theme:'',themeTitle:''});
  return this.loadWorks(false);
 },
 retryWorks(){return this.loadWorks(Boolean(this.data.worksAppendFailed));},
 async loadWorks(append){
  if(append&&this.data.loading)return;
  const version=(this.listVersion||0)+1;this.listVersion=version;
  const page=append?this.pageNumber+1:1;
  if(!append)this.setData({showThemeWall:false,works:[],more:false,listLoaded:false});
  this.setData({loading:true,worksError:'',worksAppendFailed:false});
  try{
   const tags=Object.keys(this.data.filters.tags);
   const theme=this.data.theme?'&theme='+this.data.theme:'';
   const fabrics=Object.keys(this.data.filters.fabrics);
   const result=await request('/works?page='+page+'&q='+encodeURIComponent(this.data.searchTerm)+theme+
    (tags.length?'&tags='+tags.join(','):'')+(fabrics.length?'&fabrics='+fabrics.join(','):''));
   if(version!==this.listVersion)return;
   this.pageNumber=page;
   this.setData({works:(append?this.data.works:[]).concat(result.items.map(enrich)),more:result.more,listLoaded:true});
  }catch(error){if(version===this.listVersion)this.setData({worksError:message(error),worksAppendFailed:append});}
  finally{if(version===this.listVersion)this.setData({loading:false});}
 },
 onReachBottom(){
  if(this.data.panel||this.data.drawer||this.data.filtersOpen)return;
  if(this.data.tab==='works'&&this.data.more&&!this.data.worksError)void this.loadWorks(true);
  if(this.data.tab==='mine'&&this.data.historyMore&&!this.data.historyError)void this.loadHistory(true);
 },
 autoplay(){
  clearTimeout(this.autoplayTimer);
  if(this.data.tab!=='home'||!this.data.active||!this.data.visible||this.data.drawer||this.data.panel||
   this.data.autoplayPaused||this.gesture||this.carouselTurn||this.data.featured.length<2)return;
  this.autoplayTimer=setTimeout(()=>{
   const direction=this.data.featured.length===2&&this.data.current===1?-1:1;
   this.turnCarousel(direction);
  },autoplayDelay);
 },
 paintCarousel(anchor,position,moving){
  this.featuredLoaded??=new Map();
  this.setData({featuredCards:featuredLayout(this.data.featured,anchor,position,this.featuredLoaded),featuredMoving:moving});
 },
 measureFeaturedCover(event){
  const src=event.currentTarget.dataset.src;
  if(!src||!this.data.featured.some(work=>work.cover===src))return;
  const ratio=event.detail.width/event.detail.height;
  const frameRatio=Number.isFinite(ratio)&&ratio>0?ratio:.77;
  if(this.data.featuredCoverRatios[src]===frameRatio)return;
  this.setData({featuredCoverRatios:{...this.data.featuredCoverRatios,[src]:frameRatio}});
 },
 finishCarouselTurn(resume=true){
  clearTimeout(this.carouselTimer);
  const turn=this.carouselTurn;
  if(!turn)return;
  this.carouselTurn=null;
  this.featuredCenter=turn.target;
  this.paintCarousel(turn.target,turn.target,false);
  if(resume)this.autoplay();
 },
 stopCarousel(){
  clearTimeout(this.autoplayTimer);
  clearTimeout(this.dragFrameTimer);
  this.dragFrameTimer=null;
  if(this.gesture?.axis==='horizontal'){
   const {anchor}=this.gesture;
   this.paintCarousel(anchor,anchor,false);
  }
  this.gesture=null;
  this.finishCarouselTurn(false);
 },
 turnCarousel(direction){
  const anchor=this.featuredCenter??this.data.current;
  const length=this.data.featured.length;
  const target=nextPosition(anchor,direction,length);
  this.carouselTurn={target};
  this.setData({current:cardIndex(target,length)});
  this.paintCarousel(anchor,target,true);
  this.autoplay();
  this.carouselTimer=setTimeout(()=>this.finishCarouselTurn(),turnDuration+35);
 },
 carouselTouchStart(event){
  const touch=event.touches[0];
  if(!touch||event.touches.length!==1)return;
  if(this.data.featured.length<2)return;
  this.gesture={anchor:this.featuredCenter??this.data.current,x:touch.clientX,y:touch.clientY,started:Date.now(),axis:this.carouselTurn?'settling':''};
  this.autoplay();
 },
 carouselTouchMove(event){
  const gesture=this.gesture,touch=event.touches[0];
  if(!gesture||!touch||event.touches.length!==1)return;
  const x=touch.clientX-gesture.x,y=touch.clientY-gesture.y;
  if(!gesture.axis&&Math.max(Math.abs(x),Math.abs(y))>=6){
   gesture.axis=Math.abs(x)>Math.abs(y)*1.12?'horizontal':'vertical';
  }
  if(gesture.axis!=='horizontal')return;
  gesture.position=dragPosition(gesture.anchor,x,this.viewportWidth||375,this.data.featured.length);
  if(this.dragFrameTimer)return;
  this.dragFrameTimer=setTimeout(()=>{
   this.dragFrameTimer=null;
   if(this.gesture===gesture)this.paintCarousel(gesture.anchor,gesture.position,false);
  },16);
 },
 carouselTouchEnd(event){
  const gesture=this.gesture;
  if(!gesture)return;
  clearTimeout(this.dragFrameTimer);
  this.dragFrameTimer=null;
  this.gesture=null;
  if(gesture.axis==='settling'){
   const touch=event.changedTouches[0];
   if(touch&&Math.max(Math.abs(touch.clientX-gesture.x),Math.abs(touch.clientY-gesture.y))>=8)this.ignoreTapUntil=Date.now()+220;
  }
  if(gesture.axis!=='horizontal'){this.autoplay();return;}
  const x=(event.changedTouches[0]?.clientX??gesture.x)-gesture.x;
  this.ignoreTapUntil=Date.now()+280;
  const direction=event.type==='touchcancel'?0:swipeDirection(x,Date.now()-gesture.started,this.viewportWidth||375);
  this.turnCarousel(direction);
 },
 toggleAutoplay(){
  this.setData({autoplayPaused:!this.data.autoplayPaused});
  this.autoplay();
 },
 async openFeatured(event){
  if(Date.now()<(this.ignoreTapUntil||0)||this.data.drawer)return;
  const index=Number(event.currentTarget.dataset.index);
  const work=this.data.featured[index];
  if(!work)return;
  this.finishCarouselTurn(false);
  this.drawerOpening=true;
  this.setData({drawer:{work,loading:true},drawerVisible:true,drawerTall:false,error:''},()=>{
   if(!this.drawerOpening)return;
   this.drawerEnter=setTimeout(()=>{
    this.drawerEnter=null;
    this.drawerOpening=false;
    if(this.pendingDrawer){
     this.setData({drawer:this.pendingDrawer});
     this.pendingDrawer=null;
    }
   },detailOpenDuration+detailPaintBuffer);
  });
  if(index!==this.data.current){
   const offset=Number(event.currentTarget.dataset.slot)-(this.featuredCenter??this.data.current);
   if(offset)this.turnCarousel(offset);
  }
  this.autoplay();
  await this.loadDrawer(work);
 },
 async loadDrawer(summary){
  const version=(this.drawerVersion||0)+1;
  this.drawerVersion=version;
  if(!this.data.drawer.loading)this.setData({drawer:{work:summary,loading:true}});
  let updatedDrawer;
  try{
   const work=await request('/works/'+summary.id+'?fabrics=1');
   if(!work.colors.length)throw new Error('not_found');
   const index=summary.coverProductId?work.colors.findIndex(color=>color.id===summary.coverProductId):coverColorIndex(work,summary);
   if(index<0)throw new Error('not_found');
   updatedDrawer={work,fabrics:work.fabrics??[],...drawerColorView(work,index,this.data.bags)};
  }catch(error){
   updatedDrawer={work:summary,error:message(error)};
  }
  if(this.drawerVersion!==version||!this.data.drawerVisible)return;
  // Mount the image swiper after the sheet has finished moving.
  if(this.drawerOpening)this.pendingDrawer=updatedDrawer;
  else this.setData({drawer:updatedDrawer});
 },
 retryDrawer(){void this.loadDrawer(this.data.drawer.work);},
 async drawerFabric(event){
  const drawer=this.data.drawer;
  const id=event.currentTarget.dataset.id;
  if(!drawer?.color||drawer.loadingFabric||id===drawer.work.id||!drawer.fabrics.some(fabric=>fabric.id===id))return;
  const version=++this.drawerVersion;
  const active=()=>this.drawerVersion===version&&this.data.drawerVisible&&this.data.drawer?.work.id===drawer.work.id;
  this.setData({'drawer.loadingFabric':true,'drawer.fabricError':''});
  try{
   const work=await request('/works/'+id);
   if(!active())return;
   if(!work.colors.length)throw new Error('not_found');
   const sameColor=work.colors.findIndex(color=>color.no===drawer.color.no);
   const index=sameColor>=0?sameColor:coverColorIndex(work,work);
   this.setData({drawer:{work,fabrics:drawer.fabrics,...drawerColorView(work,index,this.data.bags,drawer.kind)}});
  }catch(error){
   if(active())this.setData({'drawer.loadingFabric':false,'drawer.fabricError':message(error)});
  }
 },
 drawerColor(event){
  const drawer=this.data.drawer;
  if(drawer.loadingFabric)return;
  const {work,kind}=drawer;
  const index=Number(event.currentTarget.dataset.index);
  this.setData({drawer:{...drawer,...drawerColorView(work,index,this.data.bags,kind)}});
 },
 drawerKind(event){
  const drawer=this.data.drawer;
  const category=drawer.categories.find(item=>item.key===event.currentTarget.dataset.key);
  if(category&&category.key!==drawer.kind)this.selectDrawerImage(category,0);
 },
 drawerImage(event){
  const drawer=this.data.drawer;
  const index=Number(event.currentTarget.dataset.index);
  const category=drawer.categories.find(item=>item.key===drawer.kind);
  if(category?.images[index])this.selectDrawerImage(category,index);
 },
 selectDrawerImage(category,index){
  const changes={'drawer.imageIndex':index,'drawer.slideIndex':category.images.length?category.start+index:0};
  if(category.key!==this.data.drawer.kind){
   changes['drawer.kind']=category.key;
   changes['drawer.images']=category.images;
   changes['drawer.thumbs']=category.thumbs;
  }
  this.setData(changes);
 },
 drawerSlide(event){
  const {current,source}=event.detail;
  const drawer=this.data.drawer;
  if(source!=='touch'||!drawer?.images?.length||event.currentTarget.dataset.color!==drawer.color.id)return;
  const slide=drawer.slides[current];
  const category=drawer.categories.find(item=>item.key===slide?.category);
  if(category)this.selectDrawerImage(category,slide.index);
 },
 blockDrawerScroll(){},
 drawerSize(){this.setData({drawerTall:!this.data.drawerTall});},
 drawerTouch(event){this.drawerY=event.changedTouches[0]?.clientY;},
 drawerRelease(event){
  const distance=(event.changedTouches[0]?.clientY??this.drawerY)-this.drawerY;
  if(distance>45){if(this.data.drawerTall)this.setData({drawerTall:false});else this.closeDrawer();}
  if(distance< -45)this.setData({drawerTall:true});
 },
 closeDrawer(){
  if(!this.data.drawerVisible)return;
  clearTimeout(this.drawerEnter);
  this.drawerOpening=false;
  this.pendingDrawer=null;
  this.drawerVersion=(this.drawerVersion||0)+1;
  this.setData({drawerVisible:false},()=>{
   this.drawerExit=setTimeout(()=>{
    this.drawerExit=null;
    this.setData({drawer:null});
    this.autoplay();
   },detailCloseDuration+detailPaintBuffer);
  });
 },
 drawerSample(){
  const {work,color,inBag,loadingFabric}=this.data.drawer;
  if(loadingFabric||inBag||!color.available)return;
  this.addColors(work,[color]);
 },
 spotlightChange(event){
  const {index,slide}=event.currentTarget.dataset;
  const current=this.data.spotlight;
  if(!current)return;
  if(current.members[index])this.setData({'spotlight.selected':Number(index)});
  if(current.members[current.selected].slides[slide])this.setData({'spotlight.slideIndex':Number(slide)});
 },
 spotlightSlide(event){
  const {current,source}=event.detail;
  const story=this.data.spotlight;
  if(source==='touch'&&story?.members[story.selected].slides[current])this.setData({'spotlight.slideIndex':current});
 },
 spotlightSettled(event){
  const current=event.detail.current;
  if(current===this.data.spotlight?.slideIndex)this.setData({'spotlight.frameIndex':current});
 },
 spotlightPhotoLoaded(event){
  const {product,photo}=event.currentTarget.dataset;
  const story=this.data.spotlight;
  const member=story?.members.find(item=>item.productId===product);
  const slide=member?.slides.find(item=>item.id===photo);
  if(!slide||slide.ratio)return;
  const dimensions=spotlightDimensions(event.detail.width,event.detail.height);
  if(!dimensions.ratio)return;
  this.setData({'spotlight.members':story.members.map(item=>item===member
   ?{...item,slides:item.slides.map(entry=>entry===slide?{...entry,...dimensions}:entry)}:item)});
 },
 spotlightSample(){
  const value=this.data.spotlight;
  this.addMemberSample(value?.members[value.selected]);
 },
 addMemberSample(member){
  if(!member?.available||this.data.bags.some(item=>item.productId===member.productId))return;
  this.addColors({id:member.cardId,cardNo:member.cardNo,patternNo:member.patternNo,fabricName:member.fabricName},
   [{id:member.productId,productNo:member.productNo,no:member.colorNo,display:[member.photos.display||member.photos.detail]}]);
 },
 drawerCompare(){const {work,color,loadingFabric}=this.data.drawer;if(!loadingFabric)this.startComparison(work,color);},
 compareWork(){this.startComparison(this.data.work,this.data.color);},
 startComparison(work,color){
  const views=imageKinds.filter(item=>color.comparisonViews?.includes(item.key));
  if(!views.length)return;
  const source=comparisonMember(work,color);
  this.openBrowsePage('comparison',{source,views});
 },
 showComparison(source,views){
  this.compareSource=source;
  this.setData({panel:'comparison',drawer:null,comparison:{views,view:views[0].key,members:[],more:false,error:'',loading:false}});
  this.autoplay();wx.pageScrollTo({scrollTop:0,duration:0});
  return this.loadComparison(views[0].key);
 },
 async loadComparison(view,append=false){
  if(append&&this.data.comparison.loading)return;
  const source=this.compareSource;
  const page=append?this.comparisonPage+1:1;
  const version=(this.comparisonVersion||0)+1;
  this.comparisonVersion=version;
  const before=this.data.comparison;
  const active=()=>source===this.compareSource&&version===this.comparisonVersion;
  this.setData({comparison:{...before,view,members:append?before.members:[],more:append&&before.more,error:'',loading:true}});
  try{
   const result=await request('/works/'+source.cardId+'/bottoms?product='+source.productId+'&view='+view+'&page='+page);
   if(!active())return;
   this.comparisonPage=page;
   const raw=append?result.items:result.items.length?[source,...result.items]:[];
   const members=raw.map(member=>{
    const photo=media(member.photos[view]);
    return {...member,photo,preview:imageSize(photo,'view')};
   });
   this.setData({comparison:{...before,view,members:(append?before.members:[]).concat(members),more:result.more,error:'',loading:false}});
  }catch(error){
   if(active())this.setData({comparison:{...this.data.comparison,error:message(error),loading:false}});
  }
 },
 retryComparison(){const {view,members}=this.data.comparison;void this.loadComparison(view,Boolean(members.length));},
 moreComparison(){void this.loadComparison(this.data.comparison.view,true);},
 comparisonView(event){
  const {view}=event.currentTarget.dataset;
  if(view!==this.data.comparison.view)void this.loadComparison(view);
 },
 comparisonSample(event){
  this.addMemberSample(this.data.comparison.members.find(member=>member.productId===event.currentTarget.dataset.id));
 },
 openWork(event){return this.openWorkDetail(event.currentTarget.dataset.id);},
 openWorkDetail(id,productId){
  this.openBrowsePage('detail',{id,productId});
 },
 async loadDetail(id,productId=''){
  const version=(this.detailVersion||0)+1;this.detailVersion=version;
  this.setData({panel:'detail',work:null,error:'',loadingDetail:true,requestedWork:id,requestedProduct:productId},()=>{
   wx.pageScrollTo({scrollTop:0,duration:0});
  });
  this.autoplay();
  try{
   if(!id)throw new Error('sample_color_unavailable');
   const work=enrich(await request('/works/'+id));
   if(this.detailVersion!==version||this.data.panel!=='detail')return;
   if(!work.colors.length)throw new Error('not_found');
   const index=productId?work.colors.findIndex(color=>color.id===productId):coverColorIndex(work,work);
   if(index<0)throw new Error('sample_color_unavailable');
   this.setData({work,...colorView(work,index),loadingDetail:false});
  }catch(error){if(this.detailVersion===version&&this.data.panel==='detail')this.setData({error:message(error),loadingDetail:false});}
 },
 retryDetail(){return this.loadDetail(this.data.requestedWork,this.data.requestedProduct);},
 onPageScroll(event){this.scrollTop=event.scrollTop;},
 back(){
  this.navigationVersion=(this.navigationVersion||0)+1;
  if(this.data.browsePage){wx.navigateBack({delta:1});return;}
  this.setData({panel:'',error:'',checkingContact:false},()=>{
   wx.pageScrollTo({scrollTop:0,duration:0});
  });
  this.autoplay();
 },
 viewColor(event){this.setData(colorView(this.data.work,Number(event.currentTarget.dataset.index)));},
 detailSample(){
  const {work,color,bagProducts}=this.data;
  if(color.available&&!bagProducts[color.id])this.addColors(work,[color]);
 },
 imagePreview(event){
  const {src:display,preview}=event.currentTarget.dataset;
  const src=preview||display;
  const urls=event.currentTarget.dataset.images;
  wx.previewImage({current:src,urls:Array.isArray(urls)?urls:[src],showmenu:false});
 },
 imageError(event){
  const src=event.currentTarget.dataset.src;
  if(!src)return;
  this.setData({errorPhotos:{...this.data.errorPhotos,[src]:true}});
 },
 retryImage(event){
  const errors={...this.data.errorPhotos};
  delete errors[event.currentTarget.dataset.src];
  this.setData({errorPhotos:errors});
 },
 addColors(work,colors){
  const picks=colors.filter(color=>!this.data.bagProducts[color.id]).map(color=>({
   productId:color.id,cardId:work.id,cardNo:work.cardNo,patternNo:work.patternNo,fabricName:work.fabricName,colorNo:color.no,
   productNo:color.productNo||'',thumbnail:sampleThumbnail(color),selectionKey:localKey()
  }));
  if(!picks.length)return;
  const final=[...new Map([...this.data.bags,...picks].map(item=>[item.productId,item])).values()];
  this.saveBag(final);
  wx.showToast({title:'已加入选样册',icon:'success'});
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
 setBag(bags){this.setData({bags,bagGroups:bagGroups(bags),bagProducts:Object.fromEntries(bags.map(item=>[item.productId,true]))});},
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
  const pending=new Set(this.data.bags.filter(needsThumbnail).map(item=>item.cardId));
  const loading=this.bagPhotoLoads??=new Set();
  await Promise.all([...pending].map(async cardId=>{
   if(loading.has(cardId))return;
   loading.add(cardId);
   try{
    const work=await request('/works/'+cardId);
    if(this.unloaded||this.data.tab!=='bag'||this.data.panel||this.data.editId!==editId)return;
    const colors=new Map(work.colors.map(color=>[color.id,color]));
    const errors={...this.data.errorPhotos};
    let updated=false;
    const bags=this.data.bags.map(item=>{
     if(item.cardId!==cardId||!needsThumbnail(item))return item;
     const color=colors.get(item.productId);
     const thumbnail=color&&sampleThumbnail(color);
     if(!thumbnail)return item;
     if(item.thumbnail)delete errors[item.thumbnail];
     updated=true;
     return {...item,productNo:color.productNo||item.productNo||'',thumbnail};
    });
    if(updated){
     this.setData({errorPhotos:errors});
     if(this.data.active)this.saveBag(bags);else this.setBag(bags);
    }
   }catch{}finally{loading.delete(cardId);}
  }));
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
  const version=(this.contactReadVersion||0)+1;this.contactReadVersion=version;
  const current=()=>sameView()&&this.contactReadVersion===version;
  this.setData({checkingContact:true,error:'',pendingCount});
  try{
   const profile={...emptyProfile,...await privateRequest('/profile')};
   if(!current())return;
   const complete=formFields.every(field=>!field.required||String(profile[field.key]||'').trim());
   this.setData({profile,panel:'contact',formPurpose:'submit',contactComplete:complete,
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
   if(!current())return;
   if(this.data.formPurpose==='submit')await this.begin();
   else{this.setData({panel:''});await this.loadMine();}
  }catch(error){if(current())this.setData({error:message(error)});}
  finally{if(!this.unloaded)this.setData({submitting:false});}
 },
 updateField(event){
  const {key,editing}=event.currentTarget.dataset;
  const correction=this.data.contactInvalid===key?{contactInvalid:'',error:''}:{};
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
  let draft=pendingSelection();
  if(!draft?.entries?.length){
   const entries=this.data.bags.map(item=>({productId:item.productId,key:selectionKey(item)}));
   if(!entries.length)return;
   draft={entries,requestId:localKey()};
  }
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
  const saved=wx.getStorageSync(bagKey);
  const sent=new Map(draft.entries.map(item=>[item.productId,item.key]));
  const bags=(Array.isArray(saved)?saved:[]).filter(item=>sent.get(item.productId)!==selectionKey(item));
  wx.setStorageSync(bagKey,bags);
  wx.removeStorageSync(draftKey);
  const target=current()?this:visibleGalleryPage;
  if(target&&!target.data.editId){target.syncBrowseBag(bags);target.setData({pendingCount:0});}
  if(current())this.showSubmissionReceipt(id,recovered);
  else if(current(true))this.deferredReceipt={id,recovered,current};
  else queuedSelectionReceipt={id,recovered};
 },
 showQueuedSubmissionReceipt(){
  if(!queuedSelectionReceipt||this.data.tab!=='bag'||this.data.panel)return false;
  const {id,recovered}=queuedSelectionReceipt;
  this.showSubmissionReceipt(id,recovered);
  return true;
 },
 showSubmissionReceipt(id,recovered){
  queuedSelectionReceipt=null;
  this.setData({panel:'',receipt:id||true,receiptRecovered:recovered});
  wx.pageScrollTo({scrollTop:0,duration:0});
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
   const result=await privateRequest('/selections?page='+page);
   if(!current())return;
   this.historyPage=page;
   this.setData({orderHistory:(append?this.data.orderHistory:[]).concat(result.items),historyMore:result.more,historyLoaded:true});
  }catch(error){if(current())this.setData({historyError:message(error),historyAppendFailed:append});}
  finally{if(current())this.setData({historyLoading:false});}
 },
 retryHistory(){return this.loadHistory(Boolean(this.data.historyAppendFailed));},
 editProfile(){
  this.setData({panel:'contact',formPurpose:'profile',contactInvalid:'',contactFocused:'',error:''});
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 openOrder(event){
  const order=this.data.orderHistory.find(item=>item.id===event.currentTarget.dataset.id);
  if(order)this.openBrowsePage('order',{order});
 },
 async showOrder(order){
  const version=(this.orderVersion||0)+1;this.orderVersion=version;
  const summary={...order,items:order.items.map(item=>({...item,thumbnail:''}))};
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
});
