import {test,expect} from '@playwright/test';
const entry='/tools/ui-preview/entries/ui-ux-internal-patterns.html?dimensions';
// AC-41
for(const width of [1440,360])test('master color selection and filtering at '+width,async({page})=>{
 await page.setViewportSize({width,height:850});
 await page.goto(entry);
 const open=page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true});
 const dialog=page.getByRole('dialog',{name:'编辑花型 G0076',exact:true});
 const trigger=dialog.getByRole('button',{name:/^花型色系/});
 const field=dialog.locator('[data-field=color]');
 async function openColors(){
  if(width<1024)await trigger.click();
  else await expect(field).toBeVisible();
 }
 async function checkColors(){
  if(width<1024){
   await page.keyboard.press('Escape');
   await expect(trigger).toHaveAttribute('aria-expanded','false');
  }else await expect(field).toContainText('未保存');
 }
 await open.click();
 await openColors();
 for(const name of ['蓝色','粉色']){
  const tag=dialog.getByRole('button',{name,exact:true});
  if(width===360)expect((await tag.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await tag.click();await expect(tag).toHaveAttribute('aria-pressed','true');
 }
 if(width===1440)await expect(dialog.getByLabel('选择自定义色值')).toBeInViewport({ratio:1});
 await page.screenshot({path:`artifacts/pattern-dimensions/colors-${width}.png`});
 await checkColors();
 await dialog.getByText('保存花型').click();
 await page.getByRole('button',{name:'色系',exact:true}).click();
 await page.getByLabel('筛选花型色系').getByText('粉色').click();
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'应用筛选'}).click();
 await expect(page.getByRole('button',{name:'编辑花型及配色 G0075'})).toHaveCount(0);
 await open.click();
 await openColors();
 for(const name of ['蓝色','粉色']){
  const button=dialog.getByRole('button',{name,exact:true});
  await expect(button).toHaveAttribute('aria-pressed','true');await button.click();
 }
 await checkColors();
 await dialog.getByText('保存花型').click();
 await expect(open).toHaveCount(0);
});
test('late list response from colorway save cannot overwrite saved master dimensions',async({page})=>{
 await page.goto(entry+'&delay-list');
 await expect(page.getByLabel('G0076 花型尺寸',{exact:true})).toHaveText('48 × 32 cm');
 await page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'编辑花型 G0076',exact:true});
 await dialog.getByLabel('更多操作 G0076-1').click();
 await dialog.getByText('添加备注').first().click();
 await dialog.getByLabel('版本备注 G0076-1').fill('同步保存');
 await dialog.getByLabel('花型宽度（cm）',{exact:true}).fill('47.5');
 await dialog.getByLabel('花型高度（cm）',{exact:true}).fill('31.25');await dialog.getByRole('button',{name:'保存花型',exact:true}).click();
 await page.waitForTimeout(1200);
 await expect(page.getByLabel('G0076 花型尺寸',{exact:true})).toHaveText('47.5 × 31.25 cm');
});
// AC-166, AC-167, AC-168: exercise actual React, shared master fields and formal CSS.
for(const width of [1440,360])test(`master dimensions create edit clear cancel and error at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({
  contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="teal"/></svg>'
 }));
 await page.goto(entry+'&fail-dimensions');
 await expect(page.getByLabel('G0076 花型尺寸',{exact:true})).toHaveText('48 × 32 cm');
 await page.screenshot({path:`artifacts/pattern-dimensions/list-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'编辑花型 G0076',exact:true});
 await dialog.getByLabel('花型宽度（cm）',{exact:true}).fill('47.5');
 await dialog.getByLabel('花型高度（cm）',{exact:true}).fill('31.25');
 await expect(dialog.getByLabel('花型宽度（cm）',{exact:true})).toHaveCount(1);
 await dialog.getByRole('button',{name:'保存花型',exact:true}).click();
 await expect(dialog.getByRole('alert')).toContainText('保存失败');
 await expect(dialog.getByLabel('花型宽度（cm）',{exact:true})).toHaveValue('47.5');
 await page.screenshot({path:`artifacts/pattern-dimensions/edit-${width}.png`,fullPage:true});
 await dialog.getByRole('button',{name:'保存花型',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByLabel('G0076 花型尺寸',{exact:true})).toHaveText('47.5 × 31.25 cm');
 await page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true}).click();
 await expect(dialog.getByLabel('花型宽度（cm）')).toHaveValue('47.5');
 for(const bad of ['0','-1','abc','']){
  await dialog.getByLabel('花型宽度（cm）',{exact:true}).fill(bad);
  await dialog.getByRole('button',{name:'保存花型',exact:true}).click();await expect(dialog.getByRole('alert')).toBeVisible();
 }
 await dialog.getByLabel('花型高度（cm）',{exact:true}).fill('');
 await dialog.getByRole('button',{name:'保存花型',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true}).click();
 await dialog.getByLabel('花型宽度（cm）',{exact:true}).fill('99');
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'放弃修改',exact:true}).click();
 await expect(page.getByLabel('G0076 花型尺寸',{exact:true})).toHaveText('—');
 await expect(page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true})).toBeFocused();
 await page.getByRole('button',{name:'新增花型',exact:true}).click();
 const create=page.getByRole('dialog',{name:'新增花型',exact:true});
 await create.getByRole('textbox',{name:'花型编号',exact:true}).fill('G9001');
 await create.getByLabel('花型宽度（cm）',{exact:true}).fill('48');await create.getByLabel('花型高度（cm）',{exact:true}).fill('32');
 await create.getByText('花型色系',{exact:true}).click();
 await create.getByLabel('新增花型色系').getByText('绿色',{exact:true}).click();
 await create.getByLabel('选择自定义色值').fill('#5e8764');
 await create.getByLabel('自定义颜色',{exact:true}).fill('山林绿');
 await create.getByLabel('自定义颜色',{exact:true}).press('Enter');
 // Desktop fields are inline; Escape there closes the entire create dialog. Only the phone popover needs dismissal.
 if(width<1024)await page.keyboard.press('Escape');
 await expect(create).toBeVisible();
 await create.getByRole('button',{name:'添加配色',exact:true}).click();
 await create.getByLabel('配色 1 花型图',{exact:true}).setInputFiles({name:'G9001-1.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jCpkAAAAASUVORK5CYII=','base64')});
 await expect(create.getByLabel('花型宽度（cm）',{exact:true})).toHaveCount(1);
 await page.screenshot({path:`artifacts/pattern-dimensions/create-${width}.png`,fullPage:true});
 const fields=await create.getByLabel('花型宽度（cm）',{exact:true}).boundingBox();expect(fields!.x).toBeGreaterThanOrEqual(0);expect(fields!.x+fields!.width).toBeLessThanOrEqual(width);
 await create.getByRole('button',{name:'保存花型',exact:true}).click();
 await expect(page.getByLabel('G9001 花型尺寸',{exact:true})).toHaveText('48 × 32 cm');
 await expect(page.getByLabel('G0075 花型尺寸',{exact:true})).toHaveText('—');
 await page.getByRole('button',{name:'色系',exact:true}).click();
 await expect(page.getByLabel('筛选花型色系').getByRole('button',{name:'山林绿'}).locator('.pattern-swatch')).toHaveCSS('background-color','rgb(94, 135, 100)');
 await page.getByLabel('筛选花型色系').getByText('绿色').click();
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'应用筛选'}).click();
 await expect(page.getByLabel('G0075 花型尺寸',{exact:true})).toHaveCount(0);
 await expect(page.getByLabel('G9001 花型尺寸',{exact:true})).toHaveText('48 × 32 cm');
 expect(errors).toEqual([]);
});

for(const width of [1440,360])test('list edits color family independently and filters the saved master '+width,async({page})=>{
 await page.setViewportSize({width,height:850});
 await page.goto(entry);
 const edit=page.getByRole('button',{name:'修改 G0076 色系',exact:true});
 await edit.click();
 const modal=page.getByRole('dialog',{name:'修改色系 G0076'});
 await modal.getByRole('button',{name:'蓝色',exact:true}).click();
 await modal.getByText('取消').click();
 await expect(edit).toContainText('添加色系');
 await edit.click();
 await modal.getByRole('button',{name:'蓝色',exact:true}).click();
 await modal.getByText('保存色系').click();
 await expect(edit).toContainText('蓝色');
 const trigger=page.getByRole('button',{name:'色系',exact:true});
 const buttons=page.locator('.pattern-library-filterbar .v2-topic-trigger');
 await expect(buttons).toHaveCount(2);
 const heights=await buttons.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
 expect(heights).toEqual(width===360?[44,44]:[40,40]);
 await trigger.click();
 const panel=page.getByLabel('筛选花型色系');
 await panel.getByText('蓝色').click();
 await expect(page.getByRole('button',{name:'修改 G0075 色系'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
 await page.getByRole('button',{name:'应用筛选'}).click();
 await expect(page.getByRole('button',{name:'修改 G0075 色系'})).toHaveCount(0);
 await expect(edit).toBeVisible();
 await page.screenshot({path:'artifacts/ui-workflow/colors-list-'+width+'.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await page.getByRole('button',{name:'清空筛选'}).click();
 await expect(page.getByRole('button',{name:'修改 G0075 色系'})).toBeVisible();
});

test('shared palette drafts, normalized names, saved swatches and filter reuse',async({page})=>{
 await page.goto(entry);
 const edit=page.getByRole('button',{name:'修改 G0076 色系',exact:true});
 await edit.click();
 const modal=page.getByRole('dialog',{name:'修改色系 G0076'});
 const name=modal.getByLabel('自定义颜色',{exact:true});
 await modal.getByLabel('选择自定义色值').fill('#4488cc');
 await name.fill(' 水漾蓝 ');await name.press('Enter');
 const chip=modal.getByRole('button',{name:'水漾蓝',exact:true});
 await expect(chip).toHaveAttribute('aria-pressed','true');
 await name.fill('水漾蓝');await modal.getByRole('button',{name:'添加',exact:true}).click();
 await expect(chip).toHaveCount(1);
 await expect(chip.locator('.pattern-swatch')).toHaveCSS('background-color','rgb(68, 136, 204)');
 await page.screenshot({path:'artifacts/pattern-dimensions/custom-color.png'});
 await modal.getByText('保存色系').click();
 await expect(edit).toContainText('水漾蓝');
 await page.getByRole('button',{name:'色系',exact:true}).click();
 const filter=page.getByLabel('筛选花型色系');
 await expect(filter.locator('input')).toHaveCount(0);
 await expect(filter.getByRole('button',{name:'水漾蓝'}).locator('.pattern-swatch')).toHaveCSS('background-color','rgb(68, 136, 204)');
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'编辑花型及配色 G0076',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'编辑花型 G0076',exact:true});
 await expect(dialog.locator('[data-field=color]')).toBeVisible();
 await expect(dialog.getByRole('button',{name:'水漾蓝',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByLabel('选择自定义色值').fill('#ab789c');
 await dialog.getByLabel('自定义颜色',{exact:true}).fill('紫藤');
 await dialog.locator('[data-field=color]').getByRole('button',{name:'添加',exact:true}).click();
 await dialog.getByText('保存花型').click();
 await expect(edit).toContainText('紫藤');
 await expect(edit.locator('.pattern-swatch').last()).toHaveCSS('background-color','rgb(171, 120, 156)');
});
