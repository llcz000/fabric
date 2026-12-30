// AC-127 / DOC-01
import {test,expect} from '@playwright/test';
const entry='/tools/ui-preview/entries/ui-ux-internal-chrome.html?documents';

test('document deletion needs one confirmation without retyping the number, at desktop and 360px',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  const more=page.getByRole('button',{name:'更多操作',exact:true});
  if(width===1440){
   await expect(more).toHaveAttribute('aria-haspopup','menu');
   await expect(more).toHaveText('');
   await expect(more.locator('svg')).toBeVisible();
   await more.click();await page.keyboard.press('ArrowDown');
   await expect(page.getByRole('menuitem',{name:'确认删除'})).toBeFocused();
   await expect(page.getByRole('menu')).toBeInViewport({ratio:1});
   await page.keyboard.press('Escape');await expect(more).toBeFocused();
  }
  const remove=page.getByRole(width===1440?'menuitem':'button',{name:'确认删除',exact:true});await more.click();await remove.click();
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
