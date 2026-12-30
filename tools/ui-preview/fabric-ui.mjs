// node tools/ui-preview/fabric-ui.mjs [--list [query] | --check | --serve]
// Bundle only the gallery. The offline copy never contacts application APIs.
import {catalog} from './fabric-ui-catalog.mjs';
import {mkdir,writeFile,readFile,rename} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [mode,query='']=process.argv.slice(2);
if(mode==='--list'){
 const labels={project:'业务组件',component:'基础组件',example:'业务示例',tokens:'设计变量'};
 const rows=catalog.flatMap(group=>group.items.map(([id,name])=>
   [labels[group.kind],group.title,id,name].join(' / ')));
 console.log(rows.filter(row=>row.toLowerCase().includes(query.trim().toLowerCase())).join('\n')||'未找到匹配项');
 process.exit(0);
}
if(mode&&mode!=='--serve'&&mode!=='--check')throw Error('Use --list [query], --serve, --check, or no arguments for offline build');
const {build}=await import('vite');
const dir='artifacts/fabric-ui-desktop';
await mkdir(dir,{recursive:true});
const {output}=await build({logLevel:'error',build:{write:false,copyPublicDir:false,
 rollupOptions:{input:resolve('tools/ui-preview/entries/fabric-ui.html'),output:{inlineDynamicImports:true}}}});
const js=output.find(f=>f.type==='chunk'&&f.isEntry).code;
const css=output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n');
const shell=await readFile('tools/ui-preview/entries/fabric-ui.html','utf8');
const html=shell.replace('</head>',()=>'<style>'+css+'</style></head>').replace(/<script type="module".*?<\/script>/,
 ()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
const file=dir+'/Fabric-UI.html';
const checking=mode==='--check';
async function publishPreview(){
 const tmp=file+'.'+process.pid+'.tmp';
 await writeFile(tmp,html);
 await rename(tmp,file);
 console.log('Ready: '+file);
}
if(!checking)await publishPreview();
if(mode==='--serve'||checking){
 const server=createServer(async(req,res)=>{
  if(req.url!=='/'&&req.url!=='/Fabric-UI.html'){res.writeHead(404);res.end();return;}
  try{
   const body=checking?html:await readFile(file);
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Fabric-Preview':'desktop'});res.end(body);
  }catch{res.writeHead(503);res.end();}
 });
 try{
  await new Promise((ok,reject)=>server.once('error',reject).listen(checking?0:52973,'127.0.0.1',ok));
 }catch(error){
  if(checking||error.code!=='EADDRINUSE')throw error;
  const address='http://127.0.0.1:52973/';
  const response=await fetch(address,{redirect:'error',signal:AbortSignal.timeout(3000)});
  if(response.headers.get('X-Fabric-Preview')!=='desktop'||await response.text()!==html)throw error;
  console.log('Reused: '+address);
  process.exit(0);
 }
 const url='http://127.0.0.1:'+server.address().port+'/';
 console.log(url);
 if(checking){
  let browser;
  try{
   const {chromium}=await import('playwright');
   browser=await chromium.launch({channel:'msedge'});
   const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
   const errors=[],checks=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'))errors.push(r.url())});
   p.setDefaultTimeout(4000);
   const button=name=>p.getByRole('button',{name,exact:true});
   const visit=async name=>p.locator('aside nav').getByRole('button',{name:new RegExp(name)}).click();
   const shot=name=>p.screenshot({path:dir+'/'+name+'.png'});
   await p.goto(url);await button('保存').waitFor();
   await shot('buttons');
   assert.equal(await p.locator('button:disabled').count()>=3,true);
   await button('保存').click();assert(await button('保存中').isDisabled());
   await button('查看统计规则').focus();await p.getByRole('tooltip').waitFor();
   await p.keyboard.press('Escape');assert.equal(await p.getByRole('tooltip').count(),0);
   checks.push('操作、加载锁定、键盘提示');
   await visit('输入与选择');const search=p.getByLabel('搜索面料');
   await search.fill('G0909');assert(!await p.locator('.suggest').innerText().then(t=>t.includes('G0315')));
   await button('清空搜索').click();assert(await search.evaluate(el=>el===document.activeElement));
   assert.equal(await search.evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
   await shot('inputs');await p.getByLabel('客户名称').fill('测试');
   assert.equal(await p.getByRole('alert').count(),0);
   await p.getByText('只看已选').click();assert(await p.getByLabel('只看已选').isChecked());
   checks.push('搜索清空、单层焦点、字段校验、勾选');
   const date=p.locator('.fu-date-trigger');
   await date.click();
   const month=p.getByLabel('显示月份');
   await month.fill('2028-02');
   await button('2028-02-29').click();assert(await button('确定').isDisabled());
   await button('下个月').click();await button('2028-03-03').click();await shot('dates');
   await button('确定').click();assert.equal(await date.innerText(),'2028-02-29 至 2028-03-03');
   await date.click();await button('2028-02-19').click();await button('2028-02-14').click();
   await button('确定').click();assert.equal(await date.innerText(),'2028-02-14 至 2028-02-19');
   await date.click();await button('2028-02-20').click();await p.keyboard.press('Escape');
   assert.equal(await date.innerText(),'2028-02-14 至 2028-02-19');
   await date.click();await button('2028-02-20').click();await button('2028-02-20').click();
   await button('确定').click();assert.equal(await date.innerText(),'2028-02-20');
   await date.click();await button('清空日期').click();assert.equal(await date.innerText(),'选择起止日期');
   checks.push('同一日历跨月、闰日、逆序、取消、单日、清空');
   await visit('弹窗与导航');await button('编辑备注').click();await p.getByRole('textbox',{name:'选样备注',exact:true}).fill('待保存');
   await p.keyboard.press('Escape');await p.getByRole('dialog').waitFor({state:'hidden'});
   await p.waitForFunction(()=>document.activeElement?.textContent==='编辑备注');
   await button('筛选面料').click();await p.getByLabel('面料品名').selectOption({label:'人丝乔其'});
   await button('应用筛选').click();assert((await p.locator('#Drawer').innerText()).includes('人丝乔其'));
   await p.getByRole('tab',{name:'选样单'}).focus();await p.keyboard.press('ArrowRight');
   assert.equal(await p.getByRole('tab',{selected:true}).innerText(),'小程序待办');
   const top=p.getByRole('navigation',{name:'选样单分页顶部'}),bottom=p.getByRole('navigation',{name:'选样单分页底部'});
   await top.getByLabel('下一页').click();
   assert((await bottom.innerText()).includes('6–10'));
   await bottom.getByLabel('目标页码').fill('30');await bottom.getByText('跳转').click();
   assert((await top.innerText()).includes('146–149'));assert(await top.getByLabel('下一页').isDisabled());
   assert.equal(await p.locator('.order-sample tbody tr').count(),4);
   await top.getByLabel('目标页码').fill('3');await top.getByLabel('目标页码').press('Enter');
   assert((await bottom.innerText()).includes('11–15'));await p.locator('#Pagination').scrollIntoViewIfNeeded();await shot('pages');
   checks.push('弹层焦点返回、应用筛选、方向键、分页');
   await visit('选择客户');await button('选择客户').last().click();await p.getByLabel('搜索客户',{exact:true}).fill('杭州');
   await p.getByRole('button',{name:/江南服饰/}).click();await shot('picker');await button('确认选择').click();
   await button('更换客户').click();await p.getByRole('button',{name:/南风女装/}).click();await button('取消').click();
   assert((await p.locator('.customer strong').innerText())==='江南服饰');checks.push('客户搜索、整行选中、确认与撤销');
   await visit('设计变量');assert.equal(await p.locator('.tokens i').count(),12);await shot('palette');
   await visit('状态与反馈');await p.locator('#Badge').getByText('待验收').click();await button('需调整').click();
   await p.getByLabel('状态标签意见').fill('示例意见');await p.reload();await button('验收清单').click();
   assert((await p.getByRole('dialog').innerText()).includes('需调整'));
   const [download]=await Promise.all([p.waitForEvent('download'),button('导出记录').click()]);
   assert((await readFile(await download.path(),'utf8')).includes('示例意见'));
   await p.keyboard.press('Escape');await p.getByLabel('查找组件').fill('Button');await p.locator('aside nav button').first().click();
   await p.locator('#Button').getByText('用法').click();assert((await p.locator('pre').innerText()).includes('import'));
   await p.setViewportSize({width:1100,height:800});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   checks.push('变量、记录持久化、导出、组件查询与用法、桌面宽度');
   await button('验收清单').click();
   await p.locator('.record').filter({hasText:'输入框'}).click();
   await p.getByLabel('输入框意见').waitFor();
   await p.evaluate(()=>{location.hash='PatternTile'});
   await p.locator('#PatternTile').waitFor();
   const tiles=p.locator('#SampleProductTile');
   await tiles.locator('.sample-product-tile-image img').first().click();
   await tiles.getByText('本次已选 2 款').waitFor();
   await button('查看原图 G1206-01').click();await p.getByRole('dialog').waitFor();
   await p.keyboard.press('Escape');await tiles.locator('.sample-product-tile-image img').first().click();
   await tiles.locator('.sample-product-tile-image img').last().click();await tiles.getByText('本次已选 1 款').waitFor();
   await p.locator('#PatternTile img').first().evaluate(img=>img.decode());
   await p.evaluate(()=>window.scrollTo(0,0));await shot('tiles');
   await visit('图片与上传');
   await p.getByRole('tab',{name:'细节图'}).click();
   await p.locator('img.media-photo[alt="细节图"]').evaluate(img=>img.decode());
   await button('重试花型 示例 缩略图').click();
   await p.locator('img[alt="花型 示例 缩略图"]').evaluate(img=>img.decode());
   const upload=p.locator('#ImageUploadField input[type=file]');
   await upload.setInputFiles('tools/ui-preview/assets/miniapp/fabric-a.webp');
   await p.locator('img[alt="本地预览"]').evaluate(img=>img.decode());
   await button('移除图片').click();await p.locator('.image-upload-empty').waitFor();
   checks.push('图块选择、取消、防重复、大图退出、图片切换、重试和本地上传移除');
   for(const group of catalog){
    await visit(group.title);
    for(const [id] of group.items){
     const card=p.locator('article#'+id);
     assert(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),id);
     assert(await card.locator('.play').isVisible(),id);
     const usage=card.getByText('用法',{exact:true});
     if(await usage.getAttribute('aria-expanded')!=='true')await usage.click();
     assert((await card.locator('pre').innerText()).trim(),id);
    }
   }
   checks.push('目录逐项核对示例和用法');
   assert.deepEqual(errors,[]);
   await publishPreview();
   const offline=await browser.newPage({viewport:{width:1280,height:850}});
   offline.setDefaultTimeout(4000);
   offline.on('pageerror',e=>errors.push(e.message));
   await offline.context().setOffline(true);
   await offline.goto(pathToFileURL(resolve(dir,'Fabric-UI.html')).href);
   await offline.getByRole('button',{name:'保存',exact:true}).waitFor();
   await offline.locator('aside nav button').filter({hasText:'选择客户'}).click();
   await offline.locator('.customer button').click();
   await offline.getByRole('dialog').waitFor();
   checks.push('清单跳转、离线打开及客户弹窗');
   assert.deepEqual(errors,[]);await writeFile(dir+'/checks.json',JSON.stringify({checks,errors,previewSha256s:[createHash('sha256').update(html).digest('hex')]}));
   console.log(checks);
  }finally{await browser?.close();server.close()}
 }
}
