/** Isolated real-component regression. All API responses are synthetic; no business server is started. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'vite';
import {chromium} from 'playwright';
const out=path.resolve('artifacts/product-batch-limit');
await fs.mkdir(out,{recursive:true});
const entry=path.join(out,'review.html');
await fs.writeFile(entry,'<html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="./review.tsx"></script></html>');
await fs.writeFile(path.join(out,'review.tsx'),`
import React from 'react';import {createRoot} from 'react-dom/client';
import {ProductCatalogWorkspaceV2} from '../../src/components/product-master-v2/ProductCatalogWorkspaceV2';
import {ConfirmProvider} from '../../src/components/ui/ConfirmDialog';
import '../../src/index.css';import '../../src/components/product-master-v2/v2Experience.css';
const versions=Array.from({length:25},(_,i)=>({id:String(i+1),masterId:'1',colorwayNo:i+1,patternNo:'G0008-'+(i+1),patternImageAssetId:null,remark:'',isActive:true,colorTags:[]}));
const fabric={id:'31',fabricNo:'F001',fabricName:'雪纺',composition:'100%聚酯纤维',weightValue:88,weightUnit:'gsm',widthValue:145,remark:null,isActive:true,productCount:0};
const longName='超长面料品名用于验证桌面列表横向空间和完整内容展示';
const product={id:'53',productNo:'G017-2-F018',patternColorwayId:'3',fabricId:'8',masterId:'7',masterNo:'G017',colorwayNo:2,fabricNo:'F018',fabricName:longName,composition:'75%聚酯纤维+20%人棉+5%氨纶（特殊复合面料长成分示例，必须完整可读）',weightValue:16.5,weightUnit:'mm',widthCm:145,remark:'长产品备注',isActive:true,isAvailableForSampling:true,masterActive:true,colorwayActive:true,fabricActive:true,isSelectable:true,rowVersion:'1',patternImageAssetId:null,topicTags:[],colorTags:[],imageCounts:{fabricDisplay:2,detail:1,aiEffect:3},totalImages:6,sampleCard:{id:'1',cardNo:'G017-F018',isActive:true,needsReprint:false}};
let asset=0,posts=0;const api:typeof fetch=async(input,init)=>{
 const url=new URL(String(input),'https://preview.fabric.invalid');
 if(url.pathname==='/api/image-assets/access-urls')return Response.json({results:[]});
 if(url.pathname==='/api/v2/products')return Response.json({items:[product],total:1,limit:50,offset:0});
 if(url.pathname==='/api/v2/pattern-masters/1/colorway-details')return Response.json({items:versions.map(v=>({...v,masterNo:'G0008'}))});
 if(url.pathname==='/api/v2/pattern-catalog'){
  if(url.searchParams.get('number')==='error')return new Response('',{status:503});
  const q=url.searchParams.get('number');const found=versions.filter(v=>!q||v.patternNo.includes(q));
  return Response.json({items:found.length?[{id:'1',masterNo:'G0008',nextColorwayNo:26,isActive:true,topicTags:[],versions:found}]:[],total:found.length?1:0,limit:20,offset:0});
 }
 if(url.pathname==='/api/v2/fabrics/catalog')return Response.json({items:[fabric],total:1,limit:50,offset:0});
 if(url.pathname.endsWith('/preview')){const b=JSON.parse(String(init?.body));return Response.json({items:b.colorwayIds.map((id:string)=>({patternColorwayId:id,productNo:'G0008-'+id+'-F001',existing:false}))});}
 if(url.pathname==='/api/v2/products/batch'){document.documentElement.dataset.payload=String(init?.body);posts++;document.documentElement.dataset.posts=String(posts);const b=JSON.parse(String(init?.body));return Response.json({created:b.colorwayIds.map((id:string)=>({patternColorwayId:id,productNo:'G0008-'+id+'-F001',id:String(100+Number(id))})),skipped:[]});}
 throw Error('Unexpected mock endpoint '+url.pathname);
};createRoot(document.getElementById('root')!).render(<React.StrictMode><ConfirmProvider><ProductCatalogWorkspaceV2 apiFetch={api} canManage onShare={()=>{}} onDeleteProduct={async()=>{}} onUploadImage={async()=>'a1111111-1111-4111-8111-'+String(++asset).padStart(12,'0')}/></ConfirmProvider></React.StrictMode>);
`);
await build({configFile:path.resolve('vite.config.ts'),publicDir:false,build:{outDir:path.join(out,'site'),emptyOutDir:false,rollupOptions:{input:entry,output:{entryFileNames:'assets/review.js',assetFileNames:'assets/review.[ext]'}}}});
const site=path.join(out,'site');
const checks=[],errors=[];const browser=await chromium.launch({...(process.env.FABRIC_QA_BROWSER_PATH?{executablePath:process.env.FABRIC_QA_BROWSER_PATH}:{channel:'msedge'}),headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));

 const js=await fs.readFile(path.join(site,'assets','review.js'),'utf8');
 // Offline QA uses the stylesheet's system-font fallback; only the remote font import is omitted.
 const css=(await fs.readFile(path.join(site,'assets','review.css'),'utf8')).replace(/^@import"[^"]+";/,'');
 const dialog=()=>page.getByRole('dialog',{name:'查找花型版本'});
 const open=()=>page.getByRole('button',{name:'勾选花型配色',exact:true});
 const choose=n=>dialog().getByRole('button',{name:'选择花型配色 G0008-'+n,exact:true});
 const shot=n=>page.screenshot({path:path.join(out,n+'.png'),fullPage:true});
 const pass=s=>{checks.push(s);console.log('PASS '+s);};
 // Load the built production component and CSS entirely offline; no network permission is needed.
 await page.setContent('<html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div></html>');
 await page.addStyleTag({content:css});await page.addScriptTag({type:'module',content:js});
 await page.getByRole('group',{name:'产品库视图'}).getByRole('button',{name:'列表',exact:true}).click();
 const list=page.getByRole('region',{name:'产品列表',exact:true});
 await list.getByText('G017-2-F018',{exact:true}).waitFor();
 const longName=list.locator('td:nth-child(3) span');
 const composition=list.locator('td:nth-child(4) span');
 for(const field of [longName,composition]){
  assert.ok(await field.evaluate(el=>{const s=getComputedStyle(el);return el.scrollWidth<=el.clientWidth+1&&el.offsetHeight>parseFloat(s.lineHeight)&&!el.hasAttribute('data-prd-tip')&&!el.hasAttribute('title')&&s.whiteSpace!=='nowrap';}),'long field must wrap and display without tips');
 }
 const toolbar=page.locator('.v2-catalog-toolbar');
 assert.ok(await toolbar.evaluate(el=>{const r=el.getBoundingClientRect(),parent=el.closest('.prd-library').getBoundingClientRect(),buttons=[...el.querySelectorAll('button')];return buttons.length===2&&buttons.every(b=>b.getBoundingClientRect().top-parent.top>=12)&&r.top>=parent.top;}),'top actions need at least 12px breathing room');
 const card=list.locator('td:nth-child(9) :is(button,span)').first(),reset=page.getByRole('button',{name:'清空筛选'});
 for(const field of [longName,composition,card,reset]){
  await field.hover();
  assert.ok(await field.evaluate(el=>!el.hasAttribute('title')&&!el.hasAttribute('data-prd-tip')&&['none','normal'].includes(getComputedStyle(el,'::after').content)));
  assert.equal(await page.getByRole('tooltip').count(),0);
 }
 assert.equal(await page.getByRole('button',{name:'列设置'}).count(),0);
 assert.equal(await page.getByText('编号全库排序；其他列仅排序当前页',{exact:true}).count(),0);
 assert.ok(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 const tips=page.getByRole('tooltip');
 async function checkTip(target){
  const id=await target.getAttribute('aria-describedby');assert.ok(id);assert.equal(await target.getAttribute('title'),null);
  await target.hover();await tips.waitFor();assert.equal(await tips.getAttribute('id'),id);assert.equal(await tips.count(),1);
  assert.ok(await tips.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return el.matches(':popover-open')&&s.position==='fixed'&&s.borderTopWidth==='0px'&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth;}));
  await page.mouse.move(0,0);await tips.waitFor({state:'hidden'});
 }
 const iconActions=await list.locator('tbody tr').first().locator('td.col-actions [data-row-actions] button.fu-icon').all();
 assert.ok(iconActions.length>=2,'actual product row actions must be present');
 for(const target of iconActions)await checkTip(target);
 await shot('desktop-product-list-long-name');pass('桌面按钮顶部留白、长品名及成分自动换行、筛选及色卡无提示，首行操作提示完整');
 if(!process.argv.includes('--desktop')){
  await page.setViewportSize({width:360,height:780});
  assert.ok(await list.getByText('G017-2-F018',{exact:true}).evaluate(el=>el.getBoundingClientRect().width>=100),'mobile catalogue number column needs usable width');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await list.locator('tbody tr').first().getByRole('button',{name:/查看产品图/}).scrollIntoViewIfNeeded();
  await shot('mobile-product-list');pass('360px产品列表货号及操作可达、页面无横向溢出');
  await page.setViewportSize({width:1440,height:900});await list.evaluate(el=>el.scrollLeft=0);
 }
 await page.getByRole('button',{name:'新增产品',exact:true}).click();
 await open().click();await choose(1).waitFor();
 assert.equal(await open().evaluate(e=>e.offsetHeight),40);
 assert.equal(await page.getByRole('group',{name:'新增方式'}).count(),0);
 assert.equal(await dialog().evaluate(e=>getComputedStyle(e.parentElement).position),'fixed');
 assert(await dialog().getByRole('textbox').evaluate(e=>e===document.activeElement));
 await choose(1).click();
 await page.keyboard.press('Escape');await dialog().waitFor({state:'detached'});
 assert.equal(await page.getByRole('list',{name:'已选花型配色'}).count(),0);
 await open().click();
 await dialog().getByRole('button',{name:'选中整款'}).click();
 await dialog().getByRole('alert').filter({hasText:'25 个配色'}).waitFor();
 assert.equal(await dialog().locator('[aria-pressed=true]').count(),0);
 for(let i=1;i<=20;i++)await choose(i).click();
 for(let i=21;i<=25;i++)await choose(i).click();
 await dialog().getByRole('alert').filter({hasText:'每次最多创建20个配色产品'}).waitFor();
 assert.equal(await dialog().locator('[aria-pressed=true]').count(),20);
 await shot('desktop-limit-dialog');pass('20项保留；第21～25次尝试仅在弹窗提示，不抛渲染异常');
 await choose(1).click();assert.equal(await dialog().getByRole('alert').count(),0);await choose(21).click();
 assert.equal(await choose(21).getAttribute('aria-pressed'),'true');
 await dialog().getByRole('button',{name:'完成选择'}).click();
 await open().click();await choose(21).click();
 await page.keyboard.press('Escape');await dialog().waitFor({state:'detached'});assert(await open().evaluate(e=>e===document.activeElement));
 await shot('desktop-selected');await open().click();await choose(21).waitFor();assert.equal(await choose(21).getAttribute('aria-pressed'),'true');
 pass('取消勾选后可补选；Esc关闭保留20项、恢复入口焦点、满额可重开');
 const search=()=>dialog().getByRole('textbox',{name:'搜索花型编号'});
 await search().fill('missing');await dialog().getByText('没有匹配项，请换关键词。').waitFor();
 await search().fill('error');await dialog().getByText('选项查询失败，请重试关键词。').waitFor();
 await search().fill('');await choose(21).waitFor();assert.equal(await dialog().locator('[aria-pressed=true]').count(),20);
 await dialog().getByRole('button',{name:'完成选择',exact:true}).click();pass('搜索空态及接口失败恢复不丢勾选；完成选择正常关闭');
 if(!process.argv.includes('--desktop')){
 await page.setViewportSize({width:360,height:780});await open().click();await choose(1).click();await dialog().getByRole('alert').waitFor();await shot('narrow-limit-dialog');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await dialog().getByRole('button',{name:'关闭选择窗口'}).click();await shot('narrow-selected');
 pass('360px窗口提示、已选列表无页面横向溢出，关闭可操作');
 }
 await page.getByRole('combobox',{name:'输入面料品号或品名'}).click();
 await page.getByRole('option',{name:'选择面料 F001',exact:true}).click();
 await page.getByRole('table',{name:'自动生成产品信息明细'}).waitFor();
 assert.equal(await page.locator('thead tr').count(),1);
 assert.equal(await page.locator('tbody tr').count(),20);
 if(!process.argv.includes('--desktop')){
  const preview=page.getByRole('table',{name:'自动生成产品信息明细'});
  assert.ok(await preview.evaluate(el=>{const box=el.getBoundingClientRect();return box.width<=innerWidth&&el.scrollWidth<=el.clientWidth+1;}),'mobile batch preview must fit without horizontal scrolling');
  const action=preview.locator('tbody tr').first().getByRole('button');
  assert.ok(await action.evaluate(el=>el.getBoundingClientRect().height>=44&&el.getBoundingClientRect().right<=innerWidth));
  await shot('mobile-product-create');
 }
 const editRow=n=>page.locator('tbody tr').filter({hasText:'G0008-'+n+'-F001'}).getByRole('button').click();
 await editRow(2);
 const file={name:'sample.png',mimeType:'image/png',buffer:Buffer.from('mock')};
 const mediaDialog=page.getByRole('dialog',{name:'图片与备注'});
 assert.equal(await mediaDialog.getByRole('button',{name:'上一个',exact:true}).count(),0);
 assert.equal(await mediaDialog.getByRole('button',{name:'下一个',exact:true}).count(),0);
 if(!process.argv.includes('--desktop')){
  const tabs=mediaDialog.getByRole('tablist');
  assert.ok(await tabs.evaluate(el=>{const rects=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());return rects.every(r=>r.top===rects[0].top&&r.height>=44&&r.right<=innerWidth)}),'mobile image categories must fit one touch-friendly row');
  await shot('mobile-media-dialog');
 }
 const remark=mediaDialog.getByLabel('产品备注');assert.equal(await remark.getAttribute('rows'),'1');
 assert.equal(await remark.evaluate(el=>Math.round(el.getBoundingClientRect().height)),40);
 const upload=mediaDialog.locator('.image-upload-empty').first();await upload.hover();
 // Native modal hover can report false to matches(':hover') in Edge while CSS responds; verify pointer hit and settled computed style.
 const uploadBox=await upload.boundingBox();assert.ok(uploadBox);
 await page.mouse.move(uploadBox.x+uploadBox.width/2,uploadBox.y+uploadBox.height/2,{steps:3});
 const primary=await page.evaluate(()=>{
  const value=getComputedStyle(document.documentElement).getPropertyValue('--fu-primary').trim();
  if(!CSS.supports('color',value))throw Error('Missing primary theme colour');
  const probe=document.createElement('span');probe.style.color=value;document.body.append(probe);
  const color=getComputedStyle(probe).color;probe.remove();return color;
 });
 await page.waitForFunction(({el,primary})=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&s.borderTopColor===primary&&s.borderRadius==='8px'},{el:await upload.elementHandle(),primary},{timeout:3000});
 const hover=await upload.evaluate(el=>{const s=getComputedStyle(el);return [s.borderTopWidth,s.borderTopStyle,s.borderTopColor,s.borderRadius,s.outlineStyle,s.boxShadow]});
 assert.deepEqual(hover,['1px','solid',primary,'8px','none','none']);
 pass('图片备注弹窗仅当前货号，备注一行，上传悬停单层规范边框');
 const drop=await page.evaluateHandle(()=>{const data=new DataTransfer();data.items.add(new File(['mock'],'sample.png',{type:'image/png'}));data.items.add(new File(['mock'],'second.png',{type:'image/png'}));return data;});
 await mediaDialog.locator('.image-upload-field').filter({has:page.getByLabel('上传面料大图')}).dispatchEvent('drop',{dataTransfer:drop});
 await drop.dispose();
 const bounds=await mediaDialog.boundingBox();
 const viewport=page.viewportSize();assert.ok(bounds&&viewport&&Math.abs(bounds.x+bounds.width/2-viewport.width/2)<2&&Math.abs(bounds.y+bounds.height/2-viewport.height/2)<2);
 // Returning from an external file chooser must not dismiss the editor.
 await page.mouse.click(10,10);
 await mediaDialog.dispatchEvent('cancel',{cancelable:true});
 assert.ok(await mediaDialog.isVisible());
 const cards=mediaDialog.locator('.prd-image-preview');
 await cards.nth(1).waitFor();
 async function checkToolsBelow(){
  for(const card of await mediaDialog.locator('.prd-image-card').all()){
   assert.ok(await card.evaluate(el=>{const p=el.querySelector('.prd-image-preview').getBoundingClientRect(),t=el.querySelector('.image-upload-tools').getBoundingClientRect();return t.top>=p.bottom-1&&Math.abs(t.right-p.right)<=8&&t.width>0&&t.height>0;}),'image controls must be outside and below the preview, right aligned');
  }
 }
 await checkToolsBelow();
 await cards.nth(1).dragTo(cards.first());
 await mediaDialog.getByRole('button',{name:'删除第2张图片'}).click();
 await page.getByLabel('上传面料大图').setInputFiles(file);
 await cards.nth(1).waitFor();
 await mediaDialog.locator('input[type=file][aria-label="更换第2张图片"]').setInputFiles(file);
 for(const label of ['面料细节图','成衣效果图']){
  await page.getByRole('tab',{name:new RegExp(label)}).click();
  await page.getByLabel('上传'+label).setInputFiles(file);
  await cards.first().waitFor();
  await checkToolsBelow();
 }
 await page.getByLabel('产品备注').fill('配色二');
 await mediaDialog.getByRole('button',{name:'完成',exact:true}).click();
 await mediaDialog.waitFor({state:'detached'});
 await editRow(3);
 assert.equal(await page.getByLabel('产品备注').inputValue(),'');
 assert.equal(await cards.count(),0);
 await mediaDialog.getByRole('button',{name:'完成',exact:true}).click();
 await editRow(2);assert.equal(await page.getByLabel('产品备注').inputValue(),'配色二');
 await mediaDialog.getByRole('button',{name:'完成',exact:true}).click();
 await page.getByRole('button',{name:'保存产品',exact:true}).click();
 const payload=JSON.parse(await page.locator('html').getAttribute('data-payload'));
 assert.deepEqual(payload.details[0].images.fabricDisplay.map(id=>id.slice(-2)),['02','04']);
 assert.deepEqual(payload.details.map(d=>[d.colorwayId,d.remark,d.images.fabricDisplay.length,d.images.detail.length,d.images.aiEffect.length]),[['2','配色二',2,1,1]]);
 pass('整批只显示一行表头，三类图片和备注仅绑定所选货号');
 await page.getByRole('button',{name:'新增产品',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-posts'),'1');pass('上限错误恢复后20项仍可预览并一次提交成功（模拟API）');
 assert.deepEqual(errors,[]);
}catch(e){errors.push(String(e.stack??e));console.error(e);process.exitCode=1;}
finally{await fs.writeFile(path.join(out,'browser-evidence.json'),JSON.stringify({checks,errors},null,2));await browser.close();}
