import {expect,test} from '@playwright/test';

const catalog='/tools/ui-preview/entries/ui-ux-internal-fabrics.html?products=1&catalogGrid=1&linkedImages=1';
const screenshots='artifacts/product-image-grid/';

for(const width of [1440,360]){
 // AC-179
 test('产品库两种视图共用固定筛选栏，原图与产品资料对应 '+width+'px',async({page})=>{
  const originals:string[]=[];
  await page.route('https://fabric-related-fixture.invalid/**',route=>{
   const url=route.request().url();
   const original=url.includes('/original/');
   if(original)originals.push(url);
   const color=Number(url.match(/(\d{2})\.svg$/)?.[1]??0)%4;
   const ink=['#315e51','#76435d','#3b547e','#846038'][color];
   const size=original?'width="600" height="900"':'width="80" height="120"';
   return route.fulfill({contentType:'image/svg+xml',body:
    '<svg xmlns="http://www.w3.org/2000/svg" '+size+' viewBox="0 0 80 120"><rect width="80" height="120" fill="#f1e3dd"/><path d="M5 120Q55 62 18 0M70 120Q8 54 66 0" fill="none" stroke="'+ink+'" stroke-width="4"/><circle cx="26" cy="43" r="13" fill="'+ink+'"/><circle cx="50" cy="80" r="12" fill="'+ink+'"/></svg>'});
  });
  await page.setViewportSize({width,height:900});
  await page.goto(catalog);
  const bar=page.getByRole('search',{name:'产品筛选'});
  const table=page.getByRole('table');
  const grid=page.getByRole('list',{name:'产品花型图片'});
  const mode=bar.getByRole('group',{name:'产品库视图'});
  if(width>=1024)await expect(mode.getByRole('button')).toHaveText(['平铺','列表']);
  const number=bar.getByRole('textbox',{name:'货号'});
  const name=bar.getByRole('textbox',{name:'品名'});
  const association=bar.getByRole('combobox',{name:'色卡关联'});
  await expect(mode.getByRole('button',{name:width>=1024?'平铺':'看图'})).toHaveAttribute('aria-pressed','true');
  await expect(grid.getByRole('listitem').first()).toBeVisible();
  await mode.getByRole('button',{name:'列表'}).click();
  await expect(table.getByRole('row')).toHaveCount(51);
  await expect(table.getByRole('columnheader',{name:'图片数量'})).toBeVisible();
  await expect(table.getByRole('row').nth(1)).toContainText(/大图 \d+ · 细节 \d+ · 效果 \d+/);
  await expect(mode.getByRole('button',{name:'列表'})).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>window.scrollTo(0,680));
  await expect.poll(()=>bar.evaluate(element=>element.getBoundingClientRect().top)).toBeCloseTo(0,0);
  await page.screenshot({path:screenshots+'list-'+width+'.png'});

  await mode.getByRole('button',{name:width>=1024?'平铺':'看图'}).click();
  await expect(grid.getByRole('listitem').first()).toContainText('G0076-1-F018');
  await expect(table).toHaveCount(0);
  await expect(page.getByRole('navigation',{name:'产品分页'})).toHaveCount(0);
  expect(await grid.evaluate(element=>getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(width===360?2:10);
  await expect(grid.locator('img').first()).toHaveCSS('object-fit','contain');
  expect(originals).toEqual([]);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBeGreaterThan(200);
  await page.evaluate(()=>window.scrollTo(0,650));
  await expect.poll(()=>bar.evaluate(element=>element.getBoundingClientRect().top)).toBeCloseTo(0,0);
  await page.screenshot({path:screenshots+'grid-'+width+'.png'});

  await number.fill('G007');
  await name.fill('高密棉麻');
  await association.selectOption('linked');
  const product=grid.getByRole('button',{name:'查看产品花型 G0073-1-F018'});
  await expect(grid.getByRole('listitem')).toHaveCount(1);
  await product.click();
  const viewer=page.getByRole('dialog',{name:'花型原图 · G0073-1-F018'});
  await expect(viewer).toContainText('高密棉麻');
  await expect(viewer).toContainText('聚酯纤维 100%');
  await expect(viewer).toContainText('145 cm');
  await expect.poll(()=>viewer.getByRole('img',{name:'当前配色花型原图'}).evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  expect(originals).toHaveLength(1);
  expect(originals[0]).toMatch(/original\/.*000000000073.svg$/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:screenshots+'preview-'+width+'.png'});
  const viewImages=viewer.getByRole('button',{name:'查看产品图'});
  await viewImages.click();
  const productImages=page.getByRole('dialog',{name:'产品图片 · G0073-1-F018'});
  await expect(productImages).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(productImages).toHaveCount(0);
  await expect(viewImages).toBeFocused();
  await expect(viewer.getByRole('button',{name:'编辑',exact:true})).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(product).toBeFocused();

  await mode.getByRole('button',{name:'列表'}).click();
  await expect(number).toHaveValue('G007');
  await expect(name).toHaveValue('高密棉麻');
  await expect(association).toHaveValue('linked');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('G0073-1-F018');
  await number.fill('NO-MATCH');
  await expect(page.getByText('没有匹配的产品，请调整或清空筛选条件。')).toBeVisible();
  await mode.getByRole('button',{name:width>=1024?'平铺':'看图'}).click();
  await expect(page.getByText('没有匹配的产品，请调整或清空筛选条件。')).toBeVisible();
 });
}

// AC-179
test('后续批次失败保留已载入图块，重试后跨批浏览并可查看缺图产品',async({page})=>{
 await page.goto(catalog+'&linkedNextError=1');
 await page.getByRole('button',{name:'平铺',exact:true}).click();
 const grid=page.getByRole('list',{name:'产品花型图片'});
 const tiles=grid.getByRole('listitem');
 await expect(tiles).toHaveCount(50);
 await tiles.last().scrollIntoViewIfNeeded();
 const error=page.getByRole('alert');
 await expect(error).toContainText('产品加载失败');
 await expect(tiles).toHaveCount(50);
 await error.getByRole('button',{name:'重试'}).click();
 await expect(tiles).toHaveCount(72);
 await expect(tiles.last()).toContainText('G0005-1-F018');
 await expect(tiles.nth(4)).toContainText('待上传');
 await tiles.nth(4).getByRole('button').click();
 const viewer=page.getByRole('dialog',{name:'花型原图 · G0072-1-F018'});
 await expect(viewer).toContainText('轻薄印花雪纺');
 await expect(viewer).toContainText('暂无花型图');
 await viewer.getByRole('button',{name:'关闭图片预览'}).click();
 await expect(tiles.nth(4).getByRole('button')).toBeFocused();
});

test('产品图片点击遮罩关闭，编辑保存后短暂提示',async({page})=>{
 await page.goto(catalog+'&productWorkspace=1');
 await page.getByRole('button',{name:'查看产品花型 G0076-1-F018',exact:true}).click();
 const preview=page.getByRole('dialog',{name:'花型原图 · G0076-1-F018'});
 const trigger=preview.getByRole('button',{name:'查看产品图',exact:true});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'产品图片 · G0076-1-F018'});
 await dialog.getByRole('tab',{name:/面料细节图/}).click();
 await expect(dialog).toBeVisible();
 await page.screenshot({path:screenshots+'product-viewer-backdrop.png'});
 await page.mouse.click(2,2);
 await expect(dialog).toHaveCount(0);
 await expect(trigger).toBeFocused();

 await preview.getByRole('button',{name:'编辑',exact:true}).click();
 await page.getByRole('textbox',{name:'产品备注'}).fill('预览环境保存验证');
 await page.getByRole('button',{name:'保存产品',exact:true}).click();
 const toast=page.getByRole('region',{name:'操作提示'}).getByRole('status');
 await expect(toast).toHaveText('产品已保存 G0076-1-F018');
 await page.screenshot({path:screenshots+'product-edit-toast.png'});
 await expect(page.getByRole('list',{name:'产品花型图片'}).getByRole('listitem').first()).toBeVisible();
 await expect(toast).toHaveCount(0,{timeout:6000});
});

// Related product links open the exact product on arrival.
test('关联货号直接进入指定产品详情',async({page})=>{
 await page.goto(catalog+'#/products?productId=1&refNo=G0076-1-F018&status=all&preview=1');
 const viewer=page.getByRole('dialog',{name:'花型原图 · G0076-1-F018'});
 await expect(viewer).toBeVisible();
 await expect(viewer.getByRole('button',{name:'查看产品图'})).toBeVisible();
 await expect(page).toHaveURL(/preview=1/);
 await page.reload();
 await expect(viewer).toBeVisible();

 await page.keyboard.press('Escape');
 await expect(page.getByRole('button',{name:'查看产品花型 G0076-1-F018'})).toBeFocused();
});

test('产品库色卡弹窗共用图块，原图逐层关闭并恢复焦点',async({page})=>{
 await page.setViewportSize({width:360,height:900});
 await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="140" height="180"><rect width="140" height="180" fill="#ebdfdc"/></svg>'}));
 await page.goto(catalog);
 await page.getByRole('button',{name:'查看产品花型 G0076-1-F018'}).click();
 const card=page.getByRole('button',{name:'G0076-F018',exact:true});
 await card.click();
 const dialog=page.getByRole('dialog',{name:'色卡关联花型 G0076-F018'});
 await expect(dialog.locator('.fabric-tile')).toHaveCount(1);
 await expect(dialog.getByRole('button',{name:'下一页'})).toHaveCount(0);
 await expect(dialog.locator('.fabric-caption')).toContainText('轻薄印花雪纺');
 const open=dialog.getByRole('button',{name:'查看产品花型 G0076-1-F018'});
 await open.click();
 await expect(dialog.locator('[data-v2-image-dialog]')).toContainText('成分');
 await page.keyboard.press('Escape');
 await expect(open).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(card).toBeFocused();
});
