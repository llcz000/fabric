import {expect,test} from '@playwright/test';

const preview='/tools/ui-preview/entries/ui-ux-internal-cards.html?exhibition=1';

// AC-180
test('花型库保存主题和具体货号，展厅调整精选顺序与数量',async({page})=>{
 await page.goto(preview+'&view=pattern');
 await page.getByRole('button',{name:'G0886-1',exact:false}).first().click();
 await page.getByRole('button',{name:'小程序展出',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'小程序展出 · G0886'});
 await expect(dialog.getByRole('combobox',{name:'展出主题'})).toHaveValue('1');
 await dialog.getByRole('combobox',{name:'展出主题'}).selectOption('');
 await dialog.getByRole('button',{name:'保存主题'}).click();
 await expect(dialog.getByText('展出主题已保存')).toBeVisible();
 await dialog.getByRole('checkbox',{name:'首页精选 G0886-2-F018'}).click();
 await expect(dialog.getByRole('checkbox',{name:'首页精选 G0886-2-F018'})).toBeChecked();
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/pattern-exhibition-desktop.png'});
 await dialog.getByRole('button',{name:'关闭',exact:true}).click();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'小程序展厅',exact:true}).click();
 await page.getByRole('button',{name:'首页精选',exact:true}).click();
 const list=page.getByRole('list',{name:'首页精选顺序'});
 await expect(list.getByRole('listitem').first()).toContainText('G0886-1-F018');
 await list.getByRole('button',{name:'上移 G0886-2-F018'}).click();
 await expect(list.getByRole('listitem').first()).toContainText('G0886-2-F018');
 const limit=page.getByRole('spinbutton',{name:'轮播数量'});
 await limit.fill('3');
 await page.getByRole('button',{name:'保存数量'}).click();
 await expect(page.getByText('首页轮播数量已保存')).toBeVisible();
 await list.getByRole('button',{name:'移出精选 G0886-1-F018'}).click();
 await expect(list.getByRole('listitem')).toHaveCount(1);
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/featured-settings-desktop.png'});
});

test('窄屏花型展出保存失败保留选择，Esc 返回原入口',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(preview+'&view=pattern&failFeatured=1');
 await page.getByRole('button',{name:'G0886-1',exact:false}).first().click();
 const trigger=page.getByRole('button',{name:'小程序展出',exact:true});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'小程序展出 · G0886'});
 await expect(dialog).toBeVisible();
 const product=dialog.getByRole('checkbox',{name:'首页精选 G0886-2-F018'});
 await product.click();
 await expect(dialog.getByRole('alert')).toBeVisible();
 await expect(product).not.toBeChecked();
 await product.click();
 await expect(product).toBeChecked();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/pattern-exhibition-narrow.png'});
 await page.keyboard.press('Escape');
 await expect(trigger).toBeFocused();
});

test('切换色卡视图保留筛选和导出选择，只有导出模式能勾选',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(preview+'&many=1');
 const bar=page.getByRole('search',{name:'色卡筛选'});
 const query=bar.getByRole('searchbox',{name:'查找色卡'});
 const card=page.getByRole('checkbox',{name:'选择色卡 G0886-F018',exact:true});
 await expect(page.getByRole('button',{name:'看图',exact:true})).toHaveAttribute('aria-pressed','true');
 const grid=page.getByRole('list',{name:'色卡平铺'});
 await expect(grid.getByRole('listitem')).toHaveCount(48);
 await page.evaluate(()=>scrollTo(0,600));
 await expect.poll(()=>bar.evaluate(el=>el.closest('.card-library-filters')!.getBoundingClientRect().top)).toBeCloseTo(0,0);
 await query.fill('G0886');
 await expect(grid.getByRole('listitem')).toHaveCount(6);
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/card-grid-narrow.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'导出 Excel',exact:true}).click();
 await expect(card).toHaveCount(1);
 await card.check();
 await bar.getByRole('button',{name:'列表',exact:true}).click();
 await expect(card).toBeChecked();
 await expect(query).toHaveValue('G0886');
 await page.getByRole('button',{name:'取消导出',exact:true}).click();
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'导出 Excel',exact:true}).click();
 await expect(card).not.toBeChecked();
 await card.check();
 const downloaded=page.waitForEvent('download');
 await page.getByRole('button',{name:'下载 Excel',exact:true}).click();
 expect((await downloaded).suggestedFilename()).toBe('sample-cards.xlsx');
 await expect(card).toHaveCount(0);
});

test('主题使用本地图片上传并保存封面',async({page})=>{
 await page.route('**/preview-theme-cover-upload',route=>route.fulfill({status:204}));
 await page.goto(preview);
 await page.getByRole('button',{name:'小程序展厅',exact:true}).click();
 await page.getByRole('button',{name:'新增主题',exact:true}).click();
 const form=page.getByRole('dialog',{name:'新增主题',exact:true});
 await expect(form.getByRole('button',{name:'上传本地封面'})).toBeVisible();
 await form.getByRole('textbox',{name:'主题名称',exact:true}).fill('本地封面验证');
 await form.locator('input[type=file]').setInputFiles('tools/ui-preview/assets/miniapp/fabric-a.webp');
 await expect(form.getByText('fabric-a.webp',{exact:true})).toBeVisible();
 await expect(form.getByRole('img',{name:'主题封面'})).toBeVisible();
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/theme-local-cover.png'});
 await form.getByRole('button',{name:'保存主题'}).click();
 await expect(page.getByText('主题已保存',{exact:true})).toBeVisible();
 await expect(page.getByRole('img',{name:'本地封面验证封面'})).toBeVisible();
});

test('色卡看图按配色展开完整货号，按需打开对应原图和面料资料',async({page})=>{
 const originals:string[]=[];
 let fail=true;
 await page.route(url=>url.searchParams.get('variant')==='original',route=>{
  originals.push(route.request().url());
  if(fail){fail=false;return route.fulfill({status:503});}
  return route.fulfill({path:'tools/ui-preview/assets/miniapp/fabric-b.webp',contentType:'image/webp'});
 });
 await page.goto(preview+'&view=grid');
 const grid=page.getByRole('list',{name:'色卡平铺'});
 const previewButton=grid.getByRole('button',{name:'查看产品花型 G0886-2-F018',exact:true});
 await expect(grid.getByRole('listitem')).toHaveCount(18);
 await expect(previewButton.locator('img')).toHaveCSS('object-fit','contain');
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/card-pattern-grid-desktop.png'});
 expect(originals).toEqual([]);
 await previewButton.click();
 const dialog=page.getByRole('dialog',{name:'花型原图 · G0886-2-F018',exact:true});
 await expect(dialog).toContainText('轻薄雪纺');
 await expect(dialog).toContainText('聚酯纤维 100%');
 await expect(dialog).toContainText('80 gsm');
 await expect(dialog).toContainText('145 cm');
 await expect(dialog.getByRole('complementary',{name:'花型详情'})).toContainText('G0886-F018');
 const qrButton=dialog.getByRole('button',{name:'二维码',exact:true});
 await qrButton.click();
 const qr=page.getByRole('dialog',{name:'色卡二维码 G0886-F018'});
 await expect(qr).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(qr).toHaveCount(0);
 await expect(qrButton).toBeFocused();

 await dialog.getByRole('button',{name:'重试原图'}).click();
 await expect.poll(()=>dialog.getByRole('img',{name:'当前配色花型原图'}).evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
 expect(originals).toHaveLength(2);
 expect(new URL(originals[0]).searchParams.get('pattern')).toBe('dddddddd-4444-4444-8444-000000000101');
 expect(originals[1]).toBe(originals[0]);
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/card-pattern-original-desktop.png'});
 await page.mouse.click(2,2);
 await expect(previewButton).toBeFocused();
 await page.setViewportSize({width:360,height:800});
 await grid.getByRole('button',{name:'查看产品花型 G0886-6-F018',exact:true}).click();
 const noImage=page.getByRole('dialog',{name:'花型原图 · G0886-6-F018',exact:true});
 await expect(noImage).toContainText('暂无花型图');
 await expect(noImage).toContainText('聚酯纤维 100%');
 await page.keyboard.press('Escape');
 await expect(grid.getByRole('button',{name:'查看产品花型 G0886-6-F018',exact:true})).toBeFocused();
 expect(originals).toHaveLength(2);
});

test('色卡库保留完整配色并移除旧展出入口',async({page})=>{
 await page.goto(preview+'&view=grid');
 const grid=page.getByRole('list',{name:'色卡平铺'});
 await expect(grid.getByRole('listitem')).toHaveCount(18);
 await expect(page.getByRole('combobox',{name:'筛选首页精选'})).toHaveCount(0);
 await page.getByRole('button',{name:'列表',exact:true}).click();
 const table=page.getByRole('table');
 await expect(table.locator('tbody tr')).toHaveCount(3);
 await expect(table.locator('tbody tr').first().locator('figure')).toHaveCount(6);
 await expect(table.getByRole('columnheader',{name:'展出主题'})).toHaveCount(0);
});
