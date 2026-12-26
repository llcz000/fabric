import {test,expect} from '@playwright/test';
const pattern='/tools/ui-preview/entries/ui-ux-internal-patterns.html';
const fabric='/tools/ui-preview/entries/ui-ux-internal-fabrics.html';
for(const entry of [
 {kind:'pattern',url:pattern,trigger:'查看 G0076 关联产品 21 个'}
]){
 test(entry.kind+' related fabric information is one compact data-only line',async({page})=>{
  for(const width of [1440,360]){
   await page.setViewportSize({width,height:900});
   await page.goto(entry.url);
   await page.getByRole('button',{name:entry.trigger,exact:true}).click();
   const dialog=page.getByRole('dialog');
   await expect(dialog).toContainText('G0076-1-F018');
   for(const label of ['品号','品名','成分','克重','门幅','备注'])await expect(dialog.getByText(label,{exact:true})).toHaveCount(0);
   const info=dialog.getByText('F018 · 轻薄印花雪纺 · 聚酯纤维 100% · 80 gsm · 145 cm · 适合裙装、衬衫',{exact:true}).first();
   await expect(info).toBeVisible();
   await expect(info).toHaveCSS('white-space','nowrap');
   expect((await info.boundingBox())!.height).toBeLessThanOrEqual(30);
   if(width===1440)expect((await dialog.locator('tbody tr').first().boundingBox())!.height).toBeLessThanOrEqual(56);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   await page.screenshot({path:'artifacts/ui-ux-pilot/related-products-compact-'+entry.kind+'-'+width+'.png'});
  }
 });
}

test.beforeEach(async({page})=>{
 page.on('pageerror',error=>{throw error;});
});

test('pattern total opens all colorways, current fabric details and paged products; Esc restores focus',async({page})=>{
 await page.goto(pattern);
 await expect(page.getByRole('columnheader',{name:'关联产品',exact:true})).toBeVisible();
 const trigger=page.getByRole('button',{name:'查看 G0076 关联产品 21 个',exact:true});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'花型关联产品 G0076',exact:true});
 await expect(dialog).toContainText('共 21 个产品');
 await expect(dialog).toContainText('G0076-1-F018');
 for(const text of ['F018','轻薄印花雪纺','聚酯纤维 100%','80 gsm','145 cm','适合裙装、衬衫'])await expect(dialog).toContainText(text);
 await page.screenshot({path:'artifacts/ui-ux-pilot/related-products-pattern-desktop.png',fullPage:true});
 await dialog.getByRole('button',{name:'下一页'}).click();
 await expect(dialog).toContainText('G0076-1-F021');
 await expect(dialog).toContainText('第 2 / 2 页');
 await expect(dialog.getByRole('button',{name:'下一页'})).toBeDisabled();
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(trigger).toBeFocused();
 await page.getByRole('button',{name:'查看 G0075 关联产品 0 个',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('暂无关联产品');
});
// AC-161
test('fabric count opens only product tiles and closes without leaving the library',async({page})=>{
 await page.goto(fabric);
 await page.getByRole('button',{name:'查看 F018 关联产品 5 个',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'面料关联产品 F018',exact:true});
 await expect(dialog).toContainText('共 5 个产品');
 await expect(dialog).toContainText('G0076-1-F018');
 await expect(dialog.getByRole('list',{name:'关联产品花型'}).getByRole('listitem')).toHaveCount(5);
 await expect(dialog.getByRole('table')).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'下一页'})).toHaveCount(0);
 await dialog.getByRole('button',{name:'关闭关联产品'}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('tbody tr')).toHaveCount(3);
 await page.getByRole('button',{name:'查看 F036 关联产品 0 个',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('暂无关联产品');
});
test('linked product failure can retry and retains accessible focus and 360px layout',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(pattern+'?linkedError=1');
 await page.getByRole('button',{name:'查看 G0076 关联产品 21 个',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog.getByRole('alert')).toContainText('关联产品读取失败');
 await dialog.getByRole('button',{name:'重试'}).click();
 await expect(dialog).toContainText('共 21 个产品');
 const bounds=await dialog.boundingBox();
 expect(bounds!.x).toBeGreaterThanOrEqual(0);
 expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(360);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.screenshot({path:'artifacts/ui-ux-pilot/related-products-pattern-mobile.png',fullPage:true});
 await dialog.getByRole('button',{name:'关闭关联产品'}).focus();
 await page.keyboard.press('Shift+Tab');
 expect(await dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
 await page.keyboard.press('Escape');
 await page.goto(fabric);
 await page.getByRole('button',{name:'查看 F032 关联产品 2 个',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('G0076-1-F032');
});
test('closing a loading request cannot reopen stale products and keeps the current search',async({page})=>{
 await page.goto(pattern+'?linkedDelay=1');
 await page.getByRole('searchbox',{name:'搜索编号'}).fill('G0076');
 await expect(page.getByRole('navigation',{name:'花型分页'})).toContainText('共 1 个花型');
 const trigger=page.getByRole('button',{name:'查看 G0076 关联产品 21 个',exact:true});
 await trigger.click();
 await expect(page.getByRole('status',{name:'',exact:true}).filter({hasText:'正在读取关联产品'})).toBeVisible();
 await page.getByRole('button',{name:'关闭关联产品'}).click();
 await expect(trigger).toBeFocused();
 await expect(page.getByRole('searchbox',{name:'搜索编号'})).toHaveValue('G0076');
 await trigger.click();
 await expect(page.getByRole('dialog')).toContainText('共 21 个产品');
 await page.keyboard.press('Escape');
 await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('unrelated product rows are rejected instead of appearing under the wrong pattern',async({page})=>{
 await page.goto(pattern+'?linkedMismatch=1');
 await page.getByRole('button',{name:'查看 G0076 关联产品 21 个',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog.getByRole('alert')).toContainText('关联产品资料无效');
 await expect(dialog.getByRole('table')).toHaveCount(0);
});


for(const entry of [
 {kind:'pattern',url:pattern,trigger:'查看 G0076 关联产品 21 个',count:20}
])test(entry.kind+' related products show matching thumbnails directly at desktop and mobile sizes',async({page})=>{
 await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="#f1e2df"/><path d="M5 120Q60 60 20 0M70 120Q10 60 65 0" fill="none" stroke="#54765b" stroke-width="4"/><circle cx="30" cy="40" r="12" fill="#bb647e"/><circle cx="50" cy="85" r="14" fill="#bb647e"/></svg>'}));
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});
  await page.goto(entry.url+'?linkedImages=1');
  await page.getByRole('button',{name:entry.trigger,exact:true}).click();
  const dialog=page.getByRole('dialog'),rows=dialog.locator('tbody tr');
  await expect(rows).toHaveCount(entry.count);
  const first=rows.first(),image=first.getByRole('img',{name:'花型 G0076-1',exact:true});
  await expect(image).toBeVisible();
  await expect.poll(()=>image.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
  await expect(image).toHaveCSS('object-fit','contain');
  await expect(rows.nth(4)).toContainText('暂无图片');
  const box=await image.boundingBox();expect(box!.width).toBe(40);expect(box!.height).toBe(40);
  if(width===1440)expect((await first.boundingBox())!.height).toBeLessThanOrEqual(56);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const bounds=await first.boundingBox();expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width);
  await page.screenshot({path:'artifacts/related-product-thumbnails/'+entry.kind+'-'+width+'.png'});
  if(entry.kind==='pattern'){
   await dialog.getByRole('button',{name:'下一页'}).click();
   await expect(rows).toHaveCount(1);await expect(rows.first().getByRole('img',{name:'花型 G0076-1',exact:true})).toBeVisible();
   await expect(dialog).toContainText('G0076-1-F021');
  }
  await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:entry.trigger,exact:true})).toBeFocused();
 }
});

test('thumbnail signing failure keeps product information and supports retry without losing the page',async({page})=>{
 await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#b77c8a"/></svg>'}));
 await page.goto(pattern+'?linkedImages=1&linkedImageError=1');
 await page.getByRole('button',{name:'查看 G0076 关联产品 21 个',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog).toContainText('缩略图暂不可用');await expect(dialog).toContainText('G0076-1-F018');
 await expect(dialog.locator('tbody tr')).toHaveCount(20);
 await dialog.getByRole('button',{name:'重试缩略图',exact:true}).click();
 await expect(dialog.getByRole('img',{name:'花型 G0076-1',exact:true}).first()).toBeVisible();
 await expect(dialog).not.toContainText('缩略图暂不可用');await expect(dialog).toContainText('第 1 / 2 页');
});

const fabricImageFixture='https://fabric-related-fixture.invalid/**';
const fabricImage='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="#f1e2df"/><path d="M5 120Q60 60 20 0M70 120Q10 60 65 0" fill="none" stroke="#54765b" stroke-width="4"/><circle cx="30" cy="40" r="12" fill="#bb647e"/><circle cx="50" cy="85" r="14" fill="#bb647e"/></svg>';

for(const width of [1440,360]){
 test('fabric tiles open the correct original and return to the same tile at '+width+'px',async({page})=>{
  const originalRequests:string[]=[];
  await page.route(fabricImageFixture,route=>{
   if(route.request().url().includes('/original/'))originalRequests.push(route.request().url());
   const image=route.request().url().includes('/original/')?
    fabricImage.replace('width="80" height="120"','width="600" height="900" viewBox="0 0 80 120"'):fabricImage;
   return route.fulfill({contentType:'image/svg+xml',body:image});
  });
  await page.setViewportSize({width,height:900});
  await page.goto(fabric+'?linkedImages=1');
  const trigger=page.getByRole('button',{name:'查看 F018 关联产品 5 个'});
  await trigger.click();
  const gallery=page.getByRole('dialog',{name:'面料关联产品 F018'});
  const tiles=gallery.getByRole('list',{name:'关联产品花型'}).getByRole('listitem');
  await expect(tiles).toHaveCount(5);
  await expect(tiles.nth(4)).toContainText('待上传');
  await expect(tiles.first().getByRole('img')).toHaveCSS('object-fit','contain');
  const tile=tiles.nth(1).getByRole('button',{name:'查看产品花型 G0075-1-F018'});
  await expect(tile.getByRole('img')).toHaveAttribute('src',/000000000075.svg$/);
  const [first,second,third]=await Promise.all([0,1,2].map(index=>tiles.nth(index).boundingBox()));
  expect(first!.y).toBe(second!.y);
  if(width===360)expect(third!.y).toBeGreaterThan(first!.y);
  else expect(third!.y).toBe(first!.y);
  expect(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  expect(originalRequests).toEqual([]);
  await page.screenshot({path:'artifacts/fabric-related-gallery/tiles-'+width+'.png'});
  await tile.click();
  const viewer=page.getByRole('dialog',{name:'花型原图 · G0075-1-F018'});
  const original=viewer.getByRole('img',{name:'当前配色花型原图'});
  await expect.poll(()=>original.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
  await expect(viewer.getByRole('complementary',{name:'花型详情'})).toContainText('成分');
  await expect(viewer.getByRole('link',{name:'查看产品'})).toHaveAttribute('href',/productId=.*preview=1/);
  expect(originalRequests).toHaveLength(1);
  expect(originalRequests[0]).toMatch(/original\/.*000000000075.svg$/);
  await page.screenshot({path:'artifacts/fabric-related-gallery/original-'+width+'.png'});
  await page.keyboard.press('Escape');
  await expect(tile).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
 });
}

test('fabric gallery retains loaded tiles when a later batch fails and retries in place',async({page})=>{
 await page.goto(fabric+'?linkedMany=1&linkedNextError=1');
 await page.getByRole('button',{name:'查看 F018 关联产品 5 个'}).click();
 const gallery=page.getByRole('dialog',{name:'面料关联产品 F018'});
 const tiles=gallery.getByRole('listitem');
 await expect(tiles).toHaveCount(40);
 await tiles.last().scrollIntoViewIfNeeded();
 await expect(gallery.getByRole('alert')).toContainText('关联产品读取失败');
 await expect(tiles).toHaveCount(40);
 await gallery.getByRole('button',{name:'重试',exact:true}).click();
 await expect(tiles).toHaveCount(55);
 await expect(tiles.last()).toContainText('G0022-1-F018');
});

test('fabric tile and original recover independently from image errors',async({page})=>{
 let thumbnailBroken=true,originalBroken=true;
 await page.route(fabricImageFixture,route=>{
  const original=route.request().url().includes('/original/');
  return (original?originalBroken:thumbnailBroken)?route.fulfill({status:404,body:''}):
   route.fulfill({contentType:'image/svg+xml',body:fabricImage});
 });
 await page.goto(fabric+'?linkedImages=1');
 await page.getByRole('button',{name:'查看 F018 关联产品 5 个'}).click();
 const gallery=page.getByRole('dialog',{name:'面料关联产品 F018'});
 const tile=gallery.getByRole('listitem').first();
 await expect(tile).toContainText('缩略图失败');
 thumbnailBroken=false;
 await tile.getByRole('button',{name:'重试缩略图 G0076-1-F018'}).click();
 await expect.poll(()=>tile.getByRole('img').evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
 await tile.getByRole('button',{name:'查看产品花型 G0076-1-F018'}).click();
 const viewer=page.getByRole('dialog',{name:'花型原图 · G0076-1-F018'});
 await expect(viewer.getByRole('alert')).toContainText('原图加载失败');
 originalBroken=false;
 await viewer.getByRole('button',{name:'重试原图'}).click();
 await expect.poll(()=>viewer.getByRole('img',{name:'当前配色花型原图'}).evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
});
