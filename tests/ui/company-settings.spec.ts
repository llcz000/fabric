import {test,expect,type Page,type Locator} from '@playwright/test';
test.setTimeout(60_000);
const roles=['brand_logo','wechat_qr','alipay_qr','miniapp_wechat_qr','miniapp_xiaohongshu_qr'];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPWsAAAAASUVORK5CYII=','base64');
async function settings(page:Page){
 await page.addInitScript(()=>localStorage.setItem('fabric-v2-saved-login',JSON.stringify({token:'a'.repeat(64),expiresAt:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{
  const p=new URL(route.request().url()).pathname;
  if(route.request().method()!=='GET')return route.fulfill({status:403});
  if(p.endsWith('/content'))return route.fulfill({contentType:'image/png',body:png});
  const v=p==='/api/runtime'?{mode:'v2'}:p==='/api/v2/access/me'?{id:'1',username:'qa',displayName:'本机验收',role:'admin'}:p==='/api/company'?{
   company_name:'示例面料公司',brand_name:'Fabric',phone:'0575-12345678',address:'示例地址',
   miniappContact:{contactName:'示例联系人',mobile:'13800000000',introduction:'示例公司介绍'},
   images:Object.fromEntries(roles.map(role=>[role,{source:'asset',assetId:role,displayUrl:'/api/company/images/'+role+'/content'}])),
  }:p.endsWith('/pattern-sharing')?{cardsEnabled:true}:{items:[],total:0,enabled:true};
  return route.fulfill({json:v});
 });
 await page.goto('/index.html#/settings');
 const root=page.locator('#company-profile-editor');
 await expect(root.locator('.image-upload-field img')).toHaveCount(5);
 return root;
}
async function visual(l:Locator){return l.evaluate(e=>{const c=getComputedStyle(e);return {border:c.borderTop,width:c.borderTopWidth,radius:c.borderTopLeftRadius,background:c.backgroundColor,outline:c.outlineStyle,font:c.fontSize}});}
async function uploadVisual(l:Locator){return l.evaluate(e=>{const c=getComputedStyle(e),image=e.querySelector('img')!,i=getComputedStyle(image),tools=getComputedStyle(e.querySelector('.image-upload-tools')!);return {maxWidth:c.maxWidth,height:i.height,border:i.borderTop,radius:i.borderRadius,background:i.backgroundColor,fit:i.objectFit,justify:tools.justifyContent,gap:tools.gap}});}
test('开单设置真实入口的标准边框、单图布局与操作',async({page})=>{
 const root=await settings(page);const inputs=root.locator('input.fu-control,textarea.fu-control');
 await expect(inputs).toHaveCount(13);
 const first=await visual(inputs.first());
 for(const e of await inputs.all()){expect(await visual(e)).toEqual(first);await expect(e).toHaveCSS('border-top-width','1px');await expect(e).toHaveCSS('border-top-left-radius','8px');}
 for(const input of await inputs.all()){
  expect(await input.evaluate(e=>(e as HTMLInputElement).labels?.length)).toBe(1);
  await input.focus();await expect(input).toHaveCSS('outline-style','none');await expect(input).toHaveCSS('border-top-color','rgb(20, 63, 107)');
  expect(await input.evaluate(e=>getComputedStyle(e).boxShadow)).not.toBe('none');
  expect(await input.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e})).toBe(true);await input.blur();
 }
 const uploads=root.locator('.image-upload-field[data-layout=single]');await expect(uploads).toHaveCount(5);
 for(const field of await uploads.all()){
  await expect(field).toHaveCSS('max-width','350px');await expect(field.locator('img')).toHaveCSS('height','190px');
  await expect(field.locator('.image-upload-tools')).toHaveCSS('justify-content','center');
  await expect(field.locator('.image-upload-tools button')).toHaveCount(2);
  for(const button of await field.locator('.image-upload-tools button').all()){await expect(button).toHaveCSS('width','40px');await expect(button).toHaveCSS('height','40px');await expect(button.locator('span')).toBeHidden();}
  await expect.poll(async()=>Math.round((await field.boundingBox())!.width)).toBeLessThanOrEqual(350);
 }
 const reset=root.locator('#btn-reset-profile'),save=root.locator('#btn-save-profile');
 for(const button of [reset,save]){await expect(button).toHaveCSS('min-height','40px');await expect(button).toHaveCSS('border-top-left-radius','8px');await button.focus();await expect(button).toHaveCSS('outline-offset','2px');}
 await expect(reset).toHaveAttribute('data-variant','secondary');await expect(save).toHaveAttribute('data-variant','primary');
 const original=await inputs.first().inputValue();await reset.click();const dialog=page.getByRole('alertdialog',{name:'恢复系统默认设置？'});await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'取消',exact:true})).toHaveAttribute('data-variant','secondary');await expect(dialog.getByRole('button',{name:'恢复默认',exact:true})).toHaveAttribute('data-variant','danger');
 await page.screenshot({path:'artifacts/settings-border-review/confirm-desktop.png'});await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(inputs.first()).toHaveValue(original);
 await page.locator('#company-name-input').fill('本机模拟保存');let submitted:unknown;await page.route('**/api/company',route=>{if(route.request().method()!=='POST')return route.fallback();submitted=route.request().postDataJSON();return route.fulfill({json:{ok:true}})});await save.click();await expect.poll(()=>submitted).toMatchObject({company_name:'本机模拟保存'});await expect(root).toBeVisible();await expect(uploads).toHaveCount(5);await expect(root.locator('.image-upload-field img')).toHaveCount(5);
 await page.screenshot({path:'artifacts/settings-border-review/actual-desktop.png',fullPage:true});
 for(const field of await uploads.all()){
  const buttons=field.locator('.image-upload-tools button');for(const button of await buttons.all()){await page.keyboard.press('Tab');await button.focus();await expect.poll(()=>button.evaluate(e=>e.matches(':focus-visible'))).toBe(true);await expect(button).toHaveCSS('outline-offset','2px');await expect(button).toHaveAttribute('aria-describedby',/.+/);await expect(page.locator('[role=tooltip]:popover-open')).toHaveCount(1);await button.blur();}
  const replacement=buttons.first();const choose=page.waitForEvent('filechooser');await replacement.click();await (await choose).setFiles([]);await expect(field.locator('img')).toBeVisible();
  await field.locator('[data-image-remove]').click();await expect(field.locator('.image-upload-empty')).toBeVisible();await expect(field.locator('.image-upload-empty')).toHaveCSS('height','190px');
  await page.keyboard.press('Tab');await field.locator('.image-upload-empty').focus();await expect.poll(()=>field.locator('.image-upload-empty').evaluate(e=>e.matches(':focus-visible'))).toBe(true);await expect(field.locator('.image-upload-empty')).toHaveCSS('outline-style','none');await field.locator('.image-upload-empty').blur();
 }
 await expect(root.locator('.image-upload-field img')).toHaveCount(0);
 const one=uploads.first();await one.locator('input[type=file]').setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('invalid')});await expect(one.getByRole('alert')).toContainText('未选入');
 await expect(one.locator('.image-upload-empty')).toBeVisible();await page.screenshot({path:'artifacts/settings-border-review/empty-error-desktop.png',fullPage:true});
});
test('开单设置和控件库单图及输入框实际样式一致',async({page,context})=>{
 const root=await settings(page),actual=await uploadVisual(root.locator('.image-upload-field').first()),input=await visual(root.locator('input.fu-control').first());
 const gallery=await context.newPage();
 await gallery.goto('/tools/ui-preview/entries/fabric-ui.html#ImageUploadField');
 const upload=gallery.locator('.image-upload-field[data-layout=single]').first();await expect(upload).toBeVisible();
 await upload.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png});
 await expect(upload.locator('img')).toBeVisible();expect(await uploadVisual(upload)).toEqual(actual);
 await gallery.screenshot({path:'artifacts/settings-border-review/gallery-desktop.png',fullPage:true});
 await gallery.goto('/tools/ui-preview/entries/fabric-ui.html#Input');
 const sample=gallery.getByRole('textbox',{name:'货号',exact:true});await expect(sample).toBeVisible();expect(await visual(sample)).toEqual(input);
 await sample.focus();await expect(sample).toHaveCSS('outline-style','none');await expect(sample).toHaveCSS('border-top-color','rgb(20, 63, 107)');const focused=await visual(sample);await root.locator('input.fu-control').first().focus();await expect(root.locator('input.fu-control').first()).toHaveCSS('border-top-color','rgb(20, 63, 107)');expect(await visual(root.locator('input.fu-control').first())).toEqual(focused);
 await gallery.close();
});

 test('开单设置必填校验、恢复预设及上传失败可以恢复',async({page})=>{
 const root=await settings(page),name=root.locator('#company-name-input'),save=root.locator('#btn-save-profile');
 await name.fill('');await save.click();expect(await name.evaluate(e=>(e as HTMLInputElement).validity.valueMissing)).toBe(true);await expect(name).toBeFocused();
 await root.locator('#btn-reset-profile').click();const confirm=page.getByRole('alertdialog',{name:'恢复系统默认设置？'});await confirm.getByRole('button',{name:'恢复默认',exact:true}).click();await expect(confirm).toHaveCount(0);await expect(name).toHaveValue('织梦盛世面料品贸易有限公司');
 const field=root.locator('.image-upload-field').first();let proceed!:()=>void;const pending=new Promise<void>(r=>proceed=r);
 await page.route('**/api/image-assets/upload-sessions',async route=>{await pending;await route.fulfill({status:400,json:{message:'模拟上传失败'}})});
 await field.locator('input[type=file]').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:png});
 await expect(field.getByRole('status')).toContainText('图片上传处理中');await expect(save).toBeDisabled();await expect(save).toHaveText('等待图片准备完成');
 proceed();await expect(field.getByRole('alert')).toBeVisible();await expect(save).toBeDisabled();await expect(save).toHaveText('请处理图片错误');
 await page.screenshot({path:'artifacts/settings-border-review/upload-failed-desktop.png',fullPage:true});
 await field.locator('[data-image-remove]').click();await expect(field.getByRole('alert')).toHaveCount(0);await expect(save).toBeEnabled();
 let wrote=0;await page.route('**/api/company',route=>{if(route.request().method()!=='POST')return route.fallback();wrote++;return route.fulfill({status:500,json:{message:'模拟保存失败'}})});
 await save.click();await expect.poll(()=>wrote).toBe(1);await expect(page.getByText('公司资料保存失败',{exact:true})).toBeVisible();await expect(name).toHaveValue('织梦盛世面料品贸易有限公司');await expect(save).toBeEnabled();
});

 test('开单设置360px上传与吸底按钮完整可达',async({page})=>{
 await page.setViewportSize({width:360,height:850});const root=await settings(page);const footer=root.locator('.v2-settings-actions');
 await expect(root.locator('input.fu-control,textarea.fu-control')).toHaveCount(13);await expect(root.locator('.image-upload-field img')).toHaveCount(5);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 for(const i of await root.locator('.image-upload-field').all()){await expect(i.locator('img')).toHaveCSS('height','190px');await expect(i.locator('.image-upload-single-tools')).toHaveCSS('justify-content','center');for(const b of await i.locator('button').all())await expect(b).toHaveCSS('min-height','44px');}
 await expect(footer).toHaveCSS('display','grid');for(const b of await footer.locator('button').all()){await expect(b).toHaveCSS('min-height','44px');const rect=await b.boundingBox();expect(rect!.x+rect!.width).toBeLessThanOrEqual(360);}
 const intro=root.locator('textarea');await intro.focus();await expect(intro).toHaveCSS('outline-style','none');expect(await intro.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e})).toBe(true);
 await page.screenshot({path:'artifacts/settings-border-review/mobile.png',fullPage:true});
 });
