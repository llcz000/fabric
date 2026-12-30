// AC-163, AC-164
import {test,expect,type Page} from '@playwright/test';
import QRCode from 'qrcode';
test.use({hasTouch:true});
const entry='/tools/ui-preview/entries/ui-ux-scan-selection.html';
async function ready(page:Page){await page.goto(entry);await page.getByRole('button',{name:/林女士.*选择/}).click();await expect(page.getByRole('region',{name:'选样工作台',exact:true})).toBeVisible();const card=page.getByRole('article',{name:'色卡 G0886-F018'});await expect(card).toBeVisible();const choices=card.getByRole('checkbox');await expect(choices).toHaveCount(6);for(const choice of await choices.all())await choice.check();await expect(card.getByText('已选 6/6')).toBeVisible();}
async function enterCode(page:Page,value:string){const qr=QRCode.create(value,{errorCorrectionLevel:'M'});await page.evaluate(({size,modules})=>{const side=(size+8)*8,pixels=new Uint8ClampedArray(side*side*4);for(let y=0;y<side;y++)for(let x=0;x<side;x++){const r=Math.floor(y/8)-4,c=Math.floor(x/8)-4,v=r>=0&&r<size&&c>=0&&c<size&&modules[r*size+c]?0:255,i=(y*side+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255;}Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});Object.defineProperty(HTMLMediaElement.prototype,'srcObject',{configurable:true,set(){}});Object.defineProperty(HTMLVideoElement.prototype,'videoWidth',{configurable:true,get:()=>side});Object.defineProperty(HTMLVideoElement.prototype,'videoHeight',{configurable:true,get:()=>side});HTMLMediaElement.prototype.play=async()=>{};CanvasRenderingContext2D.prototype.drawImage=()=>{};CanvasRenderingContext2D.prototype.getImageData=()=>({data:pixels,width:side,height:side,colorSpace:'srgb'}) as ImageData;},{size:qr.modules.size,modules:Array.from(qr.modules.data)});await page.getByRole('button',{name:'扫码选样',exact:true}).click();await expect(page.getByRole('dialog',{name:'实时扫码色卡'})).toHaveCount(0);await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toBeEnabled();}
test.beforeEach(async({page})=>{
 page.on('pageerror',e=>{throw e;});
 await page.route('https://fabric-scan-fixture.invalid/**',route=>{
  const id=Number(route.request().url().match(/(\d+)\.svg/)?.[1]??1),colors=['#ede5df','#d9e7ec','#e9dce8','#e3e8d8','#ebd6d2','#e6e1ef'];
  return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="${colors[id%6]}"/><g fill="none" stroke="#6f7c70" stroke-width="2" opacity=".65"><path d="M10 180Q95 90 55 0M100 180Q120 90 170 0M0 60Q90 95 180 30"/></g><g fill="#ae7286" opacity=".7">${[0,1,2,3,4].map(i=>`<ellipse cx="${30+i*31}" cy="${25+(i%3)*48}" rx="17" ry="12" transform="rotate(${i*32} ${30+i*31} ${25+(i%3)*48})"/>`).join('')}</g></svg>`});
 });
});
test('returning to the selection list does not ask for confirmation and shows one saved toast',async({page})=>{
 await ready(page);
 await expect(page.locator('.sample-sync')).toHaveText('已保存');
 await expect(page.locator('.sample-review-card-top').first()).toContainText('145 cm');
 await page.getByRole('checkbox',{name:'配色 G0886-2',exact:true}).uncheck();
 await page.getByRole('button',{name:'返回列表',exact:true}).click();
 await expect(page.getByRole('alertdialog')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'选样明细 林女士',exact:true})).toBeVisible();
 const notices=page.getByRole('region',{name:'操作提示'});await expect(notices.getByText('已保存',{exact:true})).toHaveCount(1);
});

test('mobile scan toggles a whole tile once and saves the subset before detail preview',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(entry+'?directory');
 await page.getByRole('button',{name:'新建选样单',exact:true}).click();
 await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
 await enterCode(page,'SCAN_FIXTURE_FIRST_CARD_TOKEN_12345');
 const card=page.getByRole('article',{name:'色卡 G0886-F018'});
 const tile=card.locator('.sample-product-tile').first();
 const box=tile.getByRole('checkbox');
 const finish=page.getByRole('button',{name:'完成选样',exact:true});
 const preview=page.locator('[data-v2-image-dialog]');
 await expect(finish).toHaveCSS('font-weight','500');
 await expect(tile.locator('.fabric-tile-mark')).toHaveText('已选');
 await expect(tile.getByRole('img')).toHaveCSS('outline-offset','-2px');
 await expect(tile.locator('.sample-product-tile-label b')).toHaveText('G0886-1-F018');
 await expect(tile.locator('.sample-product-tile-label span')).not.toBeEmpty();
 await expect(card.getByText('已选 6/6')).toBeVisible();
 await tile.getByRole('img').tap();
 await expect(preview).toHaveCount(0);
 await expect(box).not.toBeChecked();
 await expect(tile.locator('.fabric-tile-mark')).toHaveCount(0);
 await expect(card.getByText('已选 5/6')).toBeVisible();
 await expect(finish).toBeEnabled();
 await tile.getByText('G0886-1-F018').tap();
 await expect(box).toBeChecked();
 await expect(card.getByText('已选 6/6')).toBeVisible();
 await expect(finish).toBeEnabled();
 await box.tap();
 await expect(box).not.toBeChecked();
 await expect(card.getByText('已选 5/6')).toBeVisible();
 await finish.tap();
 const recent=page.locator('[data-sample-session-row][data-recent=true]');
 await expect(recent.locator('.sample-directory-number')).toHaveText('#12');
 await recent.getByRole('button',{name:'选样明细 林女士',exact:true}).tap();
 await expect(page.locator('[data-selection-item]')).toHaveCount(5);
 await expect(page.getByText('G0886-1-F018',{exact:true})).toHaveCount(0);
 await page.locator('.sample-review-detail-grid .dw-zoom').first().tap();
 await expect(preview).toBeVisible();
});

test('mobile focused selection hides the 已选色卡 heading to preserve a content row',async({page})=>{
 await page.setViewportSize({width:360,height:800});await ready(page);
 await expect(page.getByRole('heading',{name:'已选色卡',exact:true})).toHaveCount(0);
});

test('scan entry shows only customer confirmation and selecting once adds the first card exactly once',async({page})=>{
 await page.goto(entry);await expect(page.getByRole('heading',{name:'先选择客户'})).toBeVisible();
 for(const name of ['新建选样单','查看色卡花型','刷新列表'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/林女士.*选择/}).click();await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toBeEnabled();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((x:string)=>x.endsWith('/with-sample-session')))).toHaveLength(1);expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((x:string)=>x.endsWith('/scan')))).toHaveLength(0);
 await enterCode(page,'SCAN_FIXTURE_FIRST_CARD_TOKEN_12345');const card=page.getByRole('article',{name:'色卡 G0886-F018'});await expect(card).toBeVisible();const choices=card.getByRole('checkbox');await expect(choices).toHaveCount(6);for(const choice of await choices.all())await expect(choice).toBeChecked();
 await expect(card.getByText('已选 6/6')).toBeVisible();expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((x:string)=>x.endsWith('/with-sample-session')))).toHaveLength(1);expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((x:string)=>x.endsWith('/scan')))).toHaveLength(1);
});
test('partial selection autosaves, rescan preserves it and explicit recheck restores it',async({page})=>{
 await ready(page);const box=page.getByRole('checkbox',{name:'配色 G0886-2',exact:true});await box.click();await expect(box).not.toBeChecked();await expect(page.getByText('已选 5/6')).toBeVisible();
 const notices=page.getByRole('region',{name:'操作提示'});
 await expect(page.getByRole('button',{name:'完成选样'})).toBeEnabled();
 await expect(notices.getByText('已移除配色',{exact:true})).toHaveCount(0);
 await enterCode(page,'SCAN_FIXTURE_FIRST_CARD_TOKEN_12345');await expect(box).not.toBeChecked();await expect(page.getByText('本卡已选 5 个配色')).toBeVisible();
 await box.click();await expect(box).toBeChecked();await expect(page.getByText('已选 6/6')).toBeVisible();
 await expect(page.getByRole('button',{name:'完成选样'})).toBeEnabled();
 await expect(notices.getByText('已加入所选配色',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'完成选样'}).click();await page.getByRole('button',{name:'选样明细 林女士'}).click();await expect(page.locator('[data-selection-item]')).toHaveCount(6);await expect(page.getByRole('checkbox',{name:'勾选配色 G0886-2，色卡 G0886-F018'})).toBeVisible();
});
test('save failure keeps the desired selection and retry safely handles a lost successful response',async({page})=>{
 await ready(page);await page.evaluate(()=>{(window as any).scanSelectionFixture.state.loseNextResponse=true;});
 const box=page.getByRole('checkbox',{name:'配色 G0886-3',exact:true});await box.click();await expect(box).not.toBeChecked();
 await expect(page.getByRole('alert')).toContainText('保存未确认');await expect(page.getByRole('button',{name:'完成选样'})).toBeDisabled();await expect(page.getByRole('button',{name:'返回列表',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'重试保存'}).click();await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toBeEnabled();await expect(box).not.toBeChecked();
});
test('a rejected colorway removal keeps the pending choice and can be retried without rescanning',async({page})=>{
 await page.setViewportSize({width:360,height:800});await ready(page);
 await page.evaluate(()=>{const state=(window as any).scanSelectionFixture.state;state.denyStatus=400;state.deny=true;});
 const box=page.getByRole('checkbox',{name:'配色 G0886-2',exact:true});await box.click();
 await expect(page.getByRole('alert')).toContainText('保存未确认');
 await expect(box).not.toBeChecked();
 await expect(page.getByRole('button',{name:'完成选样'})).toBeDisabled();
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.deny=false;});
 await page.getByRole('button',{name:'重试保存'}).click();
 await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toBeEnabled();
 await expect(page.getByText('已选 5/6')).toBeVisible();
 await expect(box).not.toBeChecked();
});
test('new scans appear first, whole-card removal and undo preserve the previous subset',async({page})=>{
 await ready(page);await page.getByRole('checkbox',{name:'配色 G0886-2',exact:true}).click();await expect(page.getByText('已选 5/6')).toBeVisible();
 await enterCode(page,'SCAN_FIXTURE_SECOND_CARD_TOKEN_12345');await expect(page.getByRole('article').first()).toHaveAttribute('aria-label','色卡 G0626-F018');
 await page.getByRole('button',{name:'移除色卡 G0886-F018'}).click();await expect(page.getByRole('article',{name:'色卡 G0886-F018'})).toHaveCount(0);
 await page.getByRole('button',{name:'撤销'}).click();await expect(page.getByText('已选 5/6')).toBeVisible();await expect(page.getByRole('checkbox',{name:'配色 G0886-2',exact:true})).not.toBeChecked();
 await page.getByRole('button',{name:'移除色卡 G0886-F018'}).click();
 const card=page.getByRole('article',{name:'色卡 G0886-F018'});await expect(card).toHaveCount(0);
 await enterCode(page,'SCAN_FIXTURE_FIRST_CARD_TOKEN_12345');await expect(card.getByText('已选 6/6')).toBeVisible();
 await expect(card.locator('input:checked')).toHaveCount(6);
 await expect(page.getByRole('button',{name:/重新加入整卡|重新选配色/})).toHaveCount(0);
 await expect(page.getByText(/当前未选配色/)).toHaveCount(0);
});

test('last choice removes the only card and either position in a multi-card order, undo restores just that subset',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(entry+'?directory&manyCandidates');
 await page.getByRole('button',{name:'新建选样单',exact:true}).click();
 await page.getByRole('button',{name:/林女士.*选择/}).click();await page.getByRole('button',{name:'确认选择',exact:true}).click();
 await page.getByRole('button',{name:'看图选样',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'看图选样'});
 await picker.getByRole('checkbox',{name:'配色 G9023-1-F018',exact:true}).check();
 await picker.getByRole('button',{name:'加入选样',exact:true}).click();
 const first=page.getByRole('article',{name:'色卡 G9023-F018'});
 const other=page.getByRole('article',{name:'色卡 G0626-F018'});
 const finish=page.getByRole('button',{name:'完成选样'});
 const undo=page.getByRole('button',{name:'撤销',exact:true});
 await expect(first.getByText('已选 1/1')).toBeVisible();
 await expect(first.getByRole('button',{name:/移除色卡/})).toHaveCount(0);
 await first.getByRole('checkbox').tap();
 await expect(first).toHaveCount(0);
 await expect(page.getByText('还没有选中配色')).toBeVisible();
 await expect(page.getByText('已选 0 张色卡，0 个配色')).toBeVisible();
 await expect(finish).toBeDisabled();
 await undo.tap();
 await expect(first.getByText('已选 1/1')).toBeVisible();
 await enterCode(page,'SCAN_FIXTURE_SECOND_CARD_TOKEN_12345');
 await expect(other.getByText('已选 3/3')).toBeVisible();
 await first.getByRole('img').tap();
 await expect(first).toHaveCount(0);
 await expect(page.getByText('已选 1 张色卡，3 个配色')).toBeVisible();
 await undo.tap();
 await expect(first.getByText('已选 1/1')).toBeVisible();
 const choices=other.getByRole('checkbox');
 for(const i of [0,1,2]){
  await expect(finish).toBeEnabled();
  await choices.nth(i).tap();
 }
 await expect(other).toHaveCount(0);
 await expect(page.getByText('已选 1 张色卡，1 个配色')).toBeVisible();
 await undo.tap();
 await expect(other.getByText('已选 1/3')).toBeVisible();
 await expect(choices.nth(2)).toBeChecked();
 await expect(page.getByText('已选 2 张色卡，2 个配色')).toBeVisible();
 await finish.tap();
 await page.locator('[data-sample-session-row][data-recent=true]').getByRole('button',{name:'选样明细 林女士'}).tap();
 await expect(page.locator('[data-selection-item]')).toHaveCount(2);
});
test('camera cancel and Escape keep selection, restore focus and never write',async({page})=>{
 await ready(page);await page.evaluate(()=>{Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{throw Object.assign(Error('denied'),{name:'NotAllowedError'});}}});});
 const before=await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length);
 const scan=page.getByRole('button',{name:'扫码选样'});await scan.click();await expect(page.getByRole('dialog',{name:'实时扫码色卡'})).toBeVisible();await page.keyboard.press('Escape');await expect(scan).toBeFocused();
 await expect(page.getByText('已选 6/6')).toBeVisible();expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(before);
});
test('customer quick creation uses name only and cancellation or invalid card never creates a session',async({page})=>{
 await page.goto(entry);await page.getByRole('searchbox',{name:'搜索选样客户'}).fill('新客户');await page.getByRole('button',{name:'新建客户“新客户”并选样'}).click();await expect(page.getByRole('heading',{name:'新客户',exact:true})).toBeVisible();await expect(page.getByRole('checkbox')).toHaveCount(6);
 await page.goto(entry+'?invalidCard');await expect(page.getByRole('alert')).toContainText('不可用');expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((p:string)=>p.endsWith('/with-sample-session')).length)).toBe(0);
 await expect(page.getByRole('button',{name:/林女士.*选择/})).toBeDisabled();
 await page.getByRole('button',{name:'取消',exact:true}).click();await expect(page.getByRole('heading',{name:'客户选样',exact:true})).toBeVisible();
});
test('360px and desktop retain direct colorways and reachable scan/finish controls',async({page})=>{
 for(const width of [360,1440]){await page.setViewportSize({width,height:800});await ready(page);if(width===360)await expect(page.getByRole('heading',{name:'已选色卡',exact:true})).toHaveCount(0);else await expect(page.getByRole('heading',{name:'已选色卡',exact:true})).toBeVisible();await page.getByRole('checkbox',{name:'配色 G0886-2',exact:true}).click();await expect(page.getByText('已选 5/6')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for(const name of ['扫码选样','完成选样']){const box=await page.getByRole('button',{name,exact:true}).boundingBox();expect(box!.height).toBeGreaterThanOrEqual(width===360?44:40);expect(box!.y+box!.height).toBeLessThanOrEqual(800);}
  await page.screenshot({path:`artifacts/ui-ux-pilot/scan-selection-${width}.png`,fullPage:true});
 }
});

test('a revoked session reported as 404 clears customer and image data after a mutation',async({page})=>{
 await ready(page);await page.evaluate(()=>{const state=(window as any).scanSelectionFixture.state;state.denyStatus=404;state.deny=true;});
 await page.getByRole('checkbox',{name:'配色 G0886-2',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('当前选样不可访问');await expect(page.getByRole('heading',{name:'林女士',exact:true})).toHaveCount(0);await expect(page.getByRole('checkbox')).toHaveCount(0);await expect(page.locator('article img')).toHaveCount(0);
});
test('the same manual card query can be retried after a temporary search failure',async({page})=>{
 await ready(page);await page.getByRole('button',{name:'看图选样',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});await dialog.getByRole('searchbox',{name:'搜索货号、花型号或品名'}).fill('G0626');
 await page.evaluate(()=>{(window as any).scanSelectionFixture.state.failSearch=true;});await expect(dialog.getByRole('alert')).toContainText('色卡检索失败');
 await dialog.getByRole('button',{name:'重试检索'}).click();await expect(dialog.getByRole('button',{name:'加入选样'})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'加入选样'})).toBeDisabled();
});

test('manual selection finds a full card number through the only search entry',async({page})=>{
 for(const width of [1440,360]){
  await page.setViewportSize({width,height:800});await ready(page);
  if(width===360){
   await page.getByRole('button',{name:'完成选样',exact:true}).click();
   await page.getByRole('button',{name:'选样明细 林女士',exact:true}).click();
  }
  const trigger=page.getByRole('button',{name:'看图选样',exact:true});await trigger.click();
  const dialog=page.getByRole('dialog',{name:'看图选样',exact:true});
  await expect(dialog.getByText('输入色卡编码',{exact:true})).toHaveCount(0);
  const search=dialog.getByRole('searchbox',{name:'搜索货号、花型号或品名',exact:true});await expect(dialog.getByRole('button',{name:'关闭看图选样',exact:true})).toBeFocused();
  const before=await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length);
  await search.fill('G0626-F018');
  await expect(dialog.getByRole('list',{name:'可补选配色'}).getByRole('listitem')).toHaveCount(3);
  await expect(dialog.getByRole('button',{name:'加入选样',exact:true})).toBeDisabled();
  expect(await dialog.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(await dialog.evaluate(el=>el.clientWidth));
  await page.screenshot({path:`artifacts/ui-ux-pilot/manual-card-search-${width}.png`});
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();
  expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(before);
 }
});

test('successful camera recognition adds the next card without another confirmation',async({page})=>{
 await ready(page);
 const qr=QRCode.create('SCAN_FIXTURE_SECOND_CARD_TOKEN_12345',{errorCorrectionLevel:'M'}),size=qr.modules.size,modules=Array.from(qr.modules.data);
 await page.evaluate(({size,modules})=>{
  const side=(size+8)*8,stream={getTracks:()=>[{stop(){}}]};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>stream}});
  Object.defineProperty(HTMLMediaElement.prototype,'srcObject',{configurable:true,set(){}});
  Object.defineProperty(HTMLVideoElement.prototype,'videoWidth',{configurable:true,get:()=>side});Object.defineProperty(HTMLVideoElement.prototype,'videoHeight',{configurable:true,get:()=>side});HTMLMediaElement.prototype.play=async()=>{};
  const pixels=new Uint8ClampedArray(side*side*4);for(let y=0;y<side;y++)for(let x=0;x<side;x++){const r=Math.floor(y/8)-4,c=Math.floor(x/8)-4,v=r>=0&&r<size&&c>=0&&c<size&&modules[r*size+c]?0:255,index=(y*side+x)*4;pixels[index]=v;pixels[index+1]=v;pixels[index+2]=v;pixels[index+3]=255;}
  CanvasRenderingContext2D.prototype.drawImage=()=>{};CanvasRenderingContext2D.prototype.getImageData=()=>({data:pixels,width:side,height:side,colorSpace:'srgb'}) as ImageData;
 },{size,modules});
 await page.getByRole('button',{name:'扫码选样'}).click();const nextCard=page.getByRole('article',{name:'色卡 G0626-F018'});await expect(nextCard).toBeVisible();const choices=nextCard.getByRole('checkbox');await expect(choices).toHaveCount(3);for(const choice of await choices.all())await expect(choice).toBeChecked();await expect(page.getByRole('dialog',{name:'实时扫码色卡'})).toHaveCount(0);
});

test('keyboard toggles keep focus and completed whole-card removals stay out of the reopened active list',async({page})=>{
 await ready(page);const box=page.getByRole('checkbox',{name:'配色 G0886-2',exact:true});await box.focus();await page.keyboard.press('Space');await expect(box).not.toBeChecked();await expect(box).toBeFocused();await expect(page.getByText('已选 5/6')).toBeVisible();
 await page.getByRole('button',{name:'移除色卡 G0886-F018'}).click();await expect(page.getByRole('article')).toHaveCount(0);await page.getByRole('button',{name:'返回列表',exact:true}).click();await expect(page.getByRole('alertdialog')).toHaveCount(0);await expect(page.getByRole('region',{name:'操作提示'})).toContainText('已保存');await page.getByRole('button',{name:'选样明细 林女士'}).click();await expect(page.getByRole('button',{name:'扫码选样'})).toBeEnabled();await expect(page.getByText('暂无已选配色')).toBeVisible();
});

test('saved selection details remove the product feedback entry',async({page})=>{
 await ready(page);
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await expect(page.getByRole('button',{name:'看图选样'})).toBeVisible();
 await expect(page.getByText('产品反馈',{exact:true})).toHaveCount(0);
});

test('mobile saved selection details have one scan entry, no customer reassignment, no extra refresh and no product-feedback association',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await ready(page);
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await expect(page.getByRole('region',{name:'客户选样明细'})).toBeVisible();
 const productNo=page.getByText('G0886-1-F018',{exact:true});await expect(productNo).toBeVisible();
 const bounds=await productNo.boundingBox();expect(bounds).not.toBeNull();expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(360);
 await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toHaveCount(1);
 await expect(page.getByRole('form',{name:'扫码加入选样'})).toHaveCount(0);
 for(const label of ['更改客户关联','关联客户档案','修改客户','刷新'])await expect(page.getByRole('button',{name:label,exact:true})).toHaveCount(0);
 const region=page.getByRole('region',{name:'客户选样明细'});
 expect((await region.boundingBox())!.y).toBeLessThan(240);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.screenshot({path:'artifacts/sample-directory/details-360.png',fullPage:true});
 await expect(page.getByText('产品反馈',{exact:true})).toHaveCount(0);
 await enterCode(page,'SCAN_FIXTURE_SECOND_CARD_TOKEN_12345');
 await expect(region).toBeVisible();
 await expect(region.getByText('G0626-1-F018',{exact:true})).toBeVisible();
});

test('manual add is explicit: closed/reopened modal never restores cancelled colors and mobile card list has no preselection',async({page})=>{
 await page.setViewportSize({width:360,height:800});await ready(page);
 await page.getByRole('checkbox',{name:'配色 G0886-2',exact:true}).uncheck();
 await expect(page.getByText('已选 5/6')).toBeVisible();
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 const trigger=page.getByRole('button',{name:'看图选样'});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('checkbox')).toHaveCount(9);
 await expect(dialog.getByRole('button',{name:'加入选样'})).toBeDisabled();
 const choices=dialog.getByRole('checkbox',{name:/^配色 G0886-/});
 await expect(choices).toHaveCount(6);
 for(const choice of await choices.all()){if(await choice.isDisabled())await expect(choice).toBeChecked();else await expect(choice).not.toBeChecked();}
 await expect(dialog.getByRole('button',{name:'加入选样'})).toBeDisabled();
 const close=dialog.getByRole('button',{name:'关闭看图选样',exact:true});
 await expect(close).toBeEnabled();
 await expect(dialog.getByText('关闭补选',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.screenshot({path:'artifacts/sample-directory/manual-add-360.png',fullPage:true});
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.selected.has('101'))).toBe(false);
 await trigger.click();const reopened=page.getByRole('dialog',{name:'看图选样'});
 await reopened.getByRole('checkbox',{name:'配色 G0886-2-F018',exact:true}).check();
 await expect(reopened.getByRole('button',{name:'加入选样'})).toBeEnabled();
 await reopened.getByRole('button',{name:'加入选样'}).click();
 await expect(reopened).toHaveCount(0);
 await expect(page.getByRole('region',{name:'操作提示'})).toContainText('已加入 1 款配色');
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.selected.has('101'))).toBe(true);
});
test('manual add keeps a draft across live searches and cancellation writes nothing',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await ready(page);
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await page.getByRole('button',{name:'看图选样'}).click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});
 const before=await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length);
 const search=dialog.getByRole('searchbox',{name:'搜索货号、花型号或品名'});
 await search.fill('G0626');
 const choices=dialog.getByRole('checkbox',{name:/^配色 G0626-/});
 await expect(choices).toHaveCount(3);
 for(const choice of await choices.all())await choice.check();
 await expect(dialog.getByRole('button',{name:'加入选样'})).toBeEnabled();
 await search.fill('G0886');
 await expect(choices).toHaveCount(0);
 await expect(dialog.getByText('待加入 3 个配色')).toBeVisible();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.length)).toBe(before);
 await page.screenshot({path:'artifacts/sample-directory/manual-add-1440.png',fullPage:true});
 await dialog.getByRole('button',{name:'关闭看图选样',exact:true}).click();
 await expect(dialog).toHaveCount(0);
});

test('all candidate colorways share one grid and search stays at the top when scrolling',async({page})=>{
 await page.setViewportSize({width:360,height:540});await ready(page);
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await page.getByRole('button',{name:'看图选样'}).click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});
 const grid=dialog.getByRole('list',{name:'可补选配色'});
 await expect(grid.getByRole('listitem')).toHaveCount(9);
 await expect(grid.getByRole('checkbox',{name:'配色 G0626-1-F018',exact:true})).toBeEnabled();
 await expect(grid.getByRole('checkbox',{name:'配色 G0886-1-F018',exact:true})).toBeDisabled();
 await expect(grid.locator('input:checked:not(:disabled)')).toHaveCount(0);
 const search=dialog.getByRole('searchbox',{name:'搜索货号、花型号或品名'});
 const before=await search.boundingBox();
 const scrolled=await grid.evaluate(element=>{
  const scroller=element.parentElement!;
  scroller.scrollTop=scroller.scrollHeight;
  return scroller.scrollTop;
 });
 expect(scrolled).toBeGreaterThan(0);
 await expect(search).toBeInViewport({ratio:1});
 expect((await search.boundingBox())?.y).toBe(before?.y);
 expect(await grid.evaluate(element=>element.scrollWidth)).toBeLessThanOrEqual(await grid.evaluate(element=>element.clientWidth));
 await page.screenshot({path:'artifacts/sample-directory/manual-scroll-search-360.png',fullPage:true});
 await search.fill('G0626-F018');
 await expect(grid.getByRole('listitem')).toHaveCount(3);
 await expect(grid.locator('input:checked:not(:disabled)')).toHaveCount(0);
});

test('failed manual add retains selected colorway for retry, successful retry clears temporary choice',async({page})=>{
 await ready(page);
 await page.getByRole('button',{name:'完成选样'}).click();
 await page.getByRole('button',{name:'选样明细 林女士'}).click();
 await page.getByRole('button',{name:'看图选样'}).click();
 const dialog=page.getByRole('dialog',{name:'看图选样'});
 const checked=dialog.getByRole('checkbox',{name:'配色 G0626-1-F018'});
 await checked.check();
 await page.evaluate(()=>(window as any).scanSelectionFixture.state.failNext=true);
 await dialog.getByRole('button',{name:'加入选样'}).click();
 await expect(dialog.getByRole('alert')).toContainText('补选失败');
 await expect(checked).toBeChecked();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.selected.has('200'))).toBe(false);
 await dialog.getByRole('button',{name:'加入选样'}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('region',{name:'操作提示'})).toContainText('已加入 1 款配色');
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.selected.has('200'))).toBe(true);
});

test('first scan waits for the chosen contact before creating and adding the card once',async({page})=>{
 await page.goto(entry+'?multiContacts');await page.getByRole('button',{name:/云间服饰.*选择/}).click();
 await expect(page.getByRole('heading',{name:'选择联系人'})).toBeVisible();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((path:string)=>path.endsWith('/with-sample-session')||path.endsWith('/scan')))).toHaveLength(0);
 await page.getByRole('button',{name:'王先生',exact:true}).click();
 await expect(page.getByRole('button',{name:'扫码选样',exact:true})).toBeEnabled();
 await expect(page.getByText('联系人 王先生',{exact:true})).toBeVisible();
 await enterCode(page,'SCAN_FIXTURE_FIRST_CARD_TOKEN_12345');const card=page.getByRole('article',{name:'色卡 G0886-F018'});await expect(card).toBeVisible();const choices=card.getByRole('checkbox');await expect(choices).toHaveCount(6);for(const choice of await choices.all())await expect(choice).toBeChecked();await expect(card.getByText('已选 6/6')).toBeVisible();
 expect(await page.evaluate(()=>(window as any).scanSelectionFixture.state.writes.filter((path:string)=>path.endsWith('/with-sample-session')))).toHaveLength(1);
});
