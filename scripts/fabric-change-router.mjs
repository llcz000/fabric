/**
 * Fabric change router: compact risk-aware plans from the knowledge graph.
 * Domain-inferred code/tests are candidates only; they are never auto-selected.
 * Planning aid only; not a security sandbox or deployment authorization.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildKnowledge, impact, isRootInput, isProjectSkill} from './fabric-knowledge-graph.mjs';
import {releasePathHints} from './release/browser-validation.mjs';
import {buildUiSelfcheckPlan,hasUiSelfcheck} from './fabric-ui-selfcheck.mjs';

const VISUAL = new Set(['visual','copy','layout','style']);
const P3 = new Set(['database','migration','permission','security','transaction','auth','storage']);
const TEST_SUFFIXES = ['.test.ts','.test.tsx','.test.js','.test.mjs','.spec.ts','.spec.tsx','.spec.js'];
const releaseDecisions=new Set(['scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/browser-validation.mjs']);
const isTest = file => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file);
const safePath = value => typeof value === 'string' && value.length > 0 &&
  !path.posix.isAbsolute(value) && !value.includes('\\') &&
  !value.split('/').some(part => !part || part === '.' || part === '..') &&
  path.posix.normalize(value) === value;

function highRiskPath(file) {
  if(releaseDecisions.has(file)||['scripts/release/remote.py','scripts/fabric-workspace.mjs'].includes(file))return true;
  return /(?:^|\/)(?:migrations?|schema|database|db|access|auth|security|permissions?)(?:\/|[.-])|(?:^|\/)(?:order-v2|image-assets)(?:\/|$)|\.sql$/i.test(file) ||
    /(?:transaction|authorization|credential|secret)/i.test(file);
}
function uiOnlyPath(file) {
  // P1 is deliberately limited to stylesheet-only changes; TSX/JSX may alter behavior.
  return /^src\//.test(file) && /\.(?:css|scss|sass|less)$/.test(file);
}
export function classifyChange({kind='unknown',files=[]}={}) {
  const paths=[...new Set(files)];
  if (P3.has(kind) || paths.some(highRiskPath)) return 'P3';
  if(paths.includes('src/components/ui/fabric/fabric.css'))return 'P2';
  if (VISUAL.has(kind) && paths.length && paths.every(uiOnlyPath)) return 'P1';
  return 'P2';
}
// Recommendations only. Classification and the release gates stay independent.
function workflowSkills(tier,kind,files,ids){
  if(kind==='release')return ['fabric-release'];
  const names=['fabric-development'];
  if(tier==='P1')return names;
  const matches=re=>files.some(file=>!isTest(file)&&re.test(file));
  // This directory also contains the miniapp admin, sample sessions and members.
  const catalog=/^src\/components\/product-master-v2\/(?:batch|catalog|fabric|library|model|pattern|product|relatedProducts|topic|colorway)/i;
  if(matches(catalog)||matches(/^server\/(?:product-master|image-assets)\//)||
    matches(/^src\/components\/(?:product-library\/|ProductLibrary\.tsx|document-product-selector\/.*(?:Picker|Selector))/)||
    matches(/^src\/.*(?:FabricExcel|ImageAsset)/)||
    ids.some(id=>/^(?:(?:PRD|PAT|FAB|EX|IMG)-|V2-(?:0[1-7]|15)$)/.test(id)))names.push('fabric-product-master-v2');
  if(matches(/^miniprogram\/.*\.(?:wxml|wxss|js|ts|json)$|^src\/.*[Mm]ini[Aa]pp/))names.push('fabric-miniapp-ui');
  if(matches(/^src\/.*\.(?:tsx|jsx|css|scss|sass|less)$|^tools\/ui-preview\/.*\.tsx$/))names.push('fabric-ui-design','fabric-ui-ux-qa');
  return names;
}
// These contracts cross component boundaries. Select the exact affected cases before release.
const selectionContracts=[
 {inputs:['ManualSelectionPane.tsx','sampleReview.css','PatternTile.tsx','patternTile.css'],
  file:'tests/ui/card-colorway-flow.spec.ts',title:'manual selection fits ten desktop and two mobile columns'},
 {inputs:['PatternTile.tsx','patternTile.css','SampleProductTile.tsx'],
  file:'tests/ui/sample-directory.spec.ts',title:'details export the whole current order using the same ten-column selection workbook'}
];
function selectionCases(files){
 return selectionContracts.filter(c=>c.inputs.some(name=>files.includes('src/components/product-master-v2/'+name)))
  .map(({file,title})=>({file,title}));
}
function companionTests(root, files) {
  const result=new Set();
  if(files.some(file=>releaseDecisions.has(file))){
    for(const test of ['scripts/release/browser-validation.test.mjs','scripts/release/release.test.mjs'])
      if(fs.existsSync(path.join(root,test)))result.add(test);
  }
  for (const file of files) {
    if (isTest(file)) { if (fs.existsSync(path.join(root,file))) result.add(file); continue; }
    const ext=path.posix.extname(file); if (!ext) continue;
    const stem=file.slice(0,-ext.length);
    for (const suffix of TEST_SUFFIXES) {
      const candidate=stem+suffix;
      if (fs.existsSync(path.join(root,candidate))) result.add(candidate);
    }
  }
  return [...result].sort();
}
function existingStylesheets(root,files) {
  if (files.some(file=>!fs.existsSync(path.join(root,file)))) return false;
  // A non-Git snapshot can only evaluate its own files; an active checkout has a real HEAD baseline.
  if (!fs.existsSync(path.join(root,'.git'))) return true;
  const baseline=spawnSync('git',['--literal-pathspecs','ls-tree','-rz','--name-only','HEAD','--',...files],{cwd:root,encoding:'utf8'});
  if (baseline.status!==0) return false;
  const tracked=new Set(baseline.stdout.split('\0').filter(Boolean));
  return files.every(file=>tracked.has(file));
}
export function buildChangePlan(graph,selector,options={}) {
  if (typeof selector!=='string' || !selector.trim()) throw new Error('Requirement ID, AC ID, or project-relative path required');
  const kind=options.kind??'unknown', files=[...new Set(options.files??[])];
  for (const file of files) if (!safePath(file)) throw new Error('Unsafe project-relative file path: '+file);
  const normalized=selector.replace(/^\.\//,'');
  const pathSelector=selector.includes('/')||isRootInput(normalized);
  if(pathSelector&&!safePath(normalized))throw new Error('Unsafe project-relative file path: '+selector);
  const report=impact(graph,selector);
  const effectiveFiles=[...new Set([...files,...(pathSelector?[normalized]:[])])];
  const classifiedTier=classifyChange({kind,files:effectiveFiles});
  const tier=classifiedTier==='P1'&&!existingStylesheets(graph.root,effectiveFiles)?'P2':classifiedTier;
  const selected=new Set();
  const fileDomains=[...new Set(effectiveFiles.filter(file=>!isRootInput(file)&&fs.existsSync(path.join(graph.root,file))).flatMap(file=>impact(graph,file).domainIds))];
  const actualDomains=fileDomains.length?fileDomains:report.domainIds;
  const acceptanceIds=selector.startsWith('AC-')?[selector]:(pathSelector?[]:report.acceptanceIds);
  const requirementIds=pathSelector?[]:report.requirementIds;
  if (tier!=='P1') {
    for (const check of selectionCases(effectiveFiles))selected.add(check.file);
    for (const file of companionTests(graph.root,effectiveFiles)) selected.add(file);
    // For IDs, only explicit AC-to-test annotations are selectable.
    // For source-path selectors, ignore domain-wide inferred test associations.
    if (!pathSelector) for (const file of report.directTests) selected.add(file);
  }
  const selectedTests=[...selected].sort(), candidateCount=report.tests.length;
  const crossDomain=actualDomains.length>1;
  const shared=effectiveFiles.some(file=>file==='src/App.tsx'||(isRootInput(file)&&file!=='AGENTS.md'));
  const fullSuiteReviewRequired=tier!=='P1'&&(tier==='P3'||crossDomain||shared);
  const requiredChecks=tier==='P1'
    ? ['Review exact diff','Check the affected screen at relevant viewport(s)','Confirm no behavior/data/API changes']
    : tier==='P2'
      ? ['Run only selected companion/AC-mapped tests','Review exact diff and affected user path','Run typecheck/build only if shared types, public API, or build inputs changed']
      : ['Run selected tests plus relevant security/data/transaction checks','Verify database/migration behavior in an authorized isolated environment when applicable','Review rollback and permission boundaries'];
  const internalUi=kind!=='release'&&effectiveFiles.some(file=>!isTest(file)&&
    /^(?:src\/(?!components\/customer-share\/|.*\/Public).+\.(?:tsx|jsx|css|scss)|tools\/ui-preview\/fabric-ui(?:-[a-z-]+)?\.(?:tsx|css|mjs))$/.test(file));
  const componentLibrary=internalUi?{
    guide:'docs/ui-design/README.md#fabric-ui',
    query:'node tools/ui-preview/fabric-ui.mjs --list',
    preview:'node tools/ui-preview/fabric-ui.mjs --serve',
    source:'src/components/ui/fabric/index.tsx',
  }:null;
  const uiSelfcheck=internalUi&&tier!=='P1'?buildUiSelfcheckPlan(graph.root,effectiveFiles):null;
  const threeLevels=uiSelfcheck&&hasUiSelfcheck(uiSelfcheck)?uiSelfcheck:null;
  if(threeLevels)requiredChecks.push('Run the three-level desktop self-check with exact changed files; missing coverage must be resolved before claiming self-verification');
  return {
    selector,kind,tier,requirementIds,acceptanceIds,domains:actualDomains,
    ...(threeLevels?{uiSelfcheck:threeLevels}:{}),
    ...(componentLibrary?{componentLibrary}:{}),
    readFirst:tier==='P1'?[...effectiveFiles]:[
      ...(requirementIds.length?['docs/project/项目需求总览.md (matching requirement section only)']:[]),
      ...(acceptanceIds.length?['docs/product-master/product-master-v2-requirements.md (matching AC rows only)']:[]),
      ...effectiveFiles],
    optionalDocumentCandidates:tier==='P1'?['docs/ui-design/design-system.md','docs/ui-design/component-rules.md']:
      report.documents.filter(file=>!['docs/project/项目需求总览.md','docs/product-master/product-master-v2-requirements.md'].includes(file)).slice(0,3),
    focusedBrowserCases:tier==='P1'?[]:selectionCases(effectiveFiles).filter(c=>!effectiveFiles.includes(c.file)),
    selectedTests,domainCandidateTestCount:candidateCount,domainCandidateTestsAreNotSelected:true,requiredChecks,
    skills:workflowSkills(tier,kind,effectiveFiles,requirementIds),
    fullSuiteReviewRequired,releaseReview:releasePathHints(effectiveFiles.filter(file=>!isProjectSkill(file))),
    fullSuiteReason:fullSuiteReviewRequired?'High-risk, cross-domain, or shared-entrypoint change: assess the relevant full-suite gate; do not blindly run every suite.':null,
    doNotDoByDefault:['Do not run domain-inferred candidate tests; they are not task-specific selections.',
      'Do not run the full suite for P1 changes.','Do not repeat a passed command unless relevant source/test inputs changed.',
      'Do not read entire knowledge documents when a matching section is sufficient.','Do not expand edit scope without a demonstrated dependency.'],
    escalation:['If a required test is not mapped, add or identify one focused test instead of running the whole domain.',
      'If two repair rounds fail, stop patching and re-diagnose the root cause.',
      'If actual changes cross domains or touch a protected/high-risk boundary, reclassify before continuing.'],
    note:'Selected tests come only from exact companion files and explicit AC annotations. Domain-level associations are candidates, not verified coverage or test execution. No deploy/database-write authorization is implied.'
  };
}
function parseArgs(argv) {
  const [selector,...rest]=argv; if (!selector||selector==='--help'||selector==='-h') return null;
  let kind='unknown',json=false; const files=[];
  for(let i=0;i<rest.length;i++) {
    if(rest[i]==='--kind') { kind=rest[++i]; if(!kind) throw new Error('Missing --kind'); }
    else if(rest[i]==='--file') { const f=rest[++i]; if(!f) throw new Error('Missing --file'); files.push(f); }
    else if(rest[i]==='--json') json=true;
    else throw new Error('Unknown argument: '+rest[i]);
  }
  return {selector,kind,files,json};
}
export function formatPlan(p) {
  const list=a=>a.length?a.map(x=>'- '+x).join('\n'):'- None';
  return ['Fabric change plan','Tier: '+p.tier+' | Kind: '+p.kind,'Selector: '+p.selector,
    'Project skills (suggested, no authorization): '+p.skills.join(', '),
    ...(p.componentLibrary?[
      'Fabric UI · 后台控件先查 '+p.componentLibrary.guide+'，列出控件 ID、版本和复用路径。缺口先补库，参考 shadcn/ui、Ant Design，用户验收通过后再接业务页。',
      '查询 '+p.componentLibrary.query+' [关键词] · 预览 '+p.componentLibrary.preview
    ]:[]),
    'Requirements: '+(p.requirementIds.join(', ')||'unmapped'),'ACs: '+(p.acceptanceIds.join(', ')||'none mapped'),
    'Domains: '+(p.domains.join(', ')||'unmapped'),'Read only:',list(p.readFirst),
    'Optional references (only if a concrete gap remains):',list(p.optionalDocumentCandidates),
    'Selected tests (only default test selections):',list(p.selectedTests),
    ...p.focusedBrowserCases.map(c=>'Focused case before release: '+c.file+' --grep "'+c.title+'"'),
    ...(p.uiSelfcheck?['三层桌面自验（禁止全量兜底）:',
      '组件: '+p.uiSelfcheck.componentIds.join(', '),
      ...p.uiSelfcheck.pageCases.map(c=>'页面: '+c.title+' ('+c.reason+')'),
      ...p.uiSelfcheck.crossCases.map(c=>'跨页: '+c.title+' ('+c.reason+')'),
      ...p.uiSelfcheck.gaps.map(g=>'需补证: '+g),
      '执行: node scripts/fabric-ui-selfcheck.mjs '+p.readFirst.filter(f=>f.startsWith('src/')).map(f=>'--file '+f).join(' ')+' --run']:[]),
    'Domain-inferred tests not selected: '+p.domainCandidateTestCount,'Required checks:',list(p.requiredChecks),
    'Full-suite review: '+(p.fullSuiteReviewRequired?'REVIEW REQUIRED — '+p.fullSuiteReason:'not required by current signals'),
    'Release path hints (not a release plan): '+(p.releaseReview.profiles.join(', ')||'none'),
    'Check unregistered or conditional paths:',list(p.releaseReview.unregistered),
    'Run npm run release -- plan --summary. Repair impact and evidence gaps first. Full browser runs require separate user confirmation.',
    'Do not do by default:',list(p.doNotDoByDefault),'Escalation:',list(p.escalation),p.note].join('\n');
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=parseArgs(process.argv.slice(2));
    if(!args) console.log('Usage: node scripts/fabric-change-router.mjs <REQ-ID|AC-ID|project/path> [--kind visual|copy|layout|style|interaction|behavior|data|permission|migration|security|transaction] [--file project/path] [--json]');
    else {
      const graph=buildKnowledge();
      if(graph.errors.length) throw new Error('Knowledge graph invalid: '+graph.errors.slice(0,5).join('; '));
      const plan=buildChangePlan(graph,args.selector,args);
      console.log(args.json?JSON.stringify(plan,null,2):formatPlan(plan));
    }
  } catch(error) { console.error('Change router refused: '+error.message); process.exitCode=1; }
}
