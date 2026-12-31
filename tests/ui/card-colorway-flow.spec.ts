// V2-08, V2-09, V2-10 / AC-84, AC-163, AC-164
import {themeColor} from './control-baseline';
import {test,expect} from '@playwright/test';
const directory='/tools/ui-preview/entries/ui-ux-scan-selection.html?directory';
const detailGrid='ul[aria-label="已选配色平铺"]';
test.beforeEach(async({page})=>{await page.route('https://fabric-scan-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="pink"/></svg>'}));});

test('details survive reload and browser back/forward without retaining customer data in storage',async({page})=>{
 await page.goto(directory);await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await expect(page).toHaveURL(/sessionId=11/);await page.reload();
 await expect(page.getByRole('region',{name:'客户选样明细',exact:true})).toBeVisible();
 await expect(page.locator(detailGrid+' li')).toHaveCount(6);
 for(const width of [1440,360]){await page.setViewportSize({width,height:900});await expect(page.locator(detailGrid+' img')).toHaveCount(6);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'artifacts/sample-detail-fixes/details-'+width+'.png',fullPage:true});}
 expect(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}).includes('林女士'))).toBe(false);
 await page.getByRole('button',{name:'返回列表',exact:true}).click();
 await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toBeVisible();await expect(page).not.toHaveURL(/sessionId=/);
 await page.goBack();await expect(page.locator(detailGrid+' li')).toHaveCount(6);
 await page.goForward();await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toBeVisible();
});

test('a missing or unauthorized routed session remains an explicit error with a working return action',async({page})=>{
 for(const suffix of ['&denyDetails#/samples?sessionId=11','#/samples?sessionId=999']){
  await page.goto(directory+suffix);await expect(page.getByRole('alert')).toHaveText('无权查看或选样单不存在');
  await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'返回客户选样',exact:true}).click();await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toBeVisible();
 }
});

test('one missing asset does not blank the other colorways and failed thumbnails can retry',async({page})=>{
 await page.route('https://fabric-scan-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="pink"/></svg>'}));
 await page.goto(directory+'&networkImages&badAsset');await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await expect(page.locator(detailGrid+' img')).toHaveCount(5);
 await expect(page.getByRole('button',{name:'重试花型 G0886-1 缩略图'})).toBeVisible();
 await expect(page.getByRole('checkbox',{name:'勾选配色 G0886-1，色卡 G0886-F018',exact:true})).not.toBeChecked();
 await page.getByRole('button',{name:'重试花型 G0886-1 缩略图'}).click();
 await expect(page.getByRole('checkbox',{name:'勾选配色 G0886-1，色卡 G0886-F018',exact:true})).not.toBeChecked();
});

test('transient image batch failure recovers automatically and an expired image gets a fresh signature once',async({page})=>{
 let first=true;await page.route('https://fabric-scan-fixture.invalid/**',route=>{if(first){first=false;return route.fulfill({status:403,body:'Expired signature'});}return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="pink"/></svg>'});});
 await page.goto(directory+'&networkImages&failImagesOnce');await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await expect(page.locator(detailGrid+' img')).toHaveCount(6);
 await expect.poll(()=>page.locator(detailGrid+' img').evaluateAll(images=>images.every(image=>(image as HTMLImageElement).complete&&(image as HTMLImageElement).naturalWidth>0))).toBe(true);
 expect((await page.evaluate(()=>(window as any).sampleImageRequests)).length).toBeLessThanOrEqual(4);
});

test('only the current twenty cards request image signatures, including after delayed pagination',async({page})=>{
 await page.setViewportSize({width:360,height:720});
 await page.goto(directory+'&networkImages&manyCards');await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await page.getByRole('group',{name:'选样明细视图'}).getByRole('button',{name:'列表',exact:true}).click();
 await expect(page.locator('[data-selected-card]')).toHaveCount(20);
 await expect.poll(()=>page.evaluate(()=>(window as any).sampleImageRequests.flat().length)).toBe(20);
 const firstPageIds=await page.evaluate(()=>(window as any).sampleImageRequests.flat());
 await page.getByRole('button',{name:'下一页',exact:true}).click();await expect(page.locator('[data-selected-card]')).toHaveCount(5);
 await expect.poll(()=>page.evaluate(()=>(window as any).sampleImageRequests.flat().length)).toBe(30);
 const allIds=await page.evaluate(()=>(window as any).sampleImageRequests.flat());expect(allIds.slice(20).some((id:string)=>firstPageIds.includes(id))).toBe(false);
});
test.beforeEach(async({page})=>{page.on('pageerror',error=>{throw error;});await page.route('https://fabric-card-fixture.invalid/**',route=>{const id=Number(route.request().url().match(/(\d+)\.svg/)?.[1]??1);return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="${['#ede5df','#d9e7ec','#e9dce8','#e3e8d8'][id%4]}"/><path d="M0 100Q70 30 120 40" fill="none" stroke="#607369" stroke-width="2"/><circle cx="55" cy="45" r="20" fill="#ae7286"/></svg>`});});});
test('card library directly displays every colorway, keeps different fabrics separate and never opens originals',async({page})=>{
 test.setTimeout(60_000);
 await page.goto('/tools/ui-preview/entries/ui-ux-internal-cards.html');const row=page.locator('table tbody tr').first();
 await expect(row.getByRole('img')).toHaveCount(6);await expect(page.getByRole('button',{name:/查看花型/})).toHaveCount(0);
 await row.getByRole('img').first().click();await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.screenshot({path:'artifacts/card-colorways/library-1440.png',fullPage:true});
});
test('details default to image tiles and retain selection when switching to the card list on both screens',async({page})=>{
 for(const width of [1440,360]){await page.setViewportSize({width,height:900});await page.goto(directory);await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
  const views=page.getByRole('group',{name:'选样明细视图'});
  const choice=page.getByRole('checkbox',{name:'勾选配色 G0886-1，色卡 G0886-F018',exact:true});
  await expect(views.getByRole('button',{name:'平铺',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator(detailGrid+' li')).toHaveCount(6);
  const item=page.locator(detailGrid+' li').filter({hasText:'G0886-6-F018'});
  await expect(item.getByText('G0886-6-F018',{exact:true})).toBeVisible();
  await expect(item.getByText('轻薄印花雪纺',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:'artifacts/card-colorways/details-'+width+'.png',fullPage:true});
  await choice.check();
  await views.getByRole('button',{name:'列表',exact:true}).click();
  await expect(page.locator('[data-selected-card]').first()).toContainText('聚酯纤维 100%');
  await expect(page.getByRole('columnheader').first()).toHaveText('色卡号');
  await expect(choice).toBeChecked();
 }
});

test('selected samples sort by pattern number before subsequent image and list batches',async({page})=>{
 await page.setViewportSize({width:360,height:720});
 await page.goto(directory+'&manyCards');
 await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
 const tiles=page.getByRole('list',{name:'已选配色平铺'}).getByRole('listitem');
 const sort=page.getByRole('combobox',{name:'花型号排序'});
 await expect(sort).toHaveCount(0);
 await expect(tiles.first()).toContainText('G9023-1');
 await expect(tiles).toHaveCount(20);
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
 await expect(tiles).toHaveCount(30);
 await expect(tiles.last()).toContainText('G0886-6');
 await page.getByRole('group',{name:'选样明细视图'}).getByRole('button',{name:'列表',exact:true}).click();
 await expect(page.locator('[data-selected-card]').first()).toContainText('G9023-F018');
});
test('manual picker directly shows candidates and selected labels; explicit canceled-color restoration survives failed add',async({page})=>{
 await page.setViewportSize({width:360,height:900});await page.goto(directory);await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();await page.getByRole('button',{name:'看图选样',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});await expect(dialog.getByRole('button',{name:'G0886-F018',exact:true})).toHaveCount(0);
 const selected=dialog.getByRole('checkbox',{name:'配色 G0886-1-F018',exact:true});await expect(selected).toBeVisible();await expect(selected).toBeDisabled();await expect(dialog.getByText('本单已选',{exact:true})).toHaveCount(6);
 const candidate=dialog.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true});await expect(candidate).not.toBeChecked();await candidate.check();
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});await dialog.getByRole('button',{name:'加入选样'}).click();await expect(dialog.getByRole('alert')).toBeVisible();await expect(candidate).toBeChecked();
 await page.screenshot({path:'artifacts/card-colorways/manual-error-360.png',fullPage:true});
 await dialog.getByRole('button',{name:'加入选样'}).click();await expect(dialog).toHaveCount(0);
 await page.screenshot({path:'artifacts/card-colorways/manual-360.png',fullPage:true});
 await expect(page.getByRole('button',{name:'看图选样',exact:true})).toBeFocused();await expect(page.locator(detailGrid+' li')).toHaveCount(7);
});
test('ordinary first selection searches by full card number without adding a whole card',async({page})=>{
 await page.goto(directory);await page.getByRole('button',{name:'新建选样单',exact:true}).click();await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
 const trigger=page.getByRole('button',{name:'看图选样',exact:true});await trigger.click();const dialog=page.getByRole('dialog',{name:'看图选样'});
 await expect(dialog.getByRole('checkbox',{name:'配色 G0886-1-F018',exact:true})).not.toBeChecked();
 await expect(dialog.getByText('输入色卡编码',{exact:true})).toHaveCount(0);
 await dialog.getByRole('searchbox',{name:'搜索货号、花型号或品名',exact:true}).fill('G0626-F018');
 const results=dialog.getByRole('list',{name:'可补选配色'});await expect(results.getByRole('listitem')).toHaveCount(3);
 await expect(results.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(0);
 await results.getByRole('button',{name:'查看原图 G0626-1-F018'}).click();
 await expect(page.locator('[data-v2-image-dialog]')).toContainText('门幅');
 await page.keyboard.press('Escape');
 await expect(dialog.getByText('待加入 0 个配色')).toBeVisible();
 await page.screenshot({path:'artifacts/card-colorways/search-picker-1440.png',fullPage:true});
 await dialog.getByRole('searchbox').fill('G0626-2-F018');
 await expect(results.getByRole('listitem')).toHaveCount(1);
 await expect(results.getByRole('checkbox',{name:'配色 G0626-2-F018',exact:true})).not.toBeChecked();
 await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
 await page.getByRole('button',{name:'返回列表',exact:true}).click();
 await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toBeFocused();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(0);
});

test('manual selection fits ten desktop and two mobile columns and links thumbnails to reusable product details',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(directory+'&manyCandidates');
 await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
 await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toHaveCount(0);
 const original=page.getByRole('button',{name:'查看原图 G0886-1-F018',exact:true});
 await original.click();
 const preview=page.getByRole('dialog',{name:/花型原图/});
 await expect(preview.getByText('聚酯纤维 100%',{exact:true})).toBeVisible();
 await page.screenshot({path:'artifacts/card-colorways/detail-original-1440.png'});
 await page.keyboard.press('Escape');await expect(original).toBeFocused();
 await page.getByRole('button',{name:'看图选样',exact:true}).click();
 const gallery=page.getByRole('list',{name:'可补选配色'}),tiles=gallery.getByRole('listitem');
 await expect.poll(()=>tiles.count()).toBeGreaterThanOrEqual(20);
 const columns=()=>gallery.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
 expect(await columns()).toBe(10);
 await page.screenshot({path:'artifacts/card-colorways/tile-density-1440.png'});
 await page.setViewportSize({width:360,height:800});
 await expect.poll(columns).toBe(2);
 expect(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});
test('one manual add saves all checked colorways across cards and keeps different fabrics separate',async({page})=>{
 await page.goto(directory);await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();await page.evaluate(()=>{(window as any).scanSelectionFixture.addOtherFabric();});await page.getByRole('button',{name:'看图选样',exact:true}).click();const dialog=page.getByRole('dialog',{name:'看图选样'});
 for(const no of ['G0626-1-F018','G0626-2-F018','G0886-1-F025']){
  await dialog.getByRole('searchbox').fill(no);
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await dialog.getByRole('checkbox',{name:'配色 '+no,exact:true}).check();
 }
 await expect(page.locator('[aria-label=操作提示] [role=status]')).toHaveCount(0);
 await dialog.getByText('加入选样',{exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>
  ['200','201','300'].filter(id=>(window as any).scanSelectionFixture.state.selected.has(id))
 )).toEqual(['200','201','300']);
 await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('region',{name:'操作提示'}).getByRole('status')).toHaveText(['已加入 3 款配色']);
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.selected.size)).toBe(9);
 await page.screenshot({path:'artifacts/manual-add-all/success-1440.png',fullPage:true});
 await page.keyboard.press('Escape');
 await page.getByRole('group',{name:'选样明细视图'}).getByRole('button',{name:'列表',exact:true}).click();
 await expect(page.locator('[data-selected-card]')).toHaveCount(3);await expect(page.locator('[data-selected-card="12"]')).toContainText('G0886-F018');await expect(page.locator('[data-selected-card="14"]')).toContainText('G0886-F025');
 await page.screenshot({path:'artifacts/card-colorways/different-fabrics-1440.png',fullPage:true});
});

test('a later card failure keeps only remaining choices for retry in first visual selection',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(directory);await page.getByRole('button',{name:'新建选样单',exact:true}).click();
 await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
 const trigger=page.getByRole('button',{name:'看图选样',exact:true});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});
 const first=dialog.getByRole('checkbox',{name:'配色 G0886-1-F018',exact:true});
 const second=dialog.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true});
 await first.check();await second.check();
 await page.evaluate(()=>{(window as any).scanSelectionFixture.manualControl.failCardId='13';});
 const join=dialog.getByRole('button',{name:'加入选样',exact:true});
 await join.click();
 await expect(dialog.getByRole('alert')).toContainText('保存未确认');
 await expect(dialog.getByRole('status')).toContainText('已确认加入 1 款配色，剩余 1 款待确认');
 await expect(page.locator('[aria-label=操作提示] [role=status]')).toHaveCount(0);
 await expect(first).toBeDisabled();await expect(first).toBeChecked();
 await expect(second).toBeChecked();await expect(second).toBeEnabled();
 const cell=dialog.getByRole('list',{name:'可补选配色'}).getByRole('listitem').first();
 expect(await cell.evaluate(element=>element.firstElementChild!.getBoundingClientRect().width/element.clientWidth)).toBeGreaterThan(0.95);
 await page.screenshot({path:'artifacts/manual-add-all/partial-failure-360.png',fullPage:true});
 await join.click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('region',{name:'操作提示'}).getByRole('status')).toHaveText(['已加入 1 款配色']);
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.manualRequests)).toEqual([
  {cardId:'12',productIds:['100']},{cardId:'13',productIds:['200']},{cardId:'13',productIds:['200']},
 ]);
 await page.keyboard.press('Escape');
 await expect(trigger).toBeFocused();
});

test('phone card library shows the whole card row and its colorways without horizontal scrolling',async({page})=>{
 await page.setViewportSize({width:360,height:900});await page.goto('/tools/ui-preview/entries/ui-ux-internal-cards.html');const row=page.locator('tbody tr').first();await expect(row.getByRole('img')).toHaveCount(6);
 const region=page.getByRole('region',{name:'色卡列表，可横向滚动'});expect(await region.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 const last=row.getByRole('figure').last();const bounds=await last.boundingBox();expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(360);await expect(row.getByRole('button',{name:'分享花型产品 G0886-F018'})).toBeVisible();
 await page.screenshot({path:'artifacts/card-colorways/library-360.png',fullPage:true});
});

test('card gallery scroll appends the next batch, keeps filters visible and table still offers pages',async({page})=>{
 await page.setViewportSize({width:1440,height:800});
 await page.goto('/tools/ui-preview/entries/ui-ux-internal-cards.html?sorting&scrollThumbnails&failNextGalleryBatch');
 const mode=page.getByRole('group',{name:'色卡视图'});
 await expect(mode.getByRole('button')).toHaveText(['平铺','列表']);
 await mode.getByRole('button',{name:'平铺',exact:true}).click();
 const filters=page.getByRole('search',{name:'色卡筛选'});
 const tiles=page.getByRole('list',{name:'色卡平铺'}).getByRole('listitem');
 await expect(tiles).toHaveCount(50);
 await expect(page.getByRole('navigation',{name:/色卡.*分页/})).toHaveCount(0);
 const first=await tiles.first().textContent();
 const firstImage=tiles.first().locator('img');
 await expect(firstImage).toBeVisible();
 const firstSource=await firstImage.getAttribute('src');
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
 const alert=page.getByRole('alert');
 await expect(alert).toContainText('色卡加载失败');
 await expect(tiles).toHaveCount(50);
 await expect.poll(()=>filters.evaluate(node=>node.parentElement!.getBoundingClientRect().top)).toBeCloseTo(0,0);
 await alert.getByRole('button',{name:'重试',exact:true}).click();
 await expect(tiles).toHaveCount(72);
 await expect(tiles.first()).toHaveText(first!);
 await expect(firstImage).toHaveAttribute('src',firstSource!);
 await tiles.last().scrollIntoViewIfNeeded();
 await expect(tiles.last().locator('img')).toBeVisible();
 await page.screenshot({path:'artifacts/card-gallery-scroll/library-1440.png'});
 await page.setViewportSize({width:360,height:720});
 await tiles.last().scrollIntoViewIfNeeded();
 await expect(filters.getByRole('searchbox',{name:'查找色卡'})).toBeInViewport({ratio:1});
 await page.screenshot({path:'artifacts/card-gallery-scroll/library-360.png'});
 await filters.getByRole('searchbox',{name:'查找色卡'}).fill('G100-');
 await expect(tiles).toHaveCount(2);
 await expect(tiles.first()).toContainText('G100-');
 await filters.getByRole('searchbox',{name:'查找色卡'}).fill('');
 await page.getByRole('button',{name:'列表',exact:true}).click();
 await expect(page.locator('tbody tr')).toHaveCount(50);
 await expect(page.getByRole('navigation',{name:'色卡分页',exact:true})).toBeVisible();
});

test('manual gallery keeps descending order and preserves choices across a failed scroll batch',async({page})=>{
 await page.setViewportSize({width:360,height:720});
 await page.goto(directory+'&manyCandidates&failNextCandidateBatch');
 await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
 await page.getByRole('button',{name:'看图选样',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});
 const gallery=dialog.getByRole('list',{name:'可补选配色'}),tiles=gallery.getByRole('listitem');
 await expect(dialog.getByRole('combobox',{name:'花型号排序'})).toHaveCount(0);
 await expect(tiles.first()).toContainText('G9023');
 const first=dialog.getByRole('checkbox',{name:'配色 G9023-1-F018',exact:true});
 await expect(tiles).toHaveCount(20);
 await first.check();
 await gallery.evaluate(grid=>{grid.parentElement!.scrollTop=grid.parentElement!.scrollHeight;});
 await expect(dialog.getByRole('alert')).toContainText('色卡检索失败');
 await expect(first).toBeChecked();
 await expect(tiles).toHaveCount(20);
 await dialog.getByRole('button',{name:'重试检索',exact:true}).click();
 await expect(tiles).toHaveCount(33);
 const last=dialog.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true});
 await last.check();
 await expect(first).toBeChecked();
 await expect(dialog.getByText('待加入 2 个配色',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('searchbox',{name:'搜索货号、花型号或品名'})).toBeInViewport({ratio:1});
 await page.screenshot({path:'artifacts/card-gallery-scroll/manual-360.png'});
 await dialog.getByRole('button',{name:'加入选样',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.manualRequests)).toEqual([
  {cardId:'53',productIds:['423']},{cardId:'13',productIds:['200']},
 ]);
});


test('first visual selection failure leaves the modal retryable and cancelable without losing the chosen subset',async({page})=>{
 await page.goto(directory);await page.getByRole('button',{name:'新建选样单',exact:true}).click();await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();const trigger=page.getByRole('button',{name:'看图选样',exact:true});await trigger.click();const dialog=page.getByRole('dialog',{name:'看图选样'}),choice=dialog.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true}),join=dialog.getByRole('button',{name:'加入选样'});
 await choice.check();await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});await join.click();await expect(dialog.getByRole('alert')).toContainText('保存未确认');await expect(choice).toBeChecked();await expect(join).toBeEnabled();await expect(dialog.getByRole('button',{name:'关闭看图选样'})).toBeEnabled();
 await join.click();await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.selected.size)).toBe(1);
 await expect(page.getByRole('region',{name:'操作提示'}).getByRole('status')).toHaveText(['已加入 1 款配色']);
});

test('a permanently broken thumbnail stops automatic retries and its manual retry never selects the colorway',async({page})=>{
 await page.setViewportSize({width:360,height:900});let attempts=0;
 await page.route('https://fabric-scan-fixture.invalid/**',route=>{if(route.request().url().includes('000000000100')){attempts++;return route.fulfill({status:403,body:'Unavailable'});}return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>'});});
 await page.goto(directory+'&networkImages');await page.getByRole('button',{name:'选样明细 林女士'}).click();
 const retry=page.getByRole('button',{name:'重试花型 G0886-1 缩略图'});await expect(retry).toBeEnabled();expect(attempts).toBe(2);
 await retry.click();await expect.poll(()=>attempts).toBe(3);await expect(retry).toBeEnabled();
 await expect(page.getByRole('checkbox',{name:'勾选配色 G0886-1，色卡 G0886-F018',exact:true})).not.toBeChecked();
 await page.screenshot({path:'artifacts/sample-detail-fixes/thumbnail-error-360.png',fullPage:true});
});

const requireNoDesktopColumnSettings=async(page:import('@playwright/test').Page)=>expect(page.getByRole('button',{name:'列设置',exact:true})).toHaveCount(0,{timeout:500});
test('自验负例：桌面列表恢复列设置时不能通过',async({page})=>{
 for(const entry of ['internal-cards.html','internal-fabrics.html']){
  await page.goto('/tools/ui-preview/entries/ui-ux-'+entry);
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await requireNoDesktopColumnSettings(page);
  await page.locator('table').first().evaluate(el=>{
   const button=document.createElement('button');button.textContent='列设置';el.before(button);
  });
  let rejected=false;
  try{await requireNoDesktopColumnSettings(page)}catch{rejected=true}
  expect(rejected,entry).toBe(true);
 }
});
const desktopControlPages={
  "inventory":"internal-chrome.html?inventory",
  "models":"model-gallery.html",
  "cards": "internal-cards.html?sorting&scrollThumbnails",
  "patterns": "internal-patterns.html?shell=1&grid-review=1",
  "products": "internal-fabrics.html?products=1&catalogGrid=1&linkedImages=1",
  "fabrics": "internal-fabrics.html",
  "customers": "internal-chrome.html?customers",
  "documents": "internal-chrome.html?documents",
  "stats": "internal-chrome.html?stats",
  "samples": "scan-selection.html?directory"
};
for(const [name,path] of Object.entries(desktopControlPages)){
 test('桌面统一控件 '+name,async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/tools/ui-preview/entries/ui-ux-'+path);
  if(name==='inventory')await page.getByRole('button',{name:'库存台账'}).click();
  const bar=page.locator('[data-fu=filter]').first();
  await expect(bar,name).toBeVisible();
  const surface=page.locator('.card-library-filters,.sample-directory-tools,.v2-stats-filters,[data-fu=filter]').first();
  for(const area of [surface,bar]){
   await expect(area,name).toHaveCSS('border-top-width','0px');
   await expect(area,name).toHaveCSS('background-color',await themeColor(page,'bg'));
   await expect(area,name).toHaveCSS('box-shadow','none');
  }
  await expect(page.locator('#root')).toHaveCSS('background-color',await themeColor(page,'bg'));
  const field=bar.locator('.fu-search,.pattern-library-search,.dq-search,[data-fu=search],input[type=date],select').first();
  await expect(surface,name).toHaveCSS('padding-left','0px');
  await expect(field,name).toHaveCSS('height','40px');
  await expect(field,name).toHaveCSS('font-size','14px');
  await expect(field,name).toHaveCSS('border-radius','8px');
  await expect(field,name).toHaveCSS('background-color',await themeColor(page,'bg'));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth),name).toBeLessThanOrEqual(1440);
  if(name==='products'||name==='patterns'||name==='cards')await bar.getByRole('button',{name:'列表',exact:true}).click();
  await requireNoDesktopColumnSettings(page);
  if(name!=='cards')return;
  const query=bar.getByRole('searchbox',{name:'查找色卡'});
  await query.fill('G');
  await expect(field).not.toHaveCSS('box-shadow','none');
  await bar.getByRole('button',{name:'清空色卡搜索'}).click();
  await expect(query).toBeFocused();
  await expect(query).toHaveValue('');
  const table=page.getByRole('table',{name:'色卡列表'});
  await expect(table.locator('th').first()).toHaveCSS('font-size','13px');
  await expect(table.locator('td').first()).toHaveCSS('font-size','14px');
  await page.getByRole('button',{name:'导出 Excel'}).click();
  const row=table.locator('tbody tr').first();
  await row.getByRole('checkbox').check();
  await expect(row).toHaveAttribute('data-picked','true');
  await expect(row.locator('td').first()).toHaveCSS('background-color',await themeColor(page,'selected'));
 });
}
