import {themeColor} from './control-baseline';
// AC-164
import {test,expect,type Page} from '@playwright/test';
import ExcelJS from 'exceljs';
import fs from 'node:fs/promises';
const entry='/tools/ui-preview/entries/ui-ux-scan-selection.html?directory';

test('batch commands replace the entry in place and the two desktop date columns align with their values',async({page})=>{
 await page.setViewportSize({width:1136,height:760});
 await page.goto(entry+'&batch');
 const grid=page.locator('.sample-directory-list').first();
 const first=page.getByRole('article').first();
 const originalY=(await first.boundingBox())!.y;
 const header=grid.locator('.sample-directory-row-heading');
 // Pin the approved palette once. Individual controls follow semantic variables.
 await expect(page.locator('.v2-content')).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(page.locator('.v2-sidebar')).toHaveCSS('background-color','rgb(230, 239, 247)');
 expect(await themeColor(page,'primary')).toBe('rgb(20, 63, 107)');
 await expect(header).toHaveCSS('background-color',await themeColor(page,'table-head'));
 await first.hover();
 await expect(first).toHaveCSS('background-color',await themeColor(page,'row-hover'));
 const number=header.getByText('选样单号',{exact:true});
 const date=header.getByText('选样日期',{exact:true});
 await expect(number).toBeVisible();await expect(date).toBeVisible();
 expect((await number.boundingBox())!.x).toBeCloseTo((await first.locator('.sample-directory-number').boundingBox())!.x,0);
 expect((await date.boundingBox())!.x).toBeCloseTo((await first.locator('time').boundingBox())!.x,0);
 const start=page.getByRole('button',{name:'批量选择',exact:true});
 await start.click();await expect(start).toHaveCount(0);
 const count=page.getByText('已选 0 单',{exact:true});
 const exportButton=page.getByRole('button',{name:'批量导出 Excel'});
 await expect(count).toBeVisible();await expect(exportButton).toBeDisabled();
 await first.getByRole('checkbox').check();await expect(page.getByText('已选 1 单',{exact:true})).toBeVisible();
 expect((await first.boundingBox())!.y).toBeCloseTo(originalY,0);
 await expect(exportButton).toBeEnabled();
 await page.getByRole('button',{name:'退出批量',exact:true}).click();
 await expect(start).toBeFocused();await expect(first.getByRole('checkbox')).toHaveCount(0);
});

test('one visible search follows the list switch and finds a pending order by number',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(entry+'&batch&miniappMatch');
 const search=page.getByRole('searchbox',{name:'搜索选样单客户'});
 await expect(search).toBeVisible();
 await search.fill('#111');
 await expect(page.getByText('没有匹配的选样单')).toBeVisible();
 await page.getByRole('button',{name:/^小程序待办/}).click();
 const pendingTab=page.getByRole('button',{name:/^小程序待办/});
 await expect(pendingTab).toHaveAttribute('aria-pressed','true');
 await expect(pendingTab).toHaveCSS('border-bottom-color',await themeColor(page,'primary'));
 await expect(search).toHaveValue('#111');
 await expect(page.getByRole('button',{name:/云间服饰.*待核对客户/})).toBeVisible();
 await search.fill('不匹配');
 await expect(page.getByText('没有匹配的小程序待办')).toBeVisible();
});

test('the expanded search stays at the top after scrolling a full page of orders',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(entry);
 await page.evaluate(()=>{
  const {groups}=(window as any).scanSelectionFixture;
  const first=groups[0];
  for(let index=0;index<19;index++)groups.push({...first,session:{...first.session,id:String(1000+index)}});
 });
 const search=page.getByRole('searchbox',{name:'搜索选样单客户'});
 await search.fill('林');
 await expect(page.getByRole('article')).toHaveCount(20);
 await page.evaluate(()=>window.scrollTo(0,500));
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
 await expect(search).toBeInViewport();
 expect((await search.boundingBox())!.y).toBeLessThan(80);
});

test('returning from a filtered order keeps the keyword, checked order and opener focus',async({page})=>{
 await page.goto(entry+'&batch');
 const search=page.getByRole('searchbox',{name:'搜索选样单客户'});
 await search.fill('#11');
 await expect(page.getByRole('article')).toHaveCount(1);
 const order=page.getByRole('button',{name:'选样明细 林女士',exact:true});
 await page.getByRole('button',{name:'批量选择',exact:true}).click();
 const checkbox=page.getByRole('checkbox',{name:'勾选选样单 林女士 #11'});
 await checkbox.check();
 await order.click();
 await page.getByRole('button',{name:'返回列表',exact:true}).click();
 await expect(search).toHaveValue('#11');
 await expect(checkbox).toBeChecked();
 await expect(order).toBeFocused();
});

test('selection directory shows and finds the exported order number on desktop and phone',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:800});
  await page.goto(entry+'&batch');
  const rows=page.getByRole('article');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({hasText:'#11'})).toContainText('林女士');
  await expect(rows.filter({hasText:'#12'})).toContainText('王女士');
  const search=page.getByRole('searchbox',{name:/客户.*单号/});
  await expect(search).toBeVisible();
  await search.fill('11');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('#11');
  await search.fill('#12');
  await expect(rows.first()).toContainText('#12');
  await expect(rows).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:`artifacts/sample-order-number/search-${width}.png`});
  await search.fill('#999');
  await expect(page.getByText('没有匹配的选样单')).toBeVisible();
  await search.press('Escape');
  await expect(search).toBeFocused();
  await expect(rows).toHaveCount(2);
 }
});

// AC-182
test('miniapp customer review compares candidates and requires an explicit contact before preparing',async({page})=>{
 const pageErrors:string[]=[];
 page.on('pageerror',error=>pageErrors.push(error.message));
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry+'&miniappMatch');
  await page.getByRole('button',{name:/^小程序待办/}).click();
  const order=page.getByRole('button',{name:/云间服饰.*待核对客户/});
  await order.click();
  const dialog=page.getByRole('dialog',{name:'小程序选样单 111'});
  const search=dialog.getByRole('searchbox',{name:'搜索客户'});
  const company=dialog.getByRole('radio',{name:/杭州云间服饰有限公司/});
  const person=dialog.getByRole('radio',{name:/周女士.*推荐关联/});
  const confirm=dialog.getByRole('button',{name:'关联现有联系人'});
  await expect(dialog.getByRole('heading',{name:'本次提交'})).toBeVisible();
  await expect(search.locator('..')).toHaveClass(/fu-search/);await expect(search.locator('..').locator('svg').first()).toBeVisible();await expect(search.locator('..').getByRole('button',{name:'清空搜索'})).toBeVisible();
  await expect(dialog).toHaveClass(/fu-layer/);await expect(dialog.locator('button:not([data-variant]):not([data-dialog-dismiss])')).toHaveCount(0);await expect(dialog.getByRole('button',{name:'关闭小程序选样单 111',exact:true}).locator('svg')).toBeVisible();await expect(search).toHaveCSS('font-size',width===360?'16px':'14px');await expect(search.locator('..')).toHaveCSS('border-color',await themeColor(page,'border'));await expect(dialog.getByRole('button',{name:'搜索',exact:true})).toHaveAttribute('data-variant','secondary');await expect(dialog.getByRole('button',{name:'确认关联'})).toHaveAttribute('data-variant','primary');
  await expect(dialog.getByText('收货地址',{exact:true})).toBeVisible();
  await expect(dialog.locator('.fu-details')).toBeVisible();
  const items=dialog.getByText('已选作品 · 1 个配色');
  if(width===360){
   expect((await items.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   expect(await dialog.locator('.fu-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await expect(dialog.getByText('G0886-2 · 轻薄印花雪纺')).toBeHidden();
  await items.click();
  await expect(dialog.getByText('G0886-2 · 轻薄印花雪纺')).toBeVisible();
  await items.click();
  await expect(search).toHaveValue('云间服饰');
  await search.locator('..').getByRole('button',{name:'清空搜索'}).click();await expect(search).toHaveValue('');await expect(dialog.getByRole('button',{name:'搜索',exact:true})).toBeDisabled();await search.fill('云间服饰');await search.press('Enter');
  await expect(dialog.getByRole('status')).toContainText('找到 2 家匹配客户');
  await expect(dialog.getByRole('radio',{name:/宁波云间服饰有限公司/})).toBeVisible();
  await expect(company).not.toBeChecked();
  await expect(dialog.getByRole('button',{name:'确认关联'})).toBeDisabled();
  if(width===360)await page.screenshot({path:'artifacts/miniapp-customer-review/initial-360.png'});
  await dialog.getByRole('button',{name:'按提交手机号查'}).click();
  await expect(search).toHaveValue('13800138000');
  await expect(dialog.getByRole('status')).toContainText('找到 1 家匹配客户');
  await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failCustomerSearch=true;});
  await search.fill('云间');await search.press('Enter');
  await expect(dialog.getByRole('alert')).toHaveText('客户搜索失败，请重试。');
  await expect(dialog.getByRole('button',{name:'新建客户并关联'})).toHaveCount(0);
  await dialog.getByRole('button',{name:'重试搜索'}).click();
  await expect(dialog.getByRole('status')).toContainText('找到 2 家匹配客户');
  await dialog.getByRole('radio',{name:'按提交资料新建客户'}).check();
  await expect(dialog.getByRole('button',{name:'新建客户并关联'})).toBeEnabled();
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes)).toEqual([]);
  await company.check();
  await expect(person).not.toBeChecked();
  await expect(dialog.getByRole('radio',{name:/新增联系人/})).not.toBeChecked();
  await expect(dialog.getByRole('button',{name:'确认关联'})).toBeDisabled();
  await person.check();
  await expect(person).toHaveCSS('accent-color',await themeColor(page,'primary'));await expect(person.locator('..')).toHaveCSS('background-color',await themeColor(page,'selected'));await expect(dialog.getByText('推荐关联',{exact:true})).toHaveClass(/fu-badge/);
  const bounds=await dialog.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width);
  const actionBounds=await confirm.boundingBox();expect(actionBounds!.y+actionBounds!.height).toBeLessThanOrEqual(900);
  await page.screenshot({path:`artifacts/miniapp-customer-review/dialog-${width}.png`});
  await search.press('Escape');await expect(dialog).toHaveCount(0);await expect(order).toBeFocused();
  await order.click();await company.check();await person.check();
  await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('请重试');
  await expect(person).toBeChecked();
  if(width===360)await page.screenshot({path:'artifacts/miniapp-customer-review/error-360.png'});
  await confirm.click();
  await expect(dialog.getByRole('status')).toContainText('已关联至杭州云间服饰有限公司');
  const prepare=dialog.getByRole('button',{name:'备样',exact:true});
  await expect(prepare).toBeFocused();
  if(width===1440)await page.screenshot({path:'artifacts/miniapp-customer-review/ready-1440.png'});
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.miniappMatches)).toEqual([{revision:1,customerId:'2',contactId:'sample-contact'}]);
  await prepare.click();await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.miniappPrepares)).toEqual([{revision:2,selectionVersion:'a'.repeat(64)}]);
 }
 expect(pageErrors).toEqual([]);
});

// AC-182
test('miniapp preparation names unavailable products and leaves the order open for retry',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry+'&miniappMatch&miniappUnavailable');
  await page.getByRole('button',{name:/^小程序待办/}).click();
  await page.getByRole('button',{name:/云间服饰.*待核对客户/}).click();
  const dialog=page.getByRole('dialog',{name:'小程序选样单 111'});
  await dialog.getByRole('radio',{name:/杭州云间服饰有限公司/}).check();
  await dialog.getByRole('radio',{name:/周女士.*推荐关联/}).check();
  await dialog.getByRole('button',{name:'关联现有联系人'}).click();
  const prepare=dialog.getByRole('button',{name:'备样',exact:true});
  await prepare.click();
  await expect(dialog.getByRole('alert')).toContainText('G0886-2-F018');
  await expect(prepare).toBeEnabled();
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.miniappPrepares)).toEqual([]);
  await page.screenshot({path:`artifacts/miniapp-selection-stability/staff-${width}.png`});
  await prepare.click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.miniappPrepares)).toHaveLength(1);
 }
});

// AC-182
test('miniapp restricted same-name customer explains who can help and cannot be duplicated',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry+'&miniappMatch&miniappRestricted');
  await page.getByRole('button',{name:/^小程序待办/}).click();
  await page.getByRole('button',{name:/云间服饰.*待核对客户/}).click();
  const dialog=page.getByRole('dialog',{name:'小程序选样单 111'});
  await expect(dialog.getByRole('note')).toContainText('请联系管理员或客户负责人处理');
  await expect(dialog.getByRole('radio',{name:'按提交资料新建客户'})).toHaveCount(0);
  await expect(dialog.getByRole('button',{name:'确认关联'})).toBeDisabled();
  const candidate=dialog.getByRole('radio',{name:/杭州云间服饰有限公司/});
  await candidate.check();
  await expect(dialog.getByRole('radio',{name:/周女士.*推荐关联/})).not.toBeChecked();
  await page.screenshot({path:`artifacts/miniapp-boundaries/customer-match-${width}.png`});
  await dialog.getByRole('searchbox').press('Escape');
  await expect(dialog).toHaveCount(0);
 }
});

// AC-182
test('miniapp todo waits for data and retries the failed page without replacing the current list',async({page})=>{
 await page.goto(entry+'&miniappMatch&miniappPaged');
 await page.getByRole('button',{name:/^小程序待办/}).click();
 await expect(page.getByRole('status')).toContainText('正在读取待办');
 await expect(page.getByText('暂无待办')).toHaveCount(0);
 const first=page.getByRole('button',{name:/云间服饰.*待核对客户/});
 await expect(first).toBeVisible();
 await page.getByRole('button',{name:'下一页'}).click();
 await expect(page.getByRole('button',{name:'重试读取'})).toBeVisible();
 await expect(first).toBeVisible();
 await page.getByRole('button',{name:'重试读取'}).click();
 await expect(page.getByRole('button',{name:/第二页待办/})).toBeVisible();
 await expect(first).toHaveCount(0);
});

test('miniapp customer review can create a customer from the submission after an empty search',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(entry+'&miniappMatch');await page.getByRole('button',{name:/^小程序待办/}).click();
 await page.getByRole('button',{name:/云间服饰.*待核对客户/}).click();
 const dialog=page.getByRole('dialog',{name:'小程序选样单 111'}),search=dialog.getByRole('searchbox',{name:'搜索客户'});
 await search.fill('没有这个客户');await search.press('Enter');
 await expect(dialog.getByRole('status')).toContainText('未找到匹配客户');
 await page.screenshot({path:'artifacts/miniapp-customer-review/empty-360.png'});
 await dialog.getByRole('button',{name:'新建客户并关联'}).click();
 await expect(dialog.getByRole('status')).toContainText('已关联至云间服饰');
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.miniappMatches)).toEqual([{revision:1}]);
});

test('miniapp customer review remembers the original exact company and only creates explicitly chosen contacts',async({page})=>{
 await page.goto(entry+'&miniappMatch&miniappExact');
 await page.getByRole('button',{name:/^小程序待办/}).click();
 await page.getByRole('button',{name:/云间服饰.*待核对客户/}).click();
 const dialog=page.getByRole('dialog',{name:'小程序选样单 111'});
 await expect(dialog.getByText('公司名一致')).toBeVisible();
 const search=dialog.getByRole('searchbox',{name:'搜索客户'});
 await search.fill('没有这个客户');await search.press('Enter');
 await expect(dialog.getByRole('status')).toContainText('未找到匹配客户');
 await expect(dialog.getByRole('button',{name:/新建客户/})).toHaveCount(0);
 await dialog.getByRole('button',{name:'按提交手机号查'}).click();
 await expect(dialog.getByRole('status')).toContainText('找到 1 家匹配客户');
 await dialog.getByRole('radio',{name:/杭州云间服饰有限公司/}).check();
 await dialog.getByRole('radio',{name:/新增联系人.*周女士.*13800138000/}).check();
 await dialog.getByRole('button',{name:'新增联系人并关联'}).click();
 await expect(dialog.getByRole('status')).toContainText('已关联至杭州云间服饰有限公司');
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.miniappMatches)).toEqual([{revision:1,customerId:'2'}]);
});

test('whole order row opens the correct details; counts are plain data and keyboard entry is retained',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry+'&batch');
  const row=page.getByRole('article').filter({has:page.getByRole('button',{name:'选样明细 林女士',exact:true})}),name=row.getByRole('button',{name:'选样明细 林女士',exact:true}),quantity=row.locator('.sample-directory-quantity');
  await expect(name).toHaveText('林女士');await expect(row.getByRole('button',{name:'明细',exact:true})).toHaveCount(0);
  await expect(quantity).toHaveText('6 款 / 1 张色卡');expect(await quantity.evaluate(el=>el.tagName)).toBe('SPAN');await expect(quantity).not.toHaveAttribute('title',/速览/);await expect(row.getByRole('button',{name:/速览/})).toHaveCount(0);
  await row.locator('time').click();await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();await expect(page.locator('.sample-review-detail-head')).toContainText('林女士');await expect(page.locator('[data-selection-item]')).toHaveCount(6);
  await page.getByRole('button',{name:'返回列表',exact:true}).click();await expect(name).toBeFocused();
  await quantity.click();await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();await page.getByRole('button',{name:'返回列表',exact:true}).click();
  await name.focus();await page.keyboard.press('Space');await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();await page.getByRole('button',{name:'返回列表',exact:true}).click();
  await row.click({position:{x:1,y:1}});await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();await page.getByRole('button',{name:'返回列表',exact:true}).click();
  await page.getByRole('button',{name:'批量选择',exact:true}).click();
  const choice=row.getByRole('checkbox');await choice.check();await expect(choice).toBeChecked();await expect(page.getByRole('region',{name:'客户选样明细'})).toHaveCount(0);
  await page.getByRole('button',{name:'退出批量',exact:true}).click();
  const deletion=row.getByRole('button',{name:'删除选样单 林女士'});await deletion.click();const confirm=page.getByRole('alertdialog',{name:'删除选样单？'});await expect(confirm).toBeVisible();await expect(page.getByRole('region',{name:'客户选样明细'})).toHaveCount(0);await confirm.getByRole('button',{name:'取消',exact:true}).click();await expect(deletion).toBeFocused();
 }
});
test('completed selection shows a transient toast outside the list',async({page})=>{
 await page.goto(entry);
 await page.getByRole('button',{name:'新建选样单',exact:true}).click();
 await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
 await addFirstSwatch(page);
 await page.getByRole('button',{name:'完成选样'}).click();
 const list=page.getByRole('region',{name:'客户选样',exact:true});
 const notice=page.getByRole('region',{name:'操作提示'}).getByText('已保存',{exact:true});
 await expect(list.getByRole('article')).toHaveCount(2);
 await expect(notice).toBeVisible();
 await expect(list.getByText('已保存',{exact:true})).toHaveCount(0);
 await page.screenshot({path:'artifacts/sample-directory/saved-toast.png'});
 await expect(notice).toHaveCount(0,{timeout:5200});
});

test('one row action opens delete confirmation and cancel or failure preserves the order',async({page})=>{
 await page.goto(entry);
 const row=page.getByRole('article').first();
 const deletion=row.getByRole('button',{name:'删除选样单 林女士'});
 const download=row.getByRole('button',{name:'导出 Excel 林女士'});
 const dialog=page.getByRole('alertdialog',{name:'删除选样单？'});
 const writes=()=>page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length);
 await download.hover();
 await expect(download).not.toHaveAttribute('title',/.+/);await expect(row.getByRole('tooltip',{name:'导出 Excel'})).toBeVisible();
 await deletion.click();
 await expect(dialog).toContainText('林女士 · 2026-10-25');
 await expect(dialog.getByRole('button',{name:'确认删除'})).toHaveCSS('background-color','rgb(179, 57, 36)');await expect(dialog.getByRole('button',{name:'取消',exact:true})).toHaveCSS('border-color',await themeColor(page,'border'));
 await page.keyboard.press('Escape');
 await expect(deletion).toBeFocused();
 await expect(row).toBeVisible();
 expect(await writes()).toBe(0);
 await deletion.click();
 await dialog.getByRole('button',{name:'取消',exact:true}).click();
 await expect(deletion).toBeFocused();
 expect(await writes()).toBe(0);
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});
 await deletion.click();
 await dialog.getByRole('button',{name:'确认删除'}).click();
 await expect(page.getByRole('alert')).toContainText('删除未确认');
 await expect(row).toBeVisible();
 await deletion.click();
 await dialog.getByRole('button',{name:'确认删除'}).click();
 await expect(row).toHaveCount(0);
 await expect(page.getByText('暂无选样单，点击新建开始选样')).toBeVisible();
});

test('miniapp todo entry remains visible when capability is disabled or fails and retries in place',async({page})=>{
 await page.goto(entry);
 const tab=page.getByRole('button',{name:/^小程序待办/});
 await expect(tab).toBeVisible();
 await tab.click();
 await expect(page.getByText('当前环境未启用小程序待办')).toBeVisible();
 await page.goto(entry+'&miniappMatch&miniappCapabilityRetry');
 await tab.click();
 await expect(page.getByText('小程序待办暂不可用')).toBeVisible();
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failMiniappCapability=false;});
 await page.getByRole('button',{name:'重试',exact:true}).click();
 await expect(tab).toHaveAttribute('aria-pressed','true');
 await expect(tab).toBeFocused();
 await expect(page.getByRole('button',{name:/核对客户/})).toBeVisible();
});

test('long customer and contact names remain readable with separate touch targets and read-only details',async({page})=>{
 for(const width of [360,1440]){
  await page.setViewportSize({width,height:800});await page.goto(entry);
  await page.evaluate(()=>{const group=(window as any).scanSelectionFixture.groups[0];group.session.customerReference='超长客户名称用于确认手机单行完整名称可访问';});
  await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('超长');
  const row=page.getByRole('article').first(),name=row.getByRole('button',{name:/^选样明细 超长/});await expect(name).toBeVisible();await expect(name).toHaveAttribute('title','超长客户名称用于确认手机单行完整名称可访问');
  const boxes=await Promise.all([name,row.locator('time'),row.getByText('6 款 / 1 张色卡'),row.getByRole('button',{name:/^导出 Excel/}),row.getByRole('button',{name:/^删除选样单/})].map(el=>el.boundingBox()));
  for(const box of boxes){expect(box).not.toBeNull();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(width);}
  const rowTarget=width===360?44:36;
  expect(boxes[0]!.height).toBeGreaterThanOrEqual(rowTarget);expect(boxes[0]!.width).toBeGreaterThanOrEqual(44);expect(boxes[0]!.x+boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x);
  expect(boxes[4]!.width).toBeGreaterThanOrEqual(rowTarget);expect(boxes[4]!.height).toBeGreaterThanOrEqual(rowTarget);
  expect((await row.boundingBox())!.height).toBeLessThanOrEqual(88);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:'artifacts/sample-directory/name-entry-'+width+'.png',fullPage:true});
  const deletion=row.getByRole('button',{name:/^删除选样单/});await deletion.click();await expect(page.getByRole('alertdialog')).toBeVisible();await page.screenshot({path:'artifacts/sample-directory/delete-confirm-'+width+'.png',fullPage:true});await page.keyboard.press('Escape');
  await page.evaluate(()=>{(window as any).scanSelectionFixture.groups[0].session.canManage=false;});await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('超长客户');await expect(deletion).toHaveCount(0);await name.click();await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();await page.screenshot({path:'artifacts/sample-directory/name-details-'+width+'.png',fullPage:true});
 }
});
test.beforeEach(async({page})=>{page.on('pageerror',e=>{throw e;});});
test('compact directory keeps customer contacts and the search visible without a manual refresh',async({page})=>{
 await page.setViewportSize({width:360,height:800});await page.goto(entry);
 await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toBeVisible();
 await expect(page.getByRole('searchbox',{name:'搜索选样单客户'})).toBeVisible();
 await expect(page.getByRole('button',{name:'刷新列表',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'列表更多操作',exact:true})).toHaveCount(0);
 const first=page.getByRole('article').first();await expect(first).toContainText('林女士');await expect(first).toContainText('6 款');await expect(first).toContainText('1 张色卡');expect((await first.boundingBox())!.y).toBeLessThan(300);expect((await first.boundingBox())!.height).toBeLessThanOrEqual(88);
 const input=page.getByRole('searchbox',{name:'搜索选样单客户'});await input.fill('无此客户');await expect(page.getByText('没有匹配的选样单')).toBeVisible();await input.fill('林女士');await expect(first).toContainText('林女士');await page.keyboard.press('Escape');await expect(input).toBeFocused();await expect(input).toHaveValue('');

 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
test('customer selection actions share the document-list button hierarchy at desktop and phone widths',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  const minHeight=width===360?44:40;
  const primary=page.getByRole('button',{name:'新建选样单',exact:true}),multi=page.getByRole('button',{name:'批量选择',exact:true}),search=page.getByRole('searchbox',{name:'搜索选样单客户'});
  await expect(primary).toHaveAttribute('data-variant','primary');await expect(multi).toHaveAttribute('data-variant','secondary');await expect(search).toBeVisible();
  await expect(primary).toHaveCSS('background-color',await themeColor(page,'primary'));await expect(multi).toHaveCSS('border-color',await themeColor(page,'border'));await expect(multi).toHaveCSS('color',await themeColor(page,'ink'));
  const row=page.getByRole('article').first(),rowExport=row.getByRole('button',{name:/^导出 Excel/}),deletion=row.getByRole('button',{name:/^删除选样单/});
  await expect(rowExport).toHaveAttribute('data-variant','quiet');await expect(deletion).toHaveClass(/fu-icon/);await expect(deletion).toHaveAttribute('data-variant','quiet');
  for(const target of [primary,multi,search.locator('..'),rowExport,deletion]){const box=await target.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(minHeight);}
  await multi.click();await expect(multi).toHaveCount(0);
  await expect(page.getByRole('group',{name:'批量操作'})).toBeVisible();
  await expect(page.getByRole('button',{name:'退出批量',exact:true})).toBeFocused();
  await search.focus();await expect(search).toBeFocused();
  await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
  const panel=page.getByRole('region',{name:'客户选样明细'});
  const manual=panel.getByRole('button',{name:'看图选样',exact:true});
  await expect(manual).toHaveCSS('font-size','14px');await expect(manual).toHaveCSS('background-color',await themeColor(page,'primary'));
  const views=panel.getByRole('group',{name:'选样明细视图'});const grid=views.getByRole('button',{name:'平铺',exact:true}),list=views.getByRole('button',{name:'列表',exact:true});
  await expect(grid).toHaveCSS('font-size','14px');await expect(grid).toHaveCSS('font-weight','600');await expect(grid).toHaveCSS('background-color',await themeColor(page,'selected'));await expect(grid).toHaveCSS('color',await themeColor(page,'primary'));await expect(grid).toHaveCSS('border-radius','6px');await expect(list).toHaveCSS('font-weight','400');await expect(views).toHaveCSS('background-color',await themeColor(page,'linen'));await expect(views).toHaveCSS('padding','4px');
  if(width===1440){expect((await grid.boundingBox())!.height).toBeCloseTo(33.6875,0);expect((await grid.boundingBox())!.width).toBeCloseTo(64,0);}
  await list.click();await expect(list).toHaveAttribute('aria-pressed','true');await expect(list).toHaveCSS('background-color',await themeColor(page,'selected'));await grid.click();await expect(grid).toHaveAttribute('aria-pressed','true');await expect(grid).toHaveCSS('background-color',await themeColor(page,'selected'));
  const sort=panel.getByRole('combobox',{name:'平铺排序'});await expect(sort).toHaveCSS('font-size','14px');await expect(sort).toHaveCSS('border-color',await themeColor(page,'border'));await sort.selectOption('fabric');await sort.selectOption('pattern');
  const exportButton=panel.getByRole('button',{name:'导出 Excel'});await expect(exportButton).toHaveCSS('font-size','14px');await expect(exportButton).toHaveCSS('border-color',await themeColor(page,'border'));await expect(exportButton).toHaveCSS('background-color',await themeColor(page,'bg'));if(width===1440){expect((await sort.boundingBox())!.height).toBe(40);expect((await exportButton.boundingBox())!.height).toBe(40);}
  await expect(panel.getByRole('button',{name:'扫码选样'})).toHaveCount(0);
  await page.screenshot({path:'artifacts/sample-directory/button-hierarchy-details-'+width+'.png',fullPage:true});
  await manual.click();
  const dialog=page.getByRole('dialog',{name:'看图选样'}),add=dialog.getByRole('button',{name:'加入选样',exact:true});
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await expect(add).toHaveCSS('background-color',await themeColor(page,'primary'));await expect(add).toHaveCSS('font-size','14px');
  await page.screenshot({path:'artifacts/sample-directory/button-hierarchy-manual-'+width+'.png',fullPage:true});
  await page.keyboard.press('Escape');await expect(manual).toBeFocused();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
});
test('new selection uses approved CustomerPicker dialog and confirms draft without a write',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto(entry);
 const start=page.getByRole('button',{name:'新建选样单',exact:true});await start.click();
 const dialog=page.getByRole('dialog',{name:'选择客户',exact:true});await expect(dialog).toBeVisible();
 const confirm=dialog.getByRole('button',{name:'确认选择',exact:true});await expect(confirm).toBeDisabled();
 const search=dialog.getByRole('searchbox',{name:'搜索选样客户'});await expect(search).toHaveAttribute('placeholder','客户名称、联系人或城市');
 const customer=dialog.getByRole('button',{name:/林女士.*选择/});await customer.click();
 await expect(customer).toHaveAttribute('aria-pressed','true');await expect(customer).toHaveCSS('background-color',await themeColor(page,'selected'));await expect(customer).toHaveCSS('color',await themeColor(page,'primary'));await expect(customer.locator('svg')).toHaveCount(1);
 expect((await dialog.boundingBox())!.width).toBeCloseTo(520,0);expect((await customer.boundingBox())!.height).toBeCloseTo(48,0);
 await expect(confirm).toBeEnabled();await expect(page.getByRole('region',{name:'选样工作台'})).toHaveCount(0);
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes)).toEqual([]);
 await page.screenshot({path:'artifacts/sample-directory/customer-picker-1440.png'});
 await dialog.getByRole('button',{name:'取消',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(start).toBeFocused();
 await start.click();await dialog.getByRole('button',{name:/林女士.*选择/}).click();await confirm.click();await expect(page.getByRole('region',{name:'选样工作台'})).toBeVisible();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes)).toEqual([]);
});
test('new selection combines customer lookup and name-only creation; repeat customer creates a separate dated order',async({page})=>{
 await page.goto(entry);await page.getByRole('button',{name:'新建选样单',exact:true}).click();
 await expect(page.getByRole('button',{name:'已有客户',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'快速建档',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();await addFirstSwatch(page);await page.getByRole('button',{name:'完成选样'}).click();
 const orders=page.getByRole('article');await expect(orders).toHaveCount(2);await expect(orders.nth(0)).toContainText('林女士');await expect(orders.nth(1)).toContainText('林女士');
 await expect(orders.nth(0).locator('time')).toHaveText('2026-10-26');await expect(orders.nth(1).locator('time')).toHaveText('2026-10-25');
 await page.getByRole('button',{name:'新建选样单',exact:true}).click();const input=page.getByRole('searchbox',{name:'搜索选样客户'});await input.fill('新客户');await page.getByRole('button',{name:'新建客户“新客户”并选样'}).click();await expect(page.getByRole('heading',{name:'新客户',exact:true})).toBeVisible();
});
test('cancel and Escape keep customer creation unwritten and restore new button focus',async({page})=>{
 await page.goto(entry);const start=page.getByRole('button',{name:'新建选样单',exact:true});await start.click();await page.getByRole('searchbox',{name:'搜索选样客户'}).fill('不创建的客户');await page.keyboard.press('Escape');await expect(start).toBeFocused();expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(0);
});
test('export downloads one real ten-column selection workbook from the current order; failure stays retryable',async({page})=>{
 await page.goto('/tools/ui-preview/entries/ui-ux-scan-selection.html');await page.getByRole('button',{name:/林女士.*选择/}).click();await expect(page.getByRole('checkbox')).toHaveCount(6);await page.getByRole('checkbox',{name:'配色 G0886-2',exact:true}).click();await page.getByRole('button',{name:'完成选样'}).click();
 const order=page.getByRole('article').first();const downloaded=page.waitForEvent('download');await order.getByRole('button',{name:/^导出 Excel 林女士$/}).click();const download=await downloaded;const exportToast=page.getByRole('region',{name:'操作提示'}).getByRole('status').filter({hasText:'Excel 已导出'});await expect(exportToast).toBeVisible();await expect(page.getByRole('region',{name:'客户选样'}).getByText('Excel 已导出',{exact:true})).toHaveCount(0);await expect(exportToast).toHaveCount(0,{timeout:5200});expect(download.suggestedFilename()).toMatch(/林女士_20261026_色卡\.xlsx$/);const path=await download.path();const wb=new ExcelJS.Workbook();await wb.xlsx.load(await fs.readFile(path!));expect(wb.worksheets[0].getRow(1).values).toEqual([undefined,'色卡编号','品名','成分','克重','门幅','二维码','选样单号','客户','联系人','选样日期']);expect(wb.worksheets[0].rowCount).toBe(2);expect(wb.worksheets[0].getCell('A2').text).toBe('G0886-F018');
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failExport=true;});await order.getByRole('button',{name:/^导出 Excel 林女士$/}).click();await expect(page.getByRole('alert')).toContainText('导出失败');await expect(order.getByRole('button',{name:/^导出 Excel 林女士$/})).toBeEnabled();
});
test('desktop and narrow directory/customer picker have compact readable layouts',async({page})=>{
 for(const width of [360,1440]){await page.setViewportSize({width,height:800});await page.goto(entry);await expect(page.getByRole('article')).toHaveCount(1);await expect(page.getByRole('button',{name:'新建选样单',exact:true})).toBeEnabled();await page.screenshot({path:'artifacts/sample-directory/directory-'+width+'.png',fullPage:true});
 await page.getByRole('button',{name:'新建选样单',exact:true}).click();await expect(page.getByRole('button',{name:/林女士.*选择/})).toBeVisible();await page.screenshot({path:'artifacts/sample-directory/customer-'+width+'.png',fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
});

test('whitespace edits preserve an existing customer choice instead of offering only a new duplicate',async({page})=>{
 await page.goto(entry);await page.getByRole('button',{name:'新建选样单',exact:true}).click();const input=page.getByRole('searchbox',{name:'搜索选样客户'});await input.fill('林女士');await expect(page.getByRole('button',{name:/林女士.*选择/})).toBeVisible();await input.fill('林女士 ');await expect(page.getByRole('button',{name:/林女士.*选择/})).toBeVisible();
});
// AC-104
test('exact customer reuses the profile and can add a contact without discarding a failed draft',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:800});await page.goto(entry);
  await page.getByRole('button',{name:'新建选样单',exact:true}).click();
  await page.getByRole('searchbox',{name:'搜索选样客户'}).fill('林女士');
  const existing=page.getByRole('button',{name:/林女士.*选择/});
  await expect(existing).toBeVisible();
  await expect(page.getByRole('button',{name:/新建客户/})).toHaveCount(0);
  await existing.click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
  const add=page.getByRole('button',{name:'新增联系人',exact:true});
  await expect(page.getByRole('button',{name:'林女士',exact:true})).toBeFocused();
  await add.click();
  const name=page.getByRole('textbox',{name:'姓名',exact:true});
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(0);
  await add.click();await name.fill('周女士');
  await page.getByText('专用地址（选填）',{exact:true}).click();
  await page.getByRole('textbox',{name:'专用地址',exact:true}).fill('浙江省杭州市专用地址');
  await page.screenshot({path:'artifacts/customer-contact-reuse/selection-'+width+'.png'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});
  await page.getByRole('button',{name:'保存并选样',exact:true}).click();
  await expect(page.getByRole('heading',{name:'林女士',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'看图选样',exact:true}).click();
  const gallery=page.getByRole('dialog',{name:'看图选样'}),swatch=gallery.getByRole('checkbox',{name:'配色 G0886-1-F018',exact:true});
  await swatch.check();await gallery.getByRole('button',{name:'加入选样'}).click();
  await expect(gallery.getByRole('alert')).toContainText('重试');await expect(swatch).toBeChecked();
  await gallery.getByRole('button',{name:'加入选样'}).click();await expect(gallery).toHaveCount(0);
  await page.getByRole('button',{name:'完成选样',exact:true}).click();
  await expect(page.getByRole('button',{name:'选样明细 林女士 周女士',exact:true})).toBeVisible();
 }
});
test('legacy pending creation keeps the application leave guard until the request resolves',async({page})=>{
 await page.goto(entry+'&legacy');await page.getByRole('button',{name:'新建选样单',exact:true}).click();await page.getByRole('textbox',{name:'客户名称',exact:true}).fill('旧模式客户');await page.evaluate(()=>{(window as any).scanSelectionFixture.state.deferLegacy=true;});await page.getByRole('button',{name:'新建选样',exact:true}).click();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.leaveGuard?.()??true)).toBe(false);
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.legacyRelease?.();});await expect(page.getByRole('button',{name:'看图选样'})).toBeEnabled();
});

test('export permission loss clears the private directory without downloading a file',async({page})=>{
 await page.goto(entry);await expect(page.getByRole('article')).toHaveCount(1);await page.evaluate(()=>{const s=(window as any).scanSelectionFixture.state;s.deny=true;s.denyStatus=404;});await page.getByRole('button',{name:/^导出 Excel 林女士$/}).click();await expect(page.getByRole('alert')).toContainText('访问权限已失效');await expect(page.getByRole('article')).toHaveCount(0);await expect(page.getByText('林女士',{exact:true})).toHaveCount(0);
});
test('customer lookup errors cannot turn into name-only creation and can be retried',async({page})=>{
 await page.goto(entry);await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failCustomerSearch=true;});await page.getByRole('button',{name:'新建选样单',exact:true}).click();await page.getByRole('searchbox',{name:'搜索选样客户'}).fill('新客户');await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByRole('button',{name:'新建客户“新客户”并选样'})).toHaveCount(0);await page.getByRole('button',{name:'重试',exact:true}).click();await expect(page.getByRole('button',{name:'新建客户“新客户”并选样'})).toBeVisible();
});

test('details export the whole current order using the same ten-column selection workbook at desktop and phone sizes',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  await page.evaluate(()=>{const f=(window as any).scanSelectionFixture;f.state.known.add('13');f.state.selected.add('200');});
  await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();const panel=page.getByRole('region',{name:'客户选样明细'});
  await expect(panel.getByText('G0886-1-F018',{exact:true})).toBeVisible();await expect(panel.getByText('G0886-1-F018',{exact:true})).toHaveAttribute('title','G0886-1-F018');
  await panel.locator('[data-selection-item]').first().check();const exported=page.waitForEvent('download');await panel.getByRole('button',{name:'导出 Excel',exact:true}).click();const download=await exported;const exportToast=page.getByRole('region',{name:'操作提示'}).getByRole('status').filter({hasText:'Excel 已导出'});await expect(exportToast).toBeVisible();await expect(panel.getByText('Excel 已导出',{exact:true})).toHaveCount(0);if(width===1440)await expect(exportToast).toHaveCount(0,{timeout:5200});expect(download.suggestedFilename()).toBe('林女士_20261025_色卡.xlsx');
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await fs.readFile((await download.path())!));const sheet=workbook.worksheets[0];expect(sheet.getRow(1).values).toEqual([undefined,'色卡编号','品名','成分','克重','门幅','二维码','选样单号','客户','联系人','选样日期']);expect(sheet.rowCount).toBe(3);expect([sheet.getCell('A2').text,sheet.getCell('A3').text]).toEqual(['G0886-F018','G0626-F018']);
  await expect(panel.locator('[data-selection-item]').first()).toBeChecked();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:'artifacts/selection-details/details-'+width+'.png',fullPage:true});
 }
});
test('details export failures retain choices and retry; permission loss clears the private details',async({page})=>{
 await page.goto(entry);await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();const panel=page.getByRole('region',{name:'客户选样明细'}),button=panel.getByRole('button',{name:'导出 Excel',exact:true});await panel.locator('[data-selection-item]').first().check();
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failExport=true;});await button.click();await expect(panel.getByRole('alert')).toContainText('导出失败');await expect(button).toBeEnabled();await expect(panel.locator('[data-selection-item]').first()).toBeChecked();const next=page.waitForEvent('download');await button.click();await next;
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.deny=true;});await button.click();await expect(page.getByRole('alert')).toContainText('访问权限已失效');await expect(page.locator('[data-selection-item]')).toHaveCount(0);await expect(page.getByRole('heading',{name:'林女士 · 选样明细',exact:true})).toHaveCount(0);
});
test('read-only details keep Excel export available and empty details disable it',async({page})=>{
 await page.goto(entry);await page.evaluate(()=>{(window as any).scanSelectionFixture.groups[0].session.canManage=false;});await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('林');await expect(page.getByRole('button',{name:'删除选样单 林女士'})).toHaveCount(0);await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();let panel=page.getByRole('region',{name:'客户选样明细'});await expect(panel.getByRole('button',{name:'导出 Excel',exact:true})).toBeEnabled();await expect(panel.locator('[data-selection-item]')).toHaveCount(0);
 await page.goto(entry);await page.evaluate(()=>{(window as any).scanSelectionFixture.state.selected.clear();});await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();panel=page.getByRole('region',{name:'客户选样明细'});await expect(panel.getByRole('button',{name:'导出 Excel',exact:true})).toBeDisabled();
});

test('removal applies immediately and Undo restores both removed items at both widths',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
  const panel=page.getByRole('region',{name:'客户选样明细'});
  const items=panel.locator('[data-selection-item]');
  await expect(items).toHaveCount(6);
  const images=panel.locator('.sample-review-detail-grid img');
  await images.nth(0).click();
  await images.nth(1).click();
  await expect(items).toHaveCount(6);
  await panel.getByRole('button',{name:'移除（2）'}).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(items).toHaveCount(4);
  await expect(panel.locator('.sample-review-detail-grid li')).toHaveCount(4);
  const toast=page.getByRole('region',{name:'操作提示'});
  await expect(toast).toContainText('已移除 2 款配色');
  await page.screenshot({path:'artifacts/selection-details/remove-toast-'+width+'.png'});
  await toast.getByRole('button',{name:'撤销',exact:true}).click();
  await expect(panel.locator('.sample-review-detail-grid li')).toHaveCount(6);
 }
});

test('historical customer selections can be deleted while details stay read-only, with cancel and retry at both widths',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:900});await page.goto(entry);
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.evaluate(()=>{const s=(window as any).scanSelectionFixture.groups[0].session;s.canManage=false;s.canDelete=true;s.customerReference='历史选样';});
  await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('历史');await expect(page.getByRole('button',{name:'选样明细 历史选样',exact:true})).toBeVisible();
  const deletion=page.getByRole('button',{name:'删除选样单 历史选样',exact:true});await expect(deletion).toBeVisible();
  await page.getByRole('button',{name:'选样明细 历史选样',exact:true}).click();const panel=page.getByRole('region',{name:'客户选样明细'});
  await expect(panel.locator('[data-selection-item]')).toHaveCount(0);await expect(panel.getByRole('button',{name:'看图选样',exact:true})).toHaveCount(0);
  await page.screenshot({path:'artifacts/historical-selection-delete/readonly-'+width+'.png'});
  await page.getByRole('button',{name:'返回列表',exact:true}).click();await expect(deletion).toBeVisible();
  const writes=()=>page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length);
  await deletion.click();const dialog=page.getByRole('alertdialog',{name:'删除选样单？'});await expect(dialog).toBeVisible();
  await page.screenshot({path:'artifacts/historical-selection-delete/confirm-'+width+'.png'});await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(deletion).toBeFocused();expect(await writes()).toBe(0);
  await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});
  await deletion.click();await page.getByRole('button',{name:'确认删除',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('删除未确认');await expect(page.getByRole('article')).toHaveCount(1);
  await deletion.click();await page.getByRole('button',{name:'确认删除',exact:true}).click();
  await expect(page.getByRole('article')).toHaveCount(0);expect(await writes()).toBe(2);await page.screenshot({path:'artifacts/historical-selection-delete/deleted-'+width+'.png'});
 }
});


test('explicit deletion denial hides the row action even when selection editing is allowed',async({page})=>{
 await page.goto(entry);await expect(page.getByRole('article')).toHaveCount(1);
 await page.evaluate(()=>{const s=(window as any).scanSelectionFixture.groups[0].session;s.canManage=true;s.canDelete=false;s.customerReference='删除权限独立';});
 await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('删除权限');
 await expect(page.getByRole('button',{name:'选样明细 删除权限独立',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'删除选样单 删除权限独立'})).toHaveCount(0);
});


test('directory shows the assigned contact separately and handles missing and long contact names at both widths',async({page})=>{
 for(const width of [360,1440]){
  await page.setViewportSize({width,height:800});await page.goto(entry);
  const contact='长联系人姓名用于验证完整信息可见且不撑宽列表';
  const customerName=await page.evaluate(value=>{const session=(window as any).scanSelectionFixture.groups[0].session;session.contactName=value;return session.customerReference as string;},contact);
  const input=page.getByRole('searchbox',{name:'搜索选样单客户'});await input.fill(customerName.slice(0,1));
  const row=page.getByRole('article').first(),contacts=row.locator('[data-session-contacts]'),name=row.getByRole('button',{name:'选样明细 '+customerName+' '+contact,exact:true});
  await expect(contacts).toHaveText(contact);await expect(contacts).toHaveAttribute('title',contact);
  await contacts.click();await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();
  await page.getByRole('button',{name:'返回列表',exact:true}).click();await expect(row).toBeVisible();
  const rowTarget=width===360?44:36;
  const nameBox=await name.boundingBox();expect(nameBox!.height).toBeGreaterThanOrEqual(rowTarget);expect(nameBox!.width).toBeGreaterThanOrEqual(44);
  for(const target of [row.getByRole('button',{name:/^导出 Excel/}),row.getByRole('button',{name:/^删除选样单/})]){const box=await target.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(rowTarget);expect(box!.x+box!.width).toBeLessThanOrEqual(width);}
  await expect(row.locator('time')).toHaveText('2026-10-25');await expect(row).toContainText('6 款 / 1 张色卡');expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({path:'artifacts/sample-directory/contacts-'+width+'.png',fullPage:true});
  await page.evaluate(()=>{delete (window as any).scanSelectionFixture.groups[0].session.contactName;});await input.fill(customerName.slice(0,2));await expect(contacts).toHaveText('未指定');
  await page.evaluate(()=>{(window as any).scanSelectionFixture.groups[0].session.contactName=null;});await input.fill(customerName);await expect(contacts).toHaveText('未指定');
 }
});

test('ordinary orders and saved edits keep one contact per company selection',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:800});await page.goto(entry+'&multiContacts');
  const old=page.getByRole('button',{name:'选样明细 云间服饰',exact:true});
  await old.click();
  const edit=page.getByRole('button',{name:'编辑联系人',exact:true});await edit.click();
  const dialog=page.getByRole('dialog',{name:'编辑本单联系人'}),contact=dialog.getByRole('combobox',{name:'本单联系人'});
  await expect(contact).toHaveValue('current');await contact.selectOption({label:'王先生'});
  await page.screenshot({path:'artifacts/sample-directory/contact-edit-'+width+'.png'});
  await page.keyboard.press('Escape');await expect(edit).toBeFocused();
  await expect(page.getByText('联系人 未指定')).toBeVisible();
  await edit.click();await contact.selectOption({label:'王先生'});await dialog.getByRole('button',{name:'保存',exact:true}).click();
  await expect(page.getByText('联系人 王先生')).toBeVisible();
  await expect(page.getByRole('checkbox',{name:'勾选配色 G0886-1，色卡 G0886-F018'})).toBeVisible();
  await page.getByRole('button',{name:'返回列表',exact:true}).click();
  await page.getByRole('button',{name:'新建选样单',exact:true}).click();
  await page.getByRole('button',{name:/云间服饰.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
  await expect(page.getByRole('heading',{name:'选择联系人'})).toBeVisible();
  await page.screenshot({path:'artifacts/sample-directory/contact-choice-'+width+'.png'});
  await page.getByRole('button',{name:'陈女士',exact:true}).click();
  await expect(page.getByRole('heading',{name:'云间服饰',exact:true})).toBeVisible();
  await addFirstSwatch(page);
  await page.getByRole('button',{name:'完成选样',exact:true}).click();
  await expect(page.getByRole('button',{name:'选样明细 云间服饰 陈女士',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'选样明细 云间服饰 王先生',exact:true})).toBeVisible();

  await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('王先生');
  await expect(page.getByRole('button',{name:'选样明细 云间服饰 陈女士',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'选样明细 云间服饰 王先生',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
});

test('batch mode preserves checked orders through failure and review, then downloads once',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:800});await page.goto(entry+'&batch&reviewIssues');
  const multi=page.getByRole('button',{name:'批量选择',exact:true});await multi.click();
  const submit=page.getByRole('button',{name:'批量导出 Excel',exact:true});
  await expect(submit).toBeDisabled();
  await page.getByRole('checkbox',{name:'勾选选样单 林女士 #11'}).check();
  await page.getByRole('checkbox',{name:'勾选选样单 王女士 #12'}).check();

  await page.getByRole('searchbox',{name:'搜索选样单客户'}).fill('林女士');
  await expect(page.getByRole('checkbox',{name:'勾选选样单 王女士 #12'})).toHaveCount(0);
  await expect(page.getByText('已选 2 单')).toBeVisible();
  await page.screenshot({path:'artifacts/sample-directory/batch-export-'+width+'.png'});
  await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failNext=true;});
  await submit.click();await expect(page.getByRole('alert')).toContainText('已保留勾选');
  await expect(page.getByRole('checkbox',{name:'勾选选样单 林女士 #11'})).toBeChecked();
  await submit.click();await expect(page.getByRole('alert')).toContainText('林女士 · #11 的色卡需核对');
  const reviewButton=page.getByRole('button',{name:'核对色卡',exact:true});
  const dialog=page.getByRole('dialog',{name:'核对导出色卡'});
  await reviewButton.click();await expect(dialog).toBeVisible();
  await page.screenshot({path:'artifacts/sample-directory/batch-review-'+width+'.png'});
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(reviewButton).toBeFocused();
  await reviewButton.click();await dialog.getByRole('checkbox',{name:'全选可更新条目'}).check();
  await dialog.getByRole('button',{name:'确认更新所选'}).click();
  await dialog.getByRole('button',{name:'完成核对'}).click();await expect(dialog).toHaveCount(0);
  await expect(page.getByText('已选 2 单')).toBeVisible();
  const downloadPromise=page.waitForEvent('download');await submit.click();const download=await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^客户选样汇总_.*\.xlsx$/);
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.batchRequests)).toEqual([['11','12'],['11','12']]);
  const notice=page.getByRole('region',{name:'操作提示'}).getByRole('status').filter({hasText:'已导出 2 张选样单'});
  await expect(notice).toBeVisible();
  await page.screenshot({path:'artifacts/sample-directory/batch-notice-'+width+'.png'});
  await expect(notice).toHaveCount(0,{timeout:5200});
  await expect(page.getByText('已选 2 单')).toBeVisible();
  await page.getByRole('button',{name:'退出批量'}).click();await expect(multi).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
});

async function addFirstSwatch(page:Page){
 await page.getByRole('button',{name:'看图选样',exact:true}).click();
 const gallery=page.getByRole('dialog',{name:'看图选样'});
 await gallery.getByRole('checkbox',{name:'配色 G0886-1-F018',exact:true}).check();
 await gallery.getByRole('button',{name:'加入选样'}).click();
 await expect(gallery).toHaveCount(0);
}

for(const width of [1440,360]){
 test('选样单上下分页同步、直接跳转、搜索回首页 '+width,async({page})=>{
  await page.setViewportSize({width,height:800});await page.goto(entry+'&paged');
  const top=page.getByRole('navigation',{name:'选样单分页顶部',exact:true}),bottom=page.getByRole('navigation',{name:'选样单分页底部',exact:true});
  await expect(top).toBeVisible();await expect(bottom).toBeVisible();await expect(top.getByText('第 1 / 2 页')).toBeVisible();await expect(bottom.getByText('第 1 / 2 页')).toBeVisible();
  await top.getByRole('textbox',{name:'目标页码'}).fill('3');await top.getByRole('button',{name:'跳转',exact:true}).click();await expect(top.getByRole('alert')).toContainText('1–2');
  await top.getByRole('textbox',{name:'目标页码'}).fill('2');await top.getByRole('button',{name:'跳转',exact:true}).click();
  await expect(top.getByText('第 2 / 2 页')).toBeVisible();await expect(bottom.getByText('第 2 / 2 页')).toBeVisible();await expect(page.locator('[data-sample-session-row]')).toHaveCount(3);
  await bottom.getByRole('textbox',{name:'目标页码'}).fill('1');await bottom.getByRole('textbox',{name:'目标页码'}).press('Enter');await expect(top.getByText('第 1 / 2 页')).toBeVisible();await expect(bottom.getByText('第 1 / 2 页')).toBeVisible();await expect(page.locator('[data-sample-session-row]')).toHaveCount(20);
  await bottom.getByRole('button',{name:'下一页'}).click();await expect(top.getByText('第 2 / 2 页')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.getByRole('searchbox',{name:'搜索选样单客户、联系人或单号'}).fill('#11');await expect(page.locator('[data-sample-session-row]')).toHaveCount(1);await expect(top).toHaveCount(0);await expect(bottom).toHaveCount(0);
 });
}

test('clicking different order rows loads only the intended details and retains order identity',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto(entry+'&batch');
 const first=page.getByRole('article').filter({has:page.getByRole('button',{name:'选样明细 林女士',exact:true})}),second=page.getByRole('article').filter({has:page.getByRole('button',{name:'选样明细 王女士',exact:true})});
 await first.locator('.sample-directory-number').click();await expect(page.locator('.sample-review-detail-head')).toContainText('#11');await expect(page.locator('.sample-review-detail-grid')).toContainText('G0886-1-F018');
 await page.getByRole('button',{name:'返回列表',exact:true}).click();await second.locator('.sample-directory-contact').click();await expect(page.locator('.sample-review-detail-head')).toContainText('#12');await expect(page.locator('.sample-review-detail-grid')).toContainText('G0626-1-F018');await expect(page.locator('.sample-review-detail-grid')).not.toContainText('G0886-1-F018');
});
