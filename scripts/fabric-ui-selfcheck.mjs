/** Incremental Fabric UI self-check: component demo, required page placement, and shared desktop baseline.
 * The required page contracts are independent of discovered JSX, so removing a required control cannot remove its test.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {registry} from './fabric-ui-audit.mjs';
import {browserEvidenceInputKey,writeBrowserCaseEvidence} from './release/browser-validation.mjs';
const ts=createRequire(import.meta.url)('typescript');
const pm='src/components/product-master-v2/',docs='src/components/document-product-selector/';
const pagination='tests/ui/library-pagination.spec.ts',cross='tests/ui/card-colorway-flow.spec.ts';
const tablePages=new Set(['cards','products','fabrics','customers','documents','samples']);
const rowActionPages=new Set(['models','cards','patterns','products','fabrics','customers','documents','samples','members']);
const rowActionActualCase={file:'tests/ui/mobile-library-actions.spec.ts',title:'actual business row actions use the approved borderless icon component 1440px'};
const page=(id,source,pager)=>({id,source,required:['FilterBar',...(tablePages.has(id)?['DataTable']:[]),...(pager?['Pagination']:[]),...(rowActionPages.has(id)?['RowActions']:[])],
 cases:pager?[{file:id==='patterns'?'tests/ui/pattern-pagination.spec.ts':id==='samples'?'tests/ui/sample-directory.spec.ts':pagination,title:pager}]:[{file:cross,title:'桌面统一控件 '+id}],
 cross:{file:cross,title:'桌面统一控件 '+id}});
export const desktopPages=[
 page('inventory',pm+'V2InventoryWorkspace.tsx'),
 page('models',pm+'ModelGalleryV2.tsx','模特库桌面双分页位置与跳转'),
 page('cards',pm+'SampleCardLibraryV2.tsx','色卡库桌面双分页位置与跳转'),
 page('patterns',pm+'PatternWorkspaceV2.tsx','花型库桌面双分页位置与跳转'),
 page('products',pm+'ProductCatalogV2.tsx','产品库桌面双分页位置与跳转'),
 page('fabrics',pm+'FabricLibraryV2.tsx','面料库桌面双分页位置与跳转'),
 page('customers','src/components/customers/CustomerWorkspace.tsx'),
 page('documents',docs+'V2DocumentBrowser.tsx','单据查询桌面双分页同步，跳转保留已查询条件，调整条数回到首页'),
 page('stats',docs+'V2DocumentStats.tsx'),
 page('samples',pm+'SampleBusinessWorkspaceV2.tsx','选样单上下分页同步、直接跳转、搜索回首页 1440'),
 {id:'members',source:pm+'V2MemberManager.tsx',required:['RowActions'],cases:[rowActionActualCase],cross:rowActionActualCase},
 {id:'settings',source:'src/components/CompanyProfileEditor.tsx',required:['Input','Textarea','FormField','ImageUploadField','Button'],cases:[{file:'tests/ui/company-settings.spec.ts',title:'开单设置真实入口的标准边框、单图布局与操作'},{file:'tests/ui/company-settings.spec.ts',title:'开单设置必填校验、恢复预设及上传失败可以恢复'}],cross:{file:'tests/ui/company-settings.spec.ts',title:'开单设置和控件库单图及输入框实际样式一致'}},
];
// Upstream assembly and common style are real consumers, not descendants of a leaf page.
const pageAssemblySources=new Map([
 // CompanyProfileEditor is the actual settings page, not a document-list control.
 ['src/components/DocumentEditor.tsx',['documents']],
 ['src/product-master-v2-workbench/main.tsx',['documents']],
 [pm+'FabricImportV2.tsx',['fabrics']],
 [pm+'V2App.tsx',desktopPages.map(p=>p.id)],
 [pm+'v2Experience.css',desktopPages.map(p=>p.id)],
 ['src/components/customers/customerWorkspace.css',['customers']],
 [docs+'documentBrowser.css',['documents']],
 [pm+'sampleDirectory.css',['samples']]
]);
const aliases=new Map([
 [pm+'LibraryPagination.tsx',new Map([['LibraryPagination','Pagination']])],
 [pm+'PatternPagination.tsx',new Map([['PatternPagination','Pagination']])],
]);
const sorted=items=>[...new Set(items)].sort();
const componentIdsBySource=new Map();
for(const row of registry.values()){
 if(!componentIdsBySource.has(row.source))componentIdsBySource.set(row.source,new Set());
 componentIdsBySource.get(row.source).add(row.id);
}
for(const [source,entries] of aliases)componentIdsBySource.set(source,new Set(entries.values()));

function resolve(root,file,raw){
 const base=raw.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(file),raw)):
  raw.startsWith('@/')?raw.slice(2):null;
 if(!base||!base.startsWith('src/'))return null;
 for(const candidate of [base,base+'.tsx',base+'.ts',base+'.jsx',base+'.js',base+'/index.tsx',base+'/index.ts'])
  if(fs.existsSync(path.join(root,candidate))&&fs.statSync(path.join(root,candidate)).isFile())return candidate;
 return null;
}
export function analyzeUi(root,entry,cache=new Map()){
 const uses=new Set(),files=new Set();
 function visit(file){
  if(!file||files.has(file)||!fs.existsSync(path.join(root,file)))return;
  files.add(file);
  if(!/\.[jt]sx?$/.test(file))return;
  let info=cache.get(file);
  if(!info){
   const tree=ts.createSourceFile(file,fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true);
   const bindings=new Map(),deps=new Set(),used=new Set();
   for(const stmt of tree.statements){
    if(!ts.isImportDeclaration(stmt)||stmt.importClause?.isTypeOnly||!ts.isStringLiteral(stmt.moduleSpecifier))continue;
    const dep=resolve(root,file,stmt.moduleSpecifier.text);
    if(!dep)continue;
    const rowIds=componentIdsBySource.get(dep),which=id=>aliases.get(dep)?.get(id)??(rowIds?.has(id)?id:null);
    if(!rowIds||!stmt.importClause)deps.add(dep);
    const clause=stmt.importClause;
    if(clause?.name)bindings.set(clause.name.text,{dep,id:which(clause.name.text)??(rowIds?.size===1?[...rowIds][0]:null)});
    const named=clause?.namedBindings;
    if(named&&ts.isNamespaceImport(named))bindings.set(named.name.text,{dep,namespace:true,ids:rowIds});
    else for(const i of named?.elements??[])if(!i.isTypeOnly)bindings.set(i.name.text,{dep,id:which(i.propertyName?.text??i.name.text)});
   }
   function scan(n){
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
     const [local,member]=n.tagName.getText(tree).split('.');
     const b=bindings.get(local);
     const id=b?.namespace?(aliases.get(b.dep)?.get(member)??(b.ids?.has(member)?member:null)):b?.id;
     if(id)used.add(id);
    }
    ts.forEachChild(n,scan);
   }
   scan(tree);
   info={deps,used};cache.set(file,info);
  }
  for(const id of info.used)uses.add(id);
  for(const dep of info.deps)visit(dep);
 }
 visit(entry);
 return {uses,files};
}
export function buildUiSelfcheckPlan(root,files,{pages=desktopPages}={}){
 const changed=sorted(files),cache=new Map(),componentReasons=new Map(),pageCases=[],crossCases=[],affectedPages=[],gaps=[],covered=new Set();
 // Statement rendering/output is isolated from the document list. A leaf-only edit
 // checks the actual preview and its actual standard controls, not unrelated list cases.
 const statementLeaves=new Set(['StatementView.tsx','statementStyles.ts','statementData.ts','statementExcel.ts','statementPdf.ts'].map(f=>docs+f));
 const changedSrc=changed.filter(f=>f.startsWith('src/')&&!/\.(test|spec)\.[jt]sx?$/.test(f));
 if(changedSrc.length&&changedSrc.every(f=>statementLeaves.has(f))&&pages===desktopPages){
  const entry=docs+'StatementView.tsx',info=analyzeUi(root,entry,cache);
  const required=['Button','DataTable'],componentIds=sorted([...info.uses,...required]);
  const check={file:'tests/ui/document-delete.spec.ts',title:'生成对账单：缺少筛选时在按钮旁提示，合法未结清筛选进入真实预览',reason:'真实对账单入口、桌面/360px、打印表格及输出'};
  for(const id of required)if(!info.uses.has(id))gaps.push('statement 缺少标准 '+id);
  if(!fs.existsSync(path.join(root,check.file)))gaps.push('用例文件缺失: '+check.file);
  return {componentIds,componentReasons:Object.fromEntries(componentIds.map(id=>[id,['对账单实际使用: statement']])),affectedPages:[{id:'statement',reason:'对账单专属渲染/输出变化: '+changedSrc.join(', '),components:sorted(info.uses)}],pageCases:[check],crossCases:[],gaps,scope:'desktop-only',fullSuite:false};
 }

 const add=(id,reason)=>{
  if(!componentReasons.has(id))componentReasons.set(id,new Set());
  componentReasons.get(id).add(reason);
 };
 for(const file of changed){
  for(const id of componentIdsBySource.get(file)??[])add(id,'共享组件输入变化: '+file);
  if(componentIdsBySource.has(file))covered.add(file);
 }
 const directIds=new Set(componentReasons.keys());
 const relevant=changed.some(file=>file.startsWith('src/')&&!/\.(test|spec)\.[jt]sx?$/.test(file));
 for(const contract of relevant?pages:[]){
  if(!fs.existsSync(path.join(root,contract.source)))continue;
  const info=analyzeUi(root,contract.source,cache);
  const direct=changed.filter(file=>info.files.has(file)||pageAssemblySources.get(file)?.includes(contract.id));
  const shared=[...directIds].filter(id=>id==='Tokens'||info.uses.has(id)||contract.required.includes(id));
  if(!direct.length&&!shared.length)continue;
  direct.forEach(file=>covered.add(file));
  const reason=direct.length?'页面或依赖变化: '+direct.join(', '):'引用受影响组件: '+shared.join(', ');
  affectedPages.push({id:contract.id,reason,components:sorted(info.uses)});
  if(direct.length)for(const id of info.uses)add(id,'页面实际使用: '+contract.id);
  for(const id of contract.required){
   if(direct.length||directIds.has(id)||!info.uses.has(id))add(id,'页面必备控件: '+contract.id);
   if(!info.uses.has(id))gaps.push(contract.id+' 缺少标准 '+id+'，不得因漏接而跳过用例');
  }
  for(const check of contract.cases)pageCases.push({...check,reason:contract.id+' 必备位置及行为或标准筛选入口'});
  if(contract.id==='documents'&&direct.some(file=>/\/(V2DocumentBrowser|StatementView|statementData|statementStyles|statementExcel|statementPdf)\./.test(file)))pageCases.push({file:'tests/ui/document-delete.spec.ts',title:'生成对账单：缺少筛选时在按钮旁提示，合法未结清筛选进入真实预览',reason:'单据查询实际生成入口、无日期范围、失败和返回'});
  if(contract.id==='patterns'&&direct.some(file=>/\/(PatternWorkspaceV2|PatternColorwayEditor|PatternTagControls|TopicTagPicker|ColorFilter|PatternTopicQuickEdit|TopicFilterDropdown|patternWorkspace)\./.test(file))){
   for(const title of ['rendered control baseline across pattern views and dialogs 1440','stable tag popovers, checkmarks, keyboard and pending drafts 1440']){
    pageCases.push({file:'tests/ui/pattern-visual-polish.spec.ts',title,reason:'花型新增、编辑、筛选及快捷修改的桌面控件'});
   }
  }
  if(contract.id==='fabrics'&&direct.some(file=>/\/(FabricLibraryV2|FabricImportV2|fabricModel|V2App)\./.test(file))){
   for(const title of ['桌面面料库固定全部字段，保留行内编辑和删除确认','管理员价格可编辑，业务员价格列和编辑框均不可见'])pageCases.push({file:'tests/ui/internal-fabric-design.spec.ts',title,reason:'面料行内标准控件和管理员价格权限'});
  }
  if(contract.id==='patterns'&&direct.some(file=>/\/(ColorFilter|FilterCustomTagManagement|colorCatalog|PatternTagControls|PatternLibraryV2)\./.test(file))){
   for(const title of ['filter custom color management at 1440px','production color dictionary displays all fifteen swatches at 1440px'])pageCases.push({file:'tests/ui/pattern-visual-polish.spec.ts',title,reason:'色系管理以及线上词表色块'});
  }
  if(contract.cross)crossCases.push({...contract.cross,reason:contract.id+' 共通样式及列表规则'});
 }
 for(const file of changed){
  if(covered.has(file)||!/^src\/.*\.(tsx|jsx|css)$/.test(file)||/\.(test|spec)\.[jt]sx?$/.test(file)||file.includes('/customer-share/'))continue;
  const knownInternal=/^src\/components\/(?:product-master-v2|document-product-selector|customers|ui\/fabric)\//.test(file);
  if(knownInternal||analyzeUi(root,file,cache).uses.size)gaps.push('页面影响未登记: '+file+'；先补准确契约，禁止全量兜底');
 }
 if(affectedPages.some(p=>rowActionPages.has(p.id))&&!pageCases.some(c=>c.file===rowActionActualCase.file&&c.title===rowActionActualCase.title))pageCases.push({...rowActionActualCase,reason:'已验收行操作必须在实际页面逐一调用'});
 for(const c of [...pageCases,...crossCases])if(!fs.existsSync(path.join(root,c.file)))gaps.push('用例文件缺失: '+c.file);
 const componentIds=sorted(componentReasons.keys());
 return {componentIds,componentReasons:Object.fromEntries([...componentReasons].map(([id,reasons])=>[id,[...reasons]])),
  affectedPages,pageCases,crossCases,gaps:sorted(gaps),scope:'desktop-only',fullSuite:false};
}
export const hasUiSelfcheck=p=>Boolean(p.componentIds.length||p.pageCases.length||p.crossCases.length||p.gaps.length);
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function runUiSelfcheck(root,plan,{run=(argv,opts={})=>spawnSync(process.execPath,argv,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,...opts}),captureEvidence=false}={}){
 if(plan.gaps.length)throw Error('三层自验范围未闭合:\n'+plan.gaps.join('\n'));
 const cases=[...new Map([...plan.pageCases,...plan.crossCases].map(c=>[c.file+'\0'+c.title,c])).values()];
 const checked=[];let caseProof;
 if(plan.componentIds.length){
  const r=run(['tools/ui-preview/fabric-ui.mjs','--check',plan.componentIds.join(',')],{stdio:'inherit'});
  if(r.status!==0)throw Error('组件级自验未通过');
  checked.push(...plan.componentIds.map(id=>({level:'component',id})));
 }
 if(cases.length){
  const browserInput=captureEvidence?browserEvidenceInputKey(root):null;
  const r=run(['node_modules/@playwright/test/cli.js','test','--config=playwright.ui.config.ts','--reporter=json','--grep',cases.map(c=>escape(c.title)+'$').join('|'),...sorted(cases.map(c=>c.file))]);
  if(r.status!==0)throw Error('页面/跨页自验失败: '+(r.stdout??'').slice(-4500)+(r.stderr??'').slice(-1500));
  const report=JSON.parse(r.stdout);
  const observed=[];
  function visit(suites){for(const suite of suites??[]){
   for(const spec of suite.specs??[]){
    if(spec.tests.length!==1||spec.tests[0].status!=='expected'||!spec.tests[0].results.some(r=>r.status==='passed'))throw Error('未真实通过: '+spec.title);
    observed.push({file:'tests/ui/'+spec.file.replaceAll('\\','/'),title:spec.title});
   }
   visit(suite.suites);
  }}
  visit(report.suites);
  const key=c=>c.file+'\0'+c.title;
  if(report.stats.unexpected||report.stats.skipped||report.stats.flaky||report.errors.length||
    JSON.stringify(sorted(observed.map(key)))!==JSON.stringify(sorted(cases.map(key)))||observed.length!==cases.length)
   throw Error('自验执行范围与计划不一致');
  checked.push(...observed.map(c=>({level:'page/cross-page',...c})));
  if(captureEvidence){if(browserEvidenceInputKey(root)!==browserInput)throw Error('三层浏览器证据输入发生变化');caseProof={inputKey:browserInput,raw:r.stdout,expected:observed};}
 }
 return {checked,scope:plan.scope,fullSuite:false,...(caseProof?{caseProof}:{})};
}
// A receipt binds the exact selection, checked identities, tool and local source bytes.
// Including unchanged dependencies is intentionally conservative; unrelated file edits
// never cause more cases to be selected, but may invalidate previously recorded proof.
const sha=value=>createHash('sha256').update(value).digest('hex');
export function selfcheckKey(root,plan){
 const list=execFileSync('git',['ls-files','-co','--exclude-standard','-z','--','src','server','tests/ui','tools/ui-preview','scripts','package.json','package-lock.json','playwright.ui.config.ts','vite.config.ts','tsconfig.json'],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}).split('\0').filter(Boolean);
 const hash=createHash('sha256').update(JSON.stringify({version:1,plan,node:process.version,platform:process.platform}));
 for(const name of sorted(list)){
  const file=path.join(root,name);
  hash.update(JSON.stringify([name,fs.existsSync(file)?sha(fs.readFileSync(file)):null]));
 }
 return hash.digest('hex');
}
const receiptPath=(root,key)=>path.join(root,'artifacts','fabric-ui-desktop','selfcheck','receipts',key+'.json');
const checkIdentity=c=>c.level==='component'?'component:'+c.id:c.file+'\0'+c.title;
const expectedIdentities=plan=>sorted([...plan.componentIds.map(id=>'component:'+id),...[...plan.pageCases,...plan.crossCases].map(c=>c.file+'\0'+c.title)]);
function validResult(plan,result){
 return result?.scope==='desktop-only'&&result.fullSuite===false&&Array.isArray(result.checked)&&
  result.checked.length===expectedIdentities(plan).length&&JSON.stringify(sorted(result.checked.map(checkIdentity)))===JSON.stringify(expectedIdentities(plan));
}
export function readSelfcheckReceipt(root,plan,key=selfcheckKey(root,plan)){
 const file=receiptPath(root,key);
 if(!fs.existsSync(file))return null;
 const record=JSON.parse(fs.readFileSync(file,'utf8'));
 const {digest,...body}=record;
 if(body.key!==key||digest!==sha(JSON.stringify(body))||!validResult(plan,body.result))throw Error('三层自验证据损坏或与实际范围不一致');
 return body;
}
export function runCachedSelfcheck(root,plan,{execute=(r,p)=>runUiSelfcheck(r,p,{captureEvidence:true}),keyFor=()=>selfcheckKey(root,plan)}={}){
 if(plan.gaps.length)throw Error('三层自验范围未闭合:\n'+plan.gaps.join('\n'));
 const key=keyFor(),prior=readSelfcheckReceipt(root,plan,key);
 if(prior)return {...prior.result,reused:true,receiptKey:key};
 const {caseProof,...result}=execute(root,plan);
 if(!validResult(plan,result)||keyFor()!==key)throw Error('自验未完整通过或执行过程中输入已变化');
 const body={key,at:new Date().toISOString(),result};
 const file=receiptPath(root,key);fs.mkdirSync(path.dirname(file),{recursive:true});
 const tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify({...body,digest:sha(JSON.stringify(body))}));fs.renameSync(tmp,file);
 const browserCaseEvidence=caseProof?writeBrowserCaseEvidence(root,{...caseProof,receiptKey:key}):undefined;
 return {...result,reused:false,receiptKey:key,...(browserCaseEvidence?{browserCaseEvidence}:{})};
}
export const needsUiSelfcheck=files=>files.some(file=>file==='src/components/ui/fabric/fabric.css'||(/^src\/.*\.(tsx|jsx)$/.test(file)&&!/\.(test|spec)\.[jt]sx?$/.test(file)&&!file.includes('/customer-share/')));
export function verifyStagedUiSelfcheck(root,files){
 if(!needsUiSelfcheck(files))return;
 const plan=buildUiSelfcheckPlan(root,files);
 if(!hasUiSelfcheck(plan))return;
 if(plan.gaps.length)throw Error('三层自验范围未闭合:\n'+plan.gaps.join('\n'));
 if(!readSelfcheckReceipt(root,plan))throw Error('缺少当前源码及精确范围的三层自验证据。先执行 node scripts/fabric-ui-selfcheck.mjs '+files.filter(file=>file.startsWith('src/')).map(file=>'--file '+file).join(' ')+' --run；禁止以全量回归代替。');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2),files=[],execute=args.includes('--run'),verify=args.includes('--verify-staged');
  for(let i=0;i<args.length;i++){
   if(args[i]==='--run'||args[i]==='--verify-staged')continue;
   if(args[i]!=='--file'||!args[++i]||!args[i].startsWith('src/')||args[i].includes('..'))throw Error('Use --file src/... [--file ...] [--run]');
   files.push(args[i]);
  }
  if(!files.length)throw Error('至少指定一个实际变更路径');
  const plan=buildUiSelfcheckPlan(process.cwd(),files);
  console.log(JSON.stringify(plan,null,2));
  if(verify)verifyStagedUiSelfcheck(process.cwd(),files);
  else if(execute)console.log(JSON.stringify(runCachedSelfcheck(process.cwd(),plan),null,2));
  else if(plan.gaps.length)process.exitCode=1;
 }catch(error){console.error(error.message);process.exitCode=1;}
}
