import {test,expect,type Locator} from '@playwright/test';

const entry='/tools/ui-preview/entries/ui-ux-internal-';
const evidence='artifacts/ui-ux-pilot/acceptance-layout';
async function touchSize(locator:Locator,minimum:number){
 await expect(locator).toBeVisible();
 const box=await locator.boundingBox();
 expect(box?.width).toBeGreaterThanOrEqual(minimum);
 expect(box?.height).toBeGreaterThanOrEqual(minimum);
}

for(const width of [360,1440]){
 test('pattern original controls keyboard focus and preserves gallery navigation at '+width,async({page})=>{
  await page.setViewportSize({width,height:800});
  await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({
   contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><rect width="240" height="180" fill="navy"/></svg>'
  }));
  await page.goto(entry+'patterns.html?gallery=1&dimensions');
  await page.getByRole('searchbox',{name:'搜索编号'}).fill('G0068');
  const trigger=page.getByRole('button',{name:'查看花型原图 G0068-1',exact:true});
  await trigger.click();
  const dialog=page.getByRole('dialog',{name:/花型原图 G0068-/});
  const close=dialog.getByRole('button',{name:'关闭原图'});
  await expect(close).toBeFocused();
  await touchSize(close,width===360?44:40);
  const next=dialog.getByRole('button',{name:'下一配色原图'});
  await touchSize(next,width===360?44:40);
  await page.keyboard.press('Shift+Tab');
  await expect(next).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('img',{name:'花型原图 G0068-2'})).toBeVisible();
  await expect(close).toBeFocused();
  await page.screenshot({path:evidence+'-pattern-dialog-'+width+'.png'});
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.getByRole('button',{name:'编辑花型及配色 G0068',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'编辑花型 G0068'});
  const nested=editor.getByRole('button',{name:'查看花型原图 G0068-1',exact:true});
  await nested.click();
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor).toBeVisible();
  await expect(nested).toBeFocused();
 });

 test('document result and one preview entry are reachable at '+width,async({page})=>{
  await page.setViewportSize({width,height:800});
  await page.goto(entry+'chrome.html?documents');
  const advanced=page.getByRole('button',{name:'更多筛选'});
  const no=page.locator('input[name="productNo"]');
  const region=page.getByRole('region',{name:'单据列表',exact:true});
  const order=region.getByRole('row').filter({hasText:'XS20261029-047'});
  const item=order.getByRole('button',{name:'预览 / Excel',exact:true});
  const color=page.locator('input[name="colorNo"]');
  const name=page.locator('input[name="productName"]');
  await expect(color).toHaveCount(0);
  await expect(advanced).toHaveCount(0);
  await expect(name).toBeVisible();
  const tops=await page.locator('.dq-search').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
  expect(tops).toHaveLength(3);expect(new Set(tops).size).toBe(1);
  await no.fill('G0001');await name.fill('雪纺');
  await page.getByRole('button',{name:'查询',exact:true}).click();
  await expect(page.getByRole('button',{name:'品名 · 雪纺'})).toBeVisible();
  await page.getByRole('button',{name:'清除筛选'}).click();
  await expect(no).toHaveValue('');
  await expect(name).toHaveValue('');
  const settlement=order.getByRole('combobox',{name:/结清状态/});
  await settlement.selectOption('true');
  await expect(settlement).toHaveValue('true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(()=>{(window as any).documentQa.fail=true;});
  await settlement.selectOption('false');
  await expect(page.getByRole('alert')).toContainText('单据已变更');
  await expect(settlement).toHaveValue('true');
  await page.evaluate(()=>{(window as any).documentQa.fail=false;});
  await settlement.selectOption('false');
  await expect(settlement).toHaveValue('false');
  await expect(order.getByText('销售发货码单',{exact:true})).toBeVisible();
  await expect(order.getByRole('button',{name:'复制单号'})).toHaveCount(0);
  await expect(item).toHaveCount(1);
  if(width===360){
   const box=(await item.boundingBox())!;
   const bounds=(await region.boundingBox())!;
   expect(box.x).toBeGreaterThanOrEqual(bounds.x);
   expect(box.x+box.width).toBeLessThanOrEqual(bounds.x+bounds.width);
   expect(box.y+box.height).toBeLessThanOrEqual(800);
   await touchSize(item,44);
  }
  await page.screenshot({path:evidence+'-documents-'+width+'.png'});
  await item.click();
  const preview=page.getByRole('region',{name:'V2单据打印预览'});
  const title=preview.getByRole('heading',{name:'单据预览 · 销售发货码单',exact:true});
  const sheet=preview.getByRole('region',{name:'单据纸面'});
  await expect(sheet).toBeVisible();
  if(width===360){
   await expect(title).toBeInViewport();
   await expect(preview.getByText('左右滑动查看整张单据')).toBeVisible();
   expect(await sheet.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   await touchSize(preview.getByRole('button',{name:'浏览器打印'}),44);
  }else await expect(title).toBeHidden();
  await page.screenshot({path:evidence+'-preview-'+width+'.png'});
  await page.emulateMedia({media:'print'});
  await expect(title).toBeHidden();
  await expect(sheet.locator('[data-v2-print-sheet] h2')).toHaveText('销售发货码单');
  await page.emulateMedia({media:'screen'});
  await preview.getByRole('button',{name:'返回查询'}).click();
  await expect(item).toBeVisible();
 });
}

test('phone keeps long names compact and exposes full values in the existing details',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto('/tools/ui-preview/entries/ui-ux-scan-selection.html?directory');
 const customer='非常长的客户公司名称用于验证手机选样显示'.repeat(8).slice(0,160);
 const contact='很长的客户联系人名称用于验证手机显示'.repeat(7).slice(0,110);
 await page.evaluate(({customer,contact})=>{
  Object.assign((window as any).scanSelectionFixture.groups[0].session,{customerReference:customer,contactName:contact});
 },{customer,contact});

 await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill(customer.slice(0,12));
 const row=page.getByRole('article').first();
 const name=row.getByRole('button',{name:'选样明细 '+customer+' '+contact,exact:true});
 for(const text of [name.getByText(customer,{exact:true}),row.getByText(contact,{exact:true})]){
  await expect(text).toBeVisible();
  await expect(text).toHaveCSS('-webkit-line-clamp','2');
  expect(await text.evaluate(el=>el.clientHeight)).toBeLessThanOrEqual(34);
 }
 await expect(row.getByRole('button',{name:/^导出 Excel/})).toBeInViewport();
 await expect(row.getByRole('button',{name:/^删除选样单/})).toBeInViewport();
 await page.screenshot({path:evidence+'-samples-360.png'});
 await name.click();
 const title=page.getByRole('heading',{name:customer+' · 选样明细',exact:true});
 const header=page.locator('.sample-review-detail-head');
 expect((await header.boundingBox())!.height).toBeLessThanOrEqual(56);
 for(const text of [title,page.getByText('联系人 '+contact,{exact:true})]){
  await expect(text).toBeVisible();
  await expect(text).toHaveCSS('white-space','nowrap');
  await expect(text).toHaveCSS('text-overflow','ellipsis');
  await text.click();
  await expect(text).toBeFocused();
  expect(await text.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight&&getComputedStyle(el).whiteSpace==='normal')).toBe(true);
 }
 await title.focus();
 await title.blur();
 expect((await header.boundingBox())!.height).toBeLessThanOrEqual(56);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.screenshot({path:evidence+'-sample-detail-360.png'});
});

test('phone libraries keep actions reachable, fabric swipe hint and product table scrolling',async({page})=>{
 test.setTimeout(120_000);
 await page.setViewportSize({width:360,height:800});
 await page.goto(entry+'patterns.html?dimensions',{waitUntil:'domcontentloaded'});
 const patterns=page.getByRole('table',{name:'花型母版列表'});
 const firstPattern=patterns.getByRole('row').filter({has:page.getByRole('button',{name:/^编辑花型及配色/})}).first();
 await expect(firstPattern).toBeVisible();
 await touchSize(page.getByRole('button',{name:'新增花型',exact:true}),44);
 await touchSize(firstPattern.getByRole('button',{name:/^编辑花型及配色/}),44);
 await touchSize(firstPattern.getByRole('button',{name:/^查看 .* 关联产品/}),44);
 expect(await patterns.evaluate(table=>table.scrollWidth)).toBeLessThanOrEqual(await patterns.evaluate(table=>table.clientWidth)+1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.screenshot({path:evidence+'-patterns-360.png'});
 for(const [key,url] of [
  ['fabrics',entry+'fabrics.html'],
  ['products',entry+'fabrics.html?products=1']
 ]){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const settings=page.getByRole('button',{name:'列设置',exact:true});
  if(key==='fabrics'){
   await expect(page.getByText('左右滑动查看全部字段',{exact:true})).toBeVisible();
   await touchSize(settings,44);
  }else{
   const region=page.getByRole('region',{name:'产品列表',exact:true});
   const row=region.locator('tbody tr').first();
   const number=row.getByRole('cell',{name:'G0076-1-F018',exact:true});
   await expect(number).toBeInViewport();
   expect(await number.evaluate(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1)).toBe(true);
   await expect(settings).toHaveCount(0);
   const action=row.getByRole('button',{name:'查看产品图 G0076-1-F018',exact:true});
   await action.scrollIntoViewIfNeeded();
   await expect(action).toBeInViewport({ratio:1});
   await touchSize(action,44);
   expect(await region.evaluate(el=>el.scrollLeft>0&&el.scrollWidth>el.clientWidth)).toBe(true);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({path:evidence+'-'+key+'-360.png'});
 }
 await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({
  contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><rect width="240" height="180" fill="navy"/></svg>'
 }));
 for(const width of [360,1440]){
  await page.setViewportSize({width,height:800});
  const minimum=width===360?44:40;
  await page.goto(entry+'fabrics.html?products=1&linkedImages=1',{waitUntil:'domcontentloaded'});
  const image=page.getByRole('button',{name:/^查看花型原图/}).first();
  await image.click();
  const original=page.getByRole('dialog',{name:/^花型原图/});
  await expect(original.getByRole('img')).toBeVisible();
  await touchSize(original.getByRole('button',{name:'关闭图片预览'}),minimum);
  await page.screenshot({path:evidence+'-product-dialog-'+width+'.png'});
  await page.keyboard.press('Escape');
  await expect(image).toBeFocused();
  await page.goto(entry+'cards.html',{waitUntil:'domcontentloaded'});
  const qr=page.getByRole('button',{name:/^放大色卡二维码/}).first();
  await touchSize(qr,minimum);
  await page.screenshot({path:evidence+'-cards-'+width+'.png'});
  await qr.click();
  await touchSize(page.getByRole('button',{name:'关闭二维码'}),minimum);
  await page.screenshot({path:evidence+'-card-dialog-'+width+'.png'});
  await page.keyboard.press('Escape');
  await expect(qr).toBeFocused();
 }
});

test('dashboard date actions fit both viewports and meet the button size rules',async({page})=>{
 for(const width of [360,1440]){
  await page.setViewportSize({width,height:800});
  await page.goto(entry+'chrome.html?stats');
  await expect(page.getByRole('region',{name:'核心经营指标'})).toBeVisible();
  const minimum=width===360?44:40;
  for(const name of ['近 7 天','近 30 天','本月','全部','查询统计','重置']){
   await touchSize(page.getByRole('button',{name,exact:true}),minimum);
  }
  const recent=page.getByRole('button',{name:'近 7 天'});
  await recent.click();
  await expect(recent).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'重置'}).click();
  await expect(page.getByRole('button',{name:'全部',exact:true})).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:evidence+'-dashboard-'+width+'.png'});
 }
});

test('AC-142 dashboard selection ranking follows filters and recovers independently',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});
  await page.goto(entry+'chrome.html?stats');
  const panel=page.getByRole('region',{name:'货号选样排行'});
  const rows=panel.getByRole('listitem');
  await expect(rows).toHaveCount(20);
  await expect(rows.first()).toHaveText('G0393-1-F001人丝顺纡绉选样次数42 次');
  await expect(rows.first().locator('.pattern-image-code')).toHaveCSS('font-weight','400');
  await expect(rows.last()).toContainText('G0374-2-F004');
  await expect(rows.nth(5)).toContainText('暂无图片');
  await panel.scrollIntoViewIfNeeded();
  await expect.poll(()=>panel.locator('img').evaluateAll(imgs=>imgs.filter(img=>(img as HTMLImageElement).naturalWidth>0).length)).toBe(19);
  const tiles=await rows.evaluateAll(nodes=>nodes.map(node=>{
   const {x,y,bottom}=node.getBoundingClientRect();
   return {x,y,bottom,count:node.textContent?.match(/选样次数(\d+)\s*次/)?.[1],
    thumbnailText:node.querySelector('.v2-sample-thumb')?.parentElement?.textContent,
    overflow:node.scrollWidth>node.clientWidth};
  }));
  const columns=width===1440?10:3;
  expect(tiles.filter(tile=>tile.y===tiles[0].y)).toHaveLength(columns);
  for(const [i,tile] of tiles.entries()){
   expect(tile.count).toBe(String(42-i*2));
   expect(tile.thumbnailText).toBe(i===5?'暂无图片':'');
   expect(tile.overflow).toBe(false);
   if(i%columns)expect(tile.x).toBeGreaterThan(tiles[i-1].x);
   else if(i)expect(tile.y).toBeGreaterThan(tiles[i-1].bottom);
  }
  expect((await rows.first().getByRole('img').boundingBox())!.width).toBeGreaterThan(90);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await panel.screenshot({path:evidence+'-ranking-'+width+'.png'});
  await page.evaluate(()=>{(window as any).documentQa.failImages=true;});
  await page.getByRole('button',{name:'近 7 天'}).click();
  await expect(rows).toHaveCount(3);
  expect(await page.evaluate(()=>(window as any).documentQa.rankUrl)).toMatch(/ranking\?from=\d{4}-\d\d-\d\d&to=\d{4}-\d\d-\d\d$/);
  await expect(rows.first()).toContainText('42 次');
  await page.evaluate(()=>{(window as any).documentQa.failImages=false;});
  await rows.first().getByRole('button',{name:/重试花型/}).press('Enter');
  await expect(rows.first().getByRole('img')).toBeVisible();
  await page.getByLabel('截止日期').fill('');
  await page.getByRole('button',{name:'查询统计'}).click();
  await expect(panel).toContainText('所选时段暂无选样记录');
  await page.evaluate(()=>{(window as any).documentQa.fail=true;});
  await page.getByRole('button',{name:'重置'}).click();
  await expect(panel.getByRole('alert')).toContainText('选样排行读取失败');
  await expect(page.getByRole('region',{name:'核心经营指标'})).toBeVisible();
  await page.evaluate(()=>{(window as any).documentQa.fail=false;});
  await panel.getByRole('button',{name:'重试'}).press('Enter');
  await expect(panel.getByRole('heading')).toBeFocused();
  await expect(rows).toHaveCount(20);
 }
});

test('phone preview exposes the paper type for samples, sales and deposits',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 for(const [type,title] of [['sample','样布码单'],['bulk','销售发货码单'],['deposit','定金单']]){
  await page.goto(entry+'chrome.html?documents&type='+type);
  await page.getByRole('button',{name:'预览 / Excel',exact:true}).click();
  await expect(page.getByRole('heading',{name:'单据预览 · '+title})).toBeInViewport();
  const sheet=page.getByRole('region',{name:'单据纸面'});
  await expect(sheet.locator('[data-v2-print-sheet] h2')).toHaveText(title);
  await sheet.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(()=>sheet.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
 }
});
