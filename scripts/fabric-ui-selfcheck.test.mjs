import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {checkStagedUI} from './fabric-ui-audit.mjs';
import {buildUiSelfcheckPlan,runUiSelfcheck,runCachedSelfcheck,verifyStagedUiSelfcheck,desktopPages,selfcheckKey} from './fabric-ui-selfcheck.mjs';
const doc='src/components/document-product-selector/V2DocumentBrowser.tsx';
const fabric='src/components/product-master-v2/FabricLibraryV2.tsx';
const pager='src/components/product-master-v2/LibraryPagination.tsx';
const base='src/components/ui/fabric/index.tsx';
function fixture(fn){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-selfcheck-'));
 const put=(file,content)=>{fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.writeFileSync(path.join(root,file),content)};
 for(const p of desktopPages)for(const t of [...p.cases,p.cross])put(t.file,'');
 put('tests/ui/document-delete.spec.ts','');
 put(pager,'export const LibraryPagination=()=>null;');
 put(base,'export const SearchInput=()=>null;');
 put('src/components/ui/fabric/RowActions.tsx','export const RowActions=()=>null;');
 put('src/components/ui/fabric/Workspace.tsx','export const FilterBar=()=>null; export const DataTable=()=>null;');
 put(doc,"import {LibraryPagination as P} from '../product-master-v2/LibraryPagination'; import {SearchInput as Search} from '../ui/fabric'; import {FilterBar,DataTable} from '../ui/fabric/Workspace'; import {RowActions} from '../ui/fabric/RowActions'; export const D=()=> <><P/><Search/><FilterBar/><DataTable/><RowActions/></>;");
 put(fabric,"import {LibraryPagination} from './LibraryPagination'; import {FilterBar,DataTable} from '../ui/fabric/Workspace'; import {RowActions} from '../ui/fabric/RowActions'; export const F=()=> <><LibraryPagination/><FilterBar/><DataTable/><RowActions/></>;");
 try{fn(root,put)}finally{fs.rmSync(root,{recursive:true,force:true})}
}
test('page change discovers actual aliased component uses, required placement and one cross-page baseline',()=>fixture(root=>{
 const p=buildUiSelfcheckPlan(root,[doc]);
 assert.deepEqual(p.componentIds,['DataTable','FilterBar','Pagination','RowActions','SearchInput']);
 assert.deepEqual(p.affectedPages.map(p=>p.id),['documents']);
 assert.equal(p.pageCases.length,3);assert.equal(p.crossCases.length,1);
 assert(p.pageCases.some(c=>c.title.startsWith('生成对账单：')));
 assert.deepEqual(p.gaps,[]);assert.equal(p.fullSuite,false);
}));
test('shared pagination change finds both callers but not unrelated pages or other components',()=>fixture(root=>{
 const p=buildUiSelfcheckPlan(root,[pager]);
 assert.deepEqual(p.componentIds,['Pagination']);
 assert.deepEqual(p.affectedPages.map(p=>p.id),['fabrics','documents']);
 assert.equal(p.pageCases.length,3);assert.equal(p.crossCases.length,2);assert.deepEqual(p.gaps,[]);
}));
test('missing required control cannot remove its placement case; unknown page blocks instead of widening',()=>fixture((root,put)=>{
 put(doc,"import {SearchInput} from '../ui/fabric'; import {FilterBar,DataTable} from '../ui/fabric/Workspace'; import {RowActions} from '../ui/fabric/RowActions'; export const D=()=> <><SearchInput/><FilterBar/><DataTable/><RowActions/></>;");
 const p=buildUiSelfcheckPlan(root,[doc]);
 assert.equal(p.pageCases.length,3);assert(p.componentIds.includes('Pagination'));
 assert(p.gaps.some(g=>g.includes('缺少标准 Pagination')));
 assert.throws(()=>runUiSelfcheck(root,p),/范围未闭合/);
 const unknown='src/components/product-master-v2/NewPage.tsx';put(unknown,'export const P=()=>null');
 assert(buildUiSelfcheckPlan(root,[unknown]).gaps.some(g=>g.includes(unknown)));
}));
test('a nested page helper is linked to the page and not a separate unknown',()=>fixture((root,put)=>{
 const helper='src/components/document-product-selector/Nested.tsx';
 put(helper,"import * as UI from '../ui/fabric'; export const N=()=> <UI.SearchInput/>;");
 put(doc,"import {LibraryPagination as P} from '../product-master-v2/LibraryPagination'; import {N} from './Nested'; import {FilterBar,DataTable} from '../ui/fabric/Workspace'; import {RowActions} from '../ui/fabric/RowActions'; export const D=()=> <><P/><N/><FilterBar/><DataTable/><RowActions/></>;");
 const p=buildUiSelfcheckPlan(root,[helper]);assert.deepEqual(p.componentIds,['DataTable','FilterBar','Pagination','RowActions','SearchInput']);
 assert.deepEqual(p.affectedPages.map(p=>p.id),['documents']);assert.deepEqual(p.gaps,[]);
}));
test('unrelated server change selects no UI work',()=>fixture(root=>{
 const p=buildUiSelfcheckPlan(root,['server/product-master/fabrics.ts']);
 assert.deepEqual(p.componentIds,[]);assert.deepEqual(p.pageCases,[]);assert.deepEqual(p.crossCases,[]);assert.deepEqual(p.gaps,[]);
}));
test('execution uses exactly selected component group and browser titles; missing case fails closed',()=>fixture(root=>{
 const p=buildUiSelfcheckPlan(root,[doc]),calls=[];
 const browser={stats:{unexpected:0,skipped:0,flaky:0},errors:[],suites:[{specs:[...p.pageCases,...p.crossCases].map(c=>({file:c.file.replace('tests/ui/',''),title:c.title,tests:[{status:'expected',results:[{status:'passed'}]}]}))}]};
 const run=argv=>{calls.push(argv);return {status:0,stdout:JSON.stringify(browser)}};
 assert.equal(runUiSelfcheck(root,p,{run}).checked.length,9);
 assert.deepEqual(calls[0],['tools/ui-preview/fabric-ui.mjs','--check','DataTable,FilterBar,Pagination,RowActions,SearchInput']);
 assert(calls[1].includes(p.pageCases[0].file));assert(calls[1].includes(p.crossCases[0].file));assert.equal(calls.length,2);
 browser.suites[0].specs.pop();
 assert.throws(()=>runUiSelfcheck(root,p,{run}),/范围与计划不一致/);
}));
test('same candidate reuses exact evidence; changed source invalidates and gate refuses absence',()=>fixture((root,put)=>{
 execFileSync('git',['init'],{cwd:root,stdio:'ignore'});
 execFileSync('git',['add',doc],{cwd:root,stdio:'ignore'});
 const plan=buildUiSelfcheckPlan(root,[doc]),key=selfcheckKey(root,plan);
 assert.throws(()=>verifyStagedUiSelfcheck(root,[doc]),/缺少当前源码/);
 assert.throws(()=>checkStagedUI(root),/缺少当前源码/);
 let executions=0;
 const execute=()=>{executions++;return {scope:'desktop-only',fullSuite:false,checked:[
  ...plan.componentIds.map(id=>({level:'component',id})),
  ...[...plan.pageCases,...plan.crossCases].map(c=>({level:'page/cross-page',file:c.file,title:c.title}))]}};
 const first=runCachedSelfcheck(root,plan,{execute});assert.equal(first.reused,false);
 assert.equal(runCachedSelfcheck(root,plan,{execute}).reused,true);assert.equal(executions,1);
 assert.doesNotThrow(()=>verifyStagedUiSelfcheck(root,[doc]));
 assert.doesNotThrow(()=>checkStagedUI(root));
 put(doc,fs.readFileSync(path.join(root,doc),'utf8')+'\n// source changes');
 assert.notEqual(selfcheckKey(root,plan),key);
 assert.throws(()=>verifyStagedUiSelfcheck(root,[doc]),/缺少当前源码/);
}));


test('pattern entry covers both new pattern fields and nested library with targeted desktop checks',()=>fixture((root,put)=>{
 const prefix='src/components/product-master-v2/';
 put(prefix+'PatternWorkspaceV2.tsx',"import {PatternLibraryV2} from './PatternLibraryV2';export const W=()=> <PatternLibraryV2/>;");
 put(prefix+'PatternLibraryV2.tsx',"import {LibraryPagination} from './LibraryPagination';import {FilterBar} from '../ui/fabric/Workspace'; import {RowActions} from '../ui/fabric/RowActions';export const PatternLibraryV2=()=> <><FilterBar/><LibraryPagination/><RowActions/></>;");
 put('tests/ui/pattern-visual-polish.spec.ts','');
 for(const file of ['PatternWorkspaceV2.tsx','PatternLibraryV2.tsx']){
  const plan=buildUiSelfcheckPlan(root,[prefix+file]);
  assert.deepEqual(plan.gaps,[]);
  assert.deepEqual(plan.affectedPages.map(p=>p.id),['patterns']);
  const titles=plan.pageCases.filter(t=>t.file.endsWith('pattern-visual-polish.spec.ts')).map(t=>t.title);
  assert.deepEqual(titles,file==='PatternWorkspaceV2.tsx'?['rendered control baseline across pattern views and dialogs 1440','stable tag popovers, checkmarks, keyboard and pending drafts 1440']:['filter custom color management at 1440px','production color dictionary displays all fifteen swatches at 1440px']);
 }
}));

test('missing actual row actions blocks page acceptance even when the component example exists',()=>fixture((root,put)=>{
 put(doc,fs.readFileSync(path.join(root,doc),'utf8').replace('<RowActions/>',''));
 const plan=buildUiSelfcheckPlan(root,[doc]);
 assert(plan.gaps.some(g=>g.includes('缺少标准 RowActions')));
 assert(plan.pageCases.some(c=>c.title.includes('actual business row actions')));
 assert.throws(()=>runUiSelfcheck(root,plan),/范围未闭合/);
}));

test('application-imported document styles still select their actual page and row action case',()=>fixture((root,put)=>{
 const style='src/components/document-product-selector/documentBrowser.css';put(style,'.dq-actions{}');
 const plan=buildUiSelfcheckPlan(root,[style]);
 assert.deepEqual(plan.gaps,[]);
 assert.deepEqual(plan.affectedPages.map(p=>p.id),['documents']);
 assert(plan.pageCases.some(c=>c.title.includes('actual business row actions')));
}));

test('company settings selects its own page and cross-page style contracts, not document lists',()=>fixture((root,put)=>{
 const file='src/components/CompanyProfileEditor.tsx';
 put('src/components/product-master-v2/ImageUploadField.tsx','export const ImageUploadField=()=>null');
 put(base,'export const Input=()=>null;export const Textarea=()=>null;export const FormField=()=>null;export const Button=()=>null;');
 put(file,"import {ImageUploadField} from './product-master-v2/ImageUploadField'; import {Input,Textarea,FormField,Button} from './ui/fabric'; export default ()=> <><ImageUploadField/><Input/><Textarea/><FormField/><Button/></>;");
 const result=buildUiSelfcheckPlan(root,[file]);assert.deepEqual(result.gaps,[]);assert.deepEqual(result.affectedPages.map(p=>p.id),['settings']);
 assert(result.pageCases.some(c=>c.title.includes('真实入口')));assert(result.crossCases.some(c=>c.title.includes('实际样式一致')));
}));

test('isolated statement layout checks the actual preview without unrelated pagination or row actions',()=>fixture((root,put)=>{
 const view='src/components/document-product-selector/StatementView.tsx',style='src/components/document-product-selector/statementStyles.ts';
 put(view,"import {Button} from '../ui/fabric'; import {DataTable} from '../ui/fabric/Workspace'; export const P=()=> <><Button/><DataTable/></>;");
 put(base,'export const SearchInput=()=>null; export const Button=()=>null;');
 put(style,'export const statementStyles="";');
 const plan=buildUiSelfcheckPlan(root,[view,style,'scripts/fabric-ui-selfcheck.mjs','tests/ui/document-delete.spec.ts']);
 assert.deepEqual(plan.componentIds,['Button','DataTable']);assert.deepEqual(plan.affectedPages.map(p=>p.id),['statement']);
 assert.equal(plan.pageCases.length,1);assert(plan.pageCases[0].title.startsWith('生成对账单：'));assert.deepEqual(plan.crossCases,[]);assert.deepEqual(plan.gaps,[]);
 const mixed=buildUiSelfcheckPlan(root,[doc,view,style]);assert(mixed.affectedPages.some(p=>p.id==='documents'));assert(mixed.pageCases.length>1);
}));
