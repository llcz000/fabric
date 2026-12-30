// AC-164, AC-176
import {test,expect,type Page} from '@playwright/test';

test.use({hasTouch:true,isMobile:true,viewport:{width:360,height:780}});
const entry='/tools/ui-preview/entries/ui-ux-scan-selection.html?directory&batch&miniappMatch';
const btn=(p:Page,name:string|RegExp)=>p.getByRole('button',{name,exact:typeof name==='string'});
const shot=async(p:Page,id:string)=>{
 await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await p.screenshot({path:'artifacts/sampling-mobile/verified-'+id+'.png'});
};
test('phone directory opens the full review, batch, delete and pending dialogs',async({page})=>{
 await page.goto('/tools/ui-preview/entries/sampling-phone.html');
 const app=page.frameLocator('iframe');
 await expect(app.getByRole('button',{name:'新建选样单'})).toBeVisible();
 await page.goto(entry);
 await btn(page,'批量选择').tap();
 await page.getByRole('checkbox',{name:/勾选选样单 林女士/}).tap();
 await btn(page,'查看汇总').tap();
 await expect(page.getByRole('region',{name:'备样汇总'})).toBeVisible();
 await shot(page,'summary');
 await btn(page,'返回客户选样').tap();
 const download=page.waitForEvent('download');
 await btn(page,'批量导出 Excel').tap();
 expect((await download).suggestedFilename()).toMatch(/xlsx$/);
 await btn(page,'退出批量').tap();
 await btn(page,'删除选样单 林女士').tap();
 await shot(page,'delete');
 await btn(page,'取消').tap();
 await btn(page,/^小程序待办/).tap();
 await btn(page,/云间服饰.*待核对客户/).tap();
 const order=page.getByRole('dialog',{name:'小程序选样单 111'});
 await order.locator('summary').tap();
 await expect(order.getByText(/G0886-2/)).toBeVisible();
 await order.getByRole('radio',{name:/杭州云间/}).tap();
 await order.getByRole('radio',{name:/推荐关联/}).tap();
 await shot(page,'pending');
 await btn(page,'关闭小程序选样单 111').tap();
 await btn(page,/^选样单/).first().tap();
 await expect(btn(page,'新建选样单')).toBeVisible();
});

test('phone new order opens contact form, address, scanner retry and manual selection',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{throw new DOMException('denied','NotAllowedError')}}}));
 await page.goto(entry+'&multiContacts');
 await btn(page,'新建选样单').tap();
 await shot(page,'picker');
 await btn(page,/云间服饰.*选择/).tap();await btn(page,'确认选择').tap();
 await btn(page,'新增联系人').tap();
 await btn(page,'返回联系人').tap();
 await btn(page,'返回选择客户').tap();
 await btn(page,/云间服饰.*选择/).tap();await btn(page,'确认选择').tap();
 await btn(page,'新增联系人').tap();
 await page.locator('summary').tap();
 await page.getByLabel('姓名',{exact:true}).fill('王小姐');
 await page.getByLabel('专用地址',{exact:true}).fill('杭州');
 await expect(btn(page,'保存并选样')).toBeEnabled();
 await shot(page,'address');
 await btn(page,'保存并选样').tap();
 await btn(page,'扫码选样').tap();
 await expect(page.getByText(/相机权限未开启/)).toBeVisible();
 await btn(page,'重新启动相机').tap();
 await shot(page,'camera');await page.getByRole('dialog',{name:'实时扫码色卡'}).getByRole('button',{name:'取消扫码'}).tap();
 await btn(page,'看图选样').tap();
 const picker=page.getByRole('dialog',{name:'看图选样'});
 await picker.getByRole('searchbox').fill('G0886-1-F018');
 await picker.getByRole('checkbox',{name:'配色 G0886-1-F018'}).tap();
 await shot(page,'manual');await btn(page,'加入选样').tap();
 await btn(page,'完成选样').tap();
 await expect(btn(page,'新建选样单')).toBeVisible();
});

test('phone detail actions keep all seven fields reachable at 320, 390 and 430',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{throw new DOMException('denied','NotAllowedError')}}}));
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:740});
  await page.goto(entry+'&multiContacts');
  await btn(page,'选样明细 云间服饰').tap();
  await btn(page,'编辑联系人').tap();
  await page.getByRole('combobox',{name:'本单联系人'}).selectOption({label:'王先生'});
  await shot(page,'contact-'+width);await btn(page,'保存').tap();
  await expect(page.getByText('联系人 王先生')).toBeVisible();
  await page.getByLabel('平铺排序').selectOption('fabric');
  await shot(page,'grid-'+width);
  await btn(page,'列表').tap();
  const list=page.getByRole('region',{name:'选样明细列表'});
  await expect(list.getByRole('cell').first()).toBeVisible();
  expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await shot(page,'list-'+width);
  await list.getByRole('checkbox').first().tap();await btn(page,'取消').tap();
  await btn(page,'平铺').tap();
  await btn(page,/查看原图 G0886-1/).first().tap();
  const original=page.getByRole('dialog',{name:/花型原图/});
  await expect(original).toBeVisible();await shot(page,'original-'+width);
  await original.getByRole('button',{name:/关闭/}).first().tap();
  await btn(page,'扫码选样').tap();
  await page.getByRole('dialog',{name:'实时扫码色卡'}).getByRole('button',{name:'取消扫码'}).tap();
  await btn(page,'看图选样').tap();
  const gallery=page.getByRole('dialog',{name:'看图选样'});
  await gallery.getByRole('button',{name:/关闭/}).first().tap();
  await btn(page,'返回列表').tap();
  await expect(btn(page,'新建选样单')).toBeVisible();
 }
});

test('phone review updates all eligible rows then downloads',async({page})=>{
 await page.goto(entry+'&reviewIssues');
 await btn(page,'导出 Excel 林女士').tap();
 const review=page.getByRole('dialog',{name:'核对导出色卡'});
 await review.getByRole('checkbox',{name:/全选/}).tap();
 await shot(page,'review');
 await btn(page,'确认更新所选').tap();
 await expect(btn(page,'导出确认结果')).toBeEnabled();
 const download=page.waitForEvent('download');
 await btn(page,'导出确认结果').tap();
 expect((await download).suggestedFilename()).toMatch(/xlsx$/);
});
