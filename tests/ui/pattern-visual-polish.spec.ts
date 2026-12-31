import {checkFieldBaseline,themeColor} from './control-baseline';
import {expect,test} from '@playwright/test';

const entry='/tools/ui-preview/entries/ui-ux-internal-patterns.html?dimensions=1&create-upload-review=1&image-variants=1';
const proof='artifacts/pattern-visual-polish/';
const sample='<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#e8ece4"/><path fill="#356556" d="M6 34Q25 5 52 27Q30 43 6 34M36 78Q37 46 68 41Q75 63 36 78"/><path fill="#b47366" d="M66 6L75 17L89 14L86 29L77 42L62 32L53 19Z"/></svg>';

for(const width of [1440,360,390]){
 test('pattern workbench and new pattern layout at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:width===1440?900:800});
  await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:sample}));
  await page.goto(entry+'&gallery=1');
  const number=page.getByRole('searchbox',{name:'搜索编号'});
  const filter=page.getByRole('button',{name:/^题材标签/});
  await expect(page.getByRole('button',{name:'清空筛选'})).toHaveCount(0);
  const searchRect=await number.boundingBox(),filterRect=await filter.boundingBox();
  expect(Math.abs(searchRect!.y-filterRect!.y)).toBeLessThan(6);
  await number.fill('G0068');
  await expect(page.getByRole('button',{name:'清空筛选'})).toBeVisible();
  await expect(page.getByRole('button',{name:'查看花型原图 G0068-1'})).toBeVisible();
  await page.getByRole('img',{name:'G0068-1',exact:true}).evaluate((img:HTMLImageElement)=>img.decode());
  await page.screenshot({path:proof+'library-'+width+'.png'});
  const open=page.getByRole('button',{name:'新增花型'});
  await open.click();
  const dialog=page.getByRole('dialog',{name:'新增花型'});
  const save=dialog.getByRole('button',{name:'保存花型'});
  await expect(dialog.getByRole('textbox',{name:'花型编号'})).toBeFocused();
  await expect(dialog.getByLabel('配色 1 花型图',{exact:true})).toHaveCount(1);
  expect((await dialog.locator('.image-upload-empty').boundingBox())!.height).toBeGreaterThanOrEqual(150);
  await expect(dialog.getByRole('button',{name:'添加配色'})).toBeInViewport();
  await expect(save).toBeInViewport();
  await page.screenshot({path:proof+'create-empty-'+width+'.png'});
  await dialog.getByText('题材标签',{exact:true}).click();
  await expect(dialog.getByRole('button',{name:'油画花卉',exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'油画花卉',exact:true}).click();
  if(width!==1440)await page.keyboard.press('Escape');
  if(width===1440)await expect(dialog.getByRole('button',{name:'油画花卉',exact:true})).toHaveAttribute('aria-pressed','true');
  else await expect(dialog.locator('.pattern-tag-trigger').filter({hasText:'题材标签'})).toContainText('油画花卉');
  if(width===1440)await expect(dialog.locator('[data-field=color] .fu-tag-heading')).toContainText('0 / 10');
  else await expect(dialog.locator('.pattern-tag-trigger').filter({hasText:'花型色系'})).toContainText('选填');
  await dialog.getByRole('button',{name:'添加配色'}).click();
  await dialog.getByRole('button',{name:'添加配色'}).click();
  await expect(save).toBeInViewport();
  expect(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await page.getByRole('alertdialog').getByRole('button',{name:'确认关闭'}).click();
  await expect(open).toBeFocused();
  await expect(number).toHaveValue('G0068');
  await page.getByRole('button',{name:'清空筛选'}).click();
  await expect(number).toHaveValue('');
  await expect(number).toBeFocused();
 });
}

test('select image, show row progress, keep draft on failure, and retry the same file',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.route('https://fabric-related-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:sample}));
 await page.goto(entry);
 const buffer=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');
  canvas.width=84;canvas.height=64;
  const context=canvas.getContext('2d')!;
  context.fillStyle='#376558';context.fillRect(0,0,84,64);
  context.fillStyle='#e3b499';for(let i=0;i<4;i++)context.fillRect(i*22,14,14,28);
  return canvas.toDataURL().split(',')[1];
 });
 await page.getByRole('button',{name:'新增花型'}).click();
 const dialog=page.getByRole('dialog',{name:'新增花型'});
 const image=dialog.getByLabel('配色 1 花型图',{exact:true});
 const save=dialog.getByRole('button',{name:'保存花型'});
 await dialog.getByRole('textbox',{name:'花型编号'}).fill('G9002');
 await dialog.getByRole('textbox',{name:'配色 1 备注'}).fill('保留备注');
 await image.setInputFiles({name:'G9002-1.png',mimeType:'image/png',buffer:Buffer.from(buffer,'base64')});
 await expect(dialog.getByRole('img',{name:'待保存花型图'})).toBeVisible();
 await expect(dialog.getByText('已选图，保存时上传')).toBeVisible();
 await page.screenshot({path:proof+'create-selected-360.png'});
 await save.click();
 await expect(dialog.getByText('正在上传…',{exact:true})).toBeVisible();
 await expect(save).toBeDisabled();
 await expect(dialog.getByRole('alert')).toContainText('上传失败');
 await expect(dialog.getByRole('textbox',{name:'配色 1 备注'})).toHaveValue('保留备注');
 await expect(dialog.getByText('G9002-1.png',{exact:true})).toBeVisible();
 await page.screenshot({path:proof+'create-upload-error-360.png'});
 await save.click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('region',{name:'操作提示'})).toContainText('花型 G9002 及配色已保存。');
 await expect(page.getByText('G9002-1',{exact:true})).toBeVisible();
});

for(const width of [1440,360])test('rendered control baseline across pattern views and dialogs '+width,async({page})=>{
 // Includes five dialogs and per-control focus/hover checks. Keep individual assertion limits.
 test.setTimeout(90_000);
 await page.setViewportSize({width,height:850});
 await page.goto(entry+'&grid-review&palette-demo&shell=1');
 const library=page.locator('.pattern-workspace');
 await library.locator('.pattern-grid-frame').first().waitFor();
 await checkFieldBaseline(library);
 const filter=library.getByRole('button',{name:'色系',exact:true});
 await filter.click();
 const panel=library.getByLabel('筛选花型色系');
 await expect(panel.locator('.pattern-swatch')).toHaveCount(12);
 await expect(panel.getByRole('button',{name:'白色',exact:true}).locator('.pattern-swatch')).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(panel.getByRole('button',{name:'多彩',exact:true}).locator('.pattern-swatch')).toHaveCSS('background-image',/conic-gradient/);
 const blue=panel.getByRole('button',{name:'蓝色',exact:true});
 await blue.click();await expect(blue).toHaveAttribute('aria-pressed','true');
 await expect(blue).toHaveCSS('border-top-color',await themeColor(page,'primary'));
 await page.mouse.move(0,0);await expect(blue).toHaveCSS('background-color',await themeColor(page,'selected'));
 await expect(blue.locator('svg')).toBeVisible();
 await expect(panel.getByText(/清空色系|完成/)).toHaveCount(0);
 await page.keyboard.press('Escape');
 await library.getByRole('button',{name:/^题材标签/}).click();
 await library.getByRole('button',{name:'油画花卉',exact:true}).click();
 await page.keyboard.press('Escape');
 const apply=library.getByRole('button',{name:'应用筛选',exact:true});
 const requests=()=>page.evaluate(()=>((window as any).gridRequests as {path:string}[]).filter(r=>r.path.includes('pattern-catalog')).map(r=>r.path));
 await expect(library.getByRole('combobox',{name:'筛选展出主题'})).toBeEnabled();
 await expect(library.getByRole('combobox',{name:'筛选精选作品'})).toBeVisible();
 expect((await requests()).some(path=>/topicTagIds|colorTagIds/.test(path))).toBe(false);
 await apply.click();
 await expect(apply).toBeDisabled();
 await expect.poll(async()=>(await requests()).filter(path=>path.includes('topicTagIds=1')&&path.includes('colorTagIds=31')).length).toBe(1);
 await library.getByRole('button',{name:'清空筛选'}).click();
 await library.getByRole('button',{name:'列表',exact:true}).click();
 await library.locator('.pattern-master-row').first().waitFor();
 await checkFieldBaseline(library);
 await library.getByRole('button',{name:'新增花型'}).click();
 const create=page.getByRole('dialog',{name:'新增花型',exact:true});
 await checkFieldBaseline(create);
 await create.getByText('花型色系',{exact:true}).click();
 const colors=create.getByRole('group',{name:width>=1024?'新增花型色系':'花型色系选项',exact:true});
 await expect(colors.locator('.pattern-swatch')).toHaveCount(12);
 if(width>=1024){
  for(const field of [colors,create.locator('[data-field=topic]')]){
   const tag=field.locator('.fu-tag').first();
   await expect(tag).toHaveCSS('border-radius','8px');
   await expect(tag).toHaveCSS('height','34px');
  }
  const swatch=colors.locator('.pattern-swatch').first();
  await expect(swatch).toHaveCSS('width','15px');
  await expect(swatch).toHaveCSS('border-radius','50%');
 }
 await expect(colors.getByLabel('选择自定义色值')).toHaveAttribute('type','color');
 await create.getByRole('button',{name:'取消',exact:true}).click();
 await expect(create).toHaveCount(0);
 for(const trigger of ['修改 G0076 色系','修改 G0076 题材标签','编辑花型及配色 G0076','导入花型库']){
  await library.getByRole('button',{name:trigger,exact:true}).click();
  const modal=page.getByRole('dialog').last();
  const close=modal.locator('[data-dialog-dismiss]').first();
  await expect(close).toBeVisible();
  await expect(close).toHaveCSS('width','44px');await expect(close).toHaveCSS('height','44px');
  await close.hover();await expect(close).toHaveCSS('background-color','rgb(241, 245, 249)');
  await expect(close).toHaveCSS('border-top-color','rgb(226, 232, 240)');
  if(trigger.includes('题材')||trigger.includes('配色'))await checkFieldBaseline(modal);
  await close.click();
 }
});

for(const width of [1440,360])test('single colorway separates actions and shows every selected color '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto(entry+'&grid-review=1');
 await page.getByRole('button',{name:'列表',exact:true}).click();
 await page.getByRole('button',{name:'编辑花型及配色 G0074',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'编辑花型 G0074'});
 await expect(dialog.locator('footer button')).toHaveCount(2);
 await expect(dialog.getByRole('textbox',{name:'花型编号'})).toHaveCount(0);
 const trigger=dialog.getByRole('button',{name:/^花型色系/});
 const group=dialog.getByRole('group',{name:'修改花型色系'});
 const options=group.locator('button.fu-tag');
 for(const count of [6,10]){
  if(width<1024)await trigger.click();
  for(let i=count===6?0:6;i<count;i++)await options.nth(i).click();
  if(width>=1024){
   await expect(group.locator('.fu-tag[aria-pressed=true] .pattern-swatch')).toHaveCount(count);
   await expect(group.locator('.fu-tag-heading')).toContainText(count+' / 10');
   expect(await group.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
   await page.screenshot({path:proof+'palette-'+count+'-'+width+'.png'});continue;
  }
  const names=await dialog.getByRole('group',{name:'修改花型色系'}).locator('button.fu-tag[aria-pressed=true]').allTextContents();
  await page.keyboard.press('Escape');
  const tags=trigger.locator('.pattern-tag-value>span');
  await expect(tags).toHaveCount(count);
  await expect(tags).toHaveText(names);
  await expect(trigger.locator('.pattern-swatch')).toHaveCount(count);
  expect(await trigger.evaluate(e=>{
   const box=e.getBoundingClientRect();
   return Array.from(e.querySelectorAll('.pattern-tag-value>span')).every(tag=>{
    const r=tag.getBoundingClientRect();
    return r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom;
   })&&e.scrollWidth<=e.clientWidth+1;
  })).toBe(true);
  await page.screenshot({path:proof+'palette-'+count+'-'+width+'.png'});
 }
 const save=dialog.getByRole('button',{name:'保存花型',exact:true});
 await expect(save).toBeInViewport();
 await save.click();
 await expect(dialog).toHaveCount(0);
 await page.getByRole('button',{name:'编辑花型及配色 G0074',exact:true}).click();
 if(width>=1024){
  await expect(group.locator('.fu-tag[aria-pressed=true] .pattern-swatch')).toHaveCount(10);
  await expect(group).not.toContainText('未保存');
 }else{
  await expect(trigger.locator('.pattern-swatch')).toHaveCount(10);
  await expect(trigger).not.toContainText('未保存');
 }
});

for(const width of [1440,360])test('drop multiple images, preview and keep sibling drafts '+width,async({page})=>{
 await page.setViewportSize({width,height:850});
 await page.goto(entry);
 await page.getByRole('button',{name:'新增花型'}).click();
 const dialog=page.getByRole('dialog',{name:'新增花型'});
 if(width>=1024)await dialog.getByText('添加备注').first().click();
 await dialog.getByLabel('配色 1 备注').fill('保留备注');
 const dataTransfer=await page.evaluateHandle(()=>{
  const data=new DataTransfer();
  const canvas=document.createElement('canvas');
  canvas.width=240;canvas.height=160;
  const ctx=canvas.getContext('2d')!;
  for(const [name,color] of [['蓝.png','#294e84'],['红.png','#984156'],['绿.png','#306558']]){
   ctx.fillStyle=color;ctx.fillRect(0,0,240,160);
   ctx.fillStyle='#ffefcc';
   for(let x=20;x<240;x+=40)for(let y=20;y<160;y+=40){
    for(let i=0;i<5;i++){
     const a=i*Math.PI*2/5;
     ctx.beginPath();ctx.arc(x+8*Math.cos(a),y+8*Math.sin(a),5,0,Math.PI*2);ctx.fill();
    }
   }
   const bytes=Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0));
   data.items.add(new File([bytes],name,{type:'image/png'}));
  }
  return data;
 });
 await dialog.locator('.image-upload-field').dispatchEvent('drop',{dataTransfer});
 await expect(dialog.getByRole('img',{name:'待保存花型图'})).toHaveCount(3);
 await expect(dialog.getByLabel('配色 1 备注')).toHaveValue('保留备注');
 await page.screenshot({path:proof+'three-'+width+'.png'});
 await dialog.getByLabel('放大花型图').first().click();
 await expect(page.getByRole('dialog',{name:'花型图预览'})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(dialog).toBeVisible();
 await dialog.getByLabel('配色 2 花型图').setInputFiles({name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('bad')});
 await expect(dialog.getByRole('alert')).toContainText('未选入');
 await expect(dialog.getByText('红.png')).toBeVisible();
 await dialog.getByLabel('移除配色 2').click();
 await expect(dialog.getByText('绿.png')).toBeVisible();
 expect(await dialog.locator('.pattern-create-body').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});

for(const width of [1440,360])test('edit controls and size fields remain readable '+width,async({page})=>{
 await page.setViewportSize({width,height:850});
 await page.goto(entry);
 await page.getByRole('button',{name:'编辑花型及配色 G0076'}).click();
 const editor=page.getByRole('dialog',{name:'编辑花型 G0076'});
 expect((await editor.getByLabel('花型宽度（cm）').boundingBox())!.width).toBeGreaterThan(80);
 expect(await editor.locator('.pattern-edit-body').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 await expect(editor.getByLabel('上传花型图 G0076-1')).toHaveCount(1);
 await page.screenshot({path:proof+'edit-'+width+'.png'});
});

for(const width of [1440,360])test('stable tag popovers, checkmarks, keyboard and pending drafts '+width,async({page})=>{
 await page.setViewportSize({width,height:width===360?800:900});
 await page.goto(entry);
 for(const edit of [false,true]){
  await page.getByRole('button',{name:edit?'编辑花型及配色 G0076':'新增花型',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:edit?'编辑花型 G0076':'新增花型',exact:true});
  const positions=()=>dialog.locator('.pattern-tag-trigger,h3,.pattern-create-footer').evaluateAll(nodes=>
   nodes.map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
  const before=await positions();
  for(const [label,choice] of [['题材标签','油画花卉'],['花型色系','蓝色']]){
   if(width>=1024){
    const option=dialog.getByRole('button',{name:choice,exact:true});
    await option.click();
    await expect(option).toHaveAttribute('aria-pressed','true');
    await expect(option.locator('svg')).toBeVisible();
    await expect(option).toHaveCSS('font-size','14px');
    await expect(option).toHaveClass('fu-tag');
    await expect(option).toHaveCSS('border-top-color',await themeColor(page,'primary'));
    if(edit)await expect(dialog.locator(label==='题材标签'?'[data-field=topic]':'[data-field=color]')).toContainText('未保存');
    expect(await positions()).toEqual(before);
    continue;
   }
   const trigger=dialog.getByRole('button',{name:new RegExp('^'+label)});
   await trigger.click();
   const panel=dialog.getByRole('group',{name:label+'选项',exact:true});
   await expect(panel).toBeInViewport({ratio:1});
   const option=panel.getByRole('button',{name:choice,exact:true});
   await option.click();
   await expect(option).toHaveAttribute('aria-pressed','true');
   await expect(option.locator('svg')).toBeVisible();
   await expect(option).toHaveCSS('border-top-color',await themeColor(page,'primary'));
   await page.mouse.move(0,0);
   await expect(option).toHaveCSS('background-color',await themeColor(page,'selected'));
   await expect(option).toHaveCSS('color',await themeColor(page,'primary'));
   await expect(option).toHaveCSS('font-size','14px');
   await expect(option).toHaveCSS('font-weight','500');
   await expect(trigger.locator('span').first()).toHaveCSS('font-size','13px');
   expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(width===360?44:40);
   expect(await positions()).toEqual(before);
   await page.screenshot({path:proof+'tags-'+width+'-'+(edit?'edit':'create')+'-'+label+'.png'});
   await page.keyboard.press('Escape');
   await expect(trigger).toBeFocused();
   await expect(trigger).toContainText(choice);
   if(edit)await expect(trigger).toContainText('未保存');
   await trigger.click();
   await expect(option).toHaveAttribute('aria-pressed','true');
   await dialog.locator('h2').click();
   await expect(trigger).toHaveAttribute('aria-expanded','false');
   expect(await positions()).toEqual(before);
  }
  if(!edit){
   await dialog.getByRole('button',{name:'取消',exact:true}).click();
   await page.getByRole('alertdialog').getByRole('button',{name:'确认关闭'}).click();
  }
 }
});

test('unified gallery batches two pictures and saves tags, dimensions and removals together',async({page})=>{
 await page.goto('/tools/ui-preview/entries/ui-ux-internal-patterns.html?dimensions=1&grid-review=1&deletion-review=1');
 await page.getByRole('button',{name:'列表',exact:true}).click();
 const open=page.getByRole('button',{name:'编辑花型及配色 G0074',exact:true});
 await open.click();
 const dialog=page.getByRole('dialog',{name:'编辑花型 G0074'});
 const file={name:'a.png',mimeType:'image/png',buffer:Buffer.from('preview')};
 await dialog.locator('input[multiple]').setInputFiles([file,{...file,name:'b.png'}]);
 await expect(dialog.getByAltText('新配色花型图')).toHaveCount(2);
 await dialog.getByLabel('花型宽度（cm）').fill('42');
 await dialog.getByLabel('花型高度（cm）').fill('33');
 await dialog.getByLabel('自定义题材').fill('新题材');
 await dialog.locator('[data-field=topic]').getByRole('button',{name:'添加',exact:true}).click();
 const remove=dialog.getByRole('menuitem',{name:'删除配色 G0074-1'});
 const more=dialog.getByLabel('更多操作 G0074-1');
 await expect(more).toHaveAttribute('aria-haspopup','menu');
 await more.click();
 await expect(dialog.getByRole('menu')).toBeInViewport({ratio:1});
 await page.keyboard.press('Escape');
 await expect(more).toBeFocused();
 await dialog.getByLabel('更多操作 G0074-1').click();
 await remove.click();
 await page.getByText('标记待删除').click();
 await dialog.getByText('撤销删除').click();
 await expect(dialog.getByLabel('更多操作 G0074-1')).toBeVisible();
 await page.screenshot({path:proof+'gallery-batch.png'});
 await dialog.getByText('保存花型').click();
 await expect(dialog).toHaveCount(0);
 await open.click();
 await expect(dialog.locator('article')).toHaveCount(3);
 await expect(dialog.getByLabel('花型宽度（cm）')).toHaveValue('42');
 await expect(dialog.getByRole('button',{name:'新题材',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByLabel('更多操作 G0074-1').click();
 await remove.click();
 await page.getByText('标记待删除').click();
 await dialog.getByText('保存花型').click();
 await page.getByRole('button',{name:'保存并删除'}).click();
 await expect(dialog).toHaveCount(0);
 await open.click();
 await expect(dialog.locator('article')).toHaveCount(2);
 await expect(remove).toHaveCount(0);
});

// PAT-01 / AC-57. Desktop design review precedes handset work.
for(const create of [true,false])test('desktop gallery counts '+(create?'create':'edit'),async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/tools/ui-preview/entries/ui-ux-internal-patterns.html?dimensions=1&grid-review=1');
 await page.getByRole('button',{name:'列表',exact:true}).click();
 await page.getByRole('button',{name:create?'新增花型':'编辑花型及配色 G0074',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:create?'新增花型':'编辑花型 G0074'});
 const w=await dialog.getByLabel('花型宽度（cm）').boundingBox(),h=await dialog.getByLabel('花型高度（cm）').boundingBox();
 expect(Math.abs(w!.y-h!.y)).toBeLessThan(1);
 expect(w!.width).toBeGreaterThan(80);
 const topics=dialog.locator('[data-field=topic] .fu-tag');
 await expect(topics.nth(15)).toBeInViewport();
 if(create)await dialog.getByRole('textbox',{name:'花型编号'}).fill('G9056');
 for(let i=0;i<6;i++)await topics.nth(i).click();
 await expect(dialog.locator('[data-field=topic] [aria-pressed=true]')).toHaveCount(6);
 const cards=dialog.locator(create?'.pattern-create-draft':'.pattern-gallery article');
 for(let count=1;count<=6;count++){
  if(count>1)await dialog.getByRole('button',{name:create?'添加配色':'添加空白配色',exact:true}).click();
  await expect(cards).toHaveCount(count);
  const rows=await cards.evaluateAll(ns=>new Set(ns.map(n=>n.getBoundingClientRect().top)).size);
  expect(rows).toBe(Math.ceil(count/3));
  await expect(dialog.getByText('保存花型',{exact:true})).toBeInViewport();
  if([1,2,3,6].includes(count))await page.screenshot({path:proof+'desktop-'+(create?'create':'edit')+'-'+count+'.png'});
 }
 await page.setViewportSize({width:1024,height:768});
 expect(await dialog.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});

for(const width of [360,800])test('both tag fields show all selections at '+width+'px',async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto(entry+'&grid-review=1&palette-demo');
 for(const [field,name] of [['topic',/^题材标签/],['color',/^色系/]] as const){
  await page.getByRole('button',{name}).click();
  const panel=page.locator('.v2-topic-panel-open');
  await expect(panel).toBeInViewport({ratio:1});
  await expect(panel.locator('[data-field='+field+'] .fu-tag-heading')).toContainText('0 / 10');
  for(let i=0;i<3;i++)await panel.locator('.fu-tag').nth(i).click();
  await expect(panel.locator('.fu-tag-heading')).toContainText('3 / 10');
  const names=await panel.locator('.fu-tag[aria-pressed=true]').allTextContents();
  await expect(panel).toBeInViewport({ratio:1});
  await page.keyboard.press('Escape');
  const summary=page.getByRole('group',{name:field==='topic'?'已选题材':'已选色系',exact:true});
  await expect(summary.locator('.pattern-tag-value>span')).toHaveText(names);
  await page.getByRole('button',{name}).click();
  await expect(page.locator('.v2-topic-panel-open .fu-tag[aria-pressed=true]')).toHaveCount(3);
  await page.keyboard.press('Escape');
 }
 await page.getByRole('button',{name:'新增花型',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'新增花型'});
 for(const label of ['题材标签','花型色系']){
  const trigger=dialog.locator('.pattern-tag-trigger').filter({hasText:label});
  await trigger.click();
  const panel=dialog.getByRole('group',{name:label+'选项',exact:true});
  for(let i=0;i<5;i++)await panel.locator('.fu-tag').nth(i).click();
  const selected=panel.locator('.fu-tag[aria-pressed=true]');
  await expect(selected).toHaveCount(5);
  const names=await selected.allTextContents();
  await page.keyboard.press('Escape');
  await expect(trigger.locator('.pattern-tag-value>span')).toHaveText(names);
  expect(await trigger.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.scrollHeight<=e.clientHeight)).toBe(true);
  await trigger.click();
  await expect(selected).toHaveCount(5);
  await page.keyboard.press('Escape');
 }
 await page.screenshot({path:proof+'all-selected-'+width+'.png'});
});

for(const width of [1440,360])test('filter custom color management at '+width+'px',async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto(entry+'&grid-review=1&palette-demo');
 const color=page.getByRole('button',{name:'色系',exact:true});await color.click();
 const panel=page.getByRole('group',{name:'筛选花型色系',exact:true});
 await expect(panel).toBeVisible();
 await panel.getByRole('button',{name:'管理自定义色系'}).click();
 await expect(panel.getByRole('button',{name:'删除自定义色系 蓝色'})).toHaveCount(0);
 const name=panel.getByRole('textbox',{name:'添加自定义色系'});
 await name.fill('水漾蓝测试');
 await panel.getByLabel('选择自定义色值').fill('#779db4');
 await panel.getByRole('button',{name:'添加',exact:true}).click();
 await expect(panel.getByRole('button',{name:'删除自定义色系 水漾蓝测试'})).toBeVisible();
 await page.screenshot({path:proof+'filter-color-manage-'+width+'.png'});
 await panel.getByRole('button',{name:'返回色系筛选'}).click();
 const option=panel.getByRole('button',{name:'水漾蓝测试',exact:true});
 await expect(option).toBeVisible();await expect(option).toHaveAttribute('aria-pressed','false');
 await option.click();await expect(option).toHaveAttribute('aria-pressed','true');
 await panel.getByRole('button',{name:'管理自定义色系'}).click();
 await panel.getByRole('button',{name:'删除自定义色系 水漾蓝测试'}).click();
 const dialog=page.getByRole('alertdialog',{name:'删除自定义色系「水漾蓝测试」？'});
 await expect(dialog).toBeVisible();
 await dialog.getByRole('button',{name:'删除色系'}).click();
 await expect(dialog).toBeHidden();
 await expect(page.getByRole('group',{name:'已选色系',exact:true})).toHaveCount(0);
 if(await panel.isVisible())await page.keyboard.press('Escape');
 await color.click();await expect(panel.getByRole('button',{name:'水漾蓝测试',exact:true})).toHaveCount(0);
 await expect(panel.getByRole('button',{name:'蓝色',exact:true})).toBeVisible();
});

for(const width of [1440,360])test('production color dictionary displays all fifteen swatches at '+width+'px',async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto(entry+'&grid-review=1&palette-demo&legacy-colors');
 await page.getByRole('button',{name:'色系',exact:true}).click();
 const panel=page.getByRole('group',{name:'筛选花型色系',exact:true});
 const tags=panel.locator('.fu-tag');
 await expect(tags).toHaveCount(15);
 await expect(tags.locator('.pattern-swatch')).toHaveCount(15);
 for(const name of ['藏蓝','棕色','米色','米白','多彩']){
  const tag=tags.filter({hasText:name});await expect(tag.locator('.pattern-swatch')).toHaveCount(1);
  expect(await tag.locator('.pattern-swatch').evaluate(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)'||getComputedStyle(e).backgroundImage!=='none')).toBe(true);
 }
 await expect(panel.getByRole('button',{name:'多色',exact:true})).toHaveCount(0);
 await page.screenshot({path:proof+'production-color-swatches-'+width+'.png'});
});
