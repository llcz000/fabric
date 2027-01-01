// AC-127 / DOC-01
import {test,expect} from '@playwright/test';
const entry='/tools/ui-preview/entries/ui-ux-internal-chrome.html?documents';

test('document deletion needs one confirmation without retyping the number, at desktop and 360px',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  const more=page.getByRole('button',{name:'更多操作',exact:true});
  {
   await expect(more).toHaveAttribute('aria-haspopup','menu');
   await expect(more).toHaveText('');
   await expect(more.locator('svg')).toBeVisible();
   await more.click();await page.keyboard.press('ArrowDown');
   await expect(page.getByRole('menuitem',{name:'确认删除'})).toBeFocused();
   await expect(page.getByRole('menu')).toBeInViewport({ratio:1});
   await page.keyboard.press('Escape');await expect(more).toBeFocused();
  }
  const remove=page.getByRole('menuitem',{name:'确认删除',exact:true});await more.click();await remove.click();
  const dialog=page.getByRole('dialog',{name:'确认删除单据'});
  await expect(dialog).toBeVisible();await expect(dialog).toContainText('XS20261029-047');
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog.getByRole('button',{name:'取消',exact:true})).toBeFocused();
  expect(await page.evaluate(()=>(window as any).documentQa.deletes)).toBe(0);
  await page.screenshot({path:`artifacts/document-delete/confirmation-${width}.png`});
  await dialog.getByRole('button',{name:'取消',exact:true}).click();await expect(dialog).toHaveCount(0);
  await expect(more).toBeFocused();expect(await page.evaluate(()=>(window as any).documentQa.deletes)).toBe(0);
  await more.click();await remove.click();await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(more).toBeFocused();
  await more.click();await remove.click();await dialog.getByRole('button',{name:'确认删除',exact:true}).click();
  await expect(page.getByText('没有符合条件的单据')).toBeVisible();
  expect(await page.evaluate(()=>(window as any).documentQa.deletes)).toBe(1);
 }
});

test('failed deletion keeps the document and allows retry without typing its number',async({page})=>{
 await page.goto(entry);await page.evaluate(()=>{(window as any).documentQa.fail=true;});
 await page.getByRole('button',{name:'更多操作',exact:true}).click();
 await page.getByRole('menuitem',{name:'确认删除',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'确认删除单据'});
 await dialog.getByRole('button',{name:'确认删除',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('保存失败');
 expect(await page.evaluate(()=>(window as any).documentQa.deleted)).toBe(false);
 await page.evaluate(()=>{(window as any).documentQa.fail=false;});
 await dialog.getByRole('button',{name:'确认删除',exact:true}).click();await expect(dialog).toHaveCount(0);
 expect(await page.evaluate(()=>(window as any).documentQa.deletes)).toBe(2);
});

test('桌面编辑单据沿用次按钮和产品库分段视图',async({page})=>{
 await page.goto(entry);
 await page.getByRole('button',{name:'编辑单据'}).click();
 const preview=page.getByRole('button',{name:'预览 / 导出',exact:true});
 await expect(preview).toHaveAttribute('data-variant','secondary');
 await expect(preview).toBeEnabled();
 await page.getByRole('button',{name:'从产品库添加'}).click();
 const views=page.getByRole('group',{name:'选品视图'});
 await expect(views).toHaveAttribute('data-fu','segments');
 await expect(views.getByRole('button')).toHaveText(['平铺','列表']);
 await views.getByText('列表').click();
 await expect(views.getByText('列表')).toHaveAttribute('aria-pressed','true');
 await views.getByText('平铺').click();
 await expect(views.getByText('平铺')).toHaveAttribute('aria-pressed','true');
});


// QUERY-04 / AC-184: click the real query entry, not the standalone statement demo.
test('生成对账单：缺少筛选时在按钮旁提示，合法未结清筛选进入真实预览',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  const action=page.getByRole('button',{name:'生成对账单',exact:true});
  await expect(action).toBeEnabled();await action.click();
  const status=page.getByRole('alert').filter({hasText:'请先填写对账客户'});
  await expect(status).toBeVisible();await expect(status).toBeInViewport();
  await page.screenshot({path:`artifacts/statement-review/validation-${width}.png`});
  expect(await page.evaluate(()=>(window as any).documentQa.statementRequests)).toBe(0);
  await page.getByRole('searchbox',{name:'客户',exact:true}).fill('测试客户');await action.click();
  await expect(page.getByRole('alert')).toContainText('未结清');
  await page.getByRole('combobox',{name:'结清状态',exact:true}).selectOption('false');await expect(action).toBeEnabled();
  await page.evaluate(()=>{(window as any).documentQa.statementFail=true;});await action.click();
  await expect(page.getByRole('alert')).toContainText('无法读取对账单');await expect(page.getByRole('alert')).toBeInViewport();
  await page.evaluate(()=>{(window as any).documentQa.statementFail=false;(window as any).documentQa.statementEmpty=true;});await action.click();
  await expect(page.getByRole('alert')).toContainText('没有符合条件的未结清单据');
  await page.evaluate(()=>{(window as any).documentQa.statementEmpty=false;});await action.click();
  const dialog=page.getByRole('dialog',{name:'对账单预览'});await expect(dialog).toBeVisible();await expect(dialog).toContainText('测试客户');
  await expect(dialog).toContainText('XS20261029-047');await expect(dialog).toContainText('180.00');
  await expect(dialog).toContainText('2026-10-01 至 2026-10-29');
  await expect(dialog.locator('.st-page header b').filter({hasText:'未结清'})).toHaveCSS('border-top-width','0px');
  const table=dialog.locator('.st-page table');
  await expect(table.locator('tbody')).toHaveCount(2);
  const first=table.locator('tbody').first().locator('td').first(),second=table.locator('tbody').nth(1).locator('td').first();
  await expect(first).toHaveCSS('background-color','rgb(255, 255, 255)');await expect(second).toHaveCSS('background-color','rgb(255, 255, 255)');
  const thin=async(locator:typeof first,side:'Bottom'|'Top'|'Left')=>expect(await locator.evaluate((el,side)=>parseFloat(getComputedStyle(el)['border'+side+'Width' as keyof CSSStyleDeclaration] as string),side)).toBeCloseTo(1,1);
  await thin(second,'Bottom');await expect(table.locator('tbody').nth(1)).toHaveCSS('border-bottom-width','0px');
  await expect(table.locator('tfoot tr')).toHaveCount(2);
  await expect(table.locator('tfoot tr').first()).toContainText('本期合计　2 单');
  await expect(table.locator('tfoot tr').first().locator('td')).toHaveAttribute('colspan','14');
  await thin(table.locator('tfoot tr').first().locator('td'),'Top');
  await expect(table.locator('tfoot tr').last()).toContainText('¥230.00');
  await thin(table.locator('tfoot .st-qty > span').last(),'Left');
  for(const name of ['返回列表','导出 Excel','下载 PDF','打印'])await expect(dialog.getByRole('button',{name,exact:true})).toBeInViewport();
  await page.screenshot({path:`artifacts/statement-review/preview-${width}.png`});
  const url=await page.evaluate(()=>decodeURIComponent((window as any).documentQa.statementUrl));
  expect(url).toContain('settled=false');expect(url).not.toContain('from=');expect(url).not.toContain('to=');
  await dialog.getByRole('button',{name:'返回列表'}).click();await expect(action).toBeVisible();
  await expect(page.getByRole('searchbox',{name:'客户',exact:true})).toHaveValue('测试客户');
  await page.getByRole('button',{name:'日期范围',exact:true}).click();
  await page.getByRole('dialog',{name:'选择日期范围'}).getByRole('button',{name:'本月',exact:true}).click();
  await expect(action).toBeEnabled();await action.click();await expect(dialog).toBeVisible();
  expect(await page.evaluate(()=>decodeURIComponent((window as any).documentQa.statementUrl))).toMatch(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
 }
});
