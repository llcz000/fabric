const {request,media}=require('../../lib/transport');
const {message}=require('./feedback');
const {withColorNumbers,imageKinds,enrich,imageSize,coverColorIndex,colorView,comparisonMember}=require('./media');
const drawerDuration=280;
const fabricSearchDelay=250;
const emptyFilters=()=>({tags:{},fabrics:{}});
const filterCount=filters=>Object.keys(filters.colors||{}).length+Object.keys(filters.tags).length+Object.keys(filters.fabrics).length;
const appliedFilters=filters=>['tags','colors','fabrics'].flatMap(group=>
 Object.entries(filters[group]||{}).map(([id,name])=>({key:group+'-'+id,group,id,name})));
function comparisonRows(members){
 const rows=[];
 for(let i=0;i<members.length;i+=2)rows.push({key:members[i].productId,indices:i+1<members.length?[i,i+1]:[i]});
 return rows;
}
const works={
 resetSearch(){this.setData({appliedFilters:[],theme:'',themeTitle:'',themeSearchOpen:false,fabricTitle:'',q:'',searchTerm:'',filters:emptyFilters(),filterCount:0,works:[],more:false,listLoaded:false,worksError:'',worksAppendFailed:false});},
 saveWorksHome(){
  const state={showThemeWall:this.data.showThemeWall};
  ['theme','themeTitle','themeSearchOpen','fabricTitle','q','searchTerm','filters','filterCount','works','more','listLoaded','worksError','worksAppendFailed'].forEach(key=>{state[key]=this.data[key];});
  this.worksHomeState=state;
 },
 restoreWorksHome(){
  const state=this.worksHomeState;
  this.worksHomeState=null;
  if(!state||state.showThemeWall)return false;
  this.listVersion=(this.listVersion||0)+1;
  this.setData({...state,appliedFilters:appliedFilters(state.filters),panel:'',drawer:null,error:''});
  return true;
 },
 openWorksHome(){
  this.listVersion=(this.listVersion||0)+1;
  this.resetSearch();
  this.setData({showThemeWall:true,loading:false,error:''});
  if(!this.data.themes.length)void this.loadHome();
  wx.pageScrollTo({scrollTop:0,duration:0});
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
  this.setData({filtersOpen:true,filtersVisible:false,worksSearchFocused:false,fabricQuery:'',fabricOptions:[],fabricsMore:false},()=>{
   this.filterEnter=setTimeout(()=>{if(!this.filterExit)this.setData({filtersVisible:true});},24);
  });
  this.setFilterDraft(this.data.filters);
  if(!this.data.colorOptions?.length)void this.loadColors();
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
  if(this.data.theme){
   this.setData({filters,filterCount});
   return this.applySearch();
  }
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
 async loadColors(){
  if(this.data.colorsLoading)return;
  this.setData({colorsLoading:true,colorsError:''});
  try{this.setData({colorOptions:await request('/colors')});}
  catch(error){this.setData({colorsError:message(error)});}
  finally{this.setData({colorsLoading:false});}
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
 removeAppliedFilter(event){
  const {group,id}=event.currentTarget.dataset;
  const {filters,searchTerm,theme}=this.data;
  if(!['tags','colors','fabrics'].includes(group)||!filters[group]?.[id])return;
  const next={...filters,[group]:{...filters[group]}};
  delete next[group][id];
  const count=filterCount(next);
  if(!count&&!theme&&!searchTerm){
   const draft=this.data.q;
   this.openWorksHome();
   if(draft)this.setData({q:draft});
   return;
  }
  this.setData({filters:next,filterCount:count,fabricTitle:''});
  wx.pageScrollTo({scrollTop:0,duration:0});
  return this.loadWorks(false);
 },
 resetEmptyResults(){
  if(!this.data.theme)return this.openWorksHome();
  this.setData({filters:emptyFilters(),filterCount:0,q:'',searchTerm:''});
  return this.applySearch();
 },
 async loadWorks(append){
  if(append&&this.data.loading)return;
  const version=(this.listVersion||0)+1;this.listVersion=version;
  const page=append?this.pageNumber+1:1;
  if(!append)this.setData({showThemeWall:false,works:[],more:false,listLoaded:false,appliedFilters:appliedFilters(this.data.filters)});
  this.setData({loading:true,worksError:'',worksAppendFailed:false});
  try{
   const colors=Object.keys(this.data.filters.colors||{});
   const tags=Object.keys(this.data.filters.tags);
   const theme=this.data.theme?'&theme='+this.data.theme:'';
   const fabrics=Object.keys(this.data.filters.fabrics);
   const result=await request('/works?page='+page+'&q='+encodeURIComponent(this.data.searchTerm)+theme+
    (tags.length?'&tags='+tags.join(','):'')+(colors.length?'&colors='+colors.join(','):'')+(fabrics.length?'&fabrics='+fabrics.join(','):''));
   if(version!==this.listVersion)return;
   this.pageNumber=page;
   this.setData({works:(append?this.data.works:[]).concat(result.items.map(enrich)),more:result.more,listLoaded:true});
  }catch(error){if(version===this.listVersion)this.setData({worksError:message(error),worksAppendFailed:append});}
  finally{if(version===this.listVersion)this.setData({loading:false});}
 },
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
  this.setData({comparison:{...before,view,members:append?before.members:[],rows:append?before.rows:[],more:append&&before.more,error:'',loading:true}});
  try{
   const result=await request('/works/'+source.cardId+'/bottoms?product='+source.productId+'&view='+view+'&page='+page);
   if(!active())return;
   this.comparisonPage=page;
   const raw=append?result.items:result.items.length?[source,...result.items]:[];
   const members=raw.map(member=>{
    const photo=media(member.photos[view]);
    return {...member,photo,preview:imageSize(photo,'view')};
   });
   const all=(append?before.members:[]).concat(members);
   this.setData({comparison:{...before,view,members:all,rows:comparisonRows(all),more:result.more,error:'',loading:false}});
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
 openWork(event){
  const {id,productId}=event.currentTarget.dataset;
  return this.openWorkDetail(id,productId);
 },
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
   const work=withColorNumbers(enrich(await request('/works/'+id)));
   if(this.detailVersion!==version||this.data.panel!=='detail')return;
   if(!work.colors.length)throw new Error('not_found');
   const index=productId?work.colors.findIndex(color=>color.id===productId):coverColorIndex(work,work);
   if(index<0)throw new Error('sample_color_unavailable');
   this.setData({work,...colorView(work,index),loadingDetail:false});
   this.stageRecent(work,work.colors[index]);
  }catch(error){if(this.detailVersion===version&&this.data.panel==='detail')this.setData({error:message(error),loadingDetail:false});}
 },
 retryDetail(){return this.loadDetail(this.data.requestedWork,this.data.requestedProduct);},
 viewColor(event){
  const work=this.data.work,index=Number(event.currentTarget.dataset.index);
  this.setData(colorView(work,index));
  this.stageRecent(work,work.colors[index]);
 },
 detailSample(){
  const {work,color,bagProducts}=this.data;
  if(color.available&&!bagProducts[color.id])this.addColors(work,[color]);
 },
};
module.exports={works,emptyFilters};
