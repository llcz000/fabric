import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {catalog} from '../tools/ui-preview/fabric-ui-catalog.mjs';
import {approvedVersion,revision} from '../tools/ui-preview/fabric-ui-reviews.mjs';

const require=createRequire(import.meta.url);
const base='src/components/ui/fabric';
const workspace=base+'/Workspace';
const shared=new Set(['ActionMenu','RadioGroup','Disclosure','DetailGroup','DataTable','FilterBar','BatchActions','TagMultiSelect','ImageManager','StatCard','SegmentedControl','CustomerPicker']);
const business='src/components/product-master-v2/';
const preview='tools/ui-preview/fabric-ui';
const implementations={
 ColorFilter:'ColorFilter',
 RankingTile:'RankingTile', GalleryTabs:'GalleryTabs',
 PatternTile:'PatternTile', SampleProductTile:'SampleProductTile', ProductPatternTile:'ProductPatternPreview',
 SamplePatternThumbnail:'SamplePatternThumbnail', ImageUploadField:'ImageUploadField', FabricSearchSelect:'FabricSearchSelect'
};
const scopes={
 ColorFilter:'色系筛选、花型与列表编辑',
 RankingTile:'选样次数排行',GalleryTabs:'产品图片分类与原图浏览',
 PatternTile:'花型配色',SampleProductTile:'客户选样与单据选品',ProductPatternTile:'产品看图',
 SamplePatternThumbnail:'选样缩略图',ImageUploadField:'单图或多图上传',FabricSearchSelect:'选择底布'
};
export const registry=new Map(catalog.flatMap(({title,kind,items})=>items.map(([id,name])=>{
 const module=id==='RowActions'?base+'/RowActions':kind==='component'?base:shared.has(id)?workspace:implementations[id]?business+implementations[id]:null;
 const demo=id==='CustomerPicker'?'':'-workbench';
 const source=module?module+(module===base?'/index':'')+'.tsx':id==='Tokens'?base+'/fabric.css':preview+demo+'.tsx';
 return [id,{id,name,scope:scopes[id]??title,source,module,version:revision(id),approved:approvedVersion(id),
  kind:module===base||module===workspace||id==='RowActions'?'公共':module?'业务':id==='Tokens'?'设计变量':'仅示例'}];
})));

function resolvePath(file,spec){
 return (spec.startsWith('.')?path.posix.join(path.posix.dirname(file),spec):spec.replace(/^@\//,''))
  .replace(/\.[jt]sx?$/,'').replace(/\/index$/,'');
}
function parse(file,code){
 const ts=require('typescript');
 const tree=ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true);
 const bindings=new Map();
 for(const stmt of tree.statements){
  if(!ts.isImportDeclaration(stmt)||!stmt.importClause||stmt.importClause.isTypeOnly)continue;
  const from=resolvePath(file,stmt.moduleSpecifier.text);
  const {name,namedBindings}=stmt.importClause;
  if(name)bindings.set(name.text,{from,id:'default',node:stmt});
  if(namedBindings&&ts.isNamespaceImport(namedBindings))bindings.set(namedBindings.name.text,{from,id:'*',node:stmt});
  for(const item of namedBindings?.elements??[]){
   if(!item.isTypeOnly)bindings.set(item.name.text,{from,id:item.propertyName?.text??item.name.text,node:item});
  }
 }
 function walk(fn){
  function visit(node){fn(node);ts.forEachChild(node,visit);}
  visit(tree);
 }
 function component(tag){
  const [local,member]=tag.split('.');
  const binding=bindings.get(local);
  return {from:binding?.from,id:member??(binding?.id==='default'?local:binding?.id)??local};
 }
 return {tree,ts,bindings,walk,component};
}

const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:32*1024*1024});
const production=file=>/^src\/.*\.[jt]sx?$/.test(file)&&!/(?:\.(test|spec)|-review)\.[jt]sx?$/.test(file);
function inventory(root){
 const rows=new Map([...registry].map(([id,row])=>[id,{...row,callers:new Set()}]));
 const targets=new Set([...rows.values()].map(r=>r.module).filter(Boolean));
 for(const file of git(root,'ls-files','-z','src').split('\0').filter(production)){
  const code=require('node:fs').readFileSync(path.join(root,file),'utf8');
  if(!/</.test(code))continue;
  const {ts,bindings,walk,component}=parse(file,code);
  if(![...bindings.values()].some(b=>targets.has(b.from)))continue;
  walk(n=>{
   if(!ts.isJsxOpeningElement(n)&&!ts.isJsxSelfClosingElement(n))return;
   const {id,from}=component(n.tagName.getText());
   if(from&&rows.get(id)?.module===from)rows.get(id).callers.add(file);
  });
 }
 for(const row of rows.values()){
  const status=row.module?(row.callers.size?'已直接使用':'未发现直接使用'):'不可直接导入';
  console.log([row.id,row.name,row.kind,row.scope,'v'+row.version,row.version===row.approved?'已验收':'待复验',
   row.source,row.module?'@/'+row.module:'—',status,[...row.callers].join(',')].join('\t'));
 }
}

// Narrow exceptions require a reviewed file, rule, exact fragment and evidence reference.
// No inline suppression or file-wide exemptions.
const exceptions=[];
const native={input:'Input',button:'Button',textarea:'Textarea',select:'Select',dialog:'Dialog',table:'DataTable'};
function literalStyle(key,value){
 const prop=key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
 return /^(?:color|background(?:-color)?|border(?:-.*)?|(?:min-|max-)?(?:width|height)|font-size|padding(?:-.*)?|gap|border-radius)$/.test(prop)
  && /(?:#[a-f\d]{3,8}\b|(?:rgb|hsl|oklch)a?\(|\b\d*\.?\d+(?:px|rem|em|pt)\b|\b(?:red|black|white|blue)\b)/i.test(value);
}
export function audit(file,code,changed,{entries=registry,allowed=exceptions,previous=new Map(),collect=false}={}){
 const issues=[];
 function report(line,rule,fragment,fix){
  if(!changed.has(line)||allowed.some(a=>a.file===file&&a.rule===rule&&a.fragment===fragment&&a.evidence))return;
  // Pair identical controls within each hunk, preserving multiplicity when a copy is added.
  const key=JSON.stringify([changed instanceof Map?changed.get(line):0,rule,fragment,fix]);
  const count=previous.get(key)??0;
  if(collect){previous.set(key,count+1);return;}
  if(count){previous.set(key,count-1);return;}
  issues.push(file+':'+line+' ['+rule+'] '+fix);
 }
 const style=(line,key,value,fragment)=>{
  if(literalStyle(key,value))report(line,'Tokens',fragment,key+' 请复用 '+base+'/fabric.css 的设计变量或公共控件');
 };
 if(file.endsWith('.css')){
  require('postcss').parse(code,{from:file}).walkDecls(d=>{
   for(let i=d.source.start.line;i<=d.source.end.line;i++)style(i,d.prop,d.value,d.toString());
  });
  return issues;
 }
 const {tree,ts,bindings,walk,component}=parse(file,code);
 const line=n=>tree.getLineAndCharacterOfPosition(n.getStart()).line+1;
 function verify(node,id,from){
  const first=line(node),last=tree.getLineAndCharacterOfPosition(node.end).line+1;
  let at=first;
  while(at<=last&&!changed.has(at))at++;
  if(at>last)return;
  const row=entries.get(id);
  if(!row){
   if(from===base||from?.startsWith(preview))report(at,id,node.getText(),'未登记，请先在 Fabric UI 入库验收');
   return;
  }
  const fix=row.module?'请从 @/'+row.module+' 导入 '+id:'仅供参考，请先提取并验收 '+id;
  if(!row.module||row.module!==from)report(at,id,node.getText(),fix);
  else if(row.version!==row.approved)report(at,id,node.getText(),'v'+row.version+' 待验收，请使用已验收版本 v'+row.approved);
 }
 for(const [local,{id,from,node}] of bindings){
  if(id!=='*')verify(node,id==='default'?local:id,from);
 }
 walk(n=>{
  if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
   const tag=n.tagName.getText();
   let id=native[tag];
   if(tag==='input'){
    const type=n.attributes.properties.find(a=>a.name?.getText()==='type')?.initializer?.text;
    if(type==='hidden'||type==='file'||type==='radio')return;
    if(type==='checkbox')id='Checkbox';
    else if(type==='search'||/搜索|查找|search/i.test(n.attributes.getText()))id='SearchInput';
   }
   if(id)verify(n,id,null);
   else{
    const target=component(tag);
    verify(n,target.id,target.from);
   }
  }
  if(ts.isJsxAttribute(n)&&n.name.getText()==='style'){
   const expr=n.initializer?.expression;
   if(!expr||!ts.isObjectLiteralExpression(expr))return;
   for(const p of expr.properties){
    if(!ts.isPropertyAssignment(p))continue;
    const v=p.initializer,key=p.name.text;
    if(!key||!(ts.isNumericLiteral(v)||ts.isStringLiteralLike(v)))continue;
    style(line(v),key,v.text+(ts.isNumericLiteral(v)&&v.text!=='0'?'px':''),p.getText());
   }
  }
 });
 return issues;
}

export function checkStagedUI(root){
 const files=git(root,'diff','--cached','--name-only','--diff-filter=ACMR','-z','--','src').split('\0');
 const issues=[];
 for(const file of files){
  if(!production(file)&&!/^src\/.*\.css$/.test(file))continue;
  if([...registry.values()].some(r=>r.source===file))continue;
  const patch=git(root,'diff','--cached','--no-renames','--no-ext-diff','--no-color','--unified=0','--',file);
  const changed=new Map(),removed=new Map(),previous=new Map();
  let hunk=0;
  for(const [,old,before,start,count] of patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)){
   hunk++;
   for(let i=0;i<Number(before??1);i++)removed.set(Number(old)+i,hunk);
   for(let i=0;i<Number(count??1);i++)changed.set(Number(start)+i,hunk);
  }
  if(changed.size){
   if(removed.size)audit(file,git(root,'show','HEAD:'+file),removed,{previous,collect:true});
   issues.push(...audit(file,git(root,'show',':'+file),changed,{previous}));
  }
 }
 if(issues.length)throw Error('Fabric UI 提交检查未通过\n'+issues.join('\n'));
 const staged=git(root,'diff','--cached','--name-only','--no-renames','-z','--','src').split('\0').filter(Boolean);
 if(staged.some(file=>(/\.(tsx|jsx)$/.test(file)||file==='src/components/ui/fabric/fabric.css')&&!/\.(test|spec)\.[jt]sx?$/.test(file)))
  execFileSync(process.execPath,[fileURLToPath(new URL('./fabric-ui-selfcheck.mjs',import.meta.url)),'--verify-staged',...staged.flatMap(file=>['--file',file])],{cwd:root,encoding:'utf8'});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--inventory'))inventory(process.cwd());
 else checkStagedUI(process.cwd());
}
