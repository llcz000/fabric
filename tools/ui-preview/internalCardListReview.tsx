import React from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/index.css';
import '../../src/components/product-master-v2/v2Experience.css';
import {SampleCardLibraryV2} from '../../src/components/product-master-v2/SampleCardLibraryV2';
import {ConfirmProvider} from '../../src/components/ui/ConfirmDialog';
import {PatternLibraryV2} from '../../src/components/product-master-v2/PatternLibraryV2';
import {MiniappExhibition} from '../../src/components/product-master-v2/MiniappExhibition';
import {V2Shell} from '../../src/components/product-master-v2/V2Shell';
import type {CatalogImageResolver} from '../../src/components/product-master-v2/ProductImageTabs';
const card={id:'1',masterId:'2',masterNo:'G0886',fabricId:'3',fabricNo:'F018',cardNo:'G0886-F018',
 description:'轻薄雪纺',composition:'聚酯纤维 100%',weightValue:80,weightUnit:'gsm' as const,widthValue:145,
 colorways:Array.from({length:6},(_,i)=>({productId:String(100+i),colorwayNo:i+1,patternImageAssetId:('dddddddd-4444-4444-8444-'+String(100+i).padStart(12,'0')) as string|null})),
 qrPayload:'SAMPLE_FIXTURE_CODE_ONLY',isActive:true,needsReprint:false,reprintRevision:'1'};
const demoRows=[card,{...card,id:'4',masterId:'5',masterNo:'G0379',cardNo:'G0379-F018',description:'轻薄印花仿丝雪纺',composition:'聚酯纤维 95% / 氨纶 5%'},{...card,id:'6',masterId:'7',masterNo:'G0626',cardNo:'G0626-F018',description:'丝绒印花',composition:'100%涤纶'}];
const params=new URLSearchParams(location.search);
if(params.has('exhibition'))demoRows.slice(1).forEach((row,index)=>{row.colorways=row.colorways.map((color,i)=>({...color,patternImageAssetId:color.patternImageAssetId?color.patternImageAssetId.slice(0,-2)+String(20+10*index+i):null}));});
const exhibitionMode=params.has('exhibition');
const previewView=params.get('view');
const uploadedCoverId='eeeeeeee-4444-4444-8444-000000000001';
const demoImages=[
 new URL('./assets/miniapp/fabric-a.webp',import.meta.url).href,
 new URL('./assets/miniapp/fabric-b.webp',import.meta.url).href,
 new URL('./assets/miniapp/look.webp',import.meta.url).href,
];
const themes=[{id:'1',title:'春日花园',description:'以色彩描绘花园的变化。',coverAssetId:card.colorways[0].patternImageAssetId,sortOrder:1,active:true},
 {id:'2',title:'几何回声',description:'',coverAssetId:card.colorways[1].patternImageAssetId,sortOrder:2,active:false}];
const themeByPattern=new Map<string,string>([['2','1'],['5','2']]);
const patternVersions=card.colorways.slice(0,2).map(color=>({id:color.productId,masterId:card.masterId,masterNo:card.masterNo,
 patternNo:card.masterNo+'-'+color.colorwayNo,colorwayNo:color.colorwayNo,patternImageAssetId:color.patternImageAssetId,remark:'',isActive:true,colorTags:[]}));
const master={id:card.masterId,masterNo:card.masterNo,widthCm:null,heightCm:null,isActive:true,topicTags:[],nextColorwayNo:3,productCount:3,versions:patternVersions};
const patternRows=[master,...demoRows.slice(1).map(row=>({...master,id:row.masterId,masterNo:row.masterNo,
 versions:[{...patternVersions[0],id:row.id+'01',masterId:row.masterId,masterNo:row.masterNo,patternNo:row.masterNo+'-1'}]}))];
if(params.has('manyPatterns')){
 for(let number=36;number>=1;number--){
  const id=String(number+1000),masterNo='G'+String(number).padStart(4,'0');
  patternRows.push({...master,id,masterNo,productCount:0,versions:[{...patternVersions[0],id,masterId:id,masterNo,patternNo:masterNo+'-1'}]});
 }
}
const products=patternVersions.map((version,index)=>({id:version.id,productNo:version.patternNo+'-F018',fabricName:card.description,
 masterId:master.id,colorwayId:version.id,coverAssetId:index===0?version.patternImageAssetId:null}));
products.push({...products[0],id:'120',productNo:'G0886-1-F025',fabricName:'棉麻'});
const otherMaster=patternRows[2];
products.push({id:'201',productNo:'G0626-1-F018',fabricName:'丝绒印花',masterId:otherMaster.id,colorwayId:otherMaster.versions[0].id,coverAssetId:null});
let featuredLimit=1,order=['100'];
if(params.has('otherFeatured')||params.has('curateDemo'))order.push('201');
if(params.has('curateDemo')){
 products.find(item=>item.id==='201')!.coverAssetId=themes[1].coverAssetId;
}
const featuredFor=(id:string)=>products.find(product=>product.masterId===id&&order.includes(product.id));
let failFeatured=params.has('failFeatured');
let failThemeBatch=params.has('failThemeBatch');
let failSpotlightSave=params.has('failSpotlightSave');
let activeSpotlightId:string|null=null;
const spotlightProducts=[{id:'100',number:'G0886-1-F018',fabricName:'轻薄雪纺'}];
const spotlightPhotos=(['detail','detail','display','effect'] as const).map((kind,index)=>({
 id:String(11+index),kind,assetId:'dddddddd-4444-4444-8444-'+String(11+index).padStart(12,'0'),
 number:spotlightProducts[0].number,fabricName:spotlightProducts[0].fabricName
}));
const spotlightGroups=params.has('spotlightDeck')?[
 {id:'1',mode:'recommend',title:'面料故事',note:'面料近观说明',members:[{productId:'100',photos:{display:null,detail:'11'}}]}
]:[];
if(exhibitionMode)demoRows[0].colorways[5].patternImageAssetId=null;
const sortingRows=[8,15,100,...Array.from({length:35},(_,i)=>i+1).filter(n=>n!==8&&n!==15)].flatMap((number,index)=>['F999','F001'].map((fabricNo,fabricIndex)=>{
 const productId=String(1000+index*2+fabricIndex);
 const colorways=params.has('scrollThumbnails')?[{productId,colorwayNo:1,patternImageAssetId:'dddddddd-4444-4444-8444-'+productId.padStart(12,'0')}]:[];
 const masterNo='G'+number;return {...card,id:String(index*2+fabricIndex+1),masterId:String(number),masterNo,
  fabricId:String(fabricIndex+1),fabricNo,cardNo:masterNo+'-'+fabricNo,colorways};
}));
let failNextGalleryBatch=params.has('failNextGalleryBatch');
const fakeFetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
 const url=new URL(String(input),window.location.href);
 if(exhibitionMode){
  if(url.pathname==='/api/image-assets/upload-sessions'&&init?.method==='POST'){
   return Response.json({sessionId:'cover-preview',uploadUrl:'/preview-theme-cover-upload',method:'PUT',headers:{}});
  }
  if(url.pathname==='/api/image-assets/upload-sessions/cover-preview/finalize'&&init?.method==='POST'){
   return Response.json({id:uploadedCoverId,status:'ready'});
  }
  if(url.pathname.includes('/api/image-assets/')&&url.pathname.endsWith('/content'))return fetch(demoImages[Number(url.pathname.split('/').at(-2)?.slice(-2)??0)%demoImages.length]??demoImages[0],{signal:init?.signal});
  if(url.pathname==='/api/v2/miniapp/settings'){
   if(init?.body)featuredLimit=JSON.parse(String(init.body)).featuredLimit;
   return Response.json({themes:themes.map(t=>({...t,patternCount:1,featuredCount:1})),featuredLimit});
  }
  if(url.pathname==='/api/v2/miniapp/theme/order'){
   const {ids}=JSON.parse(String(init?.body));
   themes.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
   themes.forEach((t,i)=>t.sortOrder=i+1);
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/miniapp/theme/active'){
   const {id,active}=JSON.parse(String(init?.body));
   const theme=themes.find(t=>t.id===id);
   if(theme)theme.active=active;
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/miniapp/theme'&&init?.method==='PUT'){
   const draft=JSON.parse(String(init.body)),index=themes.findIndex(theme=>theme.id===draft.id);
   if(index<0)themes.push({...draft,id:String(Math.max(0,...themes.map(theme=>Number(theme.id)))+1)});
   else themes[index]=draft;
   themes.sort((a,b)=>a.sortOrder-b.sortOrder||Number(a.id)-Number(b.id));
   return Response.json({saved:true});
  }
  const deleteTheme=/\/miniapp\/theme\/(\d+)$/.exec(url.pathname)?.[1];
  if(deleteTheme&&init?.method==='DELETE'){
   if([...themeByPattern.values()].includes(deleteTheme))return Response.json({error:'theme_has_patterns'},{status:409});
   const index=themes.findIndex(theme=>theme.id===deleteTheme);
   if(index>=0)themes.splice(index,1);
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/miniapp/spotlights'){
   if(init?.method==='PUT'){
    if(failSpotlightSave){failSpotlightSave=false;return Response.json({message:'保存失败，请重试'},{status:503});}
    const {id,config}=JSON.parse(String(init.body));
    const entry=spotlightGroups.findIndex(group=>group.id===id);
    if(entry<0)spotlightGroups.push({...config,id:String(spotlightGroups.length+1)});
    else spotlightGroups[entry]={...config,id};
    return Response.json({saved:true,id:id??String(spotlightGroups.length)});
   }
   return Response.json({activeId:activeSpotlightId,groups:spotlightGroups.map(group=>({...group,products:[{...spotlightProducts[0],assets:[spotlightPhotos[0].assetId]}]}))});
  }
  if(url.pathname==='/api/v2/miniapp/spotlights/selection'&&init?.method==='PUT'){
   const {id}=JSON.parse(String(init.body));
   if(id!==null&&!spotlightGroups.some(group=>group.id===id))return Response.json({error:'spotlight_unavailable'},{status:409});
   activeSpotlightId=id;
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/miniapp/spotlights/products')return Response.json(spotlightProducts.map(p=>({...p,assetId:spotlightPhotos[0].assetId})));
  if(url.pathname==='/api/v2/miniapp/spotlights/products/100')return Response.json(spotlightPhotos);
  if(url.pathname==='/api/v2/miniapp/pattern/2')return Response.json({themeId:themeByPattern.get('2')??null,
   featuredProductId:featuredFor('2')?.id??null,products:products.filter(product=>product.masterId==='2')});
  if(url.pathname==='/api/v2/miniapp/pattern/2/theme'){
   const {themeId}=JSON.parse(String(init?.body));
   if(themeId)themeByPattern.set('2',themeId);else themeByPattern.delete('2');
   return Response.json({themeId});
  }
  if(url.pathname==='/api/v2/miniapp/pattern-themes'&&init?.method==='PUT'){
   if(failThemeBatch){failThemeBatch=false;return Response.json({}, {status:503});}
   const {changes}=JSON.parse(String(init.body)) as {changes:{masterId:string;themeId:string|null}[]};
   for(const {masterId,themeId} of changes){
    if(themeId)themeByPattern.set(masterId,themeId);else themeByPattern.delete(masterId);
   }
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/miniapp/featured/order'){
   order=JSON.parse(String(init?.body)).productIds;
   featuredLimit=JSON.parse(String(init?.body)).featuredLimit??featuredLimit;
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/miniapp/featured')return Response.json({items:order.map(id=>({...products.find(product=>product.id===id),theme:themes[0].title}))});
  const featuredId=url.pathname.match(/\/miniapp\/featured\/(\d+)$/)?.[1];
  if(featuredId){
   if(failFeatured){failFeatured=false;return Response.json({}, {status:503});}
   const {featured}=JSON.parse(String(init?.body));
   if(featured){
    const product=products.find(item=>item.id===featuredId);
    if(!product)return Response.json({}, {status:409});
    const existing=featuredFor(product.masterId);
    order=existing?order.map(id=>id===existing.id?featuredId:id):[...order,featuredId];
   }
   if(!featured)order=order.filter(id=>id!==featuredId);
   return Response.json({saved:true});
  }
  if(url.pathname==='/api/v2/pattern-catalog'||url.pathname==='/api/v2/miniapp/pattern-catalog'){
   const theme= url.searchParams.get('themeId'),featured=url.searchParams.get('featured');
   const onlyFeaturedColorways=url.searchParams.get('featuredScope')==='colorway'&&featured==='selected';
   const number=url.searchParams.get('number')??'';
   const rows=patternRows.map(item=>({
    ...item,exhibition:{theme:themes.find(theme=>theme.id===themeByPattern.get(item.id))??null,
     featuredCount:featuredFor(item.id)?1:0}
   }));
   const items=rows.filter(item=>item.masterNo.includes(number.toUpperCase())&&
    (!theme||(theme==='unassigned'?item.exhibition.theme===null:item.exhibition.theme?.id===theme))&&
    (!featured||Boolean(item.exhibition.featuredCount)===(featured==='selected')))
    .map(item=>onlyFeaturedColorways?{...item,versions:item.versions.filter(version=>version.id===featuredFor(item.id)?.colorwayId)}:item);
   const offset=Number(url.searchParams.get('offset')??0),limit=Number(url.searchParams.get('limit')??20);
   return Response.json({items:items.slice(offset,offset+limit),total:items.length,offset,limit});
  }
  if(url.pathname.startsWith('/api/v2/pattern-masters/2/'))return Response.json({items:patternVersions,total:2,offset:0,limit:20,nextColorwayNo:3});
  if(url.pathname==='/api/v2/pattern-gallery')return Response.json({items:patternVersions.map(version=>({master,version})),total:2,offset:0,limit:20});
  if(url.pathname.includes('tags'))return Response.json({items:[]});

 }
 if(url.pathname==='/api/v2/sample-cards/export'&&init?.method==='POST'){
  const {cardIds}=JSON.parse(String(init.body));
  return new Response(JSON.stringify(cardIds),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}});
 }
 if(url.pathname.endsWith('/access-urls'))return Response.json({results:JSON.parse(String(init?.body)).requests.map((r:{assetId:string;variant:string})=>({...r,url:'https://fabric-card-fixture.invalid/'+r.variant+'/'+r.assetId+'.webp'}))});
 if(init?.method==='DELETE')return Response.json({error:'Card has products',productCount:3},{status:409});
 if(url.pathname.endsWith('/api/v2/products'))return new Response(JSON.stringify({items:[],total:0,limit:20,offset:0}),{status:200,headers:{'Content-Type':'application/json'}});
 if(url.pathname.endsWith('/share'))return new Response(JSON.stringify({url:new URL('/c/'+'a'.repeat(43),window.location.origin).href}),{status:200,headers:{'Content-Type':'application/json'}});
 if(!url.pathname.endsWith('/api/v2/sample-cards'))return new Response('Not found',{status:404});
 const query=(url.searchParams.get('query')||'').toLowerCase();
 const rows=params.has('many')?[...demoRows,...sortingRows.slice(8,38)]:params.has('sorting')?sortingRows:demoRows;
 const matched=rows.filter(c=>[c.cardNo,c.masterNo,c.fabricNo,c.description].some(x=>x.toLowerCase().includes(query)));
 const sort=url.searchParams.get('sort');
 if(sort==='numberAsc'||sort==='numberDesc'){
  const direction=sort==='numberAsc'?1:-1;
  matched.sort((a,b)=>direction*(Number(a.masterNo.slice(1))-Number(b.masterNo.slice(1))||Number(a.id)-Number(b.id)));
 }else if(location.search.includes('sorting=1'))matched.sort((a,b)=>Number(b.id)-Number(a.id));
 const offset=Number(url.searchParams.get('offset')??0),limit=Number(url.searchParams.get('limit')??50);
 if(offset>0&&failNextGalleryBatch){failNextGalleryBatch=false;return Response.json({}, {status:503});}
 return new Response(JSON.stringify({items:matched.slice(offset,offset+limit),total:matched.length,limit,offset}),
  {status:200,headers:{'Content-Type':'application/json'}});
}) as typeof fetch;
const resolvePatternImages:CatalogImageResolver=async(ids,variant)=>new Map(ids.map(id=>[
 id,demoImages[Number(id.slice(-2))%demoImages.length]+'?variant='+variant+'&pattern='+id
]));
const thumbnails=async(ids:string[])=>exhibitionMode?resolvePatternImages(ids,'thumbnail'):new Map(ids.map((id,index)=>[id,'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="${['#ede5df','#d9e7ec','#e9dce8','#e3e8d8'][index%4]}"/><path d="M0 100Q70 30 120 40" fill="none" stroke="#607369" stroke-width="2"/><circle cx="55" cy="45" r="20" fill="#ae7286"/></svg>`)]));
function ExhibitionReview(){
 const [view,setView]=React.useState<'cards'|'pattern'|'miniapp-exhibition'>(location.hash.startsWith('#/pattern?')?'pattern':previewView==='featured'?'miniapp-exhibition':previewView==='pattern'?'pattern':'cards');
 return <V2Shell actor={{id:'1',displayName:'展厅预览',username:'review',role:'admin'}} view={view} miniappEnabled
  onLogout={()=>{}} onNavigate={next=>{if(next==='cards'||next==='pattern'||next==='miniapp-exhibition')setView(next);}}>
  {view==='cards'?<SampleCardLibraryV2 apiFetch={fakeFetch} resolveThumbnails={thumbnails} resolvePatternImages={resolvePatternImages} shareEnabled initialView={previewView==='list'?'list':undefined}/>:
   view==='pattern'?<PatternLibraryV2 apiFetch={fakeFetch} initialView="list" canManage miniappEnabled resolvePatternImages={resolvePatternImages}/>:
   <MiniappExhibition apiFetch={fakeFetch}/>}
 </V2Shell>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode>
 {exhibitionMode?<ConfirmProvider><ExhibitionReview/></ConfirmProvider>:
  <div className="v2-shell"><ConfirmProvider><SampleCardLibraryV2 apiFetch={fakeFetch} resolveThumbnails={thumbnails} shareEnabled initialView="list"/></ConfirmProvider></div>}
 </React.StrictMode>);
