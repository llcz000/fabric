// AC-67
import {expect,test,type Page} from '@playwright/test';

const entry='/tools/ui-preview/entries/ui-ux-internal-chrome.html?documentPicker';
const evidence='artifacts/document-product-picker/';
const imageHost='https://document-picker-fixture.invalid/';

async function mockPicker(page:Page){
 let failNextPage=false;
 let failOriginal=false;
 const requests={originals:0,saves:0};
 const products=Array.from({length:76},(_,index)=>{
  // The selector API returns the globally sorted page for either view.
  const master=76-index;
  const suffix=String(master).padStart(3,'0');
  const assetId='00000000-0000-4000-8000-000000000'+suffix;
  return {id:String(master),productNo:'G'+suffix+'-1-F018',masterNo:'G'+suffix,colorwayNo:1,
   fabricName:master%2===1?'高密棉麻':'轻薄雪纺',composition:master%2===1?'棉 60% · 麻 40%':'聚酯纤维 100%',
   weight:125,weightUnit:'gsm',widthCm:145,patternImageAssetId:master===2?null:assetId,thumbnailUrl:null};
 });
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/v2/customers/capability')return route.fulfill({json:{enabled:true}});
  if(url.pathname==='/api/v2/customers')return route.fulfill({json:{items:[],total:0}});
  if(url.pathname==='/api/v2/documents/reserve-number')return route.fulfill({json:{orderNo:'XS20261202-001'}});
  if(url.pathname==='/api/v2/documents'){requests.saves++;return route.fulfill({status:500});}
  if(url.pathname==='/api/v2/document-products/selector'){
   const offset=Number(url.searchParams.get('offset'));
   const limit=Number(url.searchParams.get('limit'));
   if(offset&&failNextPage){failNextPage=false;return route.fulfill({status:503});}
   const matches=products.filter(row=>row.productNo.includes(url.searchParams.get('productNo')??'')&&
    row.fabricName.includes(url.searchParams.get('fabricName')??''));
   return route.fulfill({json:{items:matches.slice(offset,offset+limit),offset,limit,total:matches.length}});
  }
  if(url.pathname==='/api/image-assets/access-urls'){
   const images=route.request().postDataJSON().requests as {assetId:string;variant:string}[];
   if(images.some(image=>image.variant==='original')){
    requests.originals++;
    if(failOriginal){failOriginal=false;return route.fulfill({status:503});}
   }
   return route.fulfill({json:{results:images.map(image=>({...image,url:imageHost+image.assetId+'-'+image.variant+'.svg'}))}});
  }
  return route.fulfill({status:404});
 });
 await page.route(imageHost+'**',route=>{
  const index=Number(route.request().url().match(/(\d{3})-(thumbnail|original)/)?.[1]??0);
  const [ink,background]=[['#315e51','#eee8d9'],['#76435d','#f1e3dd'],['#3b547e','#e5e9f2'],['#846038','#f5e5c4']][index%4];
  return route.fulfill({contentType:'image/svg+xml',body:
   '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="420" viewBox="0 0 360 420"><defs><pattern id="flowers" width="90" height="105" patternUnits="userSpaceOnUse"><path d="M12 105Q75 53 33 0M86 105Q34 51 77 0" fill="none" stroke="'+ink+'" stroke-width="2"/><path d="M28 34Q8 10 35 15Q53 -2 48 25Q72 31 50 42Q48 62 35 44Q14 53 28 34Z" fill="'+ink+'"/><path d="M64 76q-15-19-24-11q5 14 24 11m0 0q1-16 17-20q1 14-17 20" fill="'+ink+'" opacity=".65"/></pattern></defs><rect width="360" height="420" fill="'+background+'"/><rect width="360" height="420" fill="url(#flowers)"/></svg>'});
 });
 return {requests,failNext:()=>{failNextPage=true;},failImage:()=>{failOriginal=true;}};
}

for(const width of [1440,360]){
 test('单据选品看图、常驻筛选、右侧选用与取消 '+width+'px',async({page})=>{
  const {requests}=await mockPicker(page);
  await page.setViewportSize({width,height:900});
  await page.goto(entry);
  const trigger=page.getByRole('button',{name:'从产品库添加',exact:true});
  const rows=page.getByRole('table',{name:'单据明细录入'}).locator('tbody tr');
  await trigger.click();
  const picker=page.getByRole('dialog',{name:'选择产品添加',exact:true});
  const filter=picker.getByRole('search',{name:'产品筛选'});
  const grid=picker.getByRole('list',{name:'可选产品花型'});
  await expect(grid).toBeVisible();
  expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(width===1440?10:2);
  const scroll=picker.getByRole('region',{name:'产品搜索结果'});
  const number=filter.getByRole('textbox',{name:'货号'});
  const name=filter.getByRole('textbox',{name:'品名'});
  await expect(number).toBeFocused();
  await expect(filter.getByRole('button',{name:width>=1024?'平铺':'看图'})).toHaveAttribute('aria-pressed','true');
  await expect(grid.getByRole('listitem').first()).toContainText('G076-1-F018');
  await expect.poll(()=>grid.locator('img').first().evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  expect(requests.originals).toBe(0);
  await page.screenshot({path:evidence+'grid-'+width+'.png'});
  const filterTop=await filter.evaluate(element=>element.getBoundingClientRect().top);
  await expect.poll(()=>scroll.evaluate(element=>element.scrollHeight-element.clientHeight)).toBeGreaterThan(0);
  await scroll.evaluate(element=>{element.scrollTop=element.scrollHeight;});
  await expect(grid.getByRole('listitem').nth(20)).toContainText('G056-1-F018');
  await expect.poll(()=>scroll.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
  await expect.poll(()=>filter.evaluate(element=>element.getBoundingClientRect().top)).toBeCloseTo(filterTop,0);

  await filter.getByRole('button',{name:'列表'}).click();
  const table=picker.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(21);
  await expect(table.getByRole('row').nth(1)).toContainText('G076-1-F018');
  await scroll.evaluate(element=>{element.scrollTop=element.scrollHeight;});
  await expect.poll(()=>scroll.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
  await expect.poll(()=>filter.evaluate(element=>element.getBoundingClientRect().top)).toBeCloseTo(filterTop,0);

  await filter.getByRole('button',{name:width>=1024?'平铺':'看图'}).click();
  await number.fill('G00');
  await name.fill('高密棉麻');
  await filter.getByRole('button',{name:'搜索'}).click();
  await expect(grid.getByRole('listitem')).toHaveCount(5);
  await filter.getByRole('button',{name:'列表'}).click();
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table).not.toContainText('轻薄雪纺');
  await expect(number).toHaveValue('G00');
  await expect(name).toHaveValue('高密棉麻');
  await expect.poll(()=>table.locator('img').first().evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  await page.screenshot({path:evidence+'list-'+width+'.png'});

  await filter.getByRole('button',{name:width>=1024?'平铺':'看图'}).click();
  const tile=grid.getByRole('button',{name:'查看原图 G003-1-F018'});
  await tile.click();
  const details=page.getByRole('dialog',{name:'花型原图 · G003-1-F018'});
  const specs=details.getByRole('complementary',{name:'花型详情'});
  await expect(specs).toContainText('高密棉麻');
  await expect(specs).toContainText('棉 60% · 麻 40%');
  await expect(specs).toContainText('125 gsm');
  await expect(specs).toContainText('145 cm');
  const original=details.getByRole('img',{name:'当前配色花型原图'});
  await expect.poll(()=>original.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  if(width===1440)expect((await specs.boundingBox())!.x).toBeGreaterThan((await original.boundingBox())!.x);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:evidence+'detail-'+width+'.png'});
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(tile).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(rows).toHaveCount(0);

  await trigger.click();
  const first=grid.getByRole('button',{name:'添加产品 G003-1-F018'});
  await expect(picker.getByRole('button',{name:'完成添加'})).toBeDisabled();
  await first.click();
  await expect(grid.getByRole('listitem').filter({hasText:'G003-1-F018'})).toContainText('高密棉麻');
  await expect(rows).toHaveCount(0);
  await picker.getByRole('button',{name:'移除产品 G003-1-F018'}).click();
  await expect(picker.locator('.dw-picked')).toHaveCount(0);
  await first.click();
  await expect(details).toHaveCount(0);
  await expect(picker).toBeVisible();
  await expect(grid.getByRole('button',{name:'移除产品 G003-1-F018'})).toBeFocused();
  await expect(number).toHaveValue('G00');
  await expect(name).toHaveValue('高密棉麻');
  await expect(picker.getByText('已选 1 项')).toBeVisible();
  await expect(grid.locator('.fabric-tile-mark')).toHaveText('已选');
  await page.screenshot({path:evidence+'continue-'+width+'.png'});
  const next=grid.getByRole('button',{name:'添加产品 G005-1-F018'});
  await next.click();
  await expect(grid.getByRole('button',{name:'移除产品 G005-1-F018'})).toBeFocused();
  await expect(picker.getByText('已选 2 项')).toBeVisible();
  await expect(rows).toHaveCount(0);
  await picker.getByRole('button',{name:'完成添加'}).click();
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('G003-1-F018');
  await expect(rows.nth(1)).toContainText('G005-1-F018');
  await expect(rows.nth(0).locator('[data-product-field="composition"]')).toHaveText('棉 60% · 麻 40%');
  expect(requests.saves).toBe(0);
 });
}

test('看图续载失败可重试，缺图及原图失败也能选用',async({page})=>{
 const {failNext,failImage,requests}=await mockPicker(page);
 failNext();
 await page.setViewportSize({width:360,height:900});
 await page.goto(entry);
 await page.getByRole('button',{name:'从产品库添加',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'选择产品添加',exact:true});
 const grid=picker.getByRole('list',{name:'可选产品花型'});
 await expect(grid.getByRole('listitem')).toHaveCount(20);
 const scroll=picker.getByRole('region',{name:'产品搜索结果'});
 await scroll.evaluate(element=>{element.scrollTop=element.scrollHeight;});
 const error=picker.getByRole('alert');
 await expect(error).toContainText('产品检索失败');
 await expect(grid.getByRole('listitem')).toHaveCount(20);
 await expect(error.getByRole('button',{name:'重试'})).toBeInViewport();
 await page.screenshot({path:evidence+'retry-360.png'});
 await error.getByRole('button',{name:'重试'}).click();
 const continuedTile=grid.getByRole('button',{name:'添加产品 G056-1-F018'});
 await continuedTile.scrollIntoViewIfNeeded();
 const previousPosition=await scroll.evaluate(element=>element.scrollTop);
 expect(previousPosition).toBeGreaterThan(0);
 await continuedTile.click();
 await expect(grid.getByRole('button',{name:'移除产品 G056-1-F018'})).toBeFocused();
 await expect.poll(()=>scroll.evaluate(element=>element.scrollTop)).toBeCloseTo(previousPosition,0);
 const filter=picker.getByRole('search',{name:'产品筛选'});
 const number=filter.getByRole('textbox',{name:'货号'});
 await number.fill('NO-MATCH');
 await filter.getByRole('button',{name:'搜索'}).click();
 await expect(picker.getByText('没有找到符合条件的产品')).toBeVisible();
 await page.screenshot({path:evidence+'empty-360.png'});
 await number.fill('G00');
 await filter.getByRole('button',{name:'搜索'}).click();
 const originalsBeforeMissingImage=requests.originals;
 await grid.getByRole('button',{name:'查看原图 G002-1-F018'}).click();
 await expect(page.getByRole('dialog',{name:'花型原图 · G002-1-F018'})).toContainText('暂无花型图');
 expect(requests.originals).toBe(originalsBeforeMissingImage);
 await page.keyboard.press('Escape');
 failImage();
 await grid.getByRole('button',{name:'查看原图 G001-1-F018'}).click();
 const preview=page.getByRole('dialog',{name:'花型原图 · G001-1-F018'});
 await expect(preview.getByRole('alert')).toContainText('原图加载失败');
 await preview.getByRole('button',{name:'重试原图'}).click();
 await expect(preview.getByRole('alert')).toHaveCount(0);
 await preview.getByRole('button',{name:'选用产品 G001-1-F018'}).click();
 await picker.getByRole('button',{name:'完成添加'}).click();
 await expect(page.getByRole('table',{name:'单据明细录入'})).toContainText('G001-1-F018');

 const draft=page.getByRole('table',{name:'单据明细录入'});
 await expect(draft.getByRole('button',{name:'更换产品'})).toHaveCount(0);
 await page.getByRole('button',{name:'从产品库添加',exact:true}).click();
 await grid.getByRole('button',{name:'添加产品 G002-1-F018'}).click();
 await page.keyboard.press('Escape');
 await expect(draft.locator('tbody tr')).toHaveCount(2);
 await expect(draft).not.toContainText('G002-1-F018');
 await expect(draft).toContainText('G056-1-F018');
 expect(requests.saves).toBe(0);
});

test('列表分页可选库内产品，取消管理员手工录入回到选品窗口',async({page})=>{
 const {requests}=await mockPicker(page);
 await page.goto(entry);
 await page.getByRole('combobox',{name:'单据类型'}).selectOption({label:'定金单'});
 await page.getByRole('button',{name:'从产品库添加',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'选择产品添加',exact:true});
 await picker.getByRole('button',{name:'列表',exact:true}).click();
 await picker.getByRole('button',{name:'下一页'}).click();
 const table=picker.getByRole('table');
 await expect(table.getByRole('row').nth(1)).toContainText('G056-1-F018');
 const manual=picker.getByRole('button',{name:'改为手工录入（仅管理员）'});
 await manual.click();
 const confirm=page.getByRole('alertdialog',{name:'切换为管理员手工录入？'});
 await expect(confirm).toBeVisible();
 await page.screenshot({path:evidence+'manual-confirm-1440.png'});
 await page.keyboard.press('Escape');
 await expect(confirm).toHaveCount(0);
 await expect(manual).toBeFocused();
 await table.getByRole('button',{name:'选用产品 G056-1-F018'}).click();
 await picker.getByRole('button',{name:'平铺',exact:true}).click();
 await expect(picker.getByText('已选 1 项')).toBeVisible();
 await picker.getByRole('button',{name:'完成添加'}).click();
 const draft=page.getByRole('table',{name:'单据明细录入'});
 await expect(draft.locator('tbody tr')).toHaveCount(1);
 await expect(draft).toContainText('G056-1-F018');
 expect(requests.saves).toBe(0);
});
