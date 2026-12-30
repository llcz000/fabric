import {test,expect} from '@playwright/test';
const entry='/tools/ui-preview/entries/workspaces.html';
test('workspace review opens seven business templates and preserves keyboard controls',async({page})=>{
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(entry);
 const selector=page.getByRole('combobox'),app=page.frameLocator('iframe');
 await expect(selector.locator('option')).toHaveCount(19);
 await expect(app.getByRole('button',{name:'选样明细 林女士',exact:true})).toBeVisible();
 await page.screenshot({path:'artifacts/workspace-review/desktop.png'});
 for(const id of ['table','tiles','edit','choice','drawer','media','stat']){
  await selector.selectOption(id);
  await expect(page.locator('iframe')).toHaveAttribute('src',/workspace=1/);
  if(id==='drawer')await app.getByRole('button',{name:/查看单据 XS/}).click();
  if(id==='choice')await app.getByRole('button',{name:'从产品库添加',exact:true}).click();
  if(id==='media'){
   const first=app.getByLabel('面料大图 第1张',{exact:true});
   const before=await first.locator('img').getAttribute('src');
   await first.press('Alt+ArrowRight');
   await expect(app.getByLabel('面料大图 第2张',{exact:true}).locator('img')).toHaveAttribute('src',before!);
  }else await expect(app.locator('[data-fu="'+id+'"]').first()).toBeVisible();
  if(id==='drawer'||id==='choice'){
   await page.keyboard.press('Escape');
   await expect(app.locator('[data-fu="'+id+'"]').first()).toBeHidden();
  }
 }
 await selector.selectOption('products');
 await expect(app.locator('[data-fu="tiles"] img').first()).toBeVisible();
 await expect.poll(()=>app.locator('[data-fu="tiles"] img').first().evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
 await selector.selectOption('models');
 await expect(app.locator('img').first()).toBeVisible();
 await selector.selectOption('stats');
 await page.getByRole('button',{name:'手机'}).click();
 await expect(page.locator('iframe')).toHaveCSS('width','390px');
 await page.setViewportSize({width:360,height:850});
 await expect(app.locator('[data-fu="stat"]').first()).toBeVisible();
 await page.screenshot({path:'artifacts/workspace-review/mobile.png'});
 expect(errors).toEqual([]);
});
