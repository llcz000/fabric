import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {buildKnowledge} from './fabric-knowledge-graph.mjs';
import {buildChangePlan,classifyChange,formatPlan} from './fabric-change-router.mjs';

function fixture(run) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-change-router-'));
  const put=(rel,text)=>{const target=path.join(root,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,text,'utf8');};
  const business='docs/project/项目需求总览.md', acceptance='docs/product-master/product-master-v2-requirements.md', nav='docs/00-首页.md';
  const registry={format:'fabric-knowledge-registry-v1',canonicalRequirementFile:business,acceptanceFile:acceptance,
    documents:[{path:business,role:'business',owner:'project',purpose:'唯一业务需求'},
      {path:acceptance,role:'acceptance',owner:'product',purpose:'验收场景'},
      {path:nav,role:'navigation',owner:'project',purpose:'项目导航入口'}],
    domains:[{id:'catalog',name:'商品目录',req:['REQ-*'],source:['src/catalog'],docs:[acceptance]},
      {id:'customers',name:'客户',req:['REQ-*'],source:['server/customers'],docs:[acceptance]}]};
  put(business,'# 需求\n| 编号 | 要求 |\n|---|---|\n| REQ-01 | 商品卡片显示名称 |\n');
  put(acceptance,'# AC\n| 编号 | 对应需求ID | 场景 | 验收 |\n|---|---|---|---|\n| AC-01 | REQ-01 | 卡片显示 | 显示名称 |\n');
  put(nav,'# 导航\n[需求](project/项目需求总览.md)\n');
  put('src/catalog/Thing.tsx','export const Thing = true;\n');
  put('src/catalog/Thing.css','.thing { margin: 0; }\n');
  put('src/catalog/Thing.test.tsx','// AC-01\n');
  put('src/catalog/Other.test.tsx','test("other",()=>{});\n');
  put('scripts/local.mjs','export const local = true;\n');
  put('scripts/local.test.mjs','test("local",()=>{});\n');
  put('server/customers/Customer.ts','export const Customer = true;\n');
  put('scripts/fabric-knowledge-registry.json',JSON.stringify(registry));
  try{run({root,put,registry});}finally{fs.rmSync(root,{recursive:true,force:true});}
}
test('internal UI plans surface the catalog without routing unrelated changes to it',()=>fixture(({root})=>{
  const graph=buildKnowledge(root);
  const plan=(file,kind='behavior')=>buildChangePlan(graph,'scripts/local.mjs',{kind,files:[file]});
  const ui=plan('src/components/SampleList.tsx');
  assert.equal(ui.componentLibrary.query,'node tools/ui-preview/fabric-ui.mjs --list');
  assert.ok(formatPlan(ui).includes(ui.componentLibrary.preview));
  assert.match(formatPlan(ui),/缺口先补库.*用户验收通过后再接业务页/);
  for(const name of ['media.tsx','workbench.tsx','catalog.mjs','reviews.mjs']){
    assert.ok(plan('tools/ui-preview/fabric-ui-'+name).componentLibrary,name);
  }
  assert.ok(plan('src/components/form.css','style').componentLibrary);
  for(const file of ['miniprogram/pages/home/index.wxss','src/components/customer-share/PublicPatternPage.tsx',
    'src/components/SampleList.test.tsx','server/customers/model.ts']){
    assert.equal(plan(file).componentLibrary,undefined);
  }
  assert.equal(plan('src/components/SampleList.tsx','release').componentLibrary,undefined);
}));
test('Fabric skills select only applicable workflows and keep release authorization separate',()=>fixture(({root,put})=>{
  const dev='fabric-development', rel='fabric-release', ui=['fabric-ui-design','fabric-ui-ux-qa'];
  const master='fabric-product-master-v2', mini='fabric-miniapp-ui';
  const plan=(files,kind='behavior')=>buildChangePlan(buildKnowledge(root),'scripts/local.mjs',{kind,files});
  assert.deepEqual(plan(['src/components/SelectionRanking.tsx']).skills,[dev,...ui]);
  assert.deepEqual(plan(['src/components/product-master-v2/FabricLibraryV2.tsx']).skills,[dev,master,...ui]);
  assert.deepEqual(plan(['src/components/product-master-v2/MiniappWorkspace.tsx']).skills,[dev,mini,...ui]);
  assert.deepEqual(plan(['src/components/product-master-v2/V2MemberManager.tsx']).skills,[dev,...ui]);
  assert.deepEqual(plan(['server/product-master/productsV2.ts']).skills,[dev,master]);
  assert.deepEqual(plan(['miniprogram/pages/home/index.wxml']).skills,[dev,mini]);
  assert.deepEqual(plan(['miniprogram/app.wxss','src/App.tsx']).skills,[dev,mini,...ui]);
  assert.deepEqual(plan(['server/migrations/alter.sql']).skills,[dev]);
  assert.deepEqual(plan(['src/components/Card.test.tsx']).skills,[dev]);
  assert.deepEqual(plan(['src/components/customer-share/Card.tsx']).skills,[dev,...ui]);
  assert.deepEqual(plan(['src/components/document-product-selector/ProductSelectorDialog.tsx']).skills,[dev,master,...ui]);
  assert.deepEqual(plan([],'release').skills,[rel]);
  const skill='.agents/skills/fabric-release/SKILL.md';
  put(skill,'local fixture');
  const tooling=buildChangePlan(buildKnowledge(root),skill,{kind:'governance'});
  assert.deepEqual(tooling.skills,[dev]);
  assert.deepEqual(tooling.releaseReview.unregistered,[]);
  assert.throws(()=>buildChangePlan(buildKnowledge(root),'.agents/skills/unknown/SKILL.md'));
}));

test('visual-only UI edits use P1 and never auto-select domain candidate tests',()=>{
  fixture(({root})=>{const p=buildChangePlan(buildKnowledge(root),'AC-01',{kind:'visual',files:['src/catalog/Thing.css']});
    assert.equal(p.tier,'P1');assert.deepEqual(p.skills,['fabric-development']);assert.deepEqual(p.selectedTests,[]);assert.equal(p.domainCandidateTestCount,2);
    assert.equal(p.domainCandidateTestsAreNotSelected,true);assert.equal(p.fullSuiteReviewRequired,false);});
});
test('behavior changes select only exact companion and AC-mapped tests',()=>{
  fixture(({root})=>{const p=buildChangePlan(buildKnowledge(root),'AC-01',{kind:'behavior',files:['src/catalog/Thing.tsx']});
    assert.equal(p.tier,'P2');assert.deepEqual(p.selectedTests,['src/catalog/Thing.test.tsx']);assert.equal(p.domainCandidateTestCount,2);
    assert.deepEqual(p.domains,['catalog']);assert.equal(p.fullSuiteReviewRequired,false);
    assert.deepEqual(buildChangePlan(buildKnowledge(root),'AC-01',{kind:'behavior'}).domains,['catalog','customers']);});
});
test('new or missing stylesheet paths do not qualify for P1-lite',()=>{
 fixture(({root})=>{const graph=buildKnowledge(root);
  assert.equal(buildChangePlan(graph,'AC-01',{kind:'visual',files:['src/catalog/new.css']}).tier,'P2');
 });
});
test('a visual label cannot suppress companion tests on a P2 component edit',()=>{
 fixture(({root})=>{
  const plan=buildChangePlan(buildKnowledge(root),'AC-01',{kind:'visual',files:['src/catalog/Thing.tsx']});
  assert.equal(plan.tier,'P2');
  assert.deepEqual(plan.selectedTests,['src/catalog/Thing.test.tsx']);
 });
});

test('a newly created stylesheet stays P2 even after it exists and is staged',()=>{
 fixture(({root,put})=>{
  const git=(...args)=>execFileSync('git',['-c','user.name=Fabric Test','-c','user.email=fabric@example.invalid',...args],{cwd:root,stdio:'ignore'});
  git('init');git('add','.');git('commit','-m','Initial source');
  put('src/catalog/new.css','.new { margin: 0; }');
  const plan=file=>buildChangePlan(buildKnowledge(root),'AC-01',{kind:'visual',files:[file]});
  assert.equal(plan('src/catalog/Thing.css').tier,'P1');
  assert.equal(plan('src/catalog/new.css').tier,'P2');
  git('add','src/catalog/new.css');
  assert.equal(plan('src/catalog/new.css').tier,'P2');
 });
});

test('high-risk paths override a low-risk visual label',()=>{
  assert.equal(classifyChange({kind:'visual',files:['server/access/roles.ts']}),'P3');
  assert.equal(classifyChange({kind:'visual',files:['server/product-master/schema.ts']}),'P3');
});
test('unknown or behavior changes default to P2, not unsafe P1',()=>{
  assert.equal(classifyChange({kind:'unknown',files:['src/catalog/Thing.tsx']}),'P2');
  assert.equal(classifyChange({kind:'visual',files:['src/catalog/Thing.tsx']}),'P2');
  assert.equal(classifyChange({kind:'visual',files:['src/catalog/Thing.css']}),'P1');
  assert.equal(classifyChange({kind:'behavior',files:['src/catalog/Thing.tsx']}),'P2');
});
test('unmapped internal tooling reads only its source instead of the business requirements',()=>{
 fixture(({root})=>{
  const plan=buildChangePlan(buildKnowledge(root),'scripts/local.mjs',{kind:'behavior'});
  assert.deepEqual(plan.readFirst,['scripts/local.mjs']);
  assert.deepEqual(plan.selectedTests,['scripts/local.test.mjs']);
 });
});
test('root instructions and shared configs can be planned without losing risk or admitting arbitrary paths',()=>{
 fixture(({root,put})=>{
  put('AGENTS.md','rules');put('package.json','{}');put('other.txt','');
  const graph=buildKnowledge(root);
  assert.deepEqual(buildChangePlan(graph,'AGENTS.md',{kind:'behavior'}).readFirst,['AGENTS.md']);
  const p=buildChangePlan(graph,'AC-01',{files:['package.json','AGENTS.md']});
  assert.equal(p.fullSuiteReviewRequired,true);
  assert.throws(()=>buildChangePlan(graph,'other.txt'));
  assert.throws(()=>buildChangePlan(graph,'AC-01',{files:['../AGENTS.md']}));
 });
});
test('the development plan flags unknown release paths without promoting browser tests to unit tests',()=>{
 fixture(({root})=>{
  const plan=buildChangePlan(buildKnowledge(root),'AC-01',{files:['src/catalog/Thing.tsx','src/components/document-product-selector/SelectionRanking.tsx']});
  assert.deepEqual(plan.releaseReview.unregistered,['src/catalog/Thing.tsx']);
  assert(plan.releaseReview.profiles.includes('dashboard'));
  assert.deepEqual(plan.selectedTests,['src/catalog/Thing.test.tsx']);
 });
});
test('release decision changes check the scope and release contracts, without scheduling business UI',()=>{
 fixture(({root,put})=>{
  put('scripts/release/cli.mjs','');
  for(const name of ['release','browser-validation'])put('scripts/release/'+name+'.test.mjs','');
  const plan=buildChangePlan(buildKnowledge(root),'scripts/release/cli.mjs',{kind:'governance'});
  assert.equal(plan.tier,'P3');
  assert.deepEqual(plan.selectedTests,['scripts/release/browser-validation.test.mjs','scripts/release/release.test.mjs']);
 });
});
test('unsafe file paths are rejected before creating a plan',()=>{
  fixture(({root})=>assert.throws(()=>buildChangePlan(buildKnowledge(root),'AC-01',{files:['../outside.ts']}),/Unsafe/));
});
test('path-based impact does not promote broad domain tests to selected tests',()=>{
  fixture(({root})=>{const p=buildChangePlan(buildKnowledge(root),'src/catalog/Thing.tsx',{kind:'behavior'});
    assert.deepEqual(p.selectedTests,['src/catalog/Thing.test.tsx']);});
});

test('shared tiles select density and full-code contracts before release',()=>{
 fixture(({root,put})=>{
  const tile='src/components/product-master-v2/PatternTile.tsx';put(tile,'');
  const plan=buildChangePlan(buildKnowledge(root),tile,{kind:'fix'});
  assert.deepEqual(plan.focusedBrowserCases.map(c=>c.file),['tests/ui/card-colorway-flow.spec.ts','tests/ui/sample-directory.spec.ts']);
  for(const c of plan.focusedBrowserCases){
   assert(plan.selectedTests.includes(c.file));
   assert(fs.readFileSync(c.file,'utf8').includes(c.title));
  }
 });
});
