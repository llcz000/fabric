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

test('shared sample tile uses product number plus fabric name and opens details in both views; detail header stays one row',async({page})=>{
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
 expect((await header.boundingBox())!.height).toBeLessThanOrEqual(56);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

 const detailTile=page.locator('.sample-review-detail-grid .sample-product-tile').first();
 const detailCaption=detailTile.locator('.sample-product-tile-label');
 await expect(detailCaption.locator('b')).toHaveText('G0886-1-F018');
 await expect(detailCaption.locator('span')).not.toBeEmpty();
 expect((await detailCaption.textContent())??'').not.toContain('G0886-F018');
 await detailTile.locator('.sample-product-tile-image button').click();
 const preview=page.locator('[data-v2-image-dialog]');
 await expect(preview).toBeVisible();
 await page.screenshot({path:'artifacts/ui-workflow/sample-product-tile-detail-dialog.png',fullPage:true});
 await page.keyboard.press('Escape');
 await expect(preview).toHaveCount(0);

 await page.getByRole('button',{name:'看图选样'}).click();
 const picker=page.getByRole('dialog',{name:'看图选样'});
 await page.screenshot({path:'artifacts/ui-workflow/sample-product-tile-picker.png',fullPage:true});
 const candidate=picker.locator('.sample-product-tile').first();
 const candidateCaption=candidate.locator('.sample-product-tile-label');
 await expect(candidateCaption.locator('b')).toHaveText(/G\d+-\d+-F018/);
 await expect(candidateCaption.locator('span')).not.toBeEmpty();
 expect((await candidateCaption.textContent())??'').not.toContain('G0886-F018');
 await candidate.locator('.sample-product-tile-image button').click();
 await expect(preview).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(preview).toHaveCount(0);
 await expect(picker).toBeVisible();
});
