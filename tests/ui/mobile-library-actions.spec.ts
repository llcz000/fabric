import {test,expect} from '@playwright/test';
const entries=[
 {name:'products',url:'/tools/ui-preview/entries/ui-ux-internal-fabrics.html?products=1',region:'产品列表'},
 {name:'cards',url:'/tools/ui-preview/entries/ui-ux-internal-cards.html',region:'色卡列表，可横向滚动'}
];
for(const entry of entries){
 test(entry.name+' action column scrolls with the table on mobile and stays sticky on desktop',{tag:'@p1'},async({page})=>{
  for(const width of [360,767,1440]){
   await page.setViewportSize({width,height:900});
   await page.goto(entry.url);
   const scroll=page.getByRole('region',{name:entry.region,exact:true});
   const cell=scroll.locator('tbody td.col-actions').first(),head=scroll.locator('thead th.col-actions').first();
   await expect(cell).toBeAttached();
   const expected=width<768?'static':'sticky';
   await expect(cell).toHaveCSS('position',expected);
   await expect(head).toHaveCSS('position',expected);
   if(entry.name==='cards'&&width===360){await expect(cell).toBeVisible();expect(await scroll.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);continue;}
   const before=await cell.boundingBox(),bounds=await scroll.boundingBox();
   if(width===360){
    expect(before!.x).toBeGreaterThan(bounds!.x+bounds!.width-5);
    await page.screenshot({path:'artifacts/ui-ux-pilot/mobile-'+entry.name+'-start.png'});
   }
   await scroll.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
   await expect.poll(async()=>await cell.evaluate(el=>el.getBoundingClientRect().right)).toBeLessThanOrEqual(bounds!.x+bounds!.width+1);
   if(width===360){
    const after=await cell.boundingBox();
    expect(before!.x-after!.x).toBeGreaterThan(100);
    await page.screenshot({path:'artifacts/ui-ux-pilot/mobile-'+entry.name+'-actions.png'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   }
  }
 });
}

const actionEntry='/tools/ui-preview/entries/';
const realRows=[
 {name:'单据列表',url:'ui-ux-internal-chrome.html?documents',label:/^单据操作 /,menu:true},
 {name:'花型库',url:'ui-ux-internal-patterns.html?dimensions=1&grid-review=1',label:/^花型操作 /,pattern:true},
 {name:'面料库',url:'ui-ux-internal-fabrics.html',label:/^面料操作 /},
 {name:'产品库',url:'ui-ux-internal-fabrics.html?products=1&orderStatusReview=1',label:/^产品操作 /,product:true},
 {name:'客户档案',url:'ui-ux-internal-chrome.html?customers',label:/^客户操作 /},
 {name:'客户选样',url:'ui-ux-scan-selection.html?directory',label:/^选样单操作 /},
 {name:'色卡库',url:'ui-ux-internal-cards.html',label:/^色卡操作 /},
 {name:'模特图库',url:'ui-ux-model-gallery.html',label:/^模特操作 /},
 {name:'成员管理',url:'ui-ux-internal-chrome.html?members',label:/^成员操作 /}
];
for(const width of [1440,360])test('actual business row actions use the approved borderless icon component '+width+'px',async({page})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width,height:900});
 for(const entry of realRows){
  await page.goto(actionEntry+entry.url,{waitUntil:'domcontentloaded'});
  if(entry.pattern)await page.getByRole('button',{name:'列表',exact:true}).click();
  const row=page.getByRole('group',{name:entry.label}).first();
  await expect(row,entry.name).toBeVisible();
  await row.scrollIntoViewIfNeeded();
  await expect(row).toHaveClass(/fu-row-actions/);
  const buttons=row.locator('button.fu-icon');
  if(entry.product){
   await expect(row.getByRole('button',{name:'查看删除限制',exact:true})).toBeVisible();
   await expect(row.getByRole('button',{name:/^更多操作/})).toHaveCount(0);
   await expect(row.getByRole('button',{name:'查看删除限制',exact:true}).locator('.lucide-trash-2')).toHaveCount(1);
  }
  expect(await buttons.count(),entry.name).toBeGreaterThanOrEqual(2);
  for(const button of await buttons.all()){
   await expect(button).toHaveAttribute('data-variant','quiet');
   await expect(button).toHaveCSS('border-top-color','rgba(0, 0, 0, 0)');
   await expect(button).toHaveText('');
   await expect(button.locator('svg')).toHaveCount(1);
   expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(width===360?44:40);
   expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(width===360?44:40);
  }
  const first=buttons.first();await first.hover();await expect(first).toHaveCSS('border-top-color','rgba(0, 0, 0, 0)');
  // Real table headers and fixed columns used to paint over the first-row tooltip.
  // Verify actual hit-testing rather than only DOM visibility or bounding boxes.
  async function verifyTip(button:ReturnType<typeof row.locator>){
   await button.scrollIntoViewIfNeeded();await button.hover();
   const tip=button.locator('..').locator('[role=tooltip]').or(button.locator('../..').locator('[role=tooltip]')).filter({visible:true});
   await expect(tip).toHaveCount(1);await expect(tip).toBeInViewport({ratio:1});
   await expect(page.locator('.fu-tip [role=tooltip]:popover-open')).toHaveCount(1);
   await expect(button).not.toHaveAttribute('title',/.+/);
   expect(await button.evaluate(el=>!!el.closest('[title]')||!!el.querySelector('[title],svg title')),entry.name).toBe(false);
   expect(await tip.evaluate(el=>{
    const e=el as HTMLElement,r=e.getBoundingClientRect();
    const before=e.style.pointerEvents;e.style.pointerEvents='auto';
    try{return [r.top+6,r.bottom-6,(r.top+r.bottom)/2].every(y=>[r.left+9,r.right-9,(r.left+r.right)/2].every(x=>document.elementFromPoint(x,y)===e));}
    finally{e.style.pointerEvents=before;}
   }),entry.name+' tooltip not painted over or clipped').toBe(true);
   await page.mouse.move(0,0);await expect(tip).toHaveCount(0);
  }
  await verifyTip(first);
  await verifyTip(buttons.last());
  const lastRow=page.getByRole('group',{name:entry.label}).last();
  await verifyTip(lastRow.locator('button.fu-icon').first());
  await first.scrollIntoViewIfNeeded();await first.focus();
  await expect(row.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Escape');await expect(row.getByRole('tooltip')).toHaveCount(0);
  await first.blur();
  if(entry.menu||(entry.pattern&&width===360)){
   const trigger=row.getByRole('button',{name:/^更多操作/});
   await trigger.click();
   const menu=row.getByRole('menu');await expect(menu).toBeVisible();await expect(menu).toBeInViewport({ratio:1});
   expect(await menu.evaluate(e=>e.matches(':popover-open'))).toBe(true);
   for(const item of await menu.getByRole('menuitem').all()){
    const size=await item.evaluate(el=>{
     const panel=el.parentElement!;
     const css=getComputedStyle(panel);return {actual:el.getBoundingClientRect().width,expected:panel.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)};
    });
    expect(Math.abs(size.actual-size.expected),entry.name+' menu item full width').toBeLessThanOrEqual(1);
    await item.hover({position:{x:size.actual-6,y:12}});
    await expect(item).toHaveCSS('padding-left','10px');
    await expect.poll(()=>item.evaluate(el=>getComputedStyle(el).backgroundColor),{message:entry.name+' whole item hover'}).not.toBe('rgba(0, 0, 0, 0)');
    expect(await item.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.right-6,r.y+12));})).toBe(true);
   }
   await page.keyboard.press('Escape');await expect(menu).toHaveCount(0);await expect(trigger).toBeFocused();
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),entry.name).toBeLessThanOrEqual(1);
  await page.mouse.move(0,0);
  await page.screenshot({path:'artifacts/ui-ux-pilot/row-actions-'+entry.name+'-'+width+'.png',fullPage:true});
 }
});
