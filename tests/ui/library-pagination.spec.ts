// AC-09
import {test,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const requireTop=async(top:import('@playwright/test').Locator)=>expect(top).toHaveCount(1,{timeout:500});

const entries='/tools/ui-preview/entries/';
const cases=[
 {name:'面料',file:'fabric',entry:'ui-ux-internal-fabrics.html?pagination=1',pages:3,
  rows:'tbody tr',lastCount:2,lastRow:'P098'},
 {name:'产品',file:'product',entry:'ui-ux-internal-fabrics.html?products=1&sorting=1',pages:3,
  rows:'tbody tr',lastCount:44},
 {name:'色卡',file:'card',entry:'ui-ux-internal-cards.html?sorting=1',pages:2,
  rows:'tbody tr',lastCount:22},
 {name:'模特',file:'model',entry:'ui-ux-model-gallery.html?pagination=1',pages:3,
  rows:'article',lastCount:2,lastRow:'M00101'},
];

for(const library of cases){
 test(library.name+'库桌面双分页位置与跳转',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.route('**/__fixtures__/model-preview/**',route=>route.fulfill({
   contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"/>'
  }));
  await page.goto(entries+library.entry);
  const top=page.getByRole('navigation',{name:library.name+'列表顶部分页',exact:true});
  const bottom=page.getByRole('navigation',{name:library.name+'分页',exact:true});
  const rows=page.locator(library.rows);
  await expect(rows).toHaveCount(50);
  await expect(top).toBeVisible();
  await expect(bottom).toBeVisible();
  expect(await top.evaluate((nav,selector)=>nav.getBoundingClientRect().bottom<=document.querySelector(selector)!.getBoundingClientRect().top,library.rows)).toBe(true);
  await expect(top).toContainText('第 1 / '+library.pages+' 页');
  await top.getByRole('textbox',{name:'目标页码'}).fill(String(library.pages));
  await top.getByRole('button',{name:'跳转'}).click();
  await expect(rows).toHaveCount(library.lastCount);
  await expect(bottom).toContainText('第 '+library.pages+' / '+library.pages+' 页');
  await bottom.getByRole('textbox',{name:'目标页码'}).fill('1');
  await bottom.getByRole('textbox',{name:'目标页码'}).press('Enter');
  await expect(rows).toHaveCount(50);
  await expect(top).toContainText('第 1 / '+library.pages+' 页');
 });
 test(library.name+'库顶部和底部均可直接跳页',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/__fixtures__/model-preview/**',route=>route.fulfill({
   contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"><rect width="100" height="150" fill="#e2ded9"/></svg>'
  }));
  await page.goto(entries+library.entry);
  const top=page.getByRole('navigation',{name:library.name+'列表顶部分页',exact:true});
  const bottom=page.getByRole('navigation',{name:library.name+'分页',exact:true});
  const rows=page.locator(library.rows);
  await expect(rows).toHaveCount(50);
  await expect(top).toContainText('第 1 / '+library.pages+' 页');
  await expect(bottom).toContainText('第 1 / '+library.pages+' 页');
  const first=(await rows.first().textContent())??'';
  await page.screenshot({path:'artifacts/library-pagination/'+library.file+'-1440.png'});

  await page.setViewportSize({width:360,height:800});
  await expect(top.getByRole('textbox',{name:'目标页码'})).toBeVisible();
  await page.screenshot({path:'artifacts/library-pagination/'+library.file+'-360.png'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const jump=top.getByRole('button',{name:'跳转'});
  expect((await jump.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await top.getByRole('textbox',{name:'目标页码'}).fill(String(library.pages));
  await jump.click();
  await expect(rows).toHaveCount(library.lastCount);
  if(library.lastRow)await expect(rows.first()).toContainText(library.lastRow);
  await expect(top).toContainText('第 '+library.pages+' / '+library.pages+' 页');
  await expect(bottom.getByRole('button',{name:'下一页'})).toBeDisabled();
  await bottom.scrollIntoViewIfNeeded();
  await page.screenshot({path:'artifacts/library-pagination/'+library.file+'-bottom-360.png'});
  await bottom.getByRole('textbox',{name:'目标页码'}).fill('1');
  await bottom.getByRole('textbox',{name:'目标页码'}).press('Enter');
  await expect(rows).toHaveCount(50);
  await expect(rows.first()).toHaveText(first,{ignoreCase:false});
  await expect(top).toContainText('第 1 / '+library.pages+' 页');
  await expect(bottom.getByRole('button',{name:'上一页'})).toBeDisabled();
  expect(errors).toEqual([]);
 });
}

test('单据查询桌面双分页同步，跳转保留已查询条件，调整条数回到首页',async({page})=>{
 await page.goto(entries+'ui-ux-internal-chrome.html?documents&pagination=1');
 const top=page.getByRole('navigation',{name:'单据列表顶部分页',exact:true});
 const bottom=page.getByRole('navigation',{name:'单据分页',exact:true});
 const rows=page.locator('.dq tbody tr');
 const jump=top.getByLabel('目标页码');
 await requireTop(top);
 await expect(rows).toHaveCount(20);
 await expect(top).toContainText('第 1 / 3 页');
 expect(await top.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.dq-scroll')!.getBoundingClientRect().top)).toBe(true);
 await jump.fill('4');
 await jump.press('Enter');
 await expect(top.getByRole('alert')).toContainText('1–3');
 await jump.fill('3');
 await top.getByRole('button',{name:'跳转'}).click();
 await expect(bottom).toContainText('第 3 / 3 页');
 await expect(rows).toHaveCount(3);
 await page.getByRole('searchbox',{name:'客户',exact:true}).fill('测试');
 await page.getByRole('button',{name:'查询',exact:true}).click();
 await expect(top).toContainText('第 1 / 2 页');
 await page.getByRole('searchbox',{name:'客户',exact:true}).fill('尚未查询');
 await bottom.getByLabel('目标页码').fill('2');
 await bottom.getByLabel('目标页码').press('Enter');
 await expect(top).toContainText('第 2 / 2 页');
 await expect(rows).toHaveCount(2);
 await expect(rows.first()).toContainText('测试客户');
 await top.getByLabel('每页单据数').selectOption('50');
 await expect(rows).toHaveCount(22);
 await expect(bottom.getByLabel('每页单据数')).toHaveValue('50');
 await expect(bottom).toContainText('第 1 / 1 页');
 await expect(jump).toBeDisabled();
 await expect(bottom.getByRole('button',{name:'跳转'})).toBeDisabled();
});
test('自验负例：单据顶部分页删除时不能通过',async({page})=>{
 await page.goto(entries+'ui-ux-internal-chrome.html?documents&pagination=1');
 const top=page.getByRole('navigation',{name:'单据列表顶部分页',exact:true});
 await requireTop(top);
 await top.evaluate(el=>el.remove());
 await expect(page.getByRole('navigation',{name:'单据分页',exact:true})).toBeVisible();
 await assert.rejects(()=>requireTop(top));
});
test('单据查询窄屏仅保留底部分页',async({page})=>{
 await page.setViewportSize({width:390,height:840});
 await page.goto(entries+'ui-ux-internal-chrome.html?documents&pagination=1');
 await expect(page.getByRole('navigation',{name:'单据列表顶部分页',exact:true})).toHaveCount(0);
 await expect(page.getByRole('navigation',{name:'单据分页',exact:true})).toBeVisible();
});
