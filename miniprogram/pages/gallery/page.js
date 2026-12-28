const {message}=require('./feedback');
const {withColorNumbers,imageKinds,spotlightKinds,effectKind,enrich,imageSize,coverColorIndex,colorView}=require('./media');
const {works,emptyFilters}=require('./works');
const {selection,bagKey,emptyProfile,formFields}=require('./selection');
const history=require('./history');
const recent=require('./recent');
const browseRoutes={"list":"works","filters":"works","detail":"work","comparison":"bottoms","order":"selection-order"};
const {request,media}=require('../../lib/transport');
const {cardIndex,nextPosition,featuredLayout,dragPosition,swipeDirection}=require('../../lib/gallery-carousel');
const {themePaletteStyle}=require('../../lib/theme-palette');
const turnDuration=460;
const detailOpenDuration=320;
const detailCloseDuration=260;
const detailPaintBuffer=24;
const autoplayDelay=4400;
const shareMenus=['shareAppMessage','shareTimeline'];
const discoveryShareTitle='歌朗印花面料｜原创女装印花展厅';
const pendingBrowsePages=new Map();
let browsePageSequence=0;
function drawerColorView(work,index,bags,previousKind){
 const {color,colorIndex,sections}=colorView(work,index);
 const slides=[];
 const groups=!sections.length||color.effect.length?sections:[...sections,{...effectKind,images:[]}];
 const categories=groups.map(category=>{
  const start=slides.length;
  category.images.forEach((url,index)=>slides.push({url,preview:category.previews[index],category:category.key,index,key:category.key+'-'+index}));
  return {...category,start,thumbs:category.images.map(url=>imageSize(url,'detail-thumb'))};
 });

 const category=categories.find(section=>section.key===previousKind)||categories[0];
 return {color,colorIndex,categories,slides,kind:category?.key||'',images:category?.images||[],thumbs:category?.thumbs||[],imageCount:category?.images.length||0,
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
module.exports=function createGalleryPage(route){
 return {
 ...works,...selection,...history,...recent,
 ...(route==='gallery'?{
  onShareAppMessage(){return {title:discoveryShareTitle,path:'/pages/gallery/index',imageUrl:'/assets/discovery-share-chat.png'};},
  onShareTimeline(){return {title:discoveryShareTitle,imageUrl:'/assets/discovery-share-timeline.png'};}
 }:{}),
 data:{
  pageRoute:route,
  tab:'home',panel:'',browsePage:'',tabPage:false,
  nav:[{id:'home',name:'发现'},{id:'works',name:'作品集'},{id:'bag',name:'选样册'},{id:'mine',name:'我的'}],
  featured:[],featuredCoverRatios:{},themes:[],themeSlide:0,spotlight:null,spotlightCue:false,comparison:null,current:0,featuredCards:[],drawer:null,drawerVisible:false,visible:false,active:false,autoplayPaused:false,
 subjects:[],q:'',searchTerm:'',worksSearchFocused:false,themeSearchOpen:false,theme:'',themeTitle:'',fabricTitle:'',filters:emptyFilters(),filterCount:0,filtersOpen:false,filtersVisible:false,showThemeWall:true,works:[],more:false,listLoaded:false,loading:false,homeLoading:false,
 profile:{...emptyProfile},formFields,bags:[],bagProducts:{},removePrompt:null,error:'',orderHistory:[],historyMore:false,errorPhotos:{}
 },
 onLoad(options={}){
  this.viewportWidth=wx.getWindowInfo?wx.getWindowInfo().windowWidth:375;
  const bags=wx.getStorageSync(bagKey);
  this.setBag(Array.isArray(bags)?bags:[]);
  const entry=pendingBrowsePages.get(options.browse);
  if(entry&&(route==='gallery'||browseRoutes[entry.view]===route)){
   pendingBrowsePages.delete(options.browse);
   return this.loadBrowsePage(entry);
  }
  if(route!=='gallery'){
   this.setData({browsePage:route,panel:'missingRoute'});
   return;
  }
  this.observer=this.createIntersectionObserver();
  wx.nextTick(()=>this.observer.relativeToViewport().observe('#featured-stage',entry=>{this.setData({visible:entry.intersectionRatio>.25});this.autoplay();}));
 },
 onShow(){
  this.hidden=false;
  this.refreshRecent();
  this.tabReturning=false;
  this.selectionShown();
  if(route==='gallery'&&wx.getEnterOptionsSync?.()?.scene!==1154){
   if(this.data.tab==='home'&&!this.data.tabPage)wx.showShareMenu?.({menus:shareMenus});
   else wx.hideShareMenu?.({menus:shareMenus});
  }
  const returning=this.returningFromBrowse;
  this.returningFromBrowse=false;
  this.setData({active:true});this.autoplay();
  if(this.data.tab==='home'&&!this.data.browsePage&&!returning)void this.loadHome();
  if(this.data.tab==='bag'&&!this.data.panel)void this.loadBagThumbnails();
  if(this.reloadMineOnShow&&this.data.tab==='mine'&&!this.data.panel)void this.loadMine();
  this.reloadMineOnShow=false;
 },
 onHide(){
  this.finishRecent();
  this.hidden=true;
  this.contactReadVersion=(this.contactReadVersion||0)+1;
  this.reloadMineOnShow=this.data.mineLoading&&!this.data.mineReady;
  this.selectionHidden();
  this.setData({active:false,checkingContact:false});
  this.stopCarousel();
 },
 onUnload(){
  this.finishRecent();
  this.unloaded=true;
  this.selectionHidden();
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
 openBrowsePage(view,params,onOpened){
  if(this.openingBrowsePage||pendingBrowsePages.has(this.pendingTabKey))return;
  const key=String(++browsePageSequence);
  const {tab,editId,bags}=this.data;
  pendingBrowsePages.set(key,{view,params,tab,editId,bags:editId?bags:null});
  this.openingBrowsePage=true;
  this.returningFromBrowse=true;
  if(view==='tab')this.pendingTabKey=key;
  const path=browseRoutes[view]||'gallery';
  wx.navigateTo({url:'/pages/'+path+'/index?browse='+key,events:{bagChanged:bags=>this.syncBrowseBag(bags),orderChanged:order=>{
   this.setData({orderHistory:this.data.orderHistory.map(item=>item.id===order.id?this.orderSummary(order):item)});
  }},
   success:()=>onOpened?.(),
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
  if(view==='recent'){
   wx.setNavigationBarTitle({title:'最近浏览'});
   this.setData({panel:'recent'});
   return this.refreshRecent();
  }
  if(view==='detail')return this.loadDetail(params.id,params.productId);
  if(view==='comparison')return this.showComparison(params.source,params.views);
  if(view==='order'){
   wx.setNavigationBarTitle({title:'选样单详情'});
   return this.showOrder(params.order);
  }
  return this.showBrowseList(params);
 },
 returnDiscovery(){if(getCurrentPages().length>1)wx.navigateBack({delta:1});else wx.reLaunch({url:'/pages/gallery/index'});},
 selectNavigation(event){
  const {tab}=event.currentTarget.dataset;
  if(this.tabReturning)return;
  // The destination reads this entry on load, so rapid taps can share one native push.
  const entry=pendingBrowsePages.get(this.pendingTabKey);
  if(entry){
   if(tab!=='home'&&tab!==entry.params.tab){
    entry.params.tab=tab;
    entry.params.worksSearchFocused=false;
   }
   return;
  }
  if(this.openingBrowsePage)return;
  if(tab===this.data.tab){
   if(this.scrollTop>0)wx.pageScrollTo({scrollTop:0,duration:0});
   return;
  }
  this.activateTab(tab);
 },
 showTab(event){this.activateTab(event.currentTarget.dataset.tab);},
 openDiscoverySearch(){this.activateTab('works',true);},
 activateTab(tab,worksSearchFocused=false){
  this.navigationVersion=(this.navigationVersion||0)+1;
  if(this.data.tabPage&&tab==='home'){
   this.tabReturning=true;
   wx.navigateBack({delta:1,fail:()=>{this.tabReturning=false;}});
   return;
  }
  if(!this.data.tabPage&&!this.data.browsePage&&tab!=='home'){
   this.openBrowsePage('tab',{tab,worksSearchFocused,themes:this.data.themes});
   return;
  }
  this.dismissRemovePrompt();
  this.stopCarousel();
  if(this.data.tab==='works'&&!this.data.browsePage&&!this.data.showThemeWall)this.saveWorksHome();
  if(this.data.filtersOpen)this.closeFilters();
  this.setData({tab,panel:'',drawer:null,receipt:null,companyContactOpen:false,worksSearchFocused,error:'',checkingContact:false});
  this.autoplay();
  if(tab==='home'&&(!this.data.themes.length||Date.now()-(this.homeLoadedAt||0)>60000))void this.loadHome();
  if(tab==='works'){if(this.restoreWorksHome())return;this.openWorksHome();return;}
  if(tab==='bag'){this.showQueuedSubmissionReceipt();void this.loadBagThumbnails();}
  if(tab==='mine'){this.refreshRecent();void this.loadMine();}
  wx.pageScrollTo({scrollTop:0,duration:0});
 },
 async loadHome(){
  const version=(this.homeVersion||0)+1;this.homeVersion=version;
  const alive=()=>!this.unloaded&&this.homeVersion===version;
  this.setData({homeLoading:!this.data.themes.length,error:''});
  try{
   const response=await request('/home');
   if(!alive())return;
   const featured=response.featured.map(enrich);
   const selected=this.data.featured[this.data.current];
   const current=Math.max(0,featured.findIndex(work=>selected&&(work.coverProductId||work.id)===(selected.coverProductId||selected.id)));
   const chosenTheme=this.data.themes[this.data.themeSlide]?.id;
   const themes=response.themes.map(theme=>({...theme,cover:media(theme.cover),paletteStyle:themePaletteStyle(theme.title,theme.backgroundColor)}));
   const themeSlide=Math.max(0,themes.findIndex(theme=>theme.id===chosenTheme));
   this.stopCarousel();
   this.featuredCenter=current;
   const covers=new Set(featured.map(item=>item.cover));
   this.featuredLoaded=new Map([...(this.featuredLoaded||[])].filter(([,cover])=>covers.has(cover)));
   const featuredCoverRatios=Object.fromEntries(Object.entries(this.data.featuredCoverRatios).filter(([cover])=>covers.has(cover)));
   this.setData({featured,featuredCoverRatios,themes,themeSlide,spotlight:spotlightView(response.spotlight),current,error:'',
    featuredCards:featuredLayout(featured,current,current,this.featuredLoaded)},()=>this.watchSpotlightCue());
   this.homeLoadedAt=Date.now();
   this.autoplay();
  }catch(error){if(alive())this.setData({error:message(error)});}
  finally{if(alive())this.setData({homeLoading:false});}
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
     this.stageRecent(this.pendingDrawer.work,this.pendingDrawer.color);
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
   const work=withColorNumbers(await request('/works/'+summary.id+'?fabrics=1'));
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
  else{this.setData({drawer:updatedDrawer});this.stageRecent(updatedDrawer.work,updatedDrawer.color);}
 },
 retryDrawer(){void this.loadDrawer(this.data.drawer.work);},
 toggleDrawerFabrics(){
  const {drawer}=this.data;
  if(drawer?.fabrics?.length>1&&!drawer.loadingFabric)this.setData({'drawer.fabricsOpen':!drawer.fabricsOpen});
 },
 async drawerFabric(event){
  const drawer=this.data.drawer;
  const id=event.currentTarget.dataset.id;
  if(!drawer?.color||drawer.loadingFabric||id===drawer.work.id||!drawer.fabrics.some(fabric=>fabric.id===id))return;
  const version=++this.drawerVersion;
  const active=()=>this.drawerVersion===version&&this.data.drawerVisible&&this.data.drawer?.work.id===drawer.work.id;
  this.setData({'drawer.loadingFabric':true,'drawer.fabricError':''});
  try{
   const work=withColorNumbers(await request('/works/'+id));
   if(!active())return;
   if(!work.colors.length)throw new Error('not_found');
   const sameColor=work.colors.findIndex(color=>color.no===drawer.color.no);
   const index=sameColor>=0?sameColor:coverColorIndex(work,work);
   this.setData({drawer:{work,fabrics:drawer.fabrics,...drawerColorView(work,index,this.data.bags,drawer.kind)}});
   this.stageRecent(work,work.colors[index]);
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
  this.stageRecent(work,work.colors[index]);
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
   changes['drawer.imageCount']=category.images.length;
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
  this.finishRecent();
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
  const memberIndex=index===undefined||index===null||index===''?current.selected:Number(index);
  const member=current.members[memberIndex];
  if(!member)return;
  const requested=Number(slide);
  const slideIndex=Number.isFinite(requested)&&member.slides[requested]?requested:0;
  const patch={'spotlight.selected':memberIndex,'spotlight.slideIndex':slideIndex};
  if(memberIndex!==current.selected)patch['spotlight.frameIndex']=slideIndex;
  this.setData(patch);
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
 selectPrintColor(event){
  if(this.data.panel==='detail')this.viewColor(event);
  else if(this.data.drawer?.color)this.drawerColor(event);
 },
 comparePrint(){
  if(this.data.panel==='detail')this.compareWork();
  else if(this.data.drawer?.color)this.drawerCompare();
 },
 drawerCompare(){const {work,color,loadingFabric}=this.data.drawer;if(!loadingFabric)this.startComparison(work,color);},
 onPageScroll(event){this.scrollTop=event.scrollTop;},
 back(){
  this.navigationVersion=(this.navigationVersion||0)+1;
  if(this.data.browsePage){wx.navigateBack({delta:1});return;}
  this.setData({panel:'',error:'',checkingContact:false},()=>{
   wx.pageScrollTo({scrollTop:0,duration:0});
  });
  this.autoplay();
 },
 imagePreview(event){
  this.previewRecent(event.currentTarget.dataset.position);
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
 };
};
