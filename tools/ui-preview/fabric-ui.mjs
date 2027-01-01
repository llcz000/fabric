// node tools/ui-preview/fabric-ui.mjs [--list [query] | --check | --serve]
// Bundle only the gallery. The offline copy never contacts application APIs.
import {normalize,ids,revision,effective} from './fabric-ui-reviews.mjs';
import {catalog} from './fabric-ui-catalog.mjs';
import {mkdir,writeFile,readFile,rename} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [mode,query='']=process.argv.slice(2);
const requested=mode==='--check'&&query?new Set(query.split(',')):null;
if(requested&&[...requested].some(id=>!ids.includes(id)))throw Error('Unknown component ID in --check: '+query);
const want=title=>!requested||catalog.find(group=>group.title===title)?.items.some(([id])=>requested.has(id));
if(mode==='--list'){
 const labels={p0:'P0',p1:'P1',project:'业务组件',component:'基础组件',example:'业务示例',tokens:'设计变量'};
 const {templates}=await import('./workspace-templates.mjs');
 const rows=catalog.flatMap(group=>group.items.map(([id,name])=>
   [labels[group.kind],group.title,id,name,'v'+revision(id),'桌面基准：'+effective({},id),group.kind==='component'?'公共导出':'核对业务实现或示例'].join(' / ')));
 rows.push(...templates.map(t=>['页面模板',t.title,t.source,t.route].join(' / ')));
 const key=query.trim().toLowerCase();
 const rowActionIds=['IconButton','Tooltip','ActionMenu','RowActions'];
 const rowQuery=/行操作|操作列|操作按钮|表格操作|图标按钮|rowactions/.test(key);
 console.log(rows.filter(row=>row.toLowerCase().includes(key)||(rowQuery&&rowActionIds.includes(row.split(' / ')[2]))).join('\n')||'未找到匹配项');
 process.exit(0);
}
if(mode&&mode!=='--serve'&&mode!=='--check')throw Error('Use --list [query], --serve, --check, or no arguments for offline build');
const {build}=await import('vite');
// The desktop gallery can be embedded in a narrow pane. Reuse the desktop
// declarations without changing the application's breakpoint or phone samples.
const {default:postcss}=await import('postcss');
const source=postcss.parse(await readFile('src/components/ui/fabric/fabric.css','utf8'));
const paletteRules=[];
source.walkRules(':root:not([data-fu-warm])',rule=>{
 if(rule.nodes.some(d=>d.prop==='--fu-primary'))paletteRules.push(rule);
});
assert.equal(paletteRules.length,1,'Expected one shared desktop palette');
const galleryPalette=paletteRules[0].clone({selector:':root[data-mist]'});
const dir=requested?'artifacts/fabric-ui-desktop/selfcheck':'artifacts/fabric-ui-desktop';
await mkdir(dir,{recursive:true});
const {output}=await build({logLevel:'error',build:{write:false,copyPublicDir:false,
 rollupOptions:{input:resolve('tools/ui-preview/entries/fabric-ui.html'),output:{inlineDynamicImports:true}}}});
const js=output.find(f=>f.type==='chunk'&&f.isEntry).code;
const css=output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')+
 '\n@media screen and (width < 1024px){'+galleryPalette.toString()+'}';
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
 const {DatabaseSync}=await import('node:sqlite');
 if(!checking)await mkdir('.local',{recursive:true});
 const db=new DatabaseSync(checking?':memory:':'.local/fabric-ui-desktop.sqlite');
 db.exec("CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, state TEXT, note TEXT, version INTEGER, seq INTEGER)");
 const read=db.prepare('SELECT * FROM reviews');
 const seed=db.prepare('INSERT OR IGNORE INTO reviews VALUES(?,?,?,?,1)');
 const write=db.prepare('UPDATE reviews SET state=?, note=?, version=?, seq=seq+1 WHERE id=? AND seq=?');
 function respond(payload){
  if(payload?.action==='open'){
   const legacy=normalize(payload.legacy);
   for(const [id,r] of Object.entries(legacy))seed.run(id,r.state,r.note,r.version);
   return Object.fromEntries(read.all().map(({id,...r})=>[id,r]));
  }
  const {id,seq,record}=payload;
  const r=normalize({[id]:record})[id];
  if(!ids.includes(id)||!r||!Number.isSafeInteger(seq)||r.version<1||r.version>revision(id))return null;
  const result=seq===0?seed.run(id,r.state,r.note,r.version):write.run(r.state,r.note,r.version,id,seq);
  return result.changes?{seq:seq+1}:null;
 }
 const server=createServer(async(req,res)=>{
  if(req.url==='/reviews'){
   const host='127.0.0.1:'+server.address().port;
   if(req.method!=='POST'||req.headers.host!==host||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'){
    res.writeHead(403);res.end();return;
   }
   try{
    const chunks=[];let bytes=0;
    for await(const chunk of req){bytes+=chunk.length;if(bytes>2097152)throw Error('Oversized');chunks.push(chunk)}
    const data=respond(JSON.parse(Buffer.concat(chunks).toString()));
    res.writeHead(data?200:409,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
   }catch{res.writeHead(400);res.end()}
   return;
  }
  if(req.url!=='/'&&req.url!=='/Fabric-UI.html'){res.writeHead(404);res.end();return;}
  try{
   const body=checking?html:await readFile(file);
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Fabric-Preview':'desktop','X-Fabric-Reviews':'4'});res.end(body);
  }catch{res.writeHead(503);res.end();}
 });
 try{
  await new Promise((ok,reject)=>server.once('error',reject).listen(checking?0:52973,'127.0.0.1',ok));
 }catch(error){
  if(checking||error.code!=='EADDRINUSE')throw error;
  const address='http://127.0.0.1:52973/';
  const response=await fetch(address,{redirect:'error',signal:AbortSignal.timeout(3000)});
  if(response.headers.get('X-Fabric-Reviews')!=='4'||response.headers.get('X-Fabric-Preview')!=='desktop'||await response.text()!==html)throw error;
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
   const demo=id=>p.locator('#'+id+' .play');
   await p.addInitScript(()=>{if(!localStorage.getItem('fabric-ui:desktop:0.1'))localStorage.setItem('fabric-ui:desktop:0.1',JSON.stringify({Button:{state:'通过',note:'旧版意见'}}))});
   await p.goto(url);await button('保存').waitFor();
   // Check the default entry even for a single-component check.
   const theme=()=>p.evaluate(()=>{
    const css=getComputedStyle(document.documentElement);
    return ['primary','selected','page','nav','border'].map(key=>css.getPropertyValue('--fu-'+key).trim());
   });
   const baseline=['#143f6b','#e3effb','#ffffff','#e6eff7','#cbd8e5'];
   assert.deepEqual(await theme(),baseline);
   assert.equal(await button('保存').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(20, 63, 107)');
   checks.push('桌面默认主题、主操作实色及选中、页面、导航、边框变量');
   if(want('按钮与操作')){
   await shot('buttons');
   assert.equal(await p.locator('button:disabled').count()>=3,true);
   await button('保存').click();assert(await button('保存中').isDisabled());
   const info=button('查看统计规则');
   await info.evaluate(el=>{el.closest('.fu-tip').style.overflow='hidden';});
   await info.focus();const tip=p.getByRole('tooltip');await tip.waitFor();
   assert.equal(await info.getAttribute('title'),null);
   assert.equal(await p.locator('.fu-tip [role=tooltip]:popover-open').count(),1);
   assert(await tip.evaluate(el=>{
    const r=el.getBoundingClientRect();el.style.pointerEvents='auto';
    try{return document.elementFromPoint(r.x+r.width/2,r.y+6)===el&&document.elementFromPoint(r.x+r.width/2,r.bottom-6)===el;}
    finally{el.style.pointerEvents='';}
   }));
   await p.keyboard.press('Escape');assert.equal(await p.getByRole('tooltip').count(),0);
   await info.evaluate(el=>{el.closest('.fu-tip').style.overflow='';});
   checks.push('操作、加载锁定、键盘提示、独立浮层无裁切与重复 title');
   }
   if(want('输入与选择')){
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
   }
   if(want('弹窗与导航')){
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
   }
   if(want('选择客户')){
   await visit('选择客户');await button('选择客户').last().click();await p.getByLabel('搜索客户',{exact:true}).fill('杭州');
   await p.getByRole('button',{name:/江南服饰/}).click();await shot('picker');await button('确认选择').click();
   await button('更换客户').click();await p.getByRole('button',{name:/南风女装/}).click();await button('取消').click();
   assert((await p.locator('.customer strong').innerText())==='江南服饰');checks.push('客户搜索、整行选中、确认与撤销');
   }
   if(want('设计变量')||want('状态与反馈')){
   await visit('设计变量');
   const tokens=p.locator('#Tokens .tokens');
   assert.equal(await tokens.locator('i').count(),16);
   await tokens.getByText('深海蓝 · 主操作').waitFor();
   await shot('palette');
   assert.equal(await p.locator('.theme-link').count(),0);
   assert.deepEqual(await theme(),baseline);
   assert.deepEqual(ids.filter(id=>effective({},id)!=='通过'),[]);
   for(const id of ['TagMultiSelect','ColorFilter'])assert.equal(effective({[id]:{state:'通过',version:revision(id)-1}},id),'通过');
   assert.equal(effective({TagMultiSelect:{state:'通过',version:3}},'TagMultiSelect'),'通过');
   assert.equal(effective({DetailGroup:{state:'通过',version:1}},'DetailGroup'),'通过');
   for(const id of ['RadioGroup','Disclosure'])assert.equal(effective({},id),'通过');
   assert.equal(effective({},'Button',2),'修改后待复验');
   assert.equal(effective({},'PatternTile',2),'通过');
   assert.equal(effective({},'PatternTile',3),'修改后待复验');
   assert.equal(effective({},'ImageUploadField',3),'通过');
   assert.equal(effective({},'UnreviewedExample'),'新增待验收');
   assert.equal(effective({ColorFilter:{state:'需调整',version:4}},'ColorFilter'),'需调整');
   assert.equal(effective({PatternTile:{state:'通过',version:1}},'PatternTile',2),'修改后待复验');
   await p.getByText('已保存到本机项目').waitFor();
   await visit('状态与反馈');await p.locator('#Badge .rating').filter({hasText:'通过'}).click();await button('需调整').click();
   await p.getByLabel('状态标签意见').fill('示例意见');await p.getByText('已保存到本机项目').waitFor();await p.reload();await p.getByText('已保存到本机项目').waitFor();await button('验收清单').click();
   assert((await p.getByRole('dialog').innerText()).includes('需调整'));
   const [download]=await Promise.all([p.waitForEvent('download'),button('导出记录').click()]);
   assert((await readFile(await download.path(),'utf8')).includes('示例意见'));
   await p.keyboard.press('Escape');await p.getByLabel('查找组件').fill('Button');await p.locator('aside nav button').first().click();
   await p.locator('#Button').getByText('用法').click();assert((await p.locator('pre').innerText()).includes('import'));
   await p.setViewportSize({width:1100,height:800});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const clean=await browser.newPage();
   await clean.goto(url+'#Badge');await clean.getByText('已保存到本机项目').waitFor({timeout:4000});
   await clean.locator('#Badge .rating').click();
   assert.equal(await clean.getByLabel('状态标签意见').inputValue(),'示例意见');
   await clean.locator('aside nav button').filter({hasText:'按钮与操作'}).click();
   await clean.locator('#Button .rating').click();
   assert.equal(await clean.getByLabel('按钮意见',{exact:true}).inputValue(),'旧版意见');
   await clean.close();
   checks.push('空浏览器恢复状态与意见、按组件版本复验');
   checks.push('变量、记录持久化、导出、组件查询与用法、桌面宽度');
   }
   if(!requested){
   await button('验收清单').click();
   await p.locator('.record').filter({hasText:'输入框'}).click();
   await p.getByLabel('输入框意见').waitFor();
   }
   if(want('图块与选样')){
   await visit('图块与选样');
   await p.locator('#PatternTile').waitFor();
   const outside=async()=>{await p.mouse.click(8,8);await p.getByRole('dialog').waitFor({state:'hidden'})};
   await button('放大 G1206-01').click();await button('下一张配色').click();
   await p.getByRole('dialog').getByAltText('G1206-02').waitFor();
   await p.keyboard.press('ArrowLeft');await button('上一张配色').click();
   await p.getByRole('dialog').getByAltText('G1206-05').waitFor();await outside();
   const tiles=p.locator('#SampleProductTile');
   await tiles.locator('.sample-product-tile-image img').first().click();
   await tiles.getByText('本次已选 2 款').waitFor();
   await button('查看原图 G1206-01').click();await p.getByRole('dialog').waitFor();
   await p.getByRole('dialog').getByText('100% 人丝').waitFor();await outside();
   await button('查看产品花型 G1206-01').click();await shot('product-info');
   await button('添加产品').click();await button('移除产品').click();await outside();
   await tiles.locator('.sample-product-tile-image img').first().click();
   await tiles.locator('.sample-product-tile-image img').last().click();await tiles.getByText('本次已选 1 款').waitFor();
   await p.locator('#PatternTile img').first().evaluate(img=>img.decode());
   await p.evaluate(()=>window.scrollTo(0,0));await shot('tiles');
   }
   if(want('图片与上传')){
   await visit('图片与上传');
   await p.getByRole('tab',{name:'细节图'}).click();
   await p.locator('img.media-photo[alt="细节图"]').evaluate(img=>img.decode());
   await button('重试花型 示例 缩略图').click();
   await p.locator('img[alt="花型 示例 缩略图"]').evaluate(img=>img.decode());
   const upload=p.getByLabel('选择配色图片',{exact:true});
   await upload.setInputFiles('tools/ui-preview/assets/miniapp/fabric-a.webp');
   await p.locator('img[alt="本地预览"]').evaluate(img=>img.decode());
   for(const label of ['更换图片','移除图片'])assert.equal(await button(label).innerText(),'');
   await button('移除图片').click();await p.locator('#ImageUploadField .image-upload-empty:visible').waitFor();
   await button('多图上传').click();
   const drop=p.locator('#ImageUploadField .wb-files .image-upload-field');
   await drop.evaluate(el=>{
    const transfer=new DataTransfer();
    for(const name of ['a.gif','b.gif'])transfer.items.add(new File([Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='),c=>c.charCodeAt(0))],name,{type:'image/gif'}));
    el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
   });
   await p.locator('#ImageUploadField').getByText('共 2 张').waitFor();
   await button('清空图片').click();
   const multi=p.locator('#ImageUploadField .wb-files').locator('input[type=file]');
   await multi.setInputFiles(['tools/ui-preview/assets/miniapp/detail.webp','tools/ui-preview/assets/miniapp/look.webp']);
   await multi.setInputFiles([{name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('test')}]);
   await p.locator('#ImageUploadField .wb-files').getByRole('alert').waitFor();assert.equal(await p.locator('#ImageUploadField .wb-files').locator('img').count(),2);
   await button('清空图片').click();assert.equal(await p.locator('#ImageUploadField .wb-files').locator('img').count(),0);
   checks.push('图块选择、取消、防重复、大图退出、图片切换、重试和本地上传移除');
   }
   if(want('预览与筛选')){
   await visit('预览与筛选');
   await button('查看原图').click();await button('放大').click();await button('150%').click();
   await button('下一张').click();await p.locator('.wb-photo img[alt=G0393]').waitFor();await p.keyboard.press('Escape');
   await p.getByRole('combobox').fill('F002');await p.getByRole('option',{name:'选择面料 F002'}).click();
   await button('清除面料').waitFor();
   const fields=p.locator('#TagMultiSelect'),filter=p.locator('#ColorFilter');
   await p.setViewportSize({width:705,height:900});
   await p.goto(url+'#TagMultiSelect');
   await p.reload();
   await fields.locator('.rating').waitFor();
   for(const width of [705,1440]){
    await p.setViewportSize({width,height:900});
    assert.deepEqual(await theme(),baseline);
    for(const kind of ['topic','color']){
     const selected=fields.locator('[data-field='+kind+'] .fu-tag[aria-pressed=true]').first();
     assert.deepEqual(await selected.evaluate(el=>{
      const css=getComputedStyle(el);return [css.color,css.backgroundColor,css.borderTopColor];
     }),['rgb(20, 63, 107)','rgb(227, 239, 251)','rgb(20, 63, 107)']);
    }
   }
   checks.push('705 和 1440 宽度下题材与色系选中的文字、背景、边框');
   const chip=name=>fields.getByRole('button',{name,exact:true});
   await chip('几何图案').click();await fields.getByText('3 / 10').waitFor();
   const green=filter.getByRole('button',{name:'绿色',exact:true});
   await green.click();assert.equal(await green.getAttribute('aria-pressed'),'true');
   assert.equal(await filter.locator('input').count(),0);
   const style=el=>{const s=getComputedStyle(el);return [s.backgroundColor,s.color,s.borderRadius,s.height,s.padding,s.fontSize]};
   const entryGreen=fields.getByRole('button',{name:'绿色',exact:true});
   const hovered=await green.evaluate(style);
   await entryGreen.hover();
   assert.deepEqual(await entryGreen.evaluate(style),hovered);
   await p.mouse.move(0,0);
   assert.deepEqual(await green.evaluate(style),await entryGreen.evaluate(style));
   await filter.getByRole('button',{name:'清空',exact:true}).click();assert.equal(await green.getAttribute('aria-pressed'),'false');
   const colorField=fields.locator('[data-field=color]');
   for(const el of (await colorField.locator('[aria-pressed=false]').all()).slice(0,8).reverse())await el.click();
   await colorField.getByText('10 / 10').waitFor();
   assert.equal(await colorField.locator('[aria-pressed=false]:disabled').count(),2);
   await colorField.getByRole('button',{name:'清空',exact:true}).click();
   await colorField.getByText('0 / 10').waitFor();
   for(const [label,value] of [['题材','山茶花'],['颜色','水漾蓝']]){
    const field=fields.getByLabel('自定义'+label,{exact:true});
    if(label==='颜色')await fields.getByLabel('选择自定义色值').fill('#4488cc');
    await field.fill(' '+value+' ');await field.press('Enter');
    assert.equal(await chip(value).getAttribute('aria-pressed'),'true');
    if(label==='颜色')assert.equal(await chip(value).locator('.pattern-swatch').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(68, 136, 204)');
    await chip(value).click();await field.fill(value);await fields.locator(label==='颜色'?'[data-field=color]':'[data-field=topic]').getByRole('button',{name:'添加',exact:true}).click();
    assert.equal(await chip(value).count(),1);assert.equal(await chip(value).getAttribute('aria-pressed'),'true');
   }
   await shot('custom-tags');
   await visit('表格与批量');await visit('预览与筛选');
   for(const [label,value] of [['题材','山茶花'],['颜色','水漾蓝']]){
    await chip(value).click();await chip('移除自定义'+label+' '+value).click();assert.equal(await chip(value).count(),0);
   }
   checks.push('自定义题材与颜色、色值、回车、重名复用、切页保留与删除');
   await shot('selection');checks.push('缩放、原图切换、面料搜索、标签与色系多选');
   }
   if(want('表格与批量')){
   await visit('表格与批量');
   const table=demo('DataTable');
   await table.getByRole('button',{name:'选样次数'}).click();assert.equal(await table.locator('tbody tr').first().locator('td').nth(1).innerText(),'G0609');
   await table.getByLabel('筛选色系').selectOption('蓝色');await table.getByLabel('全选当前结果').check();
   await table.getByText('已选 2 款').waitFor();await shot('workbench');
   await table.getByText('批量移除').click();await table.getByText('没有符合条件的产品').waitFor();
   await table.getByText('恢复已移除').click();assert.equal(await table.locator('tbody tr').count(),2);
   await demo('FilterBar').getByLabel('筛选货号或品名').fill('G0315');assert.equal(await demo('FilterBar').locator('tbody tr').count(),1);
   assert.equal(await p.getByText('显示列').count(),0);
   for(const id of ['DataTable','FilterBar']){
    for(const selector of ['.fu-search input','select']){
     const control=demo(id).locator(selector);await control.focus();
     assert.equal(await control.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
    }
   }
   await demo('BatchActions').getByText('批量移除').click();assert.equal(await demo('BatchActions').locator('tbody tr').count(),2);
   checks.push('排序、筛选、限定全选、单层聚焦边框、批量移除与恢复');
   }
   if(want('操作与通知')){
   await visit('操作与通知');
   await button('移除面料').click();await button('取消').click();await button('移除面料').click();await button('确认移除').click();await demo('ConfirmDialog').getByText('已移除 G0315').waitFor();assert.equal(await button('撤销移除').count(),0);
   await button('模拟保存失败').click();await button('重试').click();await button('关闭通知').click();
   assert.equal(await button('更多操作').innerText(),'');await button('更多操作').click();
   const focusedMenu=()=>p.locator('[role=menuitem]:focus').innerText();
   assert.equal(await focusedMenu(),'置顶选样单');
   const menuWidths=await p.getByRole('menu').evaluate(el=>{
    const css=getComputedStyle(el),width=el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
    return Array.from(el.querySelectorAll('[role=menuitem]')).every(b=>Math.abs(b.getBoundingClientRect().width-width)<=1);
   });
   assert(menuWidths,'menu option fills the entire content width');
   await p.keyboard.press('ArrowDown');assert.equal(await focusedMenu(),'展开详情');
   await p.keyboard.press('Enter');assert((await demo('ActionMenu').innerText()).includes('江南服饰'));
   await button('列表').click();await p.getByRole('table',{name:'产品列表'}).waitFor();assert.equal(await p.locator('.wb-product-list tbody tr').count(),4);await shot('list');
   const rows=demo('RowActions');
   const row=name=>rows.getByRole('group',{name,exact:true});
   assert.equal(await rows.locator('tbody tr').count(),5);
   const controls=rows.locator('.fu-row-actions button');
   assert.equal(await controls.count(),15);
   assert(await controls.evaluateAll(nodes=>nodes.every(b=>b.matches('.fu-button.fu-icon')&&b.getAttribute('aria-label')&&b.querySelector('svg')&&b.offsetWidth===40&&b.offsetHeight===40)));
   assert(await controls.evaluateAll(nodes=>nodes.every(b=>b.getAttribute('data-variant')==='quiet'&&getComputedStyle(b).borderTopColor==='rgba(0, 0, 0, 0)')),'row icon buttons are visually borderless');
   await rows.getByRole('button',{name:'编辑',exact:true}).first().hover();
   assert.equal(await rows.getByRole('button',{name:'编辑',exact:true}).first().evaluate(b=>getComputedStyle(b).borderTopColor),'rgba(0, 0, 0, 0)');
   const edits=await rows.getByRole('button',{name:'编辑',exact:true}).evaluateAll(nodes=>nodes.map(n=>{
    const s=getComputedStyle(n);return [s.height,s.color,s.padding,s.fontSize].join('/');
   }));
   assert.equal(edits.length,4);assert.equal(new Set(edits).size,1);
   const exportAction=row('客户选样').getByRole('button',{name:'导出'});
   await exportAction.focus();
   await rows.getByRole('tooltip',{name:'导出'}).waitFor();
   await p.keyboard.press('Escape');
   await exportAction.click();
   await rows.getByText('选样单 SY-026 · 导出').waitFor();
   await button('单据列表更多操作').click();
   await p.keyboard.press('Escape');assert(await button('单据列表更多操作').evaluate(el=>document.activeElement===el));
   await rows.getByText('存在引用',{exact:true}).click();
   assert.equal(await row('单据列表').getByRole('button',{name:'单据列表更多操作'}).count(),0);
   await row('单据列表').getByRole('button',{name:'复制为新单'}).click();
   await rows.getByText('大货码单 XS-026 · 复制为新单').waitFor();
   const locked=row('面料库').getByRole('button',{name:'删除'});
   assert(await locked.isDisabled());
   await locked.hover();
   await rows.getByRole('tooltip',{name:'已有产品引用，不能删除'}).waitFor();
   assert.equal(await button('产品库更多操作').count(),0);
   await rows.getByRole('button',{name:'查看删除限制'}).click();
   await rows.getByText('该产品已有开单记录，不能删除。').waitFor();
   await rows.getByText('常规',{exact:true}).click();
   await rows.screenshot({path:dir+'/row-actions.png'});
   checks.push('五页行操作同款、受限状态、唯一菜单项直出及焦点恢复');
   for(const width of [360,390]){
    const phone=await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true});
    try{await phone.goto(url+'#mobile-row-actions');
     const area=phone.locator('#RowActions');await area.getByRole('group',{name:'面料库',exact:true}).waitFor();
     assert(await area.locator('.fu-row-actions button').evaluateAll(nodes=>nodes.length===15&&nodes.every(b=>b.offsetWidth>=44&&b.offsetHeight>=44&&getComputedStyle(b).borderTopColor==='rgba(0, 0, 0, 0)')));
     assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     await area.getByRole('group',{name:'面料库',exact:true}).getByRole('button',{name:'编辑',exact:true}).tap();
     await area.getByText('F002 · 人丝顺纡绉 · 编辑').waitFor();
     await area.getByRole('button',{name:'单据列表更多操作',exact:true}).tap();
     const menu=area.getByRole('menu');await menu.waitFor();
     assert(await menu.evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1;}));
     await menu.getByRole('menuitem',{name:'复制为新单'}).tap();
     await area.getByRole('group',{name:'产品库',exact:true}).getByRole('button',{name:'分享',exact:true}).tap();await area.getByText('G0315-1 · 水漾蓝 · 分享').waitFor();
     await phone.screenshot({path:dir+'/row-actions-phone-'+width+'.png',fullPage:true});
    }finally{await phone.close();}
   }
   checks.push('手机行操作44px无边框、触屏菜单及无横向溢出');
   checks.push('确认与取消、通知重试、菜单键盘操作、分段切换');
   }
   if(want('概览与图片')){
   await visit('概览与图片');await p.getByLabel('统计周期').selectOption('30');await demo('StatCard').getByText(/249/).waitFor();
   }
   if(want('选样与详情')){
   await visit('选样与详情');
   const radios=demo('RadioGroup').getByRole('radio');
   assert(await radios.nth(0).isChecked());assert(await radios.nth(2).isDisabled());
   await radios.first().press('ArrowRight');assert(await radios.nth(1).isChecked());
   await demo('RadioGroup').getByText('关联已有客户').click();assert(await radios.first().isChecked());
   const toggle=demo('Disclosure').locator('summary');
   await toggle.press('Enter');await demo('Disclosure').getByText('G0315-1').waitFor();
   await demo('DetailGroup').getByText('128 cm').waitFor();
   await demo('DetailGroup').getByText('—',{exact:true}).waitFor();
   await button('查看长备注').click();await demo('DetailGroup').getByText(/春夏连衣裙/).waitFor();
   await shot('sampling-controls');await button('恢复空备注').click();
   await toggle.press('Space');assert(!await demo('Disclosure').getByText('G0315-1').isVisible());
   checks.push('单选组键盘、禁用及文字切换，折叠区展开与收起，详情空值和长备注');
   }
   if(want('概览与图片')){
   await visit('概览与图片');await shot('overview');
   const pics=demo('ImageManager').locator('.wb-gallery>div');
   await pics.nth(2).dragTo(pics.first());
   assert.equal(await pics.first().locator('img').getAttribute('alt'),'细节图');
   await button('恢复默认图片').click();
   assert.equal(await button('设为主图').count(),0);
   await button('调整顺序 面料图 B').press('ArrowLeft');
   await pics.first().getByText('主图').waitFor();
   assert.equal(await pics.first().locator('img').getAttribute('alt'),'面料图 B');
   assert.equal(await button('移除 面料图 B').innerText(),'');
   await button('移除 面料图 B').focus();await p.getByRole('tooltip').filter({hasText:'移除图片'}).waitFor();
   await button('移除 面料图 B').click();
   assert.equal(await pics.first().locator('img').getAttribute('alt'),'面料图 A');
   await pics.first().getByText('主图').waitFor();
   await shot('image-manager');
   checks.push('周期、规格、主图顺序、批量上传与错误保留');
   }
   for(const group of catalog){
    if(!want(group.title))continue;
    await visit(group.title);
    for(const [id] of group.items){
     if(requested&&!requested.has(id))continue;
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
   if(!requested){
   for(const width of [320,390,430]){
    const phone=await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true});
    phone.setDefaultTimeout(4500);
    await phone.goto(url+'#mobile-sampling');
    const radios=phone.getByRole('radio');
    await phone.getByText('新建客户',{exact:true}).tap();
    assert(await radios.nth(1).isChecked());assert(await radios.last().isDisabled());
    const summary=phone.locator('summary');
    await summary.tap();await phone.getByText('G0315-1').waitFor();
    await phone.getByText('查看长备注').tap();await phone.getByText(/春夏连衣裙/).waitFor();
    assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
     [...document.querySelectorAll('.fu-radio label,summary,.fu-button')].every(el=>el.getBoundingClientRect().height>=44)));
    await phone.screenshot({path:dir+'/sampling-phone-'+width+'.png',fullPage:true});
    await summary.tap();assert(!await phone.getByText('G0315-1').isVisible());
    await phone.close();
   }
   checks.push('320、390、430 触控单选、展开收起、长备注及横向溢出');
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
   }
   assert.deepEqual(errors,[]);await writeFile(dir+'/checks.json',JSON.stringify({checks,errors,...(requested?{componentIds:[...requested]}:{}),previewSha256s:[createHash('sha256').update(html).digest('hex')]}));
   console.log(checks);
  }finally{await browser?.close();server.close()}
 }
}
