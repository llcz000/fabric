import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {audit,registry} from './fabric-ui-audit.mjs';

const file='src/pages/Samples.tsx';
const check=(code,opts,lines=[1,2,3])=>audit(file,code,new Set(lines),opts);
const valid="import {SearchInput as Search} from '../components/ui/fabric';\nconst filter=<Search value={q} onChange={setQ} aria-label='搜索'/>;";
test('desktop catalog has sources, including actual named exports for reusable components',()=>{
 assert.equal(registry.size,43);
 assert.equal(registry.get('RowActions').module,'src/components/ui/fabric/RowActions');
 assert.equal(registry.get('CustomerPicker').module,'src/components/ui/fabric/Workspace');
 assert.equal(registry.get('CustomerPicker').kind,'公共');
 for(const row of registry.values()){
  const code=readFileSync(row.source,'utf8');
  if(row.module)assert.match(code,new RegExp('export (?:function|const) '+row.id+'\\b'));
  else if(row.id!=='Tokens')assert.ok(code.includes(row.id+':['),row.id);
 }
});
test('named alias and namespace resolve to the canonical source',()=>{
 assert.deepEqual(check(valid),[]);
 assert.deepEqual(check("import * as UI from '@/src/components/ui/fabric/index';\nconst filter=<UI.SearchInput/>"),[]);
 assert.match(check(valid.replace('../components/ui/fabric','./copy'))[0],/Samples.tsx:1 .*SearchInput/);
 assert.deepEqual(check("import {ColorFilter as C} from '@/src/components/product-master-v2/ColorFilter';\nconst x=<C/>"),[]);
 assert.match(check("import {ColorFilter as C} from './local'")[0],/product-master-v2\/ColorFilter/);
 assert.match(check("import {Unknown} from '@/src/components/ui/fabric'")[0],/未登记/);
 assert.match(check("import {ActionMenu as C} from './local'")[0],/ui\/fabric\/Workspace/);
});
test('new usage of an existing import checks active revision against frozen approval',()=>{
 const entries=new Map(registry);
 entries.set('SearchInput',{...entries.get('SearchInput'),version:99});
 assert.match(check(valid,{entries},[2])[0],/v99 待验收/);
 assert.deepEqual(check(valid+'\nconst count=2',{entries},[3]),[]);
});
test('handwritten controls fail only on changed lines; approved differences are exact',()=>{
 const fragment='<input placeholder="搜索货号"/>';
 const code='const a='+fragment+'\nconst count=1';
 assert.match(check(code)[0],/Samples.tsx:1 .*SearchInput/);
 assert.deepEqual(check(code,{},[2]),[]);
 const allowed=[{file,rule:'SearchInput',fragment,evidence:'test-only approval'}];
 assert.deepEqual(check(code,{allowed}),[]);
 assert.ok(check(code.replace('货号','客户'),{allowed}).length);
 assert.match(check('const a=<button>查询</button>')[0],/Button/);
});
test('unmodified legacy markup on a changed line passes but duplicating it fails',()=>{
 const previous=new Map(),lines=new Map([[1,1]]);
 audit(file,'const old=1; const field=<input/>',lines,{previous,collect:true});
 const code='const old=2; const field=<input/>';
 assert.deepEqual(audit(file,code,lines,{previous:new Map(previous)}),[]);
 assert.equal(audit(file,code+'; const copy=<input/>',lines,{previous}).length,1);
 assert.match(check('const x=<input\n placeholder="搜索"\n/>',{},[2])[0],/Samples.tsx:2 .*SearchInput/);
});

test('CSS and JSX literals are checked, tokens and business values pass',()=>{
 const css='.old{color:#123}\n.new{border:1px solid #ccc;height:30px;color:var(--fu-ink)}';
 assert.equal(audit('src/sample.css',css,new Set([2])).length,2);
 assert.equal(check("const a=<div style={{color:'#123',width:40,height:'var(--fu-height)'}}/>").length,2);
 assert.deepEqual(check("const color='#123'; // <input/>"),[]);
});

test('row actions use the registered icon button, tooltip and action menu in JSX',async()=>{
 const {analyzeUi}=await import('./fabric-ui-selfcheck.mjs');
 const {uses}=analyzeUi(process.cwd(),registry.get('RowActions').source);
 for(const id of ['IconButton','Tooltip','ActionMenu'])assert.ok(uses.has(id),'RowActions missing '+id);
});
