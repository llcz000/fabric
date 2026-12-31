// Isolated React review with memory-only data; never starts server.ts.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {build} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),port=52985,base='http://127.0.0.1:'+port;
const dir=path.join(root,'artifacts/product-master-ui/qa/query-v2',process.argv.includes('--release')?'run':'');
const site=path.join(dir,'site');
await mkdir(dir,{recursive:true});
const checks=[],screens=[];let browser,page;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label){const start=Date.now();while(Date.now()-start<15000){if(await fn())return;await sleep(100);}throw Error('Timeout: '+label);}
const js=expression=>page.evaluate(expression);
const click=text=>page.getByRole('button',{name:text,exact:true}).or(page.getByRole('menuitem',{name:text,exact:true})).first().click({timeout:5000});
const fill=(name,value,select=false)=>select?page.locator('select[name="'+name+'"]').selectOption(value):page.locator('input[name="'+name+'"]').fill(value);
async function check(expression,name){if(!await js(expression))throw Error('Check failed: '+name);checks.push(name);}
async function ready(){await until(()=>js(`Boolean(document.querySelector('section[aria-label="V2单据查询工作区"] > footer'))`),'query ready');}
async function snap(name){await page.screenshot({path:path.join(dir,name+'.png')});screens.push(name+'.png');}
if(!process.argv.includes('--serve-built')&&!process.argv.includes('--test-built'))await build({configFile:path.join(root,'vite.config.ts'),base:'./',build:{outDir:site,emptyOutDir:true,copyPublicDir:false,
 rollupOptions:{input:path.join(root,'tools/ui-review/entries/product-master-v2-review.html')}}});
const server=createServer(async(req,res)=>{
 try{const pathname=decodeURIComponent(new URL(req.url??'/',base).pathname).replace(/^\/+/,''),file=path.resolve(site,pathname||'tools/ui-review/entries/product-master-v2-review.html');
  if(!file.startsWith(site+path.sep)){res.writeHead(403);res.end();return;}
  const bytes=await readFile(file);res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8','cache-control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not found');}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
if(process.argv.includes('--serve-only')||process.argv.includes('--serve-built')){
 console.log('Isolated preview: '+base+'/tools/ui-review/entries/product-master-v2-review.html?view=documents');
}else try{
 const start=performance.now();
 browser=await chromium.launch({...(process.env.FABRIC_QA_BROWSER?{executablePath:process.env.FABRIC_QA_BROWSER}:{channel:'msedge'}),headless:true,timeout:20000});
 const launched=performance.now();
 page=await browser.newPage({viewport:{width:1366,height:768}});
 page.setDefaultTimeout(6000);
 await page.route('https://fabric-review.invalid/pattern/**',route=>route.fulfill({path:path.join(root,'tools/ui-preview/assets/miniapp/fabric-a.webp'),contentType:'image/webp'}));
 await page.route('https://fonts.googleapis.com/**',route=>route.abort());
 await page.addInitScript(()=>{window.__reviewErrors=[];window.addEventListener('error',e=>window.__reviewErrors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__reviewErrors.push(String(e.reason)));});
 await page.goto(base+'/tools/ui-review/entries/product-master-v2-review.html?view=documents');await ready();
 await page.locator('.dq').evaluate(el=>el.scrollIntoView());
 const rendered=performance.now();await snap('desktop-default');
 await click('统计口径');await page.getByRole('tooltip').waitFor();await page.keyboard.press('Escape');
 await check(`document.querySelector('section[aria-label="V2单据查询工作区"] > footer').textContent.includes('共 28 张')`,'sales sees own 28 documents');
 await click('更多操作');await click('确认删除');await click('取消');
 await click('更多操作');await click('复制为新单');await click('取消');
 await check(`[...document.querySelectorAll('.dq-search input')].length===3&&[...document.querySelectorAll('.dq-search input')].every(i=>i.autocomplete==='off'&&getComputedStyle(i).borderTopWidth==='0px'&&getComputedStyle(i.parentElement).borderTopWidth==='1px')`,'three single-border search fields disable autocomplete');
 await check(`(()=>{const row=document.querySelector('.dq-actions [data-row-actions]');const icons=[...row.querySelectorAll('button.fu-icon')];return icons.length===3&&icons.every(b=>b.querySelector('svg')&&b.textContent.trim()===''&&b.getAttribute('aria-label')&&getComputedStyle(b).borderTopColor==='rgba(0, 0, 0, 0)'&&b.offsetWidth>=40)})()`,'desktop actual row uses three borderless named icon controls');
 await fill('settled','false',true);await ready();
 const pending=page.locator('tbody select.dq-settlement').first();
 const changedNo=await pending.getAttribute('aria-label');
 await pending.selectOption('true');
 await until(()=>js(`![...document.querySelectorAll('tbody select.dq-settlement')].some(s=>s.getAttribute('aria-label')===${JSON.stringify(changedNo)})&&!document.querySelector('.dq-loading')`),'settled row leaves unpaid list');
 await fill('settled','true',true);await ready();
 const paid=page.getByLabel(changedNo,{exact:true});
 await paid.selectOption('false');
 await until(()=>js(`![...document.querySelectorAll('tbody select.dq-settlement')].some(s=>s.getAttribute('aria-label')===${JSON.stringify(changedNo)})&&!document.querySelector('.dq-loading')`),'unpaid row leaves paid list');
 await fill('settled','',true);await ready();
 await click('日期范围');await click('近7天');await ready();
 await check("document.querySelectorAll('.dq-chips button').length===1",'date preset applies one range');
 await click('日期范围');await page.getByLabel('显示月份').fill('2026-09');
 await click('2026-09-30');await click('后一个月');await click('2026-10-16');await snap('desktop-calendar');await click('确定');await ready();
 await check("document.querySelector('.dq-chips').textContent.includes('2026-09-30 至 2026-10-16')",'cross-month inclusive date range');
 await click('日期范围');await click('2026-09-21');await page.keyboard.press('Escape');
 await check("document.querySelector('.dq-chips').textContent.includes('2026-09-30 至 2026-10-16')",'escape discards unfinished range');
 await page.locator('.dq-chips button').first().click();await ready();
 await check("document.querySelectorAll('.dq-chips button').length===0",'remove both boundaries together');
 const topPager=page.getByRole('navigation',{name:'单据列表顶部分页',exact:true});
 const jump=topPager.getByLabel('目标页码');
 await jump.fill('3');await topPager.getByRole('button',{name:'跳转'}).click();await page.getByText('请输入 1–2 之间的整数页码').waitFor();
 await jump.fill('2');await jump.press('Enter');await ready();
 await check("document.querySelector('.dq>footer').textContent.includes('第 2 / 2 页')",'page jump by enter');
 await jump.fill('1');await topPager.getByRole('button',{name:'跳转'}).click();await ready();
 await check("document.querySelector('.dq>footer').textContent.includes('第 1 / 2 页')",'page jump by button');
 await click('下一页');await ready();await check(`document.querySelector('section[aria-label="V2单据查询工作区"] > footer').textContent.includes('第 2 / 2 页')`,'server next page');
 await fill('productNo','P001');await fill('productName','轻薄雪纺');await click('查询');await ready();
 await check(`document.body.textContent.includes('没有符合条件的单据')`,'criteria must match the same line; split-line false match excluded');
 await fill('productName','棉麻布');await click('查询');await ready();
 await check(`document.querySelector('section[aria-label="V2单据查询工作区"] > footer').textContent.includes('第 1 / 2 页')`,'new search resets page');
 await page.locator('.dq-no').first().click();await until(()=>js(`Boolean(document.querySelector('section[aria-label="命中明细"] .dq-line'))`),'matching detail');
 await check(`document.querySelector('section[aria-label="命中明细"]').textContent.includes('P001')&&!document.querySelector('section[aria-label="命中明细"]').textContent.includes('P002')`,'drawer starts with matching lines only');
 await until(()=>js("Boolean(document.querySelector('.dq-thumb img')?.naturalWidth)"),'thumbnail');
 await check("document.querySelector('.dq-line img').naturalWidth>0&&document.querySelector('.dq-body').textContent.includes('200.00')&&document.querySelector('.dq-body').textContent.includes('600.00')",'authorized thumbnail with matched and whole amounts');
 await snap('desktop-matching');
 await click('整单明细');await until(()=>js("document.querySelector('.dq-drawer').textContent.includes('P002')"),'whole order');
 await check("document.querySelector('.dq-body').textContent.includes('暂无图片')",'missing image keeps second line readable');
 await click('关闭详情');
 await page.locator('.dq-drawer').waitFor({state:'detached'});await check("document.activeElement.matches('.dq-no')",'drawer restores focus');
 await snap('desktop-list');
 await js('window.scrollTo(0,450)');await snap('desktop-details');await js('window.scrollTo(0,0)');
 await click('预览 / Excel');await until(()=>js(`Boolean(document.querySelector('[data-v2-print-sheet]'))&&!document.body.textContent.includes('正在读取打印资料')`),'saved preview');
 await check(`document.body.textContent.includes('Fabric 演示公司')&&document.body.textContent.includes('P002')`,'saved preview uses corrected V2 route and whole saved document');
 await click('返回查询');await click('编辑单据');
 await until(()=>js(`Boolean(document.querySelector('section[aria-label="V2单据编辑工作区"]'))&&!document.body.textContent.includes('正在读取V2单据')`),'saved edit');
 await check(`document.querySelector('section[aria-label="V2单据编辑工作区"]').textContent.includes('P001')`,'editor loads the same document via actual V2 resource URL');
 await click('返回');await click('下一次查询失败');await click('查询');
 await until(()=>js(`Boolean(document.querySelector('section[aria-label="V2单据查询工作区"] [role="alert"]'))`),'query failure');
 await check(`!document.querySelector('section[aria-label="V2单据查询工作区"] tbody')`,'failed paired request clears old private rows');
 await click('重试查询');await ready();
 await click('定金单');await ready();await check(`document.querySelector('select[name="settled"]').disabled`,'deposit disables settlement filter');
 await click('查询');await ready();await check(`!document.querySelector('tbody').textContent.includes('已结清')`,'deposit has no settlement mark');
 await js(`(()=>{const e=document.querySelector('select[aria-label="每页单据数"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'50');e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await ready();
 await js(`(()=>{const e=document.querySelector('select[aria-label="查询演示角色"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'admin');e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await ready();
 await check(`document.querySelector('section[aria-label="V2单据查询工作区"] > footer').textContent.includes('共 29 张')`,'admin scope includes other owner');
 await check(`document.querySelector('select[aria-label="每页单据数"]').value==='20'&&!document.querySelector('.dq>footer [aria-label="下一页"]').disabled`,'retained component resets page size and preserves access to rows 21-29 on role/API change');
 await fill('customer','演示客户乙');await click('查询');await ready();await check(`document.querySelector('section[aria-label="V2单据查询工作区"] > footer').textContent.includes('共 1 张')`,'admin can query another owner customer');
 await js(`(()=>{const e=document.querySelector('select[aria-label="查询演示角色"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'sales');e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await ready();
 await check(`!document.querySelector('section[aria-label="V2单据查询工作区"]').textContent.includes('演示客户乙')`,'role switch clears prior scope');
 await fill('productNo','P001');await click('查询');await ready();
 await page.setViewportSize({width:360,height:844});
 await check(`document.documentElement.scrollWidth<=360`,'360px page has no outer horizontal overflow');await page.locator('.dq').evaluate(el=>el.scrollIntoView());await snap('mobile-query');
 await click('日期范围');await snap('mobile-calendar');
 await check("document.querySelector('.dq-calendar').scrollWidth<=document.querySelector('.dq-calendar').clientWidth",'mobile calendar fits');
 await page.keyboard.press('Escape');
 await check("(()=>{const row=document.querySelector('.dq-actions [data-row-actions]');const icons=[...row.querySelectorAll('button.fu-icon')];return icons.length===3&&icons.every(b=>b.querySelector('svg')&&b.textContent.trim()===''&&b.getAttribute('aria-label')&&getComputedStyle(b).borderTopColor==='rgba(0, 0, 0, 0)'&&b.offsetWidth>=44&&b.offsetHeight>=44)})()",'mobile actual row uses three named borderless 44px icons');
 await page.locator('.dq-no').first().evaluate(el=>el.scrollIntoView({block:'center'}));await snap('mobile-results');
 await js("document.querySelector('.dq-no').click()");
 await until(()=>js("Boolean(document.querySelector('.dq-line'))"),'mobile drawer');
 await check("document.querySelector('.dq-drawer').scrollWidth<=360",'360px detail fits');await snap('mobile-detail');
 await check(`window.__reviewErrors.length===0`,'no browser runtime errors');
 await writeFile(path.join(dir,'report.json'),JSON.stringify({url:base+'/tools/ui-review/entries/product-master-v2-review.html?view=documents',checks,errors:await js('window.__reviewErrors'),screens,realMySQL:false,formalApp:false,userUIAccepted:false},null,2));
 console.log(JSON.stringify({launchMs:Math.round(launched-start),pageMs:Math.round(rendered-launched),checksMs:Math.round(performance.now()-rendered),checks:checks.length,screens,report:path.join(dir,'report.json')}));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
