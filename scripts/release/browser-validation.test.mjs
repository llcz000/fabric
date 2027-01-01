import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {readdirSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as packageScope from './browser-validation.mjs';
import {selectBrowserValidation,executeBrowserValidation,deletionGuidanceReviewedFiles,adminDocumentLookupReviewedFiles,manualSelectionReviewedFiles,patternSelectionReviewedFiles,documentProductPickerReviewedFiles,documentPickerContinuationReviewedFiles,releaseBasics} from './browser-validation.mjs';

const gallery='src/components/product-master-v2/ModelGalleryV2.tsx';
const fabric='src/components/product-master-v2/FabricLibraryV2.tsx';
const gallerySpec='tests/ui/model-gallery.spec.ts';
const smoke=releaseBasics.map(test=>test.file);
const customerRenamePaths=['server/customer-samples/sessionDirectory.test.ts','server/customer-samples/sessionDirectory.ts',
 'server/customer-samples/sessionRead.ts','server/customers/model.ts','server/customers/routes.test.ts','server/customers/routes.ts',
 'server/customers/service.test.ts','server/customers/service.ts','server/customers/sessionBridge.ts',
 'src/components/customers/customerModel.test.ts','src/components/customers/customerModel.ts'];
const customerSpecs=['tests/ui/customer-delete-address.spec.ts','tests/ui/sample-directory.spec.ts',
 'tests/ui/scan-selection.spec.ts','tests/ui/sample-card-review.spec.ts'];
const customerFormSpec='tests/ui/customer-delete-address.spec.ts';
const customerFormPaths=['src/components/customers/CustomerContactPasteDialog.tsx','src/components/customers/CustomerProfileDialog.tsx',
 'src/components/customers/CustomerProfileForm.tsx','src/components/customers/customerContactText.test.ts',
 'src/components/customers/customerContactText.ts',customerFormSpec,'tools/ui-preview/customerWorkspaceReview.tsx'];
const customerFormUnits=['src/components/customers/customerContactText.test.ts','src/components/customers/customerModel.test.ts',
 'src/components/customers/CompactCustomerChoice.test.tsx','src/components/document-product-selector/V2DocumentWorkspace.test.ts'];
const customerUnits=['server/customers/service.test.ts','server/customers/routes.test.ts','server/customers/documentIntegration.test.ts',
 'server/customer-samples/sessionDirectory.test.ts','server/customer-samples/sessionDirectoryRoutes.test.ts',
 'server/customer-samples/sessionRead.test.ts','server/customer-samples/scanRepository.test.ts',
 'server/order-v2/documents.test.ts','src/components/customers/customerModel.test.ts'];
const printView='src/components/document-product-selector/V2DocumentPrintView.tsx';
const printQa='scripts/document-output-browser-qa.mjs';
const printSpec='tests/ui/document-delete.spec.ts';
const printUnits=['src/components/document-product-selector/V2DocumentPrintView.test.ts',
 'src/lib/documentPrintModel.test.ts','server/documentExcel.test.ts','server/order-v2/print.test.ts'];
const printRegistration=[printView,printQa,'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
const imageIngressUnits=['server/image-assets/policy.test.ts','server/image-assets/routes.test.ts',
 'server/image-assets/service.test.ts','server/image-assets/companyImages.test.ts','src/lib/imageAssets.test.ts'];
const files=[gallery,fabric,gallerySpec,...smoke,...imageIngressUnits,'src/components/product-master-v2/FabricLibraryV2.test.ts',
 'tests/ui/internal-fabric-design.spec.ts','tests/ui/internal-fabric-weight-unit.spec.ts','tests/ui/related-products.spec.ts',
 'scripts/release/targeted-fabric-ui.mjs','tools/ui-preview/modelGalleryReview.tsx',
 'tools/ui-preview/entries/ui-ux-model-gallery.html','tools/ui-preview/internalFabricReview.tsx',
 'tools/ui-preview/entries/ui-ux-internal-fabrics.html','docs/project/项目需求总览.md',
 printView,printQa,printSpec,...printUnits,
 ...new Set([...customerRenamePaths,...customerSpecs,...customerUnits,...customerFormPaths,...customerFormUnits])];
function context(changes,options={}){
 const previous={files:files.map(path=>({path,sha256:'old'}))};
 const current={files:previous.files.map(f=>({...f,sha256:changes.includes(f.path)?'new':f.sha256}))};
 for(const p of changes)if(!files.includes(p)){previous.files.push({path:p,sha256:'old'});current.files.push({path:p,sha256:'new'});}
 return {previous,current,baselineReleaseId:'verified-release',sourceSha256:'candidate-sha',...options};
}

const ranking='src/components/document-product-selector/SelectionRanking.tsx';
const statsPanel='src/components/document-product-selector/V2DocumentStats.tsx';
const statsUnits=['server/customer-samples/sessionRanking.test.ts','src/components/document-product-selector/V2DocumentStats.test.ts'];
const statsSpec='tests/ui/acceptance-layout.spec.ts';
test('mobile entry covers dashboard, directory, scanning and Back only for the reviewed navigation diff',()=>{
 const path='src/components/product-master-v2/useV2Navigation.ts';
 const ctx=context([path]);
 const checks=[statsSpec,'tests/ui/dual-qr.spec.ts','src/components/product-master-v2/uiExperience.test.ts',
  'src/components/product-master-v2/v2BackGuard.test.ts','src/lib/sampleCardScanLink.test.ts'];
 for(const manifest of [ctx.previous,ctx.current]){
  for(const file of checks)if(!manifest.files.some(f=>f.path===file))manifest.files.push({path:file,sha256:'same'});
 }
 ctx.previous.files.find(f=>f.path===path).sha256='1cc4b9c6bd5746165912508737b412887b4441258d2bdb1cd1f60039e950b3fc';
 const candidate=ctx.current.files.find(f=>f.path===path);
 candidate.sha256='d076bd65342cd09b5cdfeaa7a55ae59a91590a8432c57bc6eea31e7a0b599ea9';
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 for(const file of [...checks,'tests/ui/sample-directory.spec.ts','tests/ui/scan-selection.spec.ts'])
  assert.ok([...plan.specs,...plan.unitFiles].includes(file),file);
 candidate.sha256='other';
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});
const directoryRoute='server/customer-samples/sessionDirectoryRoutes.ts';
function dashboardContext(changes,options={}){
 const result=context(changes,options);
 for(const side of ['previous','current'])for(const name of [ranking,statsPanel,...statsUnits,statsSpec,directoryRoute]){
  if(!result[side].files.some(f=>f.path===name))result[side].files.push({path:name,sha256:'old'});
 }
 return result;
}
test('dashboard additions ship with both contracts, P0 and the actual dashboard browser tests',()=>{
 const ctx=dashboardContext([ranking,statsPanel,...statsUnits,statsSpec,'scripts/release/browser-validation.mjs']);
 ctx.previous.files=ctx.previous.files.filter(f=>![ranking,statsUnits[0]].includes(f.path));
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 assert.deepEqual(plan.specs,[...smoke,statsSpec].sort());
 assert.deepEqual(plan.unitFiles,statsUnits);
 assert(plan.releaseChecks.includes('node'));
 assert.equal(plan.requiredCases.length,2);
 assert.deepEqual(selectBrowserValidation(dashboardContext([ranking])).unitFiles,statsUnits);
 const testsOnly=selectBrowserValidation(dashboardContext(statsUnits));
 assert.equal(testsOnly.mode,'none');assert.deepEqual(testsOnly.unitFiles,statsUnits);
});
test('customer workspace retains both customer and selection contracts when combined with the dashboard',()=>{
 const paths=['src/components/customers/CustomerWorkspace.tsx','src/components/customers/CustomerWorkspace.test.ts'];
 const plan=selectBrowserValidation(dashboardContext([ranking,...paths]));
 assert.equal(plan.mode,'scoped');
 for(const name of [statsSpec,...customerSpecs])assert(plan.specs.includes(name),name);
 for(const name of [...statsUnits,...customerUnits,...customerFormUnits,paths[1]])assert(plan.unitFiles.includes(name),name);
});
test('dashboard shared directory and fixture retain adjacent coverage',()=>{
 for(const file of [directoryRoute,'server/customer-samples/sessionDirectory.ts']){
  const plan=selectBrowserValidation(dashboardContext([file]));
  assert.equal(plan.mode,'scoped');
  for(const name of [statsSpec,...customerSpecs])assert(plan.specs.includes(name),name);
  for(const name of [...statsUnits,...customerUnits])assert(plan.unitFiles.includes(name),name);
 }
 const preview=dashboardContext(['tools/ui-preview/documentBrowserReview.tsx']);
 for(const name of ['tests/ui/document-product-picker.spec.ts','tests/ui/document-delete.spec.ts','tests/ui/product-image-grid.spec.ts'])
  for(const side of ['previous','current'])if(!preview[side].files.some(f=>f.path===name))preview[side].files.push({path:name,sha256:'old'});
 const plan=selectBrowserValidation(preview);
 assert(plan.specs.includes('tests/ui/document-product-picker.spec.ts'));
 assert(plan.specs.includes(statsSpec));
});
test('explicit full UI cannot override unresolved paths or drop focused tests',()=>{
 const unknown='src/components/document-product-selector/Unexpected.tsx';
 const ctx=dashboardContext([ranking,unknown,'package.json']);
 ctx.previous.files=ctx.previous.files.filter(f=>f.path!==unknown);
 const automatic=selectBrowserValidation(ctx);
 const full=selectBrowserValidation({...ctx,fullUi:true});
 assert.equal(full.mode,'review');assert.equal(full.reason,automatic.reason);assert.equal(full.automaticReason,automatic.reason);
 assert.deepEqual(full.unscopedChanges,[unknown]);assert.deepEqual(full.unmappedFiles,[unknown,'package.json'].sort());
 assert.equal(full.packageImpact.kind,'conservative');
 assert.deepEqual(full.unitFiles,statsUnits);
 assert.deepEqual(full.specs,[]); // unresolved paths cannot launch tests
 assert.equal(selectBrowserValidation(dashboardContext([ranking],{fullUi:true})).automaticReason,'exact-registered-page-scope');
 assert.throws(()=>selectBrowserValidation({...ctx,quickUi:true}),/registered impact/);
});
test('a different passing layout test cannot replace either dashboard acceptance case',()=>{
 const root=path.resolve('fixture-root');
 for(const fullUi of [false,true]){
  const plan=selectBrowserValidation(dashboardContext([ranking],{fullUi}));
  assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(_exe,args,opts){
   if(opts.label==='uiBrowserTests')return reportFor([statsSpec,...smoke],root);
  }}),/required.*case/i);
 }
});
test('missing ranking coverage, deletions and shared changes stay protected',()=>{
 for(const missing of [statsSpec,...statsUnits]){
  const ctx=dashboardContext([ranking]);
  for(const side of ['previous','current'])ctx[side].files=ctx[side].files.filter(f=>f.path!==missing);
  assert.equal(selectBrowserValidation(ctx).mode,'review');
  const full=selectBrowserValidation({...ctx,fullUi:true});
  assert(full.missingChecks.includes(missing));
  assert.throws(()=>executeBrowserValidation(full,{run(){throw Error('must stop before build');}}),/missing required/i);
 }
 const deleted=dashboardContext([ranking]);deleted.current.files=deleted.current.files.filter(f=>f.path!==ranking);
 assert.equal(selectBrowserValidation(deleted).mode,'review');
 for(const path of ['src/App.tsx','scripts/release/cli.mjs','scripts/fabric-knowledge-registry.json','scripts/tsconfig-ci-backend.json'])
  assert.equal(selectBrowserValidation(dashboardContext([ranking,path])).mode,'review');
});
const governancePaths=['scripts/fabric-change-router.mjs','scripts/fabric-change-router.test.mjs',
 'scripts/fabric-ui-selfcheck.mjs','scripts/fabric-ui-selfcheck.test.mjs',
 'scripts/fabric-dev-feedback.mjs','scripts/fabric-dev-feedback.test.mjs',
 'scripts/fabric-knowledge-graph.mjs','scripts/fabric-knowledge-graph.test.mjs',
 'scripts/check-v2-remote-ci.mjs','scripts/check-v2-remote-ci.test.mjs','scripts/check-fabric-v2-doc-navigation.mjs'];
test('release governance scope is discoverable in the knowledge registry without bypassing review of the registry itself',()=>{
 const registry=JSON.parse(readFileSync(new URL('../fabric-knowledge-registry.json',import.meta.url),'utf8'));
 const domain=registry.domains.find(domain=>domain.id==='development-governance');
 assert.deepEqual([...domain.source].sort(),[...governancePaths,'scripts/fabric-knowledge-registry.json'].sort());
 assert.equal(selectBrowserValidation(context(['scripts/fabric-knowledge-registry.json'])).mode,'review');
});
function governanceContext(changes, options={}){
 const ctx=context(changes,options);
 for(const side of ['current','previous'])for(const name of governancePaths){
  if(!ctx[side].files.some(file=>file.path===name))ctx[side].files.push({path:name,sha256:'old'});
 }
 return ctx;
}
test('exact development-governance changes run targeted checks and build without Playwright',()=>{
 const ctx=governanceContext(governancePaths,{quickUi:true});
 ctx.previous.files=ctx.previous.files.filter(file=>!file.path.startsWith('scripts/fabric-dev-feedback.'));
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'none');
 assert.equal(plan.reason,'development-governance-only');
 assert.deepEqual(plan.specs,[]);
 assert(plan.impact.every(file=>file.areas.includes('development-governance')));
 const root=path.resolve('fixture-root'),steps=[],commands=[];
 executeBrowserValidation(plan,{root,dir:root,buildCandidate(){steps.push('build');},run(_exe,args,options){
  steps.push(options.label);commands.push(args);
 }});
 assert.equal(steps.at(-1),'build');
 assert(!steps.includes('uiBrowserTests'));
 for(const required of ['scripts/fabric-change-router.test.mjs','scripts/fabric-ui-selfcheck.test.mjs','scripts/fabric-dev-feedback.test.mjs',
  'scripts/fabric-knowledge-graph.test.mjs','scripts/check-v2-remote-ci.test.mjs','scripts/check-fabric-v2-doc-navigation.mjs']){
  assert(commands.some(args=>args.includes(required)),required);
  assert.equal(commands.flat().filter(arg=>arg===required).length,1,required+' must not run twice');
 }
});
test('governance is scoped by literal paths and never suppresses mixed business, shared or missing checks',()=>{
 const tool=governancePaths[0];
 const mixed=selectBrowserValidation(governanceContext([tool,gallery]));
 assert.equal(mixed.mode,'scoped');
 assert.deepEqual(mixed.specs,[...smoke,gallerySpec].sort());
 assert(mixed.releaseChecks.includes('change-router'));
 for(const risky of ['package.json','scripts/release/cli.mjs','scripts/ui-workflow-gate.mjs','scripts/fabric-change-router-extra.mjs']){
  assert.equal(selectBrowserValidation(governanceContext([tool,gallery,risky])).mode,'review',risky);
 }
 const removed=governanceContext([tool]);
 removed.current.files=removed.current.files.filter(file=>file.path!==tool);
 assert.equal(selectBrowserValidation(removed).mode,'review');
 const missingTest=governanceContext([tool]);
 for(const side of ['previous','current'])missingTest[side].files=missingTest[side].files.filter(file=>file.path!==governancePaths[1]);
 assert.equal(selectBrowserValidation(missingTest).reason,'missing-required-check');
 assert.equal(selectBrowserValidation(governanceContext([tool],{fullUi:true})).mode,'full');
});
test('new desktop self-check companions have an exact test-only release mapping',()=>{
 for(const file of ['tests/ui/internal-card-search.spec.ts','tests/ui/library-pagination.spec.ts']){
  const plan=selectBrowserValidation(context([file]));
  assert.equal(plan.mode,'scoped');
  assert.deepEqual(plan.specs,[...smoke,file].sort());
  assert(!plan.unmappedFiles?.includes(file));
 }
});
const hashPackage=bytes=>createHash('sha256').update(bytes).digest('hex');
const basePackage={name:'fixture',scripts:{build:'vite build'},dependencies:{react:'19.2.0'}};
const nextPackage={...basePackage,scripts:{...basePackage.scripts,'change:plan':'node scripts/fabric-change-router.mjs'}};
function packageContext(previous=basePackage,candidate=nextPackage,extra=[]){
 const ctx=governanceContext(['package.json',...extra]);
 const pair={previous:Buffer.from(JSON.stringify(previous)),current:Buffer.from(JSON.stringify(candidate))};
 for(const side of ['previous','current'])ctx[side].files.find(file=>file.path==='package.json').sha256=hashPackage(pair[side]);
 return {...ctx,packageEvidence:pair};
}
test('hash-bound package dev-script additions run their checks without opening Playwright',()=>{
 const plan=selectBrowserValidation(packageContext());
 assert.equal(plan.mode,'none');
 assert.equal(plan.reason,'development-governance-only');
 assert.deepEqual(plan.releaseChecks,['change-router']);
 assert.deepEqual(plan.packageImpact.changedScripts,['change:plan']);
 assert.equal(plan.packageImpact.kind,'verified-development-scripts');
 assert(plan.impact.find(p=>p.file==='package.json').areas.includes('development-governance'));
 const mixed=selectBrowserValidation(packageContext(basePackage,nextPackage,[gallery]));
 assert.equal(mixed.mode,'scoped');
 assert.deepEqual(mixed.specs,[...smoke,gallerySpec].sort());
 assert(mixed.releaseChecks.includes('change-router'));
});
test('package proof is tied to both manifests and cannot exempt runtime, lockfiles, hooks or unknown script values',()=>{
 const first=packageContext();
 for(const bad of [
  {...first,packageEvidence:undefined},
  {...first,packageEvidence:{...first.packageEvidence,previous:Buffer.from('{}')}},
  {...first,packageEvidence:{...first.packageEvidence,current:Buffer.from('{}')}},
  packageContext(basePackage,{...nextPackage,dependencies:{react:'19.3.0'}}),
  packageContext(basePackage,{...nextPackage,scripts:{...nextPackage.scripts,build:'vite build --mode alt'}}),
  packageContext(basePackage,{...nextPackage,scripts:{...nextPackage.scripts,'prebuild':'node scripts/dev.mjs'}}),
  packageContext(basePackage,{...nextPackage,scripts:{...nextPackage.scripts,'change:plan':'node scripts/other.mjs'}}),
  packageContext(nextPackage,basePackage),
  packageContext(basePackage,nextPackage,['package-lock.json']),
 ])assert.equal(selectBrowserValidation(bad).mode,'review');
 assert.equal(selectBrowserValidation({...first,fullUi:true}).mode,'full');
 const missing=packageContext();
 missing.current.files=missing.current.files.filter(file=>file.path!=='scripts/fabric-change-router.test.mjs');
 assert.equal(selectBrowserValidation(missing).reason,'added-or-removed-code');
});
test('all five known development commands select deduplicated governance checks, without weakening knowledge validation',()=>{
 const oldKnowledge='node scripts/fabric-knowledge-graph.mjs audit && node scripts/check-fabric-v2-doc-navigation.mjs && node --test scripts/fabric-knowledge-graph.test.mjs';
 const before={...basePackage,scripts:{...basePackage.scripts,'knowledge:check':oldKnowledge}};
 const after={...before,scripts:{...before.scripts,'change:plan':'node scripts/fabric-change-router.mjs',
  'test:change-router':'node --test scripts/fabric-change-router.test.mjs',
  'dev-feedback':'node scripts/fabric-dev-feedback.mjs',
  'test:dev-feedback':'node --test scripts/fabric-dev-feedback.test.mjs',
  'knowledge:check':oldKnowledge+' && node --test scripts/fabric-change-router.test.mjs scripts/fabric-dev-feedback.test.mjs'}};
 const p=selectBrowserValidation(packageContext(before,after));
 assert.equal(p.mode,'none');
 assert.equal(p.packageImpact.changedScripts.length,5);
 assert.deepEqual(p.releaseChecks,['change-router','dev-feedback','knowledge-graph']);
 assert.equal(selectBrowserValidation(packageContext(after,before)).mode,'review');
 const hooked={...before,scripts:{...before.scripts,build:'npm run change:plan && vite build'}};
 const hookedNext={...after,scripts:{...after.scripts,build:hooked.scripts.build}};
 assert.equal(selectBrowserValidation(packageContext(hooked,hookedNext)).mode,'review');
});

test('package evidence requires a raw snapshot bound to the verified release baseline, not just a local file',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'fabric-package-evidence-'));
 try{
  const c=packageContext(),release=path.join(dir,'artifacts/releases/verified-release/package');
  mkdirSync(release,{recursive:true});
  writeFileSync(path.join(dir,'package.json'),c.packageEvidence.current);
  writeFileSync(path.join(release,'source-input-package.json'),c.packageEvidence.previous);
  const old=hashPackage(c.packageEvidence.previous);
  const base={releaseId:c.baselineReleaseId,packageSourceSha256:old};
  assert.equal(packageScope.PACKAGE_INPUT_SNAPSHOT,'source-input-package.json');
  assert.deepEqual(packageScope.readPackageEvidence({root:dir,baseline:base,context:c}),c.packageEvidence);
  assert.equal(packageScope.readPackageEvidence({root:dir,baseline:{...base,packageSourceSha256:undefined},context:c}),null);
  assert.equal(packageScope.readPackageEvidence({root:dir,baseline:{...base,releaseId:'other-release'},context:c}),null);
  writeFileSync(path.join(release,packageScope.PACKAGE_INPUT_SNAPSHOT),'{}');
  assert.equal(packageScope.readPackageEvidence({root:dir,baseline:base,context:c}),null);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('existing stylesheet-only visual changes skip Playwright suites but retain the release build',()=>{
 const css='src/components/product-master-v2/sampleDirectory.css';
 const plan=selectBrowserValidation(context([css]));
 assert.equal(plan.mode,'none');assert.equal(plan.reason,'stylesheet-only-visual-change');
 assert.deepEqual(plan.specs,[]);assert.deepEqual(plan.unitFiles,[]);
 const mixed=selectBrowserValidation(context([css,gallery]));
 assert.notEqual(mixed.reason,'stylesheet-only-visual-change');
});

test('pattern library scope registers upload and image-grid additions without accepting a removed spec',()=>{
 const newFiles=['src/components/product-master-v2/PatternThumbnail.tsx','src/components/product-master-v2/patternWorkspace.css',
  'src/components/product-master-v2/ImageUploadField.tsx','src/components/product-master-v2/imageUploadField.css',
  'src/components/product-master-v2/PatternImageGrid.tsx','tests/ui/pattern-grid.spec.ts',
  'tests/ui/pattern-visual-polish.spec.ts','tests/ui/pattern-workspace-review.spec.ts'];
 const required=[
  'tests/ui/pattern-dimensions.spec.ts','tests/ui/pattern-pagination.spec.ts','tests/ui/deletion-guidance.spec.ts',
  'server/product-master/patternImageImport.test.ts','server/product-master/patternCatalog.test.ts',
  ...['PatternLibraryV2','PatternOriginalViewer','TopicFilterDropdown','patternBulkImportModel','nineUiGaps']
   .map(name=>'src/components/product-master-v2/'+name+'.test.ts')];
 const candidate=context([...newFiles,...required,'src/components/product-master-v2/PatternDimensionFields.tsx',
  'src/components/product-master-v2/TopicTagPicker.tsx',
  'server/product-master/patternImageImport.ts','scripts/release/browser-validation.mjs']);
 // The existing shared image test is available on the verified baseline.
 for(const p of ['tests/ui/product-image-upload.spec.ts','server/product-master/productsV2.test.ts',
  'server/product-master/schemaContract.test.ts','server/product-master/v2ProductionMigration.test.ts',
  'server/product-master/productImageCategoryReuseSchema.test.ts','server/product-master/p7MediaOrderLifecycle.test.ts',
  'src/components/product-master-v2/ProductEditorV2.test.ts']){
  candidate.previous.files.push({path:p,sha256:'old'});candidate.current.files.push({path:p,sha256:'old'});
 }
 candidate.previous.files=candidate.previous.files.filter(file=>!newFiles.includes(file.path));
 const plan=selectBrowserValidation(candidate);
 assert.equal(plan.mode,'scoped');
 assert(plan.profiles.includes('pattern-library'));
 assert(plan.specs.includes('tests/ui/pattern-visual-polish.spec.ts'));
 assert(plan.specs.includes('tests/ui/pattern-grid.spec.ts'));
 assert.deepEqual(plan.releaseChecks,['node']);
 // The master edit writes tags, images and deletions in a single transaction.
 const edit=structuredClone(candidate);
 const units=['colorwayIdentity','colorwayEditorAtomic','patternMasters','patternDeletion','sharedTags']
  .map(name=>'server/product-master/'+name+'.test.ts');
 const sources=['colorwayIdentity','patternMasters','sharedTags'].map(name=>'server/product-master/'+name+'.ts');
 for(const path of [...sources,...units,'src/components/product-master-v2/PatternDeleteDialog.tsx']){
  edit.previous.files.push({path,sha256:'old'});
  edit.current.files.push({path,sha256:units.includes(path)&&!path.endsWith('/patternMasters.test.ts')?'old':'new'});
 }
 const editPlan=selectBrowserValidation(edit);
 assert.equal(editPlan.mode,'scoped');
 assert(editPlan.specs.includes('tests/ui/deletion-guidance.spec.ts'));
 assert(units.every(file=>editPlan.unitFiles.includes(file)));
 const editor=structuredClone(edit);
 const editorFile='src/components/product-master-v2/PatternColorwayEditor.tsx';
 for(const item of editor.current.files){
  if(!editor.previous.files.some(old=>old.path===item.path))editor.previous.files.push({...item});
  if(!sources.includes(item.path))item.sha256=editor.previous.files.find(old=>old.path===item.path).sha256;
 }
 editor.previous.files.push({path:editorFile,sha256:'old'});
 editor.current.files.push({path:editorFile,sha256:'new'});
 const focused=selectBrowserValidation(editor);
 assert.equal(focused.mode,'scoped',JSON.stringify(focused.missingChecks));
 assert.equal(focused.requiredCases?.length,5);
 assert.equal(focused.priorities.p0.length,2);
 assert(focused.originalSpecs.length>focused.specs.length);
 const fixtureRoot=path.resolve('editor-fixture');
 const cases=[...releaseBasics,...focused.requiredCases];
 const report=JSON.parse(reportFor(cases.map(c=>c.file),fixtureRoot));
 report.suites[0].specs.forEach((spec,i)=>{spec.title=cases[i].title;spec.tests[0].results[0].duration=i+1;});
 const execute=()=>executeBrowserValidation(focused,{root:fixtureRoot,dir:fixtureRoot,run:()=>JSON.stringify(report)});
 const isolated=structuredClone(editor);
 for(const file of isolated.current.files)file.sha256=isolated.previous.files.find(old=>old.path===file.path).sha256;
 const change=name=>{
  const path='src/components/product-master-v2/'+name+'.tsx';
  if(!isolated.current.files.some(f=>f.path===path)){
   isolated.previous.files.push({path,sha256:'old'});isolated.current.files.push({path,sha256:'new'});
  }else isolated.current.files.find(f=>f.path===path).sha256='edited';
  return selectBrowserValidation(isolated);
 };
 const page=change('PatternPagination');
 assert.equal(page.requiredCases.length,2);
 assert.deepEqual(page.priorities.p1,['tests/ui/pattern-pagination.spec.ts']);
 assert.equal(change('PatternDimensionFields').requiredCases.length,5);
 assert.equal(change('PatternTagControls').requiredCases.length,9);
 assert.equal(change('PatternLibraryV2').caseFilter,undefined);
 const recorded=execute();
 assert.equal(recorded.passedCases.length,7);
 assert.equal(recorded.passedCases[6].durationMs,7);
 report.suites[0].specs.push({...report.suites[0].specs[2],title:'unrelated'});
 assert.throws(execute,/extra or duplicate/);
 report.suites[0].specs.pop();
 report.stats.skipped=1;
 assert.throws(execute,/skipped cases/);
 report.suites[0].specs.pop();
 assert.throws(execute,/required case not passed/);
 assert(units.every(file=>focused.unitFiles.includes(file)));
 assert.equal(selectBrowserValidation({...editor,fullUi:true}).mode,'full');
 editor.current.files.find(item=>item.path.endsWith('/patternImageImport.ts')).sha256='also-changed';
 assert.equal(selectBrowserValidation(editor).caseFilter,undefined);
 const missing=structuredClone(edit);
 missing.current.files=missing.current.files.filter(item=>item.path!==units[1]);
 assert.notEqual(selectBrowserValidation(missing).mode,'scoped');
 const unknown=structuredClone(edit);
 unknown.current.files.push({path:'server/product-master/newEditor.ts',sha256:'new'});
 for(const fullUi of [false,true]){
  const blocked=selectBrowserValidation({...unknown,fullUi});
  assert.equal(blocked.mode,'review');
  assert.throws(()=>executeBrowserValidation(blocked,{run:()=>assert.fail('unexpected execution')}),/unresolved change impact/);
 }
 candidate.current.files=candidate.current.files.filter(file=>file.path!=='tests/ui/pattern-grid.spec.ts');
 assert.equal(selectBrowserValidation(candidate).mode,'review');
});

test('active sample reference migration runs its product checks and edited specs without activating their entire profiles',()=>{
 const spec='tests/ui/catalog-number-sort.spec.ts',schema='server/customer-samples/activeProductReferenceSchema.ts';
 const candidate=context([spec,schema,'scripts/release/browser-validation.mjs','scripts/release/migrations.ts',
  gallerySpec,'tools/ui-preview/internalFabricReview.tsx','tests/ui/dual-qr.spec.ts',
  'server/customer-samples/schemaContract.test.ts','server/product-master/productSearch.test.ts',
  'src/components/product-master-v2/ProductCatalogV2.test.ts','src/components/product-master-v2/productCardAssociation.test.ts',
  'src/components/product-master-v2/uiExperience.test.ts'],{migrations:['active-sample-product-reference']});
 candidate.previous.files=candidate.previous.files.filter(file=>file.path!==schema);
 const result=selectBrowserValidation(candidate);
 assert.equal(result.mode,'scoped');
 assert.deepEqual(result.profiles,['product-deletion']);
 assert.deepEqual(result.specs,[spec,gallerySpec,'tests/ui/dual-qr.spec.ts',...smoke].sort());
 assert.deepEqual(result.releaseChecks,['node','python']);
});

test('gallery changes and their exact fixture/spec select module checks plus shared smoke from manifest differences',()=>{
 const ctx=context([gallery,gallerySpec,'tools/ui-preview/modelGalleryReview.tsx','docs/project/项目需求总览.md']);
 const result=selectBrowserValidation(ctx);
 assert.equal(result.mode,'scoped');assert.deepEqual(result.profiles,['model-gallery']);
 assert.deepEqual(result.specs,[gallerySpec,...smoke].sort());
 assert.equal(result.baselineReleaseId,'verified-release');assert.equal(result.candidateManifestSha256,'candidate-sha');
 assert.deepEqual(result.changedFiles,[gallery,gallerySpec,'tools/ui-preview/modelGalleryReview.tsx','docs/project/项目需求总览.md'].sort());
});

test('product grid additions include the new browser flow in the scoped release',()=>{
 const component='src/components/product-master-v2/ProductCatalogGrid.tsx';
 const spec='tests/ui/product-image-grid.spec.ts';
 const candidate=context([component,spec]);
 candidate.previous.files=candidate.previous.files.filter(file=>![component,spec].includes(file.path));
 const plan=selectBrowserValidation(candidate);
 assert.equal(plan.mode,'scoped');
 assert.deepEqual(plan.profiles,['product-grid']);
 assert.deepEqual(plan.specs,[spec,...smoke].sort());
 candidate.current.files=candidate.current.files.filter(file=>file.path!==spec);
 assert.equal(selectBrowserValidation(candidate).reason,'missing-required-check');
});
test('fabric scope preserves unit and post-build geometry checks and unions multiple known pages without duplicate smoke',()=>{
 const result=selectBrowserValidation(context([fabric,gallery]));
 assert.equal(result.mode,'scoped');assert.deepEqual(result.profiles,['fabric-library','model-gallery']);
 assert.deepEqual(result.unitFiles,['src/components/product-master-v2/FabricLibraryV2.test.ts']);
 assert.deepEqual(result.postBuildScripts,['scripts/release/targeted-fabric-ui.mjs']);
 assert.equal(result.specs.filter(f=>f===smoke[0]).length,1);
});
test('the customer rename release selects customer and sampling flows with service and order regression',()=>{
 const result=selectBrowserValidation(context(customerRenamePaths));
 assert.equal(result.mode,'scoped');assert.deepEqual(result.profiles,['customer-selection']);
 assert.deepEqual(result.specs,[...customerSpecs,...smoke].sort());
 assert.deepEqual(result.unitFiles,[...customerUnits].sort());
});
test('the customer form release selects its browser tests, shared smoke and the real document quick-create regression',()=>{
 const result=selectBrowserValidation(context([...customerFormPaths,'docs/project/项目需求总览.md']));
 assert.equal(result.mode,'scoped');assert.deepEqual(result.profiles,['customer-profile']);
 assert.deepEqual(result.specs,[customerFormSpec,...smoke].sort());
 assert.deepEqual(result.unitFiles,[...customerFormUnits].sort());
 for(const p of customerFormPaths)assert.equal(selectBrowserValidation(context([p])).mode,'scoped',p);
});
test('a customer form and customer-selection change keeps the required checks of both',()=>{
 const result=selectBrowserValidation(context([...customerFormPaths,'server/customers/service.ts']));
 assert.equal(result.mode,'scoped');assert.deepEqual(result.profiles,['customer-profile','customer-selection']);
 assert.deepEqual(result.specs,[...customerSpecs,...smoke].sort());
 assert.deepEqual(result.unitFiles,[...new Set([...customerUnits,...customerFormUnits])].sort());
});
test('missing quick-create coverage or an unrelated unregistered file cannot use the customer form scope',()=>{
 const unknown='src/components/document-product-selector/UnregisteredDocumentView.tsx';
 const mixed=selectBrowserValidation(context([...customerFormPaths,unknown]));
 assert.equal(mixed.mode,'review');assert.deepEqual(mixed.unmappedFiles,[unknown]);
 const ctx=context(customerFormPaths);
 ctx.current.files=ctx.current.files.filter(f=>f.path!=='src/components/document-product-selector/V2DocumentWorkspace.test.ts');
 assert.equal(selectBrowserValidation(ctx).reason,'added-or-removed-code');
 for(const side of ['previous','current'])ctx[side].files=ctx[side].files.filter(f=>f.path!=='src/components/document-product-selector/V2DocumentWorkspace.test.ts');
 assert.equal(selectBrowserValidation(ctx).reason,'missing-required-check');
});
test('a customer change with an unregistered permission file or a missing order check requires impact review',()=>{
 assert.equal(selectBrowserValidation(context([...customerRenamePaths,'server/customers/access.ts'])).mode,'review');
 const ctx=context(customerRenamePaths);
 for(const side of ['previous','current'])ctx[side].files=ctx[side].files.filter(f=>f.path!=='server/order-v2/documents.test.ts');
 assert.equal(selectBrowserValidation(ctx).reason,'missing-required-check');
});
test('shared code, server, runner, config and unknown scope require impact review even beside a known page',()=>{
 for(const p of ['src/components/ui/Toast.tsx','src/components/product-master-v2/modelGalleryClient.ts',
  'src/components/product-master-v2/ProductTryOnDialog.tsx','src/components/product-master-v2/v2Experience.css',
  'src/App.tsx','server/auth.ts','scripts/release/cli.mjs','package-lock.json','vite.config.ts',
  'playwright.ui.config.ts','tests/ui/acceptance-layout.spec.ts','tests/ui/unknown.spec.ts','tools/ui-preview/unknown.tsx']){
  const result=selectBrowserValidation(context([gallery,p]));
  assert.equal(result.mode,'review',p);assert.deepEqual(result.specs,[]);assert.match(result.reason,/unmapped/);
 }
});
test('added/deleted registered paths and missing selected tests cannot use scoped validation',()=>{
 for(const side of ['previous','current']){
  const ctx=context([gallery]);ctx[side].files=ctx[side].files.filter(f=>f.path!==gallery);
  assert.equal(selectBrowserValidation(ctx).mode,'review');
 }
 const ctx=context([gallery]);for(const side of ['previous','current'])ctx[side].files=ctx[side].files.filter(f=>f.path!==gallerySpec);
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});

test('sample review layout, acceptance updates and review-only rules use affected browser coverage',()=>{
 const folder='src/components/product-master-v2/';
 const styles=folder+'sampleReview.css',panel=folder+'SampleSelectionPanel.tsx';
 const checks=['sample-product-tile','acceptance-layout','card-colorway-flow','sample-directory','scan-selection','sample-card-review','sample-preparation'].map(p=>'tests/ui/'+p+'.spec.ts');
 const units=['ManualSelectionPane','SampleBusinessWorkspaceV2','SampleSelectionPanel'].map(p=>folder+p+'.test.ts');
 units.push('server/customer-samples/scanRepository.test.ts','server/customer-samples/cardScan.test.ts','server/customer-samples/cardScanRoutes.test.ts');
 const selector='scripts/release/browser-validation.mjs';
 const scenario=(extras=[])=>{
  const ctx=context([styles,panel,'tests/ui/acceptance-layout.spec.ts',selector,'AGENTS.md',...extras]);
  ctx.previous.files=ctx.previous.files.filter(entry=>entry.path!==styles);
  for(const name of [...checks,...units].filter(name=>!ctx.current.files.some(entry=>entry.path===name))){
   ctx.previous.files.push({path:name,sha256:'old'});
   ctx.current.files.push({path:name,sha256:'old'});
  }
  return ctx;
 };
 const plan=selectBrowserValidation(scenario());
 assert.equal(plan.mode,'scoped');
 const scan=selectBrowserValidation(scenario(['server/customer-samples/scanRepository.ts',
  'server/customer-samples/scanRepository.test.ts',folder+'SampleSelectionWorkspaceV2.tsx','tools/ui-preview/scanSelectionReview.tsx']));
 assert.equal(scan.mode,'scoped');
 for(const unit of units)assert.ok(scan.unitFiles.includes(unit));
 assert.ok(scan.specs.includes('tests/ui/scan-selection.spec.ts'));
 assert.equal(selectBrowserValidation(scenario(['server/customer-samples/unmapped.ts'])).mode,'review');
 assert.deepEqual(plan.profiles,['sample-selection-ui']);
 assert.deepEqual(plan.specs,[...new Set([...checks,...smoke])].sort());
 assert.deepEqual(plan.releaseChecks,['node']);
 assert.equal(selectBrowserValidation(scenario(['scripts/release/cli.mjs'])).mode,'review');
 const tile=folder+'SampleProductTile.tsx',spec='tests/ui/sample-product-tile.spec.ts';
 const toast='src/components/ui/Toast.tsx',registry='scripts/fabric-knowledge-registry.json';
 const batch=scenario([tile,spec,toast,registry]);
 batch.previous.files=batch.previous.files.filter(entry=>![tile,spec].includes(entry.path));
 batch.current.files.find(entry=>entry.path===toast).sha256='407a8a304c6132eb84b1b9e15e4734dc86cba54cb9e0910402029c3ab2dc97c5';
 batch.current.files.find(entry=>entry.path===registry).sha256='06fa689a0969ee903993ead505cdd26ea5619e96bbfd4d414354c152ae22e678';
 assert.equal(selectBrowserValidation(batch).mode,'review');
 batch.baselineReleaseId='20261212t123231588-b2f0e241';
 assert.equal(selectBrowserValidation(batch).mode,'scoped');
 assert.ok(selectBrowserValidation(batch).specs.includes(spec));
 for(const name of [toast,registry]){
  const drift=structuredClone(batch);
  drift.current.files.find(entry=>entry.path===name).sha256='unreviewed';
  assert.equal(selectBrowserValidation(drift).mode,'review');
 }
});
const selectionFolder='src/components/product-master-v2/';
const selectionScan='tests/ui/scan-selection.spec.ts';
const selectionDirectory='tests/ui/sample-directory.spec.ts';
const selectionTile='tests/ui/sample-product-tile.spec.ts';
const selectionCardFlow='tests/ui/card-colorway-flow.spec.ts';
const selectionLayout='tests/ui/acceptance-layout.spec.ts';
const selectionReview='tests/ui/sample-card-review.spec.ts';
const selectionPreparation='tests/ui/sample-preparation.spec.ts';
function selectionContext(changes,options={}){
 const ctx=context(changes,options);
 for(const name of [selectionScan,selectionDirectory,selectionTile,selectionCardFlow,selectionLayout,selectionReview,selectionPreparation,
  ...['ManualSelectionPane','SampleBusinessWorkspaceV2','SampleSelectionPanel'].map(p=>selectionFolder+p+'.test.ts'),
  'server/customer-samples/scanRepository.test.ts','server/customer-samples/cardScan.test.ts','server/customer-samples/cardScanRoutes.test.ts']){
   for(const side of ['current','previous'])if(!ctx[side].files.some(entry=>entry.path===name))ctx[side].files.push({path:name,sha256:'old'});
 }
 return ctx;
}
test('isolated scan, visual picker and detail changes retain their own paths and mandatory smoke only',()=>{
 const cases=[
  ['FocusedSampleSelection.tsx','sample-selection-scan',[selectionScan,selectionDirectory],['server/customer-samples/scanRepository.test.ts']],
  ['ManualSelectionPane.tsx','sample-selection-picker',[selectionScan,selectionTile,selectionCardFlow],[selectionFolder+'ManualSelectionPane.test.ts']],
  ['SampleSelectionPanel.tsx','sample-selection-detail',[selectionLayout,selectionScan,selectionTile,selectionCardFlow],[selectionFolder+'SampleSelectionPanel.test.ts']],
 ];
 for(const [file,profile,specs,units] of cases){
  const plan=selectBrowserValidation(selectionContext([selectionFolder+file],{quickUi:true}));
  assert.equal(plan.mode,'scoped');
  assert.deepEqual(plan.profiles,[profile]);
  assert.deepEqual(plan.specs,[...smoke,...specs].sort());
  assert.deepEqual(plan.unitFiles,units);
 }
});
const selectionContractTests=['src/components/customers/sampleCustomerIntegration.test.ts','src/lib/sampleCardScanLink.test.ts'];
test('changes to the registered existing selection unit tests do not activate Playwright',()=>{
 const plan=selectBrowserValidation(selectionContext(selectionContractTests,{quickUi:true}));
 assert.equal(plan.mode,'none');
 assert.equal(plan.reason,'registered-unit-tests-only');
 assert.deepEqual(plan.unitFiles,[...selectionContractTests].sort());
 assert.deepEqual(plan.specs,[]);
 assert(plan.impact.every(({areas})=>areas.includes('sample-selection-contract-unit')));
 const root=path.resolve('fixture-root'),steps=[];
 executeBrowserValidation(plan,{root,dir:root,buildCandidate(){steps.push(['build']);},run(_exe,args){steps.push(args);}});
 assert.deepEqual(steps,[['scripts/run-ts-tests.mjs',...plan.unitFiles],['build']]);
});
test('registered unit changes retain mixed business scopes and cannot bless new, deleted or unknown files',()=>{
 const mixed=selectBrowserValidation(selectionContext([selectionContractTests[0],selectionFolder+'FocusedSampleSelection.tsx']));
 assert.equal(mixed.mode,'scoped');
 assert.deepEqual(mixed.specs,[...smoke,selectionScan,selectionDirectory].sort());
 assert(mixed.unitFiles.includes(selectionContractTests[0]));
 const css=selectBrowserValidation(selectionContext([selectionContractTests[1],selectionFolder+'sampleReview.css']));
 assert.equal(css.mode,'none');
 assert.deepEqual(css.unitFiles,[selectionContractTests[1]]);
 for(const side of ['previous','current']){
  const ctx=selectionContext(selectionContractTests);
  ctx[side].files=ctx[side].files.filter(file=>file.path!==selectionContractTests[0]);
  assert.equal(selectBrowserValidation(ctx).mode,'review');
 }
 for(const file of ['src/lib/sampleCardScanLink.ts','src/lib/unknown.test.ts','package.json']){
  assert.equal(selectBrowserValidation(selectionContext([...selectionContractTests,file])).mode,'review',file);
 }
 assert.equal(selectBrowserValidation(selectionContext(selectionContractTests,{fullUi:true})).mode,'full');
});

test('an edited registered browser spec executes even alongside a different business area',()=>{
 const plan=selectBrowserValidation(selectionContext([gallery,selectionScan]));
 assert.equal(plan.mode,'scoped');
 assert.deepEqual(plan.profiles,['model-gallery']);
 assert.deepEqual(plan.specs,[...smoke,gallerySpec,selectionScan].sort());
 assert.deepEqual(plan.priorities.p1,[gallerySpec,selectionScan].sort());
 const root=path.resolve('fixture-root');
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,
  run(){return reportFor([gallerySpec,...smoke],root);}}),/browser validation/i);
});
test('a registered edited browser spec also runs with backend-only changes',()=>{
 const plan=selectBrowserValidation(selectionContext(['server/image-assets/processor.ts',selectionScan]));
 assert.equal(plan.mode,'scoped');
 assert.deepEqual(plan.specs,[...smoke,selectionScan].sort());
 assert(plan.unitFiles.includes('server/image-assets/policy.test.ts'));
});
test('mixed selection paths take the union; shared styling and missing checks retain protective coverage',()=>{
 const choose=(files,options)=>selectBrowserValidation(selectionContext(files.map(f=>selectionFolder+f),options));
 for(const path of ['SampleSessionDirectory.tsx','sampleDirectory.css','SampleScanCustomerStep.tsx']){
  const changed=path.endsWith('.css')?[path,'SampleSessionDirectory.tsx']:[path];
  const result=choose(changed);
  assert.equal(result.mode,'scoped',path);
  assert.deepEqual(result.profiles,['sample-selection-ui']);
  assert(result.specs.includes(selectionDirectory)&&result.specs.includes(selectionScan));
  const incomplete=selectionContext(changed.map(p=>selectionFolder+p));
  incomplete.current.files=incomplete.current.files.filter(entry=>entry.path!==selectionDirectory);
  assert.equal(selectBrowserValidation(incomplete).mode,'review');
 }
 const union=choose(['FocusedSampleSelection.tsx','ManualSelectionPane.tsx']);
 assert.deepEqual(union.specs,[...smoke,selectionScan,selectionDirectory,selectionTile,selectionCardFlow].sort());
 assert.equal(choose(['FocusedSampleSelection.tsx','sampleReview.css']).specs.length,9);
 assert.equal(choose(['FocusedSampleSelection.tsx','SampleBusinessWorkspaceV2.tsx']).specs.length,9);
 assert.equal(choose(['FocusedSampleSelection.tsx'],{fullUi:true}).mode,'full');
 const missing=selectionContext([selectionFolder+'FocusedSampleSelection.tsx']);
 missing.current.files=missing.current.files.filter(entry=>entry.path!==selectionScan);
 assert.equal(selectBrowserValidation(missing).mode,'review');
});
test('migration and explicit full UI overrides cannot be downgraded by quick UI; documents alone need no browser run',()=>{
 assert.equal(selectBrowserValidation(context([gallery],{migrations:['model-gallery']})).mode,'review');
 assert.equal(selectBrowserValidation(context([gallery],{fullUi:true})).mode,'full');
 assert.throws(()=>selectBrowserValidation(context([gallery,'server/auth.ts'],{quickUi:true})),/quick-ui/);
 assert.throws(()=>selectBrowserValidation(context([],{quickUi:true})),/quick-ui/);
 assert.equal(selectBrowserValidation(context(['docs/project/项目需求总览.md'])).mode,'none');
 assert.equal(selectBrowserValidation(context([gallerySpec])).mode,'scoped');
});
test('customer history date hotfix omits browser regression only for the existing approved files',()=>{
 const date='server/customers/service.ts';
 const options={customerHistoryHotfix:true,baselineReleaseId:'20261110t020116583-0e0eb9e3'};
 const changes=[date,'server/customers/service.testFixture.ts','server/customers/v12.test.ts','scripts/release/cli.mjs'];
 const plan=selectBrowserValidation(context(changes,options));
 assert.equal(plan.mode,'none');assert.equal(plan.reason,'customer-history-date-hotfix');
 assert.equal(selectBrowserValidation(context(changes)).mode,'review');
 for(const extra of [gallery,'server/customers/access.ts','scripts/release/remote.py'])assert.throws(()=>selectBrowserValidation(context([...changes,extra],options)),/date hotfix/);
 assert.throws(()=>selectBrowserValidation(context(changes.slice(1),options)),/date hotfix/);
 assert.throws(()=>selectBrowserValidation(context(changes,{...options,baselineReleaseId:'later-release'})),/date hotfix/);
 assert.throws(()=>selectBrowserValidation(context(changes,{...options,migrations:['sample-contact']})),/date hotfix/);
 const added=context(changes,options);added.previous.files=added.previous.files.filter(file=>file.path!==date);
 assert.throws(()=>selectBrowserValidation(added),/date hotfix/);
});
test('document print layout changes select document browser, print-model and post-build print checks',()=>{
 const result=selectBrowserValidation(context([printView,printQa]));
 assert.equal(result.mode,'scoped');
 assert.deepEqual(result.profiles,['document-print']);
 assert.deepEqual(result.specs,[...smoke,printSpec].sort());
 assert.deepEqual(result.unitFiles,[...printUnits].sort());
 assert.deepEqual(result.postBuildScripts,[printQa]);
 const missing=context([printView]);
 missing.current.files=missing.current.files.filter(file=>file.path!==printSpec);
 assert.equal(selectBrowserValidation(missing).mode,'review');
});
test('the document print scope registration can ship with the exact reviewed fix on its verified baseline',()=>{
 const options={quickUi:true,baselineReleaseId:'20261116t014419464-d2a31ac2'};
 const result=selectBrowserValidation(context(printRegistration,options));
 assert.equal(result.mode,'scoped');
 assert.deepEqual(result.profiles,['document-print']);
 assert.equal(selectBrowserValidation(context(printRegistration)).mode,'review');
 for(const changes of [printRegistration.slice(1),[...printRegistration,'scripts/release/cli.mjs'],[...printRegistration,gallery]]){
  assert.throws(()=>selectBrowserValidation(context(changes,options)),/quick-ui/);
 }
 for(const extra of [{baselineReleaseId:'later-release'},{migrations:['sample-contact']},{fullUi:true}]){
  assert.throws(()=>selectBrowserValidation(context(printRegistration,{...options,...extra})),/quick-ui/);
 }
 const added=context(printRegistration,options);
 added.previous.files=added.previous.files.filter(file=>file.path!==printQa);
 assert.throws(()=>selectBrowserValidation(added),/quick-ui/);
});
test('duplicate manifests fail closed instead of hiding changed ownership',()=>{
 const ctx=context([gallery]);ctx.current.files.push({...ctx.current.files[0]});
 assert.throws(()=>selectBrowserValidation(ctx),/duplicate/);
});
test('deletion guidance registration is bound to the reviewed production baseline and bytes',()=>{
 const files=Object.keys(deletionGuidanceReviewedFiles);
 const tools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const required=['tests/ui/deletion-guidance.spec.ts','tests/ui/catalog-number-sort.spec.ts',
  'tests/ui/related-products.spec.ts','tests/ui/document-delete.spec.ts',...smoke];
 const units=['server/product-master/catalogExport.test.ts','server/product-master/productsV2.test.ts','server/product-master/productProtection.test.ts',
  'server/product-master/patternDeletion.test.ts','server/product-master/colorwayIdentity.test.ts',
  'server/product-master/v2CatalogAssembly.test.ts','src/components/product-master-v2/PatternLibraryV2.test.ts',
  'src/components/product-master-v2/patternBulkImportModel.test.ts','src/components/document-product-selector/documentSearchModel.test.ts',
  'src/components/document-product-selector/V2DocumentBrowser.test.ts'];
 const options={quickUi:true,baselineReleaseId:'20261117t142934116-1e66c997'};
 const candidate=(extra={})=>{
  const ctx=context([...files,...tools],{...options,...extra});
  for(const file of ctx.current.files)if(deletionGuidanceReviewedFiles[file.path])file.sha256=deletionGuidanceReviewedFiles[file.path];
  ctx.previous.files=ctx.previous.files.filter(f=>f.path!=='tests/ui/deletion-guidance.spec.ts');
  for(const p of units)if(!ctx.current.files.some(f=>f.path===p))for(const side of ['current','previous'])ctx[side].files.push({path:p,sha256:'old'});
  return ctx;
 };
 const result=selectBrowserValidation(candidate());
 assert.equal(result.mode,'scoped');
 assert.equal(result.reason,'reviewed-deletion-guidance-registration');
 assert.deepEqual(result.specs,required.sort());
 for(const p of ['server/order-v2/orderQueries.test.ts','server/product-master/p7MediaOrderLifecycle.test.ts'])assert(result.unitFiles.includes(p));
 for(const extra of [{baselineReleaseId:'other-baseline'},{migrations:['product-auto-cards']},{fullUi:true}]){
  assert.throws(()=>selectBrowserValidation(candidate(extra)),/quick-ui/);
 }
 assert.equal(selectBrowserValidation(candidate({quickUi:false})).mode,'review');
 const changed=candidate();changed.current.files.find(f=>f.path==='scripts/release/remote.py').sha256='another-executor';
 assert.throws(()=>selectBrowserValidation(changed),/quick-ui/);
 const missing=candidate();missing.current.files=missing.current.files.filter(f=>f.path!==smoke[1]);
 assert.throws(()=>selectBrowserValidation(missing),/quick-ui/);
 const unknown=candidate();unknown.current.files.push({path:'server/unknown.ts',sha256:'new'});
 assert.throws(()=>selectBrowserValidation(unknown),/quick-ui/);
});

test('administrator document lookup takes the reviewed scope only on the current deletion baseline',()=>{
 const tools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const reviewed=Object.keys(adminDocumentLookupReviewedFiles),shared='src/components/product-master-v2/V2App.tsx';
 const specs=['tests/ui/deletion-guidance.spec.ts','tests/ui/catalog-number-sort.spec.ts',
  'tests/ui/related-products.spec.ts','tests/ui/document-delete.spec.ts',...smoke];
 const candidate=(overrides={})=>{
  const ctx=context([...reviewed,...tools],{quickUi:true,baselineReleaseId:'20261124t055326487-fcc99aa4',...overrides});
  for(const file of ctx.current.files)if(adminDocumentLookupReviewedFiles[file.path])file.sha256=adminDocumentLookupReviewedFiles[file.path];
  for(const p of Object.keys(deletionGuidanceReviewedFiles).concat(['server/product-master/catalogExport.test.ts',
   'server/product-master/productsV2.test.ts','server/product-master/productProtection.test.ts','server/product-master/patternDeletion.test.ts',
   'server/product-master/colorwayIdentity.test.ts','server/product-master/v2CatalogAssembly.test.ts',
   'src/components/product-master-v2/PatternLibraryV2.test.ts','src/components/product-master-v2/patternBulkImportModel.test.ts','src/components/document-product-selector/documentSearchModel.test.ts',
   'src/components/document-product-selector/V2DocumentBrowser.test.ts']))if(!ctx.current.files.some(f=>f.path===p))
   for(const side of ['current','previous'])ctx[side].files.push({path:p,sha256:'old'});
  return ctx;
 };
 const result=selectBrowserValidation(candidate());
 assert.equal(result.mode,'scoped');
 assert.equal(result.reason,'reviewed-admin-document-lookup');
 assert.deepEqual(result.specs,specs.sort());
 assert(result.unitFiles.includes('server/order-v2/orderQueries.test.ts'));
 assert(result.unitFiles.includes('src/components/product-master-v2/productCardAssociation.test.ts'));
 for(const override of [{baselineReleaseId:'different-release'},{migrations:['test-migration']},{fullUi:true}])
  assert.throws(()=>selectBrowserValidation(candidate(override)),/quick-ui/);
 assert.equal(selectBrowserValidation(candidate({quickUi:false})).mode,'review');
 for(const mutate of [
  ctx=>{ctx.current.files.find(f=>f.path===shared).sha256='unreviewed';},
  ctx=>{ctx.previous.files=ctx.previous.files.filter(f=>f.path!==shared);},
  ctx=>{ctx.current.files=ctx.current.files.filter(f=>f.path!==smoke[0]);},
  ctx=>{ctx.current.files.push({path:'server/extra.ts',sha256:'new'});},
 ]){const ctx=candidate();mutate(ctx);assert.throws(()=>selectBrowserValidation(ctx),/quick-ui/);}
});

test('manual selection hotfix limits the exact verified candidate to selection and basic browser checks',()=>{
 const unitFiles=['src/components/product-master-v2/ManualSelectionPane.test.ts','src/components/product-master-v2/manualSelectionModel.test.ts',
  'src/components/product-master-v2/manualSelectionPrivateHttp.test.ts','server/customer-samples/sessionCardSearch.test.ts'];
 const tools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const baseline='20261201t104448337-f789d451';
 const candidate=(extra=[])=>{
  const ctx=context([...Object.keys(manualSelectionReviewedFiles),...tools,...extra],{baselineReleaseId:baseline,quickUi:true});
  for(const file of ctx.current.files)if(manualSelectionReviewedFiles[file.path])file.sha256=manualSelectionReviewedFiles[file.path];
  for(const p of unitFiles.filter(p=>!ctx.current.files.some(f=>f.path===p)))for(const side of ['current','previous'])
   ctx[side].files.push({path:p,sha256:'old'});
  return ctx;
 };
 const result=selectBrowserValidation(candidate());
 assert.equal(result.mode,'scoped');
 assert.equal(result.reason,'reviewed-manual-selection-fix');
 assert.deepEqual(result.specs,[...smoke,'tests/ui/card-colorway-flow.spec.ts','tests/ui/sample-directory.spec.ts','tests/ui/scan-selection.spec.ts'].sort());
 assert.deepEqual(result.unitFiles,unitFiles.sort());
 assert.deepEqual(result.releaseChecks,['node']);
 assert.throws(()=>selectBrowserValidation(candidate(['src/components/unrelated.tsx'])),/quick-ui/);
 assert.throws(()=>selectBrowserValidation({...candidate(),baselineReleaseId:'another-release'}),/quick-ui/);
 assert.throws(()=>selectBrowserValidation({...candidate(),migrations:['miniapp-schema']}),/quick-ui/);
 const drift=candidate();
 drift.current.files.find(file=>file.path.endsWith('/v2Experience.css')).sha256='different-style';
 assert.throws(()=>selectBrowserValidation(drift),/quick-ui/);
});

test('pattern and sample galleries admit only the reviewed files, including the new sort helpers',()=>{
 const tools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const units=['PatternLibraryV2','manualSelectionModel','patternCreateProductFlow'].map(name=>'src/components/product-master-v2/'+name+'.test.ts');
 const baseline='20261201t133402883-e271bf6d';
 const candidate=()=>{
  const ctx=context([...Object.keys(patternSelectionReviewedFiles),...tools],{baselineReleaseId:baseline,quickUi:true});
  for(const file of ctx.current.files)if(patternSelectionReviewedFiles[file.path])file.sha256=patternSelectionReviewedFiles[file.path];
  ctx.previous.files=ctx.previous.files.filter(f=>!f.path.endsWith('/patternNumberOrder.ts')&&!f.path.endsWith('/PatternNumberSortControl.tsx'));
  for(const p of units.filter(p=>!ctx.current.files.some(f=>f.path===p)))for(const side of ['current','previous'])
   ctx[side].files.push({path:p,sha256:'old'});
  return ctx;
 };
 const result=selectBrowserValidation(candidate());
 assert.equal(result.mode,'scoped');
 assert.equal(result.reason,'reviewed-pattern-selection-gallery');
 assert.deepEqual(result.specs,[...smoke,'tests/ui/card-colorway-flow.spec.ts','tests/ui/catalog-number-sort.spec.ts','tests/ui/pattern-grid.spec.ts'].sort());
 assert.deepEqual(result.releaseChecks,['node']);
 const drift=candidate();
 drift.current.files.find(f=>f.path==='server/product-master/patternNumberOrder.ts').sha256='different';
 assert.throws(()=>selectBrowserValidation(drift),/quick-ui/);
 assert.throws(()=>selectBrowserValidation({...candidate(),baselineReleaseId:'another-release'}),/quick-ui/);
});

test('document product picker release accepts only its reviewed candidate and requires the picker check',()=>{
 const pickerSpec='tests/ui/document-product-picker.spec.ts';
 const picker='src/components/document-product-selector/ProductSelectorDialog.tsx';
 const paths=Object.keys(documentProductPickerReviewedFiles);
 const tools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const specs=['tests/ui/acceptance-layout.spec.ts','tests/ui/document-delete.spec.ts',pickerSpec,'tests/ui/product-image-grid.spec.ts'];
 const units=['DocumentItemsTable','ProductSelectorDialog','V2DocumentBrowser','V2DocumentWorkspace','selection']
  .map(name=>'src/components/document-product-selector/'+name+'.test.ts');
 units.push('server/product-master/v2CatalogAssembly.test.ts');
 const candidate=()=>{
  const ctx=context([...paths,...tools],{baselineReleaseId:'20261201t141747257-2a2edf51',quickUi:true});
  for(const entry of ctx.current.files){
   if(documentProductPickerReviewedFiles[entry.path])entry.sha256=documentProductPickerReviewedFiles[entry.path];
  }
  ctx.previous.files=ctx.previous.files.filter(entry=>entry.path!==pickerSpec);
  for(const file of [...specs,...units]){
   for(const side of ['current','previous']){
    if(file===pickerSpec&&side==='previous')continue;
    if(!ctx[side].files.some(entry=>entry.path===file))ctx[side].files.push({path:file,sha256:'old'});
   }
  }
  return ctx;
 };
 const result=selectBrowserValidation(candidate());
 assert.equal(result.mode,'scoped');
 assert.deepEqual(result.profiles,['document-product-picker']);
 assert.deepEqual(result.specs,[...smoke,...specs].sort());
 assert.deepEqual(result.releaseChecks,['node']);
 for(const change of [
  ctx=>{ctx.baselineReleaseId='other-release';},
  ctx=>{ctx.current.files.find(entry=>entry.path===picker).sha256='unreviewed';},
  ctx=>{ctx.current.files=ctx.current.files.filter(entry=>entry.path!==pickerSpec);},
  ctx=>{ctx.current.files.push({path:'src/components/other.tsx',sha256:'added'});},
 ]){
  const ctx=candidate();change(ctx);
  assert.throws(()=>selectBrowserValidation(ctx),/quick-ui/);
 }
});

test('document picker continuation selects its exact UI and selector contract checks on later releases',()=>{
 const picker='src/components/document-product-selector/ProductSelectorDialog.tsx';
 const workspace='src/components/document-product-selector/V2DocumentWorkspace.tsx';
 const selector='server/product-master/selector.ts';
 const spec='tests/ui/document-product-picker.spec.ts';
 const specs=['tests/ui/acceptance-layout.spec.ts',customerFormSpec,'tests/ui/document-delete.spec.ts',spec,'tests/ui/product-image-grid.spec.ts'];
 const units=['SalesPieceInputs','DocumentItemsTable','ProductSelectorDialog','V2DocumentBrowser','V2DocumentWorkspace','selection']
  .map(name=>'src/components/document-product-selector/'+name+'.test.ts');
 units.push('src/components/customers/CompactCustomerChoice.test.tsx','server/product-master/v2CatalogAssembly.test.ts','server/product-master/selector.test.ts',
  'server/product-master/selectorRoutes.test.ts','server/product-master/productSearch.test.ts');
 const candidate=(changes=[picker,workspace,selector],options={})=>{
  const ctx=context(changes,options);
  for(const file of [...specs,...units]){
   for(const side of ['current','previous']){
    if(!ctx[side].files.some(entry=>entry.path===file))ctx[side].files.push({path:file,sha256:'old'});
   }
  }
  return ctx;
 };
 const result=selectBrowserValidation(candidate());
 assert.equal(result.mode,'scoped');
 assert.deepEqual(result.profiles,['document-product-picker']);
 assert.deepEqual(result.specs,[...smoke,...specs].sort());
 assert.deepEqual(result.unitFiles,units.sort());
 assert.equal(selectBrowserValidation(candidate([picker,workspace,selector,'server/unknown.ts'])).mode,'review');
 const editor=['src/components/customers/CustomerChoice.tsx',...['DocumentItemsTable.tsx','SalesPieceInputs.tsx','SalesPieceInputs.test.ts'].map(file=>'src/components/document-product-selector/'+file)];
 for(const path of editor){
  const single=selectBrowserValidation(candidate([path]));
  assert.equal(single.mode,'scoped',path);
  assert.deepEqual(single.profiles,['document-product-picker']);
  assert.deepEqual(single.specs,[...smoke,...specs].sort());
  assert.deepEqual(single.unitFiles,units);
 }
 const missingPieces=candidate(editor.slice(0,3));
 missingPieces.current.files=missingPieces.current.files.filter(entry=>entry.path!==editor[3]);
 assert.equal(selectBrowserValidation(missingPieces).mode,'review');
 assert.equal(selectBrowserValidation(candidate([...editor,'src/components/customers/Unknown.tsx'])).mode,'review');
 const noContract=candidate();
 noContract.current.files=noContract.current.files.filter(entry=>entry.path!=='server/product-master/selectorRoutes.test.ts');
 assert.equal(selectBrowserValidation(noContract).mode,'review');
 const tools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const registration=candidate([...Object.keys(documentPickerContinuationReviewedFiles),...tools],
  {baselineReleaseId:'20261202t030406082-6ddb1d4d',quickUi:true});
 for(const entry of registration.current.files){
  if(documentPickerContinuationReviewedFiles[entry.path])entry.sha256=documentPickerContinuationReviewedFiles[entry.path];
 }
 assert.equal(selectBrowserValidation(registration).reason,'reviewed-document-picker-continuation');
 registration.current.files.find(entry=>entry.path===picker).sha256='unreviewed';
 assert.throws(()=>selectBrowserValidation(registration),/quick-ui/);
});

test('image asset backend-only fixes skip browser acceptance while unrelated changes and overrides still force validation',()=>{
 const files=['server/image-assets/policy.ts','server/image-assets/policy.test.ts',
  'server/image-assets/processor.ts','server/image-assets/routes.ts','server/image-assets/routes.test.ts',
  'server/image-assets/service.test.ts','server/image-assets/validator.ts',
  'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const result=selectBrowserValidation(context(files));
 assert.equal(result.mode,'none');assert.equal(result.reason,'server-image-assets-only-no-ui-impact');
 assert.deepEqual(result.specs,[]);assert.deepEqual(result.unitFiles,[...imageIngressUnits].sort());
 assert.deepEqual(result.releaseChecks,['node']);
 assert.equal(selectBrowserValidation(context([...files,'src/components/product-master-v2/PatternLibraryV2.tsx'])).mode,'review');
 assert.equal(selectBrowserValidation(context([...files,'server/auth.ts'])).mode,'review');
 assert.equal(selectBrowserValidation(context(files,{migrations:['image-assets']})).mode,'review');
 assert.equal(selectBrowserValidation(context(files,{fullUi:true})).mode,'full');
 assert.equal(selectBrowserValidation(context(files,{quickUi:true})).mode,'none');
});

function reportFor(specs,root){return JSON.stringify({config:{rootDir:path.join(root,'tests/ui')},errors:[],
 stats:{expected:specs.length,unexpected:0,flaky:0,skipped:0},
 suites:[{specs:specs.map(file=>{
  const basic=releaseBasics.find(test=>test.file===file);
  return {file:path.relative(path.join(root,'tests/ui'),path.join(root,file)),title:basic?.title??'affected test',
   tags:basic?['p0']:[],tests:[{status:'expected',results:[{status:'passed'}]}]};
 })}]});}
test('same source across commit reuses the validated report and units, retaining release checks and build',t=>{
 const root=mkdtempSync(path.join(tmpdir(),'candidate-checks-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const plan={...selectBrowserValidation(context([gallery])),unitFiles:['gallery.test.ts'],releaseChecks:['node']};
 let input='source-a';
 const keyFor=()=>packageScope.candidateCheckKey(plan,input);
 const calls=[],run=(exe,argv,opts)=>{
  calls.push(opts.label);
  if(opts.liveLog)return reportFor(plan.specs,root);
 };
 const check=(selfTest=false)=>packageScope.candidateChecks(plan,{root,dir:root,run,
  buildCandidate:selfTest?undefined:()=>calls.push('build')},{cache:root,keyFor,selfTest});
 const first=check(true);
 assert.deepEqual(calls.splice(0),['uiFocusedUnit','uiBrowserTests']);
 plan.candidateManifestSha256='after-commit';
 const reused=check();
 assert.deepEqual(calls.splice(0),['releaseScopeCheck','build']);
 assert.equal(reused.executed,false);
 assert.equal(reused.reused,true);
 assert.deepEqual(reused.passedCases,first.passedCases);
 assert.equal(reused.selfTest.key,first.selfTest.key);
 assert.equal(check(true).reused,true);
 assert.deepEqual(calls,[]);
 input='source-b';
 assert.equal(check().executed,true);
 assert.deepEqual(calls.splice(0),['releaseScopeCheck','uiFocusedUnit','build','uiBrowserTests']);
 input='source-a';
 const file=path.join(root,keyFor()+'.json'),record=JSON.parse(readFileSync(file,'utf8'));
 writeFileSync(file,JSON.stringify({...record,raw:'{}'}));
 assert.throws(()=>check(),/evidence damaged/);
 assert.deepEqual(calls,[]);
 for(const field of ['rulesVersion','baselineReleaseId','requiredCases','specs','unitFiles','migrations'])
  assert.notEqual(packageScope.candidateCheckKey({...plan,[field]:'changed'},input),keyFor());
});
test('failed, skipped and drifting self-tests never become reusable',t=>{
 const root=mkdtempSync(path.join(tmpdir(),'self-test-fail-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const plan=selectBrowserValidation(context([gallery]));
 for(const reason of ['failed','skipped','drift']){
  let n=0;
  const keyFor=()=>reason==='drift'?String(++n):reason;
  const run=()=>{
   const report=JSON.parse(reportFor(plan.specs,root));
   if(reason==='failed')report.stats.unexpected=1;
   if(reason==='skipped')report.stats.skipped=1;
   return JSON.stringify(report);
  };
  assert.throws(()=>packageScope.candidateChecks(plan,{root,dir:root,run},{cache:root,keyFor,selfTest:true}),
   /failed|Incomplete|inputs changed/);
  assert.deepEqual(readdirSync(root),[]);
 }
});
test('execution streams browser progress separately from the machine-readable release report',()=>{
 const plan=selectBrowserValidation(context([gallery])),root=path.resolve('fixture-root'),calls=[];
 const dir=path.join(root,'artifacts/run');
 const result=executeBrowserValidation(plan,{root,dir,execPath:'node',run(exe,args,options){
  calls.push({exe,args,options});return reportFor(plan.specs,root);
 }});
 assert.equal(calls.length,1);assert.equal(calls[0].exe,'node');
 assert(calls[0].args.includes('--reporter=line,json'));assert.deepEqual(calls[0].args.slice(-3),plan.specs);
 assert.equal(calls[0].options.liveLog,path.join(dir,'ui-browser-progress.log'));
 assert.equal(calls[0].options.env.PLAYWRIGHT_JSON_OUTPUT_FILE,path.join(dir,'ui-browser-tests.log'));
 assert.equal(calls[0].options.env.FABRIC_UI_UX_RUN_ID,'run');
 assert(calls[0].args.includes(path.join(dir,'ui-browser-output')));
 assert(calls[0].args.includes('--max-failures=1'));
 assert.equal(calls[0].options.timeout,10*60_000);
 for(const [count,minutes] of [[23,23],[30,25]]){
  const affected=Array.from({length:count-smoke.length},(_,i)=>'tests/ui/page-'+i+'.spec.ts');
  const wide={...plan,specs:[...smoke,...affected],priorities:{...plan.priorities,p1:affected}};
  executeBrowserValidation(wide,{root,dir,execPath:'node',run(exe,args,options){
   assert.equal(options.timeout,minutes*60_000);
   assert(args.includes('--max-failures=3'));
   assert(args.includes('--workers=4'));
   assert(args.includes('--grep'));
   return reportFor(wide.specs,root);
  }});
 }
 assert.equal(result.passed,3);assert.equal(result.mode,'scoped');
});
test('full browser regression uses the longer time budget and runs the entire suite',()=>{
 const plan=selectBrowserValidation(context([gallery],{fullUi:true})),root=path.resolve('fixture-root');
 const result=executeBrowserValidation(plan,{root,dir:root,run(_exe,args,options){
  assert.equal(options.timeout,45*60_000);
  assert.equal(args.at(-1),'--reporter=line,json');
  return reportFor([gallerySpec,...smoke],root);
 }});
 assert.equal(result.mode,'full');assert.equal(result.passed,3);
 assert.deepEqual(result.passedByPriority,{p0:2,p1:1});
});
test('zero tests, omitted required specs, malformed reports and browser failures block release',()=>{
 const plan=selectBrowserValidation(context([gallery])),root=path.resolve('fixture-root');
 for(const output of ['not json',JSON.stringify({stats:{expected:0,unexpected:0},errors:[]}),reportFor(smoke,root),
  JSON.stringify({stats:{expected:3,unexpected:1},errors:[]})]){
  assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){return output;}}),/browser validation/i);
 }
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){throw Error('browser command failed');}}),/browser command failed/);
});
test('fabric unit failures stop before browser execution and no-change plans execute nothing',()=>{
 const root=path.resolve('fixture-root'),calls=[];
 assert.throws(()=>executeBrowserValidation(selectBrowserValidation(context([fabric])),{root,dir:root,run(_exe,args){calls.push(args);throw Error('unit failure');}}),/unit failure/);
 assert.equal(calls.length,1);assert(calls[0].includes('scripts/run-ts-tests.mjs'));
 executeBrowserValidation(selectBrowserValidation(context([])),{root,dir:root,run(){assert.fail('must not execute');}});
});

test('registered image migration selects the actual image upload flow when new checks ship with the fix',()=>{
 const spec='tests/ui/product-image-upload.spec.ts';
 const files=['server/product-master/productsV2.ts','server/product-master/schema.ts',
  'server/product-master/schemaContract.ts','server/product-master/productImageCategoryReuseSchema.ts',
  'src/components/product-master-v2/PatternColorwayEditor.tsx','src/components/product-master-v2/productEditorModel.ts',
  'scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/migrations.ts',
  'scripts/release/remote.py','scripts/release/remote_test.py','scripts/release/browser-validation.mjs',
  'scripts/release/browser-validation.test.mjs','tests/ui/pattern-dimensions.spec.ts','tests/ui/automatic-product-cards.spec.ts',
  'tests/ui/catalog-number-sort.spec.ts', spec,'server/product-master/productsV2.test.ts','server/product-master/schemaContract.test.ts',
  'server/product-master/productImageCategoryReuseSchema.test.ts','server/product-master/v2ProductionMigration.test.ts',
  'server/product-master/p7MediaOrderLifecycle.test.ts','src/components/product-master-v2/ProductEditorV2.test.ts',
  'src/components/product-master-v2/PatternLibraryV2.test.ts','scripts/release/release.test.mjs',
  'server/product-master/fabricNumberSchema.test.ts','server/product-master/fabrics.test.ts',
  'server/product-master/fabricExcelPreview.test.ts','server/product-master/fabricExcelImport.test.ts'];
 const ctx=context(files,{quickUi:true,migrations:['product-auto-cards','product-image-category-reuse']});
 ctx.previous.files=ctx.previous.files.filter(file=>![spec,'server/product-master/productImageCategoryReuseSchema.ts'].includes(file.path));
 const result=selectBrowserValidation(ctx);
 assert.equal(result.mode,'scoped');
 assert(result.specs.includes(spec));
 assert(result.unitFiles.includes('server/product-master/productImageCategoryReuseSchema.test.ts'));
 assert(result.unitFiles.includes('server/product-master/fabricExcelImport.test.ts'));
 assert.deepEqual(result.migrations,ctx.migrations);
 assert.deepEqual(result.releaseChecks,['node','python']);
 for(const migrations of [['product-image-category-reuse','sample-contact'],['product-auto-cards']]){
  const plan=selectBrowserValidation({...ctx,migrations,quickUi:false});
  assert.equal(plan.mode,'review');assert(plan.unmappedMigrations.length>0);
 }
 const unknown=selectBrowserValidation({...ctx,quickUi:false,current:{files:[...ctx.current.files,{path:'server/other.ts',sha256:'new'}]}});
 assert.deepEqual(unknown.unmappedFiles,['server/other.ts']);
});

test('the release runs short checks and verifies the build before starting browser tests',()=>{
 const plan=selectBrowserValidation(context([fabric])),root=path.resolve('fixture-root'),steps=[];
 executeBrowserValidation(plan,{root,dir:root,buildCandidate(){steps.push('build');},run(_exe,args,options){
  steps.push(options.label);
  if(options.label==='uiBrowserTests')return reportFor(plan.specs,root);
 }});
 assert.deepEqual(steps,['uiFocusedUnit','build','uiFocusedBrowser','uiBrowserTests']);
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(_exe,_args,{label}){
  if(label==='uiFocusedBrowser')throw Error('stale assertion');
  assert.notEqual(label,'uiBrowserTests');
 }}),/stale assertion/);
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,buildCandidate(){throw Error('source drift after build');},
  run(_exe,_args,options){assert.equal(options.label,'uiFocusedUnit');}}),/source drift after build/);
});
test('backend-only impact still executes its focused tests and the build',()=>{
 const ctx=context(['server/image-assets/processor.ts','scripts/release/core.mjs']);
 const plan=selectBrowserValidation(ctx),steps=[],root=path.resolve('fixture-root');
 const result=executeBrowserValidation(plan,{root,dir:root,buildCandidate(){steps.push('build');},run(_exe,_args,options){steps.push(options.label);}});
 assert.deepEqual(steps,['releaseScopeCheck','uiFocusedUnit','build']);
 assert.equal(result.executed,false);
 assert.deepEqual(result.unitFiles,plan.unitFiles);
});

test('scoped releases select two basic cases and affected coverage, not unrelated or specialist cases',()=>{
 const plan=selectBrowserValidation(context([gallery]));
 assert.deepEqual(plan.priorities.p0.map(test=>test.file),[
  'tests/ui/internal-table-chrome.spec.ts','tests/ui/wechat-card-api.spec.ts']);
 assert.deepEqual(plan.priorities.p1,[gallerySpec]);
 const root=path.resolve('fixture-root'),dir=path.join(root,'artifacts/priority');
 const calls=[];
 executeBrowserValidation(plan,{root,dir,run(_exe,args){calls.push(args);return reportFor(plan.specs,root);}});
 const args=calls[0];
 assert.match(args[args.indexOf('--grep')+1],/@p0/);
 assert.match(args[args.indexOf('--grep-invert')+1],/@p2/);
 const pattern=new RegExp(args[args.indexOf('--grep')+1]);
 assert(pattern.test('model-gallery.spec.ts covered model case'));
 assert(!pattern.test('internal-table-chrome.spec.ts sortable headers'));
});
test('release evidence refuses a report where one required P0 test was skipped',()=>{
 const plan=selectBrowserValidation(context([gallery])),root=path.resolve('fixture-root');
 const report=JSON.parse(reportFor(plan.specs,root));
 const p0=report.suites[0].specs.find(spec=>spec.tags?.includes('p0'));
 assert(p0);
 p0.tests=[{status:'skipped',results:[{status:'skipped'}]}];
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){return JSON.stringify(report);}}),/P0/);
});
test('a local-only Excel or demo-only test update does not turn into release browser testing',()=>{
 const plan=selectBrowserValidation(context(['tests/ui/fabric-import.spec.ts','tests/ui/sample-card-ux.spec.ts']));
 assert.equal(plan.mode,'none');
 assert.equal(plan.reason,'browser-specialist-only');
});

test('media scope retains real P1 cases and never requires the P2 demo-only card spec',()=>{
 const required=['tests/ui/acceptance-layout.spec.ts','tests/ui/product-image-grid.spec.ts',
  'tests/ui/product-image-upload.spec.ts','tests/ui/internal-card-search.spec.ts',
  'tests/ui/card-colorway-flow.spec.ts','tests/ui/miniapp-exhibition.spec.ts'];
 const demo='tests/ui/sample-card-ux.spec.ts';
 const ctx=context(['src/components/product-master-v2/CatalogExportButton.tsx']);
 for(const m of [ctx.previous,ctx.current])for(const file of [...required,demo]){
  if(!m.files.some(f=>f.path===file))m.files.push({path:file,sha256:'same'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped',JSON.stringify(plan.missingChecks));
 for(const file of required)assert.ok(plan.priorities.p1.includes(file),file);
 assert.ok(!plan.priorities.p1.includes(demo));
 assert.ok(!plan.specs.includes(demo));
 const root=path.resolve('fixture-root');
 assert.equal(executeBrowserValidation(plan,{root,dir:root,run(){return reportFor(plan.specs,root);}}).passed,plan.specs.length);
});

test('image-editor-only release opens the upload fixture without unrelated catalog or dimensions specs',()=>{
 const file='tests/ui/product-image-upload.spec.ts';
 const ctx=context(['src/components/product-master-v2/productEditorModel.ts',file]);
 const units=['server/product-master/productsV2.test.ts','server/product-master/schemaContract.test.ts',
  'server/product-master/v2ProductionMigration.test.ts','server/product-master/productImageCategoryReuseSchema.test.ts',
  'server/product-master/p7MediaOrderLifecycle.test.ts','src/components/product-master-v2/ProductEditorV2.test.ts',
  'src/components/product-master-v2/PatternLibraryV2.test.ts'];
 for(const side of ['previous','current'])ctx[side].files.push(...units.map(path=>({path,sha256:'old'})));
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 assert.deepEqual(plan.priorities.p1,[file]);
 assert.deepEqual(plan.specs,[...smoke,file].sort());
});
test('release evidence refuses an unrelated passing test from a shared file',()=>{
 const plan=selectBrowserValidation(context([gallery])),root=path.resolve('fixture-root');
 const report=JSON.parse(reportFor(plan.specs,root));
 report.suites[0].specs.push({file:'internal-table-chrome.spec.ts',title:'unplanned sort case',
  tests:[{status:'expected',results:[{status:'passed'}]}]});
 report.stats.expected++;
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){return JSON.stringify(report);}}),/out-of-scope/);
});

test('P0 passing alone in a shared file does not satisfy required P1 coverage',()=>{
 const files=['tests/ui/internal-table-chrome.spec.ts','tests/ui/mobile-library-actions.spec.ts'];
 const plan=selectBrowserValidation(context(files)),root=path.resolve('fixture-root');
 assert.equal(plan.mode,'scoped');
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){return reportFor(plan.specs,root);}}),/P1/);
});

const queryDir='src/components/document-product-selector/',queryPanel=queryDir+'V2DocumentBrowser.tsx';
const queryCss=queryDir+'documentBrowser.css',queryScript='scripts/query-v2-browser-qa.mjs';
const queryTest=queryDir+'V2DocumentBrowser.test.ts',queryRoute='server/order-v2/orderQueries.ts';
function queryContext(changes){
 const ctx=dashboardContext(changes);
 for(const side of [ctx.previous,ctx.current])for(const name of [queryPanel,queryCss,queryScript,queryTest,
  queryDir+'documentSearchModel.test.ts',queryDir+'documentStatsModel.test.ts',queryDir+'V2DocumentWorkspace.test.ts',
  'src/product-master-v2-review/documentQueryMockApi.test.ts',
  ...['documentDelete','orderQueries','documentNumbers','documents','documentTypeHttp'].map(n=>'server/order-v2/'+n+'.test.ts')])
  if(!side.files.some(f=>f.path===name))side.files.push({path:name,sha256:'old'});
 return ctx;
}
test('query UI and its companion checks stay scoped, including the first local stylesheet',()=>{
 const changes=[queryPanel,queryCss,queryTest,statsSpec,printSpec,queryDir+'documentSearchModel.ts',
  'src/product-master-v2-review/documentQueryMockApi.ts','scripts/release/browser-validation.mjs'];
 assert.deepEqual(packageScope.releasePathHints(changes).unregistered,[]);
 for(const paths of [[queryPanel],changes]){
  const ctx=queryContext(paths);
  if(paths.includes(queryCss))ctx.previous.files=ctx.previous.files.filter(f=>f.path!==queryCss);
  const plan=selectBrowserValidation(ctx);
  assert.equal(plan.mode,'scoped');assert.deepEqual(plan.profiles,['document-query']);
  assert.deepEqual(plan.specs,[...smoke,statsSpec,printSpec].sort());
  assert.ok(plan.unitFiles.includes(queryTest));assert.equal(plan.unitFiles.length,6);
  assert.deepEqual(plan.postBuildScripts,[queryScript]);assert.equal(plan.requiredCases.length,4);
 }
 assert.equal(selectBrowserValidation(queryContext([queryCss])).reason,'stylesheet-only-visual-change');
 const unit=selectBrowserValidation(queryContext([queryTest]));
 assert.equal(unit.mode,'none');assert.deepEqual(unit.unitFiles,[queryTest]);
});
test('pending query registration can ship with a page edit and still checks the release CLI',()=>{
 const cli='scripts/release/cli.mjs';
 const registration=[queryScript,cli,'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 for(const paths of [registration,[...registration,queryPanel]]){
  const plan=selectBrowserValidation(queryContext(paths));
  assert.equal(plan.mode,'scoped');
  assert.deepEqual(plan.releaseChecks,['node']);assert.deepEqual(plan.postBuildScripts,[queryScript]);
 }
 assert.deepEqual(selectBrowserValidation(queryContext([cli,queryPanel])).unmappedFiles,[cli]);
});
test('shared query filters also cover statistics and document numbers',()=>{
 for(const paths of [[queryRoute],[queryPanel,queryRoute,ranking,statsSpec]]){
  const plan=selectBrowserValidation(queryContext(paths));
  assert.equal(plan.mode,'scoped');assert.equal(plan.requiredCases.length,6);
  for(const file of [...statsUnits,queryTest,'server/order-v2/documentNumbers.test.ts','server/order-v2/orderQueries.test.ts'])
   assert.ok(plan.unitFiles.includes(file));
  assert.deepEqual(plan.postBuildScripts,[queryScript]);
 }
});
test('query registration cannot hide shared paths, removals or missing cases',()=>{
 for(const shared of ['src/index.css','src/components/product-master-v2/V2App.tsx','server/order-v2/documentRoutes.ts']){
  const plan=selectBrowserValidation(queryContext([queryPanel,shared]));
  assert.equal(plan.mode,'review');assert.deepEqual(plan.unmappedFiles,[shared]);
  assert.deepEqual(plan.postBuildScripts,[queryScript]);
 }
 const ctx=queryContext([queryPanel]);
 ctx.current.files=ctx.current.files.filter(f=>f.path!==queryScript);
 assert.equal(selectBrowserValidation(ctx).reason,'added-or-removed-code');
 ctx.previous.files=ctx.previous.files.filter(f=>f.path!==queryScript);
 assert.deepEqual(selectBrowserValidation(ctx).missingChecks,[queryScript]);
 const root=path.resolve('fixture-root');
 for(const fullUi of [false,true]){
  const plan=selectBrowserValidation({...queryContext([queryPanel]),fullUi});
  assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(_exe,args,opts){
   if(opts.label==='uiBrowserTests')return reportFor([statsSpec,printSpec,...smoke],root);
  }}),/required.*case/i);
 }
});

test('shared pattern tiles cover consumers and control helper runs through its importing spec',()=>{
 const helper='tests/ui/control-baseline.ts',owner='tests/ui/pattern-visual-polish.spec.ts';
 const exhibition='tests/ui/miniapp-exhibition.spec.ts';
 const ctx=context([helper,owner,exhibition,...['PatternTile.tsx','patternTile.css','PatternTagControls.tsx','PatternTopicQuickEdit.tsx']
  .map(name=>'src/components/product-master-v2/'+name)]);
 ctx.previous.files=ctx.previous.files.filter(f=>f.path!==helper);
 const consumers=['acceptance-layout','product-image-grid','document-product-picker','pattern-grid','related-products',
  'card-colorway-flow','sample-product-tile','sample-card-review','sample-directory','scan-selection'].map(name=>'tests/ui/'+name+'.spec.ts');
 for(const path of selectBrowserValidation(ctx).missingChecks??[]){
  for(const side of [ctx.previous,ctx.current])side.files.push({path,sha256:'old'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 assert([owner,exhibition,...consumers].every(file=>plan.specs.includes(file)));
 assert(!plan.specs.includes(helper));
 ctx.current.files.find(f=>f.path===owner).sha256='old';
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});

test('new helper follows all verified test importers, not comments, shared runtime or missing sources',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'fabric-scope-'));
 try{
  mkdirSync(path.join(root,'tests/ui'),{recursive:true});
  const helper='tests/ui/focus-utils.ts',spec='tests/ui/pattern-grid.spec.ts',other='tests/ui/sample-directory.spec.ts';
  const file=(name,source)=>{writeFileSync(path.join(root,name),source);return {path:name,sha256:createHash('sha256').update(source).digest('hex')};};
  const list=[...new Set([...smoke,spec,other])].map(p=>file(p,p===spec?"import './focus-utils';":p===other?"export * from './focus-utils';":''));
  const ctx={root,previous:{files:list},current:{files:[...list,file(helper,'export const focus=1;')]}};
  const p=selectBrowserValidation(ctx);
  assert.equal(p.mode,'scoped');assert.deepEqual(p.priorities.p1,[spec,other].sort());
  assert(!p.specs.includes(helper));
  ctx.current.files.push(file('app.ts',"import './tests/ui/focus-utils';"));
  assert.equal(selectBrowserValidation(ctx).importReview.find(x=>x.file===helper).testsOnly,false);
  ctx.current.files.push(file('shell.ts',"import './app';"));
  assert.deepEqual(selectBrowserValidation(ctx).importReview.find(x=>x.file===helper).indirect,['shell.ts']);
  ctx.current.files.splice(-2);
  for(const entry of list.filter(x=>[spec,other].includes(x.path)))Object.assign(entry,file(entry.path,"// import './focus-utils';"));
  assert.equal(selectBrowserValidation(ctx).mode,'review');
  writeFileSync(path.join(root,helper),'modified');
  assert.throws(()=>selectBrowserValidation(ctx),/changed during import review/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('product workspace additions retain the actual batch QA, exact companion contracts and fail closed for unknowns',()=>{
 const root='src/components/product-master-v2/';
 const paths=['BatchGeneratedProductDetails.tsx','BatchSelectedColorways.tsx','FabricSearchSelect.tsx','ProductBatchCreateV2.tsx',
  'ProductCatalogWorkspaceV2.tsx','ProductChoiceDialog.tsx','ProductEditorImageTabs.tsx','ProductFormHeader.tsx','ProductIdentityChoices.tsx',
  'productBatchModel.ts','productWorkspace.css'].map(n=>root+n);
 const units=['BatchGeneratedProductDetails','BatchSelectedColorways','FabricSearchSelect','ProductBatchCreateV2','ProductCatalogWorkspaceV2',
  'ProductChoiceDialog','patternCreateProductFlow','productBatchModel'].map(n=>root+n+'.test.ts');
 const qa='scripts/product-batch-limit-browser-qa.mjs',spec='tests/ui/product-image-grid.spec.ts';
 const ctx=context([...paths,...units,qa,spec]);
 ctx.previous.files=ctx.previous.files.filter(f=>![root+'ProductFormHeader.tsx',root+'productWorkspace.css'].includes(f.path));
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');assert(plan.profiles.includes('product-workspace'));
 assert(plan.postBuildScripts.includes(qa));assert(units.every(f=>plan.unitFiles.includes(f)));
 assert(plan.specs.includes(spec));
 for(const side of ['previous','current'])ctx[side].files=ctx[side].files.filter(f=>f.path!==qa);
 assert.equal(selectBrowserValidation(ctx).reason,'missing-required-check');
 const unknown=root+'UnreviewedProductWorkspace.tsx';
 ctx.current.files.push({path:unknown,sha256:'new'});
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});

test('exhibition management checks the admin gallery and requires both companion units',()=>{
 const view='src/components/product-master-v2/MiniappExhibition.tsx';
 const spec='tests/ui/miniapp-exhibition.spec.ts';
 const units=['server/miniapp/miniapp.test.ts','src/components/product-master-v2/PatternLibraryV2.test.ts'];
 const ctx=context([view]);
 for(const file of [spec,...units])for(const side of [ctx.previous,ctx.current]){
  if(!side.files.some(f=>f.path===file))side.files.push({path:file,sha256:'old'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 assert.deepEqual(plan.specs,[...new Set([...smoke,spec])].sort());
 assert(units.every(file=>plan.unitFiles.includes(file)));
 ctx.current.files.push({path:'src/components/product-master-v2/ExhibitionAsset.tsx',sha256:'unknown'});
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});

test('unreviewed theme schema changes cannot be covered by an exhibition page edit',()=>{
 const ctx=context(['src/components/product-master-v2/MiniappExhibition.tsx','tests/ui/miniapp-exhibition.spec.ts',
  'server/miniapp/schemaMigration.ts','server/miniapp/schemaContract.ts','server/miniapp/catalog.ts',
  'server/miniapp/routes.ts','server/miniapp/miniapp.test.ts'],
  {baselineReleaseId:'20261228t071935887-a75001a4',migrations:['miniapp-schema']});
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'review');
 assert.deepEqual(plan.unmappedMigrations,['miniapp-schema']);
});

test('PERF-03 preserves adjacent image consumers and refuses changed shared code or missing checks',()=>{
 const reviewed=packageScope.reviewedImageReads;
 const ctx=context(Object.keys(reviewed),{baselineReleaseId:'20261229t023852365-81756934'});
 for(const file of ctx.current.files)if(Object.hasOwn(reviewed,file.path))file.sha256=reviewed[file.path];
 for(const name of selectBrowserValidation(ctx).missingChecks??[]){
  for(const side of [ctx.previous,ctx.current])side.files.push({path:name,sha256:'unchanged'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 for(const file of [...smoke,'tests/ui/pattern-grid.spec.ts','tests/ui/document-product-picker.spec.ts','tests/ui/sample-preparation.spec.ts'])assert(plan.specs.includes(file));
 assert(plan.unitFiles.includes('server/image-assets/mysqlRepository.test.ts'));
 assert.equal(selectBrowserValidation({...ctx,baselineReleaseId:'different'}).mode,'review');
 const service=ctx.current.files.find(f=>f.path==='server/image-assets/service.ts');
 service.sha256='changed';
 assert.equal(selectBrowserValidation(ctx).mode,'review');
 service.sha256=reviewed[service.path];
 for(const side of [ctx.previous,ctx.current])side.files=side.files.filter(f=>f.path!=='server/image-assets/mysqlRepository.test.ts');
 assert.equal(selectBrowserValidation(ctx).reason,'missing-required-check');
});

test('color swatch migration requires its specific schema and test and retains tag checks',()=>{
 const schema='server/product-master/colorSwatchSchema.ts',unit='server/product-master/colorSwatchSchema.test.ts';
 const options={migrations:['color-swatch']};
 const plan=selectBrowserValidation(context([schema,unit],options));
 assert.ok(plan.profiles.includes('pattern-library'));
 assert.ok(plan.unitFiles.includes(unit)&&plan.unitFiles.includes('server/product-master/sharedTags.test.ts'));
 assert.equal(selectBrowserValidation(context([gallery],options)).reason,'unmapped-migrations');
});

test('phone sampling and shared controls require real browser coverage and keep unknown additions blocked',()=>{
 const style='src/components/ui/fabric/fabric.css',phone='tests/ui/sample-mobile.spec.ts';
 const ctx=context([style,phone,'src/components/product-master-v2/inlineCardCamera.ts']);
 ctx.previous.files=ctx.previous.files.filter(x=>x.path!==style&&x.path!==phone);
 for(const file of ['company-settings','workspace-review','internal-table-chrome','acceptance-layout','sample-directory','customer-delete-address','pattern-grid','product-image-grid','document-product-picker','miniapp-exhibition','mobile-library-actions','scan-selection','sample-card-review'].map(x=>'tests/ui/'+x+'.spec.ts').concat(['ui/fabric/Workspace','ui/fabric/index','product-master-v2/nineUiGaps','product-master-v2/selectionManagement','product-master-v2/useV2Company'].map(x=>'src/components/'+x+'.test.ts'))){
  if(!ctx.current.files.some(x=>x.path===file))for(const m of [ctx.previous,ctx.current])m.files.push({path:file,sha256:'same'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped',JSON.stringify(plan.missingChecks));
 assert.ok(plan.specs.includes(phone)&&plan.specs.includes('tests/ui/workspace-review.spec.ts'));
 ctx.current.files.push({path:'src/components/ui/fabric/unknown.tsx',sha256:'new'});
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});

test('failed preparation resumes verified stages before Playwright, including migrations',t=>{
 const root=mkdtempSync(path.join(tmpdir(),'release-stage-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const script='scripts/release/targeted-fabric-ui.mjs';
 const plan={...selectBrowserValidation(context([gallery])),migrations:['color-swatch'],postBuildScripts:[script],unitFiles:[],releaseChecks:[]};
 const calls=[];
 let fail=true,input='build-a',attempt=0,skip=false;
 function prepare(){
  const id='attempt-'+(++attempt),dir=path.join(root,id);
  mkdirSync(dir);
  const stages=packageScope.prepareStages({dir,cache:path.join(root,'private'),keyFor:name=>packageScope.candidateCheckKey(plan,{input,name})});
  const run=(exe,args,opts)=>{
   calls.push(opts.label);
   if(fail&&opts.liveLog)throw Error('main failed');
   const raw=opts.liveLog?reportFor(plan.specs,root):[390,1440].map(width=>JSON.stringify({width,result:'passed'})).join('\n');
   if(skip&&opts.liveLog){
    const report=JSON.parse(raw);
    report.stats.skipped=1;
    writeFileSync(opts.log,JSON.stringify(report));
    return JSON.stringify(report);
   }
   writeFileSync(opts.log,raw);
   return raw;
  };
  try{return packageScope.candidateChecks(plan,{root,dir,run,stages,buildCandidate:()=>calls.push('build')},{});}
  finally{writeFileSync(path.join(dir,'prepare-progress.json'),JSON.stringify({id,status:'failed'}));}
 }
 assert.throws(prepare,/main failed/);
 assert.deepEqual(calls.splice(0),['build','uiFocusedBrowser','uiBrowserTests']);
 fail=false;
 assert.equal(prepare().executed,true);
 assert.deepEqual(calls.splice(0),['build','uiBrowserTests']);
 assert.equal(prepare().reused,true);
 assert.deepEqual(calls.splice(0),['build']);
 writeFileSync(path.join(root,'attempt-2','ui-browser-tests.log'),'tampered');
 assert.equal(prepare().executed,true);
 assert.deepEqual(calls.splice(0),['build','uiBrowserTests']);
 input='build-b';
 prepare();
 assert.deepEqual(calls.splice(0),['build','uiFocusedBrowser','uiBrowserTests']);
 plan.baselineReleaseId='new-base';
 skip=true;
 assert.throws(prepare,/Incomplete release browser report/);
 assert.deepEqual(calls.splice(0),['build','uiFocusedBrowser','uiBrowserTests']);
 skip=false;
 prepare();
 assert.deepEqual(calls.splice(0),['build','uiBrowserTests']);
 plan.migrations=[];
 plan.specialistChanges=['fixture'];
 prepare();
 assert.deepEqual(calls.splice(0),['build','uiFocusedBrowser','uiBrowserTests']);
});

test('only a reviewed standalone QA entry can change without invalidating its peers',()=>{
 const query='scripts/query-v2-browser-qa.mjs',batch='scripts/product-batch-limit-browser-qa.mjs';
 const plan={postBuildScripts:[query,batch,'unknown']},inputs={[query]:'v1',[batch]:'v1',unknown:'v1',app:'v1'};
 const key=name=>packageScope.candidateCheckKey(plan,packageScope.stageSourceInputs(plan,name,inputs));
 const before=[query,batch,'playwright'].map(key);
 inputs[query]='v2';
 assert.notEqual(key(query),before[0]);
 assert.equal(key(batch),before[1]);
 assert.equal(key('playwright'),before[2]);
 inputs.unknown='v2';
 assert.notEqual(key('playwright'),before[2]);
 inputs.unknown='v1';
 inputs.app='v2';
 assert.notEqual(key(batch),before[1]);
});

test('Dec 31 desktop candidate selects exact cases, preserves checks and refuses drift',()=>{
 const inputs=packageScope.desktopReviewInputs;
 const ctx=governanceContext([...Object.keys(inputs),'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'],{baselineReleaseId:'20261230t123426289-9904cb12'});
 const file=(manifest,name)=>manifest.files.find(f=>f.path===name);
 for(const [p,digest] of Object.entries(inputs))file(ctx.current,p).sha256=digest;
 const registry='scripts/fabric-knowledge-registry.json',inventory='src/components/InventoryManager.tsx',shell='src/components/product-master-v2/v2Experience.css';
 file(ctx.previous,registry).sha256='b30a3981faee00bc1b2461187157809cb02645de3816b6a49af423b599758787';
 file(ctx.previous,inventory).sha256='4658fae2623fa07436aa847d2adde6c0beb2f125d82fcc1678366de9fe1116e9';
 file(ctx.previous,shell).sha256='d55f04aaf467fe3e103ca0729072c337b749622a7f41afbec191f6a05a4d6b15';
 for(const p of selectBrowserValidation(ctx).missingChecks??[]){
  for(const manifest of [ctx.previous,ctx.current])if(!file(manifest,p))manifest.files.push({path:p,sha256:'unchanged'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped',JSON.stringify(plan.missingChecks));
 assert.equal(plan.reason,'reviewed-desktop-incremental-cases');
 assert.equal(plan.caseFilter,true);assert.ok(plan.originalSpecs.length>plan.specs.length);
 assert.equal(plan.requiredCases.filter(c=>c.title.startsWith('桌面统一控件 ')).length,10);
 assert(plan.requiredCases.some(c=>c.title.includes('单据查询桌面双分页同步')));
 assert(plan.requiredCases.some(c=>c.title.includes('自验负例：桌面列表恢复列设置')));
 assert(plan.releaseChecks.includes('knowledge-graph'));
 for(const name of [registry,inventory,shell,'src/components/product-master-v2/PatternLibraryV2.tsx']){
  const drift=structuredClone(ctx);file(drift.current,name).sha256='drift';
  assert.notEqual(selectBrowserValidation(drift).reason,'reviewed-desktop-incremental-cases',name);
 }
 assert.notEqual(selectBrowserValidation({...ctx,baselineReleaseId:'other'}).reason,'reviewed-desktop-incremental-cases');
});

test('desktop shell palette requires the reviewed baseline, stylesheet and shared tokens',()=>{
 const shell='src/components/product-master-v2/v2Experience.css',palette='src/components/ui/fabric/fabric.css';
 const ctx=context([shell,palette,'tests/ui/sample-directory.spec.ts'],{baselineReleaseId:'20261230t123426289-9904cb12'});
 const file=(manifest,name)=>manifest.files.find(f=>f.path===name);
 file(ctx.previous,shell).sha256='d55f04aaf467fe3e103ca0729072c337b749622a7f41afbec191f6a05a4d6b15';
 file(ctx.current,shell).sha256='8d4b2f64c6721cf4e16a47d9f12e32b1b50aa13c43dda57ee2951ddccc1451d0';
 file(ctx.current,palette).sha256='724697ad57d01532f5efc9873ddd8dc61b7cfa11133c9a526b138c2783b505fc';
 for(const path of selectBrowserValidation(ctx).missingChecks??[]){
  for(const manifest of [ctx.previous,ctx.current])manifest.files.push({path,sha256:'unchanged'});
 }
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped',JSON.stringify(plan.missingChecks));
 assert.ok(plan.profiles.includes('fabric-desktop-colors'));
 assert.equal(selectBrowserValidation({...ctx,baselineReleaseId:'other'}).mode,'review');
 for(const name of [shell,palette]){
  const changed=structuredClone(ctx);
  file(changed.current,name).sha256='drift';
  assert.equal(selectBrowserValidation(changed).mode,'review');
 }
});

test('fabric price migration maps only the additive schema and scoped fabric checks; unknown changes blocked',()=>{
 const schema='server/product-master/fabricPriceSchema.ts',unit='server/product-master/fabricPriceSchema.test.ts';
 const ctx=context([schema,unit,'server/product-master/fabrics.ts'],{migrations:['fabric-price']});
 ctx.previous.files=ctx.previous.files.filter(f=>![schema,unit].includes(f.path));
 const required=['server/product-master/fabrics.test.ts','server/product-master/fabricCatalog.test.ts','server/product-master/catalogExport.test.ts','server/product-master/v2CatalogAssembly.test.ts','src/components/product-master-v2/FabricImportV2.test.ts','src/components/product-master-v2/uiExperience.test.ts',
 'server/product-master/fabricNumberSchema.test.ts','server/product-master/fabricNumberSchema.ts','server/product-master/fabricExcelImport.test.ts','server/product-master/fabricExcelPreview.test.ts','server/product-master/schema.test.ts','server/product-master/schemaContract.test.ts'];
 for(const p of required)for(const side of [ctx.current,ctx.previous])if(!side.files.some(f=>f.path===p))side.files.push({path:p,sha256:'old'});
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped',JSON.stringify(plan));assert(plan.profiles.includes('fabric-price'));
 assert(!plan.unmappedMigrations?.includes('fabric-price'));
 assert(plan.unitFiles.includes(unit));
 const unknown={...ctx,current:{...ctx.current,files:[...ctx.current.files,{path:'server/product-master/unreviewed.ts',sha256:'new'}]}};
 assert.equal(selectBrowserValidation(unknown).mode,'review');
 const wrong=context([gallery],{migrations:['fabric-price']});
 assert.equal(selectBrowserValidation(wrong).reason,'unmapped-migrations');
});

test('reviewed catalog button padding change retains all shared control checks; drift requires review',()=>{
 const shell='src/components/product-master-v2/v2Experience.css';
 const palette='src/components/ui/fabric/fabric.css';
 const ctx=context([shell,palette,'src/components/product-master-v2/ProductCatalogV2.tsx'],{baselineReleaseId:'20261231t094432007-0ed08727'});
 const file=(manifest,name)=>manifest.files.find(f=>f.path===name);
 file(ctx.previous,shell).sha256='c8be468ac68a3a34011f7d53ac35de0ab54bb75f58fa2f284a1e268fd0bb55db';
 file(ctx.current,shell).sha256='d807c0d1e5f882b362d49face201be46f431804c1482216923b74089963b8d07';
 for(const p of selectBrowserValidation(ctx).missingChecks??[])for(const m of [ctx.previous,ctx.current])if(!file(m,p))m.files.push({path:p,sha256:'unchanged'});
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');
 assert(plan.profiles.includes('fabric-catalog-control-padding'));
 assert(plan.specs.includes('tests/ui/mobile-library-actions.spec.ts'));
 const reference=structuredClone(ctx);
 file(reference.current,shell).sha256=file(reference.previous,shell).sha256;
 const other=selectBrowserValidation(reference);
 for(const spec of other.specs)assert(plan.specs.includes(spec),spec);
 for(const unit of other.unitFiles)assert(plan.unitFiles.includes(unit),unit);
 file(ctx.current,shell).sha256='drift';
 assert.equal(selectBrowserValidation(ctx).mode,'review');
});

test('selection action unit companion is registered with the existing shared controls and never drops its unit contract',()=>{
 const testFile='src/components/product-master-v2/selectionManagement.test.ts';
 const ctx=context([testFile,'src/components/ui/fabric/index.tsx']);
 for(const p of selectBrowserValidation(ctx).missingChecks??[])for(const m of [ctx.previous,ctx.current])if(!m.files.some(f=>f.path===p))m.files.push({path:p,sha256:'unchanged'});
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');assert(plan.profiles.includes('fabric-controls'));assert(plan.unitFiles.includes(testFile));
});

test('statement settings requires its model, API tests and export UI and rejects unrelated additions',()=>{
 const paths=["server/order-v2/statement.test.ts","server/product-master/statementSettingsSchema.ts","src/components/document-product-selector/StatementView.tsx","src/components/document-product-selector/statementData.ts","src/components/document-product-selector/statementExcel.ts","src/components/document-product-selector/statementPdf.ts","src/components/document-product-selector/statementStyles.ts","src/lib/statement.ts"];
 const ctx=context(paths,{migrations:['statement-settings']});
 ctx.previous.files=ctx.previous.files.filter(f=>!paths.includes(f.path));
 for(const p of ["server/documentExcel.test.ts","server/documentPrintAdapter.test.ts","server/order-v2/print.test.ts","server/order-v2/orderQueries.test.ts","src/lib/documentPrintModel.test.ts","src/components/product-master-v2/useV2Company.test.ts","src/components/product-master-v2/v2AppModel.test.ts","server/product-master/v2ProductionHttp.test.ts","server/product-master/v2Phase1BusinessAssembly.test.ts","tests/ui/document-product-picker.spec.ts","scripts/document-output-browser-qa.mjs","scripts/query-v2-browser-qa.mjs","tests/ui/document-delete.spec.ts","tests/ui/acceptance-layout.spec.ts"])for(const side of [ctx.current,ctx.previous])if(!side.files.some(f=>f.path===p))side.files.push({path:p,sha256:'old'});
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped',JSON.stringify(plan.missingChecks));
 assert(plan.unitFiles.includes('server/order-v2/statement.test.ts'));
 ctx.current.files.push({path:'server/unrelated.ts',sha256:'new'});
 assert.equal(selectBrowserValidation(ctx).mode,'review');
 ctx.current.files=ctx.current.files.filter(f=>!paths.includes(f.path));
 assert(selectBrowserValidation(ctx).unmappedMigrations?.includes('statement-settings'));
});

test('company settings and its companion keep controls, unit and registration checks',()=>{
 const testFile='src/components/product-master-v2/useV2Company.test.ts';
 const paths=['src/components/CompanyProfileEditor.tsx',testFile,'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const ctx=context(paths);
 for(const p of selectBrowserValidation(ctx).missingChecks??[])for(const m of [ctx.previous,ctx.current])if(!m.files.some(f=>f.path===p))m.files.push({path:p,sha256:'unchanged'});
 const plan=selectBrowserValidation(ctx);
 assert.equal(plan.mode,'scoped');assert(plan.profiles.includes('fabric-controls'));
 assert(plan.unitFiles.includes(testFile));assert(plan.releaseChecks.includes('node'));
 assert.equal(selectBrowserValidation(context([...paths,'src/unreviewed.ts'])).mode,'review');
});

 test('company settings focused shell style and added actual-entry spec retain all control coverage',()=>{
 const style='src/components/product-master-v2/v2Experience.css',spec='tests/ui/company-settings.spec.ts',company='src/components/CompanyProfileEditor.tsx',unit='src/components/product-master-v2/useV2Company.test.ts';
 const paths=[style,spec,company,unit,'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
 const ctx=context(paths,{baselineReleaseId:'20270101t073604227-63ffd1e0'});ctx.previous.files=ctx.previous.files.filter(f=>f.path!==spec);ctx.previous.files.find(f=>f.path===style).sha256='d807c0d1e5f882b362d49face201be46f431804c1482216923b74089963b8d07';ctx.current.files.find(f=>f.path===style).sha256='175a044eabb85ed3909bc7b4e7be902566bccbf6e444208cafbeca6c8363ee0a';
 for(const p of selectBrowserValidation(ctx).missingChecks??[])for(const m of [ctx.previous,ctx.current])if(!m.files.some(f=>f.path===p))m.files.push({path:p,sha256:'unchanged'});
 const plan=selectBrowserValidation(ctx);assert.equal(plan.mode,'scoped',JSON.stringify(plan));assert(plan.profiles.includes('fabric-settings-focus-and-footer'));assert(plan.specs.includes(spec));assert(plan.specs.includes('tests/ui/mobile-library-actions.spec.ts'));assert(plan.releaseChecks.includes('node'));
 ctx.current.files.find(f=>f.path===style).sha256='unreviewed';assert.equal(selectBrowserValidation(ctx).mode,'review');
 });

test('company settings is a direct reusable exact-case contract rather than full shared profile',()=>{
 const paths=['src/components/CompanyProfileEditor.tsx','src/components/product-master-v2/useV2Company.test.ts'];
 const ctx=context(paths);
 let plan=selectBrowserValidation(ctx);for(const p of plan.missingChecks??[])for(const m of [ctx.previous,ctx.current])if(!m.files.some(f=>f.path===p))m.files.push({path:p,sha256:'same'});
 plan=selectBrowserValidation(ctx);assert.equal(plan.mode,'scoped');
 const exact=packageScope.resolveRegressionScope(plan,ctx);assert.equal(exact.caseFilter,true);assert.equal(exact.requiredCases.length,4);
 assert.equal(exact.originalSpecs.length,plan.specs.length);assert(exact.originalSpecs.length>exact.specs.length);assert.equal(exact.specs.length,3);
 assert(exact.requiredCases.every(c=>c.file.endsWith('company-settings.spec.ts')));assert(exact.unitFiles.includes(paths[1]));
 assert(!exact.specs.some(f=>f.includes('sample-directory')||f.includes('pattern-pagination')));
});
test('mixed shared changes cannot execute a broad profile; each file needs a case decision without fixed release hashes',()=>{
 const settings='src/components/CompanyProfileEditor.tsx',shared='src/components/ui/fabric/fabric.css',ctx=context([settings,shared]);
 let raw=selectBrowserValidation(ctx);for(const file of raw.missingChecks??[])for(const m of [ctx.previous,ctx.current])if(!m.files.some(x=>x.path===file))m.files.push({path:file,sha256:'same'});
 raw=selectBrowserValidation(ctx);assert.equal(raw.mode,'scoped');
 const unresolved=packageScope.resolveRegressionScope(raw,ctx);assert.equal(unresolved.caseScopeStatus,'review-required');assert(!unresolved.caseFilter);
 const template=unresolved.caseReviewTemplate;
 const cases=template.decisions.find(d=>d.file===settings).cases;
 const focus={file:'tests/ui/acceptance-layout.spec.ts',title:'pattern original controls keyboard focus and preserves gallery navigation at 1440'};
 const decisions=[{file:settings,reason:'Four actual settings entry and exception-state cases directly cover the editor.',cases},
  {file:shared,reason:'Shared standard focus style on settings and representative actual pattern keyboard focus.',cases:[cases[0],focus]}];
 const approval={...template,decisions};const plan=packageScope.resolveRegressionScope(raw,ctx,approval);
 assert.equal(plan.requiredCases.length,5);assert.equal(plan.specs.length,4);assert(plan.originalSpecs.length>plan.specs.length);
 assert(!plan.specs.some(f=>/sample-directory|customer-delete-address|pattern-grid/.test(f)));
 assert.throws(()=>packageScope.resolveRegressionScope(raw,ctx,{...approval,decisions:decisions.slice(0,1)}),/Missing per-file/);
 assert.throws(()=>packageScope.resolveRegressionScope(raw,ctx,{...approval,sourceIdentity:'stale'}),/not bound/);
 assert.throws(()=>packageScope.resolveRegressionScope(raw,ctx,{...approval,decisions:[{...decisions[0],cases:cases.slice(0,1)},decisions[1]]}),/contract omitted/);
 assert.throws(()=>packageScope.resolveRegressionScope({...raw,mode:'review'},ctx,approval),/cannot override/);
});
test('discovery must match exact approved file and title; duplicates and unexpected cases fail before execution',()=>{
 const root=process.cwd(),case1={file:'tests/ui/company-settings.spec.ts',title:'input (focus)'};
 const plan={mode:'scoped',caseFilter:true,priorities:{p0:releaseBasics,p1:[case1.file]},requiredCases:[case1],specs:[...smoke,case1.file]};
 const build=cases=>({config:{rootDir:path.join(root,'tests/ui')},errors:[],suites:[{specs:cases.map(c=>({file:c.file.replace('tests/ui/',''),title:c.title,tags:c.priority==='p0'?['p0']:[],tests:[{expectedStatus:'passed'}]}))}]});
 const expected=[...releaseBasics.map(c=>({...c,priority:'p0'})),{...case1,priority:'p1'}];
 const discover=(exe,args)=>{assert(args.includes('--list'));const grep=new RegExp(args[args.indexOf('--grep')+1]);assert(grep.test('input (focus)'));assert(!grep.test('input focus'));return {status:0,stdout:JSON.stringify(build(expected))}};
 assert.equal(packageScope.discoverRegressionCases(plan,{root,discover}).length,3);
 const extra=[...expected,{file:case1.file,title:'unrelated business',priority:'p1'}];
 assert.throws(()=>packageScope.discoverRegressionCases(plan,{root,discover:()=>({status:0,stdout:JSON.stringify(build(extra))})}),/exactly match/);
 assert.throws(()=>packageScope.parseBrowserInventory(build([...expected,expected[2]]),root),/duplicate/);
});

test('source-bound developer proof reuses only matching P1 cases; remaining approved cases and P0 execute once',t=>{
 const root=mkdtempSync(path.join(tmpdir(),'fabric-case-proof-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 execFileSync('git',['init','-q'],{cwd:root});mkdirSync(path.join(root,'src'),{recursive:true});writeFileSync(path.join(root,'src/settings.ts'),'original');
 const c1={file:'tests/ui/company-settings.spec.ts',title:'settings baseline',priority:'p1'};
 const c2={file:'tests/ui/company-settings.spec.ts',title:'settings save error',priority:'p1'};
 const basic=releaseBasics.map(c=>({...c,priority:'p0'}));
 const raw=cases=>JSON.stringify({config:{rootDir:path.join(root,'tests/ui')},errors:[],stats:{expected:cases.length,skipped:0,unexpected:0,flaky:0},
  suites:[{specs:cases.map(c=>({file:c.file.replace('tests/ui/',''),title:c.title,tags:c.priority==='p0'?['p0']:[],tests:[{status:'expected',results:[{status:'passed',duration:7}]}]}))}]});
 const receiptKey='a'.repeat(64),receiptDir=path.join(root,'artifacts/fabric-ui-desktop/selfcheck/receipts');
 mkdirSync(receiptDir,{recursive:true});const body={key:receiptKey,result:{checked:[{level:'page/cross-page',file:c1.file,title:c1.title}]}};
 const digest=createHash('sha256').update(JSON.stringify(body)).digest('hex');writeFileSync(path.join(receiptDir,receiptKey+'.json'),JSON.stringify({...body,digest}));
 const inputKey=packageScope.browserEvidenceInputKey(root);
 const proof=packageScope.writeBrowserCaseEvidence(root,{inputKey,raw:raw([c1]),expected:[c1],receiptKey});
 const plan={mode:'scoped',caseFilter:true,specs:[...smoke,c1.file],priorities:{p0:releaseBasics,p1:[c1.file]},requiredCases:[c1,c2].map(({file,title})=>({file,title})),
  regressionCases:[...basic,c1,c2],regressionApproval:{confirmationKey:'fixture'},unitFiles:[],releaseChecks:[],postBuildScripts:[],migrations:[]};
 const reuse=packageScope.reusableBrowserCases(root,plan);assert.equal(reuse.length,1);assert.equal(reuse[0].title,c1.title);assert.equal(reuse[0].evidence,proof);
 plan.reusableBrowserCases=reuse;const calls=[];
 const result=executeBrowserValidation(plan,{root,dir:root,run(_exe,args,options){calls.push(args);return raw([...basic,c2])}});
 assert.equal(calls.length,1);
 const grep=new RegExp(calls[0][calls[0].indexOf('--grep')+1]);assert(!grep.test(c1.title));assert(grep.test(c2.title));assert(grep.test('@p0'));
 assert.equal(result.passed,4);assert.equal(result.reusedCasesCount,1);assert.equal(result.executedCasesCount,3);assert.equal(result.skipped,0);
 assert.throws(()=>executeBrowserValidation({...plan,regressionApproval:undefined},{root,dir:root,run(){assert.fail('unconfirmed execution')}}),/confirmed scope binding/);
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){return raw([...basic,c1,c2])}}),/extra or duplicate/);
 writeFileSync(path.join(root,'src/settings.ts'),'changed');assert.deepEqual(packageScope.reusableBrowserCases(root,plan),[]);
 assert.throws(()=>executeBrowserValidation(plan,{root,dir:root,run(){assert.fail('must not replace invalidated evidence without approval')}}),/proof changed/);
 writeFileSync(path.join(root,'src/settings.ts'),'original');const corrupted=JSON.parse(readFileSync(path.join(root,proof),'utf8'));corrupted.raw+=' ';writeFileSync(path.join(root,proof),JSON.stringify(corrupted));
 assert.throws(()=>packageScope.reusableBrowserCases(root,plan),/Corrupt browser case evidence/);
});

test('statement-only source projection narrows shared query changes only against hash-verified release bytes',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'statement-scope-'));
 const file='server/order-v2/orderQueries.ts',leaf='src/components/document-product-selector/statementStyles.ts',tool='scripts/release/cli.mjs',spec='tests/ui/document-delete.spec.ts';
 const oldText='export function other(){return 1;}\nexport async function readStatement(){return 1;}\n';
 const hash=text=>createHash('sha256').update(text).digest('hex');
 try{
  mkdirSync(path.dirname(path.join(root,file)),{recursive:true});writeFileSync(path.join(root,file),oldText);
  execFileSync('git',['init','-q'],{cwd:root});execFileSync('git',['add',file],{cwd:root});execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','baseline'],{cwd:root});
  const baseHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const withFiles=[file,leaf,tool,spec,'server/order-v2/statement.test.ts','src/components/document-product-selector/V2DocumentBrowser.test.ts',...smoke];
  const previous={baseHead,files:withFiles.map(path=>({path,sha256:path===file?hash(oldText):'old'}))};
  const nextText=oldText.replace('readStatement(){return 1','readStatement(){return 2');
  writeFileSync(path.join(root,file),nextText);
  const current={files:previous.files.map(f=>({...f,sha256:f.path===file?hash(nextText):[leaf,tool].includes(f.path)?'new':f.sha256}))};
  const plan=selectBrowserValidation({root,previous,current,baselineReleaseId:'verified',sourceSha256:'candidate'});
  assert.equal(plan.mode,'scoped');assert.equal(plan.reason,'verified-statement-only-source-impact');assert.equal(plan.requiredCases.length,1);
  assert.deepEqual(plan.unitFiles,['server/order-v2/statement.test.ts','src/components/document-product-selector/V2DocumentBrowser.test.ts']);
  assert.deepEqual(plan.releaseChecks,['node']);assert.deepEqual(plan.postBuildScripts,[]);
  const changed=nextText.replace('other(){return 1','other(){return 2');writeFileSync(path.join(root,file),changed);
  current.files.find(f=>f.path===file).sha256=hash(changed);
  const broader=selectBrowserValidation({root,previous,current,baselineReleaseId:'verified',sourceSha256:'candidate'});
  assert.notEqual(broader.reason,'verified-statement-only-source-impact');
  assert(broader.impact.find(x=>x.file===file).areas.includes('document-query-api'));
 }finally{rmSync(root,{recursive:true,force:true});}
});
