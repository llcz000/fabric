import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {
 buildCatalogUrl,reduceCatalogFilters,emptyCatalogFilters,parseCatalogPage,
 loadCatalogTags,fetchCatalogPage,createLatestRequestGuard,resolveImageUrls,cacheSessionImageUrls,cachedThumbnailUrls,readSessionPreview
} from './catalogModel';
import {CatalogV2Table,ProductCatalogV2,CatalogDeleteConfirmation} from './ProductCatalogV2';
import type {CatalogProduct} from './catalogModel';

const fake:CatalogProduct={
 id:'53',productNo:'G017-2-F018',patternColorwayId:'3',fabricId:'8',masterId:'7',
 masterNo:'G017',colorwayNo:2,fabricNo:'F018',fabricName:'轻柔雪纺',
 composition:'100% 真丝',weightValue:16.5,weightUnit:'mm',widthCm:145,
 remark:'这是一条很长的产品专属备注，必须可完整阅读',isActive:true,isAvailableForSampling:true,
 masterActive:true,colorwayActive:true,fabricActive:true,isSelectable:true,
 rowVersion:'1',patternImageAssetId:'a1111111-1111-4111-8111-111111111111',
 topicTags:[{id:'1',name:'花卉',isArchived:false}],
 colorTags:[{id:'9',name:'蓝色',isArchived:false}],
 imageCounts:{fabricDisplay:2,detail:1,aiEffect:3},totalImages:6
};
test('product row has an opt-in share current product action',()=>{
 const props={page:{items:[fake],total:1,limit:50,offset:0},patternUrls:new Map<string,string>(),onPatternPreview:()=>{},onProductImages:()=>{},onPage:()=>{}};
 const html=renderToStaticMarkup(React.createElement(CatalogV2Table,{...props,onShare:()=>{}}));
 assert(html.includes('aria-label="分享花型产品 '+fake.productNo+'"'));
 assert(!html.includes('aria-haspopup="menu"'));
 const absent=renderToStaticMarkup(React.createElement(CatalogV2Table,props));
 assert(!absent.includes('aria-label="分享花型产品')&&!absent.includes('aria-haspopup="menu"'));
});
test('AC-97 legacy sampling flags do not reintroduce sampling or activation badges',()=>{
 const noSamples={...fake,isAvailableForSampling:false,isSelectable:true,isActive:true};
 const html=renderToStaticMarkup(React.createElement(CatalogV2Table,{page:{items:[noSamples],total:1,limit:50,offset:0},patternUrls:new Map(),onPatternPreview:()=>{},onProductImages:()=>{},onPage:()=>{}}));
 assert(!html.includes('暂不供样'));assert(!html.includes('已启用'));
 assert.throws(()=>parseCatalogPage({items:[{...fake,isAvailableForSampling:'false'}],total:1,limit:50,offset:0}));
});
test('product table fits its container without column settings and wraps long names and composition without redundant tips',()=>{
 const composition='75%聚酯纤维+20%人棉+5%氨纶（特殊复合面料，可查看完整成分）';
 const row={...fake,composition,remark:'备注字段会有很长很长的文字仍须允许查看'};
 const html=renderToStaticMarkup(React.createElement(CatalogV2Table,{
  page:{items:[row],total:1,limit:50,offset:0},patternUrls:new Map(),onPatternPreview:()=>{},onProductImages:()=>{},onPage:()=>{}
 }));
 assert(!html.includes('min-w-[1220px]')&&!html.includes('列设置'));
 assert(html.includes('prd-table-wrap')&&html.includes('clamp(80px,10%,156px)'));
 assert(!html.includes('title="查看产品图"')&&html.includes('class="fu-button fu-icon"')&&html.includes('aria-label="查看产品图'));
 assert(!html.includes('data-prd-tip="'+composition+'"')&&!html.includes('title="'+composition+'"'));
 assert(!html.includes('data-prd-tip="'+row.fabricName+'"')&&!html.includes('title="'+row.fabricName+'"'));
 assert(!html.includes('data-prd-full'));
 assert(!html.includes('编号全库排序；其他列仅排序当前页'));
 assert(html.includes('prd-table-text block min-w-0'));
 assert(html.includes('16.5 mm')&&html.includes('查看完整成分')&&html.includes('备注字段会有很长'));
});
test('P4-4 V2 filters keep two AND text inputs and reset only changed dimension/page',()=>{
 const start={...emptyCatalogFilters,productNo:'  g017  ',fabricName:' 雪纺 ',offset:100};
 const next=reduceCatalogFilters(start,{type:'productNo',value:'G018'});
 assert.equal(next.productNo,'G018');assert.equal(next.fabricName,' 雪纺 ');assert.equal(next.offset,0);
 const other=reduceCatalogFilters(next,{type:'topic',id:'1'});
 assert.deepEqual(other.topicTagIds,['1']);
 assert.deepEqual(reduceCatalogFilters(other,{type:'topic',id:'2'}).topicTagIds,['1','2']);
 assert.deepEqual(reduceCatalogFilters(other,{type:'topic',id:'1'}).topicTagIds,[]);
 assert.deepEqual(reduceCatalogFilters(other,{type:'page',offset:50}),{...other,offset:50});
 assert.deepEqual(reduceCatalogFilters(other,{type:'reset'}),emptyCatalogFilters);
});
test('P4-4 at most ten tags per dimension and never drops already selected filters',()=>{
 const selected={...emptyCatalogFilters,topicTagIds:Array.from({length:10},(_,i)=>String(i+1)),offset:50};
 assert.deepEqual(reduceCatalogFilters(selected,{type:'topic',id:'11'}),selected);
 const minus=reduceCatalogFilters(selected,{type:'topic',id:'1'});
 assert.equal(minus.topicTagIds.length,9);assert.equal(minus.offset,0);
});
test('P4-4 build real API list URL: trim, AND, same-dimension OR, status all, stable paging',()=>{
 const q=buildCatalogUrl('/api/v2/products',{
  ...emptyCatalogFilters,productNo:'  g017-2 ',fabricName:' 雪纺 ',
  topicTagIds:['1','2'],colorTagIds:['9'],status:'all',limit:50,offset:50});
 const url=new URL(q,'https://placeholder.invalid');
 assert.equal(url.pathname,'/api/v2/products');
 assert.equal(url.searchParams.get('productNo'),'g017-2');
 assert.equal(url.searchParams.get('fabricName'),'雪纺');
 assert.equal(url.searchParams.get('topicTagIds'),'1,2');
 assert.equal(url.searchParams.get('colorTagIds'),'9');
 assert.equal(url.searchParams.get('status'),'all');
 assert.equal(url.searchParams.get('limit'),'50');
 assert.equal(url.searchParams.get('offset'),'50');
 assert.equal(new URL(buildCatalogUrl('/api/v2/products',emptyCatalogFilters),'https://t.invalid').searchParams.has('productNo'),false);
});
test('P4-4 validates strongly typed catalog page before rendering; never invent missing data',()=>{
 const page=parseCatalogPage({items:[fake],total:2100,limit:50,offset:0});
 assert.equal(page.items[0].patternImageAssetId,fake.patternImageAssetId);
 assert.equal(page.items[0].remark,fake.remark);
 for(const obj of [{items:[fake],total:-1,limit:50,offset:0},
 {items:[{...fake,colorwayNo:'2'}],total:1,limit:50,offset:0},
 {items:[{...fake,topicTags:[{id:'1',name:1,isArchived:false}]}],total:1,limit:50,offset:0},
 {items:[{...fake,totalImages:9}],total:1,limit:50,offset:0},
 {items:[{...fake,id:10}],total:1,limit:50,offset:0}]){
  assert.throws(()=>parseCatalogPage(obj));
 }
});
test('P4-4 catalog client uses injected authenticated fetch; errors preserve HTTP status',async()=>{
 const seen:string[]=[];
 const fetcher=async(url:RequestInfo|URL):Promise<Response>=>{
  seen.push(String(url));return new Response(JSON.stringify({items:[fake],total:1,limit:50,offset:0}),{status:200});
 };
 const result=await fetchCatalogPage(fetcher as typeof fetch,emptyCatalogFilters);
 assert.equal(result.total,1);assert(seen[0].startsWith('/api/v2/products?'));
 await assert.rejects(fetchCatalogPage((async()=>new Response(JSON.stringify({error:'Forbidden'}),{status:403})) as typeof fetch,emptyCatalogFilters),/403/);
});
test('P4-4 latest request wins despite out-of-order resolution; teardown cancels commits',()=>{
 const gate=createLatestRequestGuard();
 const first=gate.next(),second=gate.next();
 assert(!gate.isCurrent(first));assert(gate.isCurrent(second));
 gate.cancel();
 assert(!gate.isCurrent(second));
});
test('P4-4 independent topic/color tag API reads existing dimension not legacy tag names',async()=>{
 const queried:string[]=[];
 const fetcher=(async(url:RequestInfo|URL)=>{
  queried.push(String(url));
  return new Response(JSON.stringify({items:[{id:'1',name:'花卉',dimension:'topic',isArchived:false}]}),{status:200});
 }) as typeof fetch;
 const tags=await loadCatalogTags(fetcher,'topic');
 assert.deepEqual(tags,[{id:'1',name:'花卉',isArchived:false}]);
 assert(queried[0].includes('/api/v2/tags?dimension=topic'));
 await assert.rejects(loadCatalogTags((async()=>new Response('Not Found',{status:404})) as typeof fetch,'color'),/404/);
});
test('P4-4 image access request uses real asset IDs and short-lived signed URLs only',async()=>{
 const ids=['a1111111-1111-4111-8111-111111111111','a2222222-2222-4222-8222-222222222222'];
 let body:any;
 const fetcher=(async(_url:RequestInfo|URL,options?:RequestInit)=>{
  body=JSON.parse(String(options?.body));
  return new Response(JSON.stringify({results:body.requests.map((entry:any)=>({...entry,
   url:'https://signed.invalid/'+entry.assetId,expiresAt:'2030-01-01T00:00:00Z'}))}),{status:200});
 }) as typeof fetch;
 const urls=await resolveImageUrls(fetcher,ids,'thumbnail');
 assert.deepEqual(body.requests,ids.map(assetId=>({assetId,variant:'thumbnail'})));
 assert.equal(urls.get(ids[0]),'https://signed.invalid/'+ids[0]);
 assert.equal((await resolveImageUrls(fetcher,[],'original')).size,0);
 await assert.rejects(resolveImageUrls(fetcher,['not-valid'],'original'));
});
test('image URL reuse coalesces overlaps within a session and refreshes nearly expired URLs',async()=>{
 const first='a1111111-1111-4111-8111-111111111111',second='a2222222-2222-4222-8222-222222222222';
 const batches:string[][]=[];
 const transport=async(_url:RequestInfo|URL,options?:RequestInit)=>{
  const {requests}=JSON.parse(String(options?.body)) as {requests:{assetId:string;variant:string}[]};
  batches.push(requests.map(item=>item.assetId));
  return Response.json({results:requests.map(item=>({...item,url:'https://signed.invalid/'+item.assetId,
   expiresAt:new Date(Date.now()+(item.assetId===second?1_000:180_000)).toISOString()}))});
 };
 const fetcher=cacheSessionImageUrls((input,init)=>transport(input,init));
 const [one,two]=await Promise.all([resolveImageUrls(fetcher,[first],'thumbnail'),resolveImageUrls(fetcher,[first,second],'thumbnail')]);
 assert.equal(one.get(first),two.get(first));
 assert.deepEqual(batches,[[first],[second]]);
 assert.deepEqual([...cachedThumbnailUrls(fetcher,[first,second]).keys()],[first]);
 assert.equal(cachedThumbnailUrls(transport,[first]).size,0);
 await resolveImageUrls(fetcher,[first,second],'thumbnail');
 assert.deepEqual(batches,[[first],[second],[second]]);
 await resolveImageUrls(cacheSessionImageUrls((input,init)=>transport(input,init)),[first],'thumbnail');
 assert.deepEqual(batches.at(-1),[first]);
});

test('P4-4 product table keeps product-owned remark, name and specs without an order status column',()=>{
 const html=renderToStaticMarkup(React.createElement(CatalogV2Table,{
  page:{items:[fake,{...fake,id:'54',patternImageAssetId:null,remark:'',weightValue:null,
   weightUnit:null,widthCm:null,composition:null}],total:2,limit:50,offset:0},
  patternUrls:new Map([[fake.patternImageAssetId!,'https://signed.invalid/thumb']]),
  onPatternPreview:()=>{},onProductImages:()=>{},onRemark:()=>{},onPage:()=>{},canManage:true,onEdit:()=>{}
 }));
 const headers=Array.from(html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)).map(x=>x[1].replace(/<[^>]+>/g,'').trim());
 assert.deepEqual(headers,['花型图','货号','品名','成分','克重','门幅 / cm',
  '图片数量','备注','关联色卡','操作']);
 assert(html.includes('100% 真丝')&&html.includes('16.5 mm')&&html.includes('145'));
 assert(html.includes('G017-2-F018')&&html.includes('轻柔雪纺'));
 assert(html.includes('aria-label="查看完整备注 G017-2-F018"'));
 assert(html.includes('待上传')&&!html.includes('缺少花型原图'));
 assert(html.includes('aria-label="查看花型原图 G017-2-F018"'));
 assert.equal((html.match(/aria-label="查看花型原图/g)||[]).length,1);
 assert(html.replace(/<[^>]+>/g,'').includes('大图 2 · 细节 1 · 效果 3'));
 assert(!html.includes('审核')&&!html.includes('待完善'));
 assert(html.includes('title="这是一条很长的产品专属备注'));
});
test('P4-4 delete request requires explicit confirmation and displays complete productNo',()=>{
 const markup=renderToStaticMarkup(React.createElement(CatalogDeleteConfirmation,{
  product:fake,onCancel:()=>{},onConfirm:()=>{}
 }));
 assert(markup.includes('G017-2-F018'));
 assert(markup.includes('删除仅移除该产品及图片关联'));
 assert(markup.includes('确认删除')&&markup.includes('取消'));
 assert(markup.includes('role="alertdialog"'));
});
test('P4-4 isolated React page: filters two inputs, status, no tag filters, loading/empty/actions',()=>{
 const html=renderToStaticMarkup(React.createElement(ProductCatalogV2,{apiFetch:fetch,
  onCreate:()=>{},onEdit:()=>{},canManage:true}));
 assert(html.includes('aria-label="货号"')&&html.includes('aria-label="品名"'));
 assert(!html.includes('aria-label="题材标签"')&&!html.includes('aria-label="颜色标签"'));
 assert(!html.includes('包含停用')&&html.includes('清空筛选')&&!html.includes('data-prd-tip="清空筛选"'));
 assert(html.includes('产品库')&&html.includes('新增产品'));assert(html.includes('导出筛选结果'));
 assert(!html.includes('审核状态')&&!html.includes('克重筛选'));
 assert(!html.includes('aria-label="开单状态"'));
 const readOnly=renderToStaticMarkup(React.createElement(ProductCatalogV2,{apiFetch:fetch,canManage:false}));
 assert(!readOnly.includes('新增产品')&&!readOnly.includes('删除产品'));
});

test('product number sort resets the page and is sent to the server with existing filters',()=>{
 const sorted=reduceCatalogFilters({...emptyCatalogFilters,offset:100,productNo:'G8'}, {type:'sort',value:'numberDesc'});
 assert.equal(sorted.offset,0);assert.equal(sorted.sort,'numberDesc');
 const url=new URL(buildCatalogUrl('/api/v2/products',sorted),'https://test.invalid');
 assert.equal(url.searchParams.get('sort'),'numberDesc');assert.equal(url.searchParams.get('productNo'),'G8');
 const html=renderToStaticMarkup(React.createElement(CatalogV2Table,{
  page:{items:[fake],total:1,limit:50,offset:0},patternUrls:new Map(),onPatternPreview:()=>{},onProductImages:()=>{},onPage:()=>{},numberSort:'numberDesc',onNumberSort:()=>{}
 }));
 assert.match(html,/<th[^>]*aria-sort="descending"[^>]*>[\s\S]*?货号/);
});

test('product sorting preview covers all pages, natural master and colorway order, tied fabrics stay separate',async()=>{
 const before=Object.getOwnPropertyDescriptor(globalThis,'location');
 Object.defineProperty(globalThis,'location',{value:new URL('https://test.invalid/?sorting=1'),configurable:true});
 try{
  const {relatedProductsPreview}=await import('../../../tools/ui-preview/fixtures/relatedProducts');
  const all:CatalogProduct[]=[];
  for(const offset of [0,50,100]){
   const response=await relatedProductsPreview(new URL('https://test.invalid/api/v2/products?fabricId=1&sort=numberAsc&limit=50&offset='+offset));
   const page=await response.json();assert.equal(page.total,144);all.push(...page.items);
  }
  assert.equal(new Set(all.map(row=>row.id)).size,144);
  assert.deepEqual(all.slice(0,4).map(row=>row.productNo),['G1-2-F999','G1-2-F001','G1-10-F999','G1-10-F001']);
  const masterNumbers=all.map(row=>Number(row.masterNo.slice(1)));
  assert(masterNumbers.indexOf(8)<masterNumbers.indexOf(15)&&masterNumbers.indexOf(15)<masterNumbers.indexOf(100));
  const desc=await (await relatedProductsPreview(new URL('https://test.invalid/api/v2/products?fabricId=1&sort=numberDesc&limit=50&offset=0'))).json();
  assert.equal(desc.items[0].productNo,'G100-10-F001');
 }finally{if(before)Object.defineProperty(globalThis,'location',before);else Reflect.deleteProperty(globalThis,'location');}
});

test('PERF-03 returns 49 hits before a slow miss, shares pending requests and separates original retries',async()=>{
 const ids=Array.from({length:50},(_,n)=>'aaaa1111-1111-4111-8111-'+String(n).padStart(12,'0'));
 const batches:string[][]=[];
 const fetcher=cacheSessionImageUrls(async(_,init)=>{
  const {requests}=JSON.parse(String(init?.body));
  batches.push(requests.map((r:{assetId:string})=>r.assetId));
  return Response.json({results:requests.map((r:{assetId:string})=>({...r,url:'https://signed.invalid/'+r.assetId,
   expiresAt:new Date(Date.now()+180000).toISOString()}))});
 });
 await resolveImageUrls(fetcher,ids.slice(0,49),'thumbnail');
 const ctrl=new AbortController();
 let count=0;
 const pending=resolveImageUrls(fetcher,ids,'thumbnail',ctrl.signal,{onCached:hits=>count=hits.size});
 assert.equal(count,49);
 ctrl.abort();
 const next=resolveImageUrls(fetcher,ids,'thumbnail');
 await assert.rejects(pending,{name:'AbortError'});
 assert.equal((await next).size,50);
 assert.deepEqual(batches,[ids.slice(0,49),ids.slice(49)]);
 const original=(refresh=false)=>resolveImageUrls(fetcher,[ids[0]],'original',undefined,{originalPolicy:refresh?'refresh':'reuse'});
 await Promise.all([original(),original()]);
 await original();
 assert.equal(batches.length,3);
 await original(true);
 assert.equal(batches.length,4);
 // Product image tabs own their cache. Closing or retrying must obtain a fresh grant.
 await resolveImageUrls(fetcher,[ids[0]],'original');
 await resolveImageUrls(fetcher,[ids[0]],'original');
 assert.equal(batches.length,6);
});

test('PERF-03 preview reuse is scoped to session and size, failed reads are not retained',async()=>{
 const session=()=>cacheSessionImageUrls(async()=>Response.error());
 const a=session(),b=session();
 let reads=0;
 const load=async()=>new Blob([String(++reads)]);
 await Promise.all([readSessionPreview(a,'preview',load),readSessionPreview(a,'preview',load)]);
 await readSessionPreview(a,'preview',load);
 assert.equal(reads,1);
 await readSessionPreview(a,'thumbnail',load);
 await readSessionPreview(b,'preview',load);
 await assert.rejects(readSessionPreview(b,'thumbnail',async()=>{throw Error('offline');}));
 await readSessionPreview(b,'thumbnail',load);
 assert.equal(reads,4);
});

test('product delete is directly reachable; order protection keeps the same trash icon and share never occupies a single action menu',()=>{
 const props={page:{items:[fake,{...fake,id:'54',productNo:'G018-1-F018',hasOrderReference:true}],total:2,limit:50,offset:0},patternUrls:new Map<string,string>(),onPatternPreview:()=>{},onProductImages:()=>{},onPage:()=>{},onDeleteRequest:()=>{},onShare:()=>{}};
 const html=renderToStaticMarkup(React.createElement(CatalogV2Table,{...props,canManage:true}));
 assert(html.includes('aria-label="删除"')&&html.includes('aria-label="查看删除限制"'));
 assert.equal(html.match(/lucide-trash-2/g)?.length,2);
 assert(!html.includes('aria-haspopup="menu"'));
 const readOnly=renderToStaticMarkup(React.createElement(CatalogV2Table,{...props,canManage:false}));
 assert(!readOnly.includes('aria-label="删除"')&&!readOnly.includes('aria-label="查看删除限制"'));
});
