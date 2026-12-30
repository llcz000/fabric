import {themeColor} from './control-baseline';
// AC-164
import {test,expect,type Page} from '@playwright/test';

test.use({hasTouch:true});
const entry='/tools/ui-preview/entries/ui-ux-scan-selection.html';
async function openDetails(page:Page){
 await page.goto(entry);
 await page.getByRole('button',{name:/林女士.*选择/}).click();
 const card=page.getByRole('article',{name:'色卡 G0886-F018'});
 await expect(card).toBeVisible();
 for(const choice of await card.getByRole('checkbox').all())await choice.check();
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();
}

test.beforeEach(async({page})=>{
 page.on('pageerror',error=>{throw error;});
 await page.route('https://fabric-scan-fixture.invalid/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="#e9e3dd"/><path d="M0 180Q90 20 180 0" fill="none" stroke="#a56d7e" stroke-width="12"/></svg>'}));
});

test('sample tiles keep checks in the upper right, use regular product numbers and separate picking from detail preview',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await openDetails(page);
 await page.screenshot({path:'artifacts/ui-workflow/sample-product-tile-desktop.png',fullPage:true});
 await page.setViewportSize({width:360,height:800});
 await page.screenshot({path:'artifacts/ui-workflow/sample-product-tile-mobile.png',fullPage:true});
 const header=page.locator('.sample-review-detail-head');
 await expect(header).toBeVisible();
 const back=header.getByRole('button',{name:'返回列表',exact:true});
 await expect(back).toHaveText('');
 await expect(back).toHaveAttribute('title','返回列表');
 await expect(header.locator('.sample-review-detail-order')).toBeVisible();
 await expect(header.getByText(/联系人/)).toBeVisible();
 expect((await header.boundingBox())!.height).toBeLessThanOrEqual(45);
 expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await expect(page.locator('.sample-review-frame')).toHaveCSS('padding-top','0px');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

 const detailTile=page.locator('.sample-review-detail-grid .sample-product-tile').first();
 const detailCaption=detailTile.locator('.sample-product-tile-label');
 const fit=await detailCaption.evaluate(el=>{
  const code=el.querySelector('b')!,name=el.querySelector('.fabric-tile-name')!;
  const original=[code.textContent,name.textContent],height=el.getBoundingClientRect().height;
  code.textContent='G0913-1-11118';name.textContent='80*80+20D/190*100棉弹贡缎';
  const result={sameHeight:el.getBoundingClientRect().height===height,codeFits:code.scrollWidth<=code.clientWidth};
  [code.textContent,name.textContent]=original;
  return result;
 });
 expect(fit).toEqual({sameHeight:true,codeFits:true});
 await expect(detailCaption.locator('svg')).toHaveCount(0);
 for(const selector of ['b','.fabric-tile-name']){
  const line=detailCaption.locator(selector);
  await expect(line).toHaveCSS('white-space','nowrap');
  await expect(line).toHaveCSS('text-overflow','ellipsis');
 }
 await expect(detailCaption.locator('b')).toHaveText('G0886-1-F018');
 await expect(detailCaption.locator('b')).toHaveCSS('font-weight','400');
 await expect(detailCaption.locator('span')).not.toBeEmpty();
 expect((await detailCaption.textContent())??'').not.toContain('G0886-F018');
 await expect(page.getByRole('button',{name:'批量移除'})).toHaveCount(0);
 await expect(detailTile.getByRole('img')).toHaveCSS('object-fit','contain');
 const removeChoice=detailTile.getByRole('checkbox');
 await detailTile.getByRole('img').click();
 await expect(removeChoice).toBeChecked();
 await expect(detailTile.locator('.fabric-tile-mark')).toHaveText('已选');
 await expect(detailTile.locator('.fabric-tile-mark')).toHaveCSS('background-color',await themeColor(page,'primary'));await expect(detailTile.getByRole('img')).toHaveCSS('outline-color',await themeColor(page,'primary'));
 await expect(detailTile.getByRole('img')).toHaveCSS('outline-offset','-2px');
 const removeButton=page.getByRole('button',{name:'移除（1）'});
 await expect(removeButton).toHaveCSS('font-size','14px');
 await expect(removeButton).toHaveCSS('font-weight','500');
 await detailTile.getByRole('img').click();
 await expect(removeChoice).not.toBeChecked();
 await detailTile.getByRole('img').click();
 await expect(detailTile.getByRole('img')).toHaveCSS('aspect-ratio','1 / 1');
 await detailCaption.click();
 const preview=page.locator('[data-v2-image-dialog]');
 await expect(preview).toBeVisible();
 await page.screenshot({path:'artifacts/ui-workflow/sample-product-tile-detail-dialog.png',fullPage:true});
 await page.keyboard.press('Escape');
 await expect(preview).toHaveCount(0);

 await page.getByRole('button',{name:'取消',exact:true}).click();
 await expect(removeChoice).not.toBeChecked();
 await page.getByRole('button',{name:'看图选样'}).click();
 const picker=page.getByRole('dialog',{name:'看图选样'});
 const swatches=picker.getByRole('list',{name:'可补选配色'});
 const excluded=swatches.getByRole('checkbox',{name:/^配色 G0886-/}).first();
 await expect(excluded).toBeVisible();
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:850});
  expect(await swatches.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(width===1440?10:2);
  if(width===1440)await page.screenshot({path:'artifacts/ui-workflow/sample-picker-ten.png'});
 }
 const existing=swatches.locator('.sample-product-tile').filter({has:page.getByRole('checkbox',{name:/^配色 G0886-/})}).first();
 await expect(existing.locator('.fabric-tile-mark.is-existing')).toHaveText('本单已选');
 await existing.locator('.fabric-caption').click();
 await expect(preview).toContainText('成分');
 await page.keyboard.press('Escape');
 await expect(picker).toBeVisible();
 await expect(excluded).toBeDisabled();
 await page.screenshot({path:'artifacts/ui-workflow/sample-product-tile-picker.png',fullPage:true});
 await picker.getByRole('searchbox',{name:'搜索货号、花型号或品名'}).fill('G0626');
 // G0626 is also in the unfiltered fixture; wait for filtering before interacting or measuring.
 await expect(excluded).toHaveCount(0);
 await expect(swatches.getByRole('listitem')).toHaveCount(3);
 const candidate=picker.locator('.sample-product-tile').filter({has:page.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true})});
 const candidateCaption=candidate.locator('.sample-product-tile-label');
 await expect(candidateCaption.locator('b')).toHaveText(/G\d+-\d+-F018/);
 await expect(candidateCaption.locator('span')).not.toBeEmpty();
 expect((await candidateCaption.textContent())??'').not.toContain('G0886-F018');
 const choiceTile=candidate.getByRole('checkbox');
 await expect(choiceTile).not.toBeChecked();
 await candidate.getByRole('img').click();
 await expect(choiceTile).toBeChecked();
 await expect(choiceTile).toHaveCSS('width','14px');
 const box=await choiceTile.boundingBox();
 const image=await candidate.getByRole('img').boundingBox();
 expect(Math.abs(image!.width-image!.height)).toBeLessThan(1);
 expect(box!.y-image!.y).toBeCloseTo(4,0);
 expect(image!.x+image!.width-box!.x-box!.width).toBeCloseTo(4,0);
 await expect(candidateCaption.locator('b')).toHaveCSS('font-weight','400');
 await expect(preview).toHaveCount(0);
 await candidateCaption.click();
 await expect(preview).toContainText('G0626-1-F018');
 await preview.getByRole('button',{name:'关闭图片预览'}).click();
 await expect(picker.getByRole('searchbox')).toHaveValue('G0626');
 await expect(choiceTile).toBeChecked();
 await expect(preview).toHaveCount(0);
 await expect(picker.getByRole('button',{name:'只看待加入'})).toHaveCount(0);
 await expect(picker.locator('.sample-picked')).toHaveCount(0);
 await expect(picker.locator('footer')).toHaveText('待加入 1 个配色加入选样');
 await expect(picker.getByRole('button',{name:'关闭看图选样'}).locator('svg')).toBeVisible();
 await expect(candidate.locator('.fabric-tile-mark')).toHaveText('已选');
 await expect(candidate.locator('.fabric-tile-mark')).toHaveCSS('background-color',await themeColor(page,'primary'));
 await expect(choiceTile).toHaveCSS('opacity','0');
 await candidate.getByRole('img').click();
 await expect(picker.getByText('待加入 0 个配色')).toBeVisible();
 await expect(swatches.getByRole('listitem')).toHaveCount(3);
 await expect(choiceTile).not.toBeChecked();
 await expect(picker).toBeVisible();
});
