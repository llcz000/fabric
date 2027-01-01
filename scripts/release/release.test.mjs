import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validateProfile,assertWritable,collectBrowserFiles,verifyFiles,runPhases,parseArgs,hash,phasePlan,assertPublishedEvidence,releaseTimingReport,recordRollbackReceipt} from './core.mjs';
import * as releaseCore from './core.mjs';

test('self-test cannot deploy or take full-run flags, and reuse is never counted as execution',()=>{
 const args=parseArgs(['self-test']);
 assert.equal(args.command,'plan');
 assert.equal(args.selfTest,true);
 for(const opt of ['--full-ui','--rehearse','deploy'])assert.throws(()=>parseArgs(['self-test',opt]));
 const scope=releaseCore.scopeAcceptance({mode:'scoped',result:{reused:true,executed:false,passed:7}});
 assert.equal(scope.status,'reused');
 assert.equal(scope.reusedCases,7);
 assert.equal(scope.executedCases,0);
});
test('unresolved changes have no confirmation key or executable fallback',()=>{
 const plan={mode:'review',reason:'added-or-removed-code',unscopedChanges:['new.ts']};
 const context={current:{files:[]}};
 const review=releaseCore.fullUiReview(plan,context);
 assert.equal(review.needsUserConfirmation,false);
 assert.equal(review.confirmationKey,undefined);
 assert.deepEqual(review.blockers,['added-or-removed-code','new.ts']);
 assert.throws(()=>releaseCore.requireBrowserApproval(plan,context,{fullUi:true}),/new.ts/);
});

test('acceptance distinguishes exact evidence from file selection, reuse and missing timing',()=>{
 const item={file:'a',title:'one'},plan={caseFilter:true,priorities:{p0:[]},requiredCases:[item],
  originalSpecs:['a','b'],specs:['a'],result:{executed:true,passed:1,skipped:0,passedCases:[item]}};
 const run={manifest:{browserValidation:plan},preparation:{build:7},preparedMs:10,
  phases:{deploy:{status:'passed',recoveredFromRemoteReceipt:true,remoteDurationMs:9}},substeps:[{durationMs:4}]};
 const report=releaseTimingReport(run,{wallElapsedMs:30});
 assert.equal(report.scopeAcceptance.status,'matched');
 assert.deepEqual(report.scopeAcceptance.excludedSpecs,['b']);
 assert.equal(report.preparationOtherMs,3);
 assert.equal(report.phases.deploy.durationMs,null);
 assert.equal(report.phases.deploy.remoteDurationMs,9);
 assert.equal(report.unattributedMs,20);
 plan.result.passedCases=[];
 assert.equal(releaseCore.scopeAcceptance(plan).status,'unverified');
 plan.caseFilter=false;
 assert.equal(releaseCore.scopeAcceptance(plan).status,'case-filter-not-applied');
 plan.result.executed=false;
 assert.equal(releaseCore.scopeAcceptance(plan).status,'not-executed');
});

test('release review always exposes necessity, duplication and root cause without guessing',()=>{
 const empty=releaseTimingReport({}).review;
 assert.deepEqual(Object.keys(empty),['必要性','重复性','根因']);
 assert(Object.values(empty).every(item=>item.evidence==='待补充'));
 const plan={mode:'scoped',changedFiles:['a.ts'],reason:'exact-registered-page-scope',
  impact:[{file:'a.ts',areas:['editor']}],result:{executed:true,passed:2,reuseReason:'no-matching-self-test'}};
 const run={manifest:{browserValidation:plan},preparedMs:10,previousAttempts:[{phase:'upload',status:'failed',durationMs:5}],
  phases:{deploy:{status:'passed'}}};
 const review=releaseTimingReport(run,{wallElapsedMs:350000,status:'released'}).review;
 assert.deepEqual(review.必要性.triggers,plan.impact);
 assert.equal(review.重复性.evidence,'待补充');
 assert.equal(review.重复性.executed,2);
 assert.deepEqual(review.根因.failures,['upload']);
 assert.deepEqual(review.根因.missingTiming,['deploy']);
 assert.equal(review.根因.unattributedMs,349985);
 plan.result={executed:false,reused:true,selfTest:{key:'proof'},passed:2};
 assert.equal(releaseTimingReport(run).review.重复性.evidence,'已复用自测');
});
test('wall time includes waits and earlier attempts without double counting them',()=>{
 const run={id:'fixture',preparedMs:10000,phases:{offsite:{status:'passed',durationMs:2000}}};
 releaseCore.retainAttempt(run,'offsite',{status:'failed',durationMs:5000,error:'reset'});
 const report=releaseTimingReport(run,{status:'released',wallElapsedMs:301000});
 assert.equal(report.measuredTotalMs,17000);
 assert.equal(report.failedStageMs,5000);
 assert.equal(report.unattributedMs,284000);
 assert.equal(report.overByMs,1000);
 assert.equal(report.withinTarget,false);
 assert.equal(releaseTimingReport(run,{status:'failed',wallElapsedMs:2000}).withinTarget,false);
 assert.equal(releaseTimingReport(run,{status:'released',wallElapsedMs:300000}).withinTarget,true);
});

test('interrupted SSH reads and public GET retry, trust and validation errors do not',async()=>{
 for(const stderr of ['client_loop: send disconnect: Connection reset','Connection to example port 22 timed out','Connection to example closed by remote host.'])
  assert.equal(releaseCore.isReadInterruption({status:255,stderr}),true);
 assert.equal(releaseCore.isReadInterruption({status:255,stderr:'Host key verification failed'}),false);
 const result=await releaseCore.retryRead(async n=>{if(n===1)throw Object.assign(Error('reset'),{code:'ECONNRESET'});return n;},()=>{});
 assert.equal(result,2);
 await assert.rejects(releaseCore.retryRead(async()=>{throw Error('hash mismatch');},assert.fail),/hash mismatch/);
});

test('offsite recovery stops before deployment and resumes only a safe backup path',()=>{
 assert.equal(parseArgs(['resume','abc123','--offsite-only']).offsiteOnly,true);
 assert.deepEqual(phasePlan('offsite',true),['upload','preflight','backup','offsite']);
 assert.match(releaseCore.backupBatch('/backup/db.enc',0),/^get /);
 assert.match(releaseCore.backupBatch('/backup/db.enc',1343488),/^reget /);
 assert.throws(()=>releaseCore.backupBatch('/backup/db.enc\n!cmd',1));
});

test('read retry is bounded and fails immediately for permanent errors',()=>{
 const errors=[],reset=Object.assign(Error('reset'),{transient:true});
 const read=n=>{if(n<3)throw reset;return n;};
 assert.equal(releaseCore.retryRead(read,n=>errors.push(n)),3);
 assert.deepEqual(errors,[1,2]);
 let count=0;
 assert.throws(()=>releaseCore.retryRead(()=>{count++;throw reset;},()=>{}),/reset/);
 assert.equal(count,3);
 assert.throws(()=>releaseCore.retryRead(()=>{throw Error('host key');},assert.fail),/host key/);
});

test('prepared product reference retry keeps the same app, tests and production baseline',()=>{
 const id='20261124t115321046-335ed7d5',migration='active-sample-product-reference';
 assert.equal(parseArgs(['run','--migrations',migration,'--retry-prepared',id]).retryPrepared,id);
 assert.throws(()=>parseArgs(['run','--retry-prepared',id,'--migrations','sample-contact']));
 assert.throws(()=>parseArgs(['run','--retry-prepared',id,'--migrations',migration,'--full-ui']));
 const baseline=Object.fromEntries(['releaseId','index','backend','starter','nginx','serverUuid'].map(k=>[k,k]));
 const run={rolledBack:true,automaticRollback:{state:'code-rolled-back'},phases:{deploy:{error:'Migration changed existing columns'},rehearse:{status:'passed'}},
  manifest:{baseline,migrations:[migration],files:{'ui-review.json':{},'browser-validation-result.json':{}},
   browserValidation:{mode:'scoped',result:{executed:true,passed:7,passedByPriority:{p0:2,p1:5}}}}};
 const original={requirements:{sha256:'requirements'},files:[{path:'scripts/release/remote.py',sha256:'old'},{path:'tests/ui/catalog-number-sort.spec.ts',sha256:'verified'}]};
 const current=structuredClone(original);current.files[0].sha256='fixed';
 releaseCore.assertPreparedSampleReferenceRetry(run,baseline,original,current);
 assert.throws(()=>releaseCore.assertPreparedSampleReferenceRetry(run,{...baseline,index:'different'},original,current));
 current.files[1].sha256='changed';assert.throws(()=>releaseCore.assertPreparedSampleReferenceRetry(run,baseline,original,current));
});

test('full UI override works for read-only plan and fresh preparation but cannot alter immutable/reused runs',()=>{
 assert.equal(parseArgs(['plan','--full-ui']).fullUi,true);
 assert.equal(parseArgs(['plan','--summary']).summary,true);
 for(const command of ['prepare','run'])assert.throws(()=>parseArgs([command,'--full-ui']),/confirmation/);
 assert.throws(()=>parseArgs(['run','existing','--full-ui']));
 assert.throws(()=>parseArgs(['prepare','--full-ui','--quick-ui']));
 assert.throws(()=>parseArgs(['prepare','--full-ui','--from-release','receipt.json']));
});
test('customer history hotfix flag requires a new build and excludes migrations or other browser options',()=>{
 for(const command of ['prepare','run'])assert.equal(parseArgs([command,'--customer-history-hotfix']).customerHistoryHotfix,true);
 assert.throws(()=>parseArgs(['run','existing','--customer-history-hotfix']));
 assert.throws(()=>parseArgs(['deploy','existing','--customer-history-hotfix']));
 for(const extra of [['--full-ui'],['--quick-ui'],['--from-release','receipt.json'],['--migrations','sample-contact'],['--rehearse']]){
  assert.throws(()=>parseArgs(['prepare','--customer-history-hotfix',...extra]));
 }
});
const profile={name:'production',url:'https://124.223.97.60',production:'/opt/fabric',stageRoot:'/opt/fabric-backups/releases',backupRoot:'/opt/fabric-backups',process:'fabric',recoveryProcess:'fabric-readonly',starter:'start-v2.cjs',nginx:'/etc/nginx/sites-enabled/fabric',database:'fabric_db',serverUuid:'a937ff09-72b6-11f1-b04e-52540034488b',port:3008,recoveryPort:3009,sshConfig:'D:/fabric/.local/server/_config/ssh.local.json'};
test('strict writable contract accepts missing/false only',()=>{for(const r of [{mode:'v2'},{mode:'v2',readOnly:false}])assertWritable(r);for(const r of [null,[],{mode:'v1'},{mode:'v2',readOnly:true},{mode:'v2',readOnly:0},{mode:'v2',readOnly:'false'},{mode:'v2',readOnly:null}])assert.throws(()=>assertWritable(r));});
test('profile rejects unsafe target paths, identifiers, URLs and unexpected fields',()=>{assert.deepEqual(validateProfile(profile),profile);for(const change of [{production:'/opt/../etc'},{production:'/opt'},{production:'/opt/fabric-old'},{stageRoot:'/opt'},{stageRoot:'/opt/fabric-releases'},{backupRoot:'/opt/fabric/backups'},{backupRoot:'/var/backups/fabric'},{process:'fabric-old'},{recoveryPort:3008},{database:'fabric_db; DROP DATABASE x'},{process:'x;id'},{url:'https://user:password@host'},{port:'3008'},{nginx:'/etc/../tmp/x'},{extra:true}])assert.throws(()=>validateProfile({...profile,...change}));});
test('CLI rejects arbitrary commands and unknown flags',()=>{assert.deepEqual(parseArgs(['status','abc123']),{command:'status',id:'abc123',migrations:[],rehearse:false});assert.throws(()=>parseArgs(['exec','rm']));assert.throws(()=>parseArgs(['run','--skip-backup']));assert.throws(()=>parseArgs(['deploy','../x']));assert.throws(()=>parseArgs(['prepare','--migrations','unknown']));});
test('retention only applies on explicit prune --apply',()=>{
 assert.equal(parseArgs(['prune']).apply,undefined);
 assert.equal(parseArgs(['prune','--apply']).apply,true);
 for(const args of [['prune','release-id'],['prune','--rehearse'],['deploy','release-id','--apply']])assert.throws(()=>parseArgs(args));
});
test('committed PM2 configuration matches the fixed production profile',()=>{
 const {apps}=createRequire(import.meta.url)('./ecosystem.config.cjs');
 assert.deepEqual(apps.map(({name,cwd,script})=>({name,cwd,script})),[
  {name:profile.process,cwd:profile.production,script:profile.production+'/'+profile.starter},
  {name:profile.recoveryProcess,cwd:profile.production,script:profile.production+'/start-recovery.cjs'},
 ]);
});
test('explicit quick UI flag is only for a fresh run or prepare',()=>{
 assert.equal(parseArgs(['run','--quick-ui']).quickUi,true);
 assert.equal(parseArgs(['prepare','--quick-ui']).quickUi,true);
 assert.throws(()=>parseArgs(['run','existing','--quick-ui']),/Preparation flags/);
 assert.throws(()=>parseArgs(['deploy','existing','--quick-ui']),/Unknown/);
});
function fixture(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-release-'));try{fs.mkdirSync(path.join(dir,'assets'));fs.writeFileSync(path.join(dir,'index.html'),'<link rel="icon" href="/favicon.svg"><script src="/assets/app.js"></script><link href="/assets/app.css" rel="stylesheet">');fs.writeFileSync(path.join(dir,'favicon.svg'),'<svg/>');fs.writeFileSync(path.join(dir,'assets/app.js'),'export {};');fs.writeFileSync(path.join(dir,'assets/app.css'),'.a{background:url(./sample.png)}');fs.writeFileSync(path.join(dir,'assets/sample.png'),'png');fs.writeFileSync(path.join(dir,'server.cjs'),'private backend');return fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('browser manifest includes actual root favicon and CSS dependencies but excludes backend',()=>fixture(dir=>{const names=collectBrowserFiles(dir);assert(names.includes('favicon.svg'));assert(names.includes('assets/sample.png'));assert(!names.includes('server.cjs'));}));
test('content-addressed favicon is accepted without overwriting an existing immutable favicon',()=>fixture(dir=>{
 const html=path.join(dir,'index.html');
 fs.writeFileSync(html,'<link rel="icon" href="/favicon-6dc80a36.svg"><script src="/assets/app.js"></script><link href="/assets/app.css" rel="stylesheet">');
 fs.writeFileSync(path.join(dir,'favicon-6dc80a36.svg'),'<svg/>');
 const files=collectBrowserFiles(dir);
 assert(files.includes('favicon-6dc80a36.svg'));
 assert(!files.includes('favicon.svg'));
 fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace('favicon-6dc80a36.svg','favicon-unversioned.svg'));
 assert.throws(()=>collectBrowserFiles(dir),/static allowlist/);
}));
test('missing favicon is rejected before upload or service restart',()=>fixture(dir=>{fs.unlinkSync(path.join(dir,'favicon.svg'));assert.throws(()=>collectBrowserFiles(dir),/favicon/);}));
test('missing CSS dependency and traversal are rejected locally',()=>fixture(dir=>{fs.unlinkSync(path.join(dir,'assets/sample.png'));assert.throws(()=>collectBrowserFiles(dir),/sample/);fs.writeFileSync(path.join(dir,'assets/app.css'),'url(../../secret.png)');assert.throws(()=>collectBrowserFiles(dir),/outside/);}));
test('frozen artifact rejects changed, missing or escaped paths',()=>fixture(dir=>{const files={'index.html':{sha256:hash(fs.readFileSync(path.join(dir,'index.html'))),size:fs.statSync(path.join(dir,'index.html')).size}};verifyFiles(dir,files);fs.appendFileSync(path.join(dir,'index.html'),'changed');assert.throws(()=>verifyFiles(dir,files));assert.throws(()=>verifyFiles(dir,{'../x':files['index.html']}));}));
test('migration pipeline orders backup, offsite readback and restore before installation',async()=>{const calls=[],state={};await runPhases(state,['preflight','backup','offsite','rehearse','deploy','verify'],async p=>{calls.push(p);return {ok:true};});assert.deepEqual(calls,['preflight','backup','offsite','rehearse','deploy','verify']);assert.equal(state.verify.status,'passed');});
test('resume skips successful stages and never automatically retries an uncertain mutation',async()=>{const calls=[],state={preflight:{status:'passed'},backup:{status:'running'}};await assert.rejects(runPhases(state,['preflight','backup','deploy'],async p=>calls.push(p)),/uncertain/);assert.deepEqual(calls,[]);});
test('failed preflight stops before backup and install, retaining a concise failure receipt',async()=>{const calls=[],state={};await assert.rejects(runPhases(state,['preflight','backup','deploy'],async p=>{calls.push(p);throw Error('identity drift');}),/identity drift/);assert.deepEqual(calls,['preflight']);assert.equal(state.preflight.status,'failed');assert.match(state.preflight.error,/identity drift/);});
test('resume does not silently retry failed stages',async()=>{await assert.rejects(runPhases({deploy:{status:'failed'}},['deploy'],async()=>{}),/failed/);});
test('read-only commands never include deploy; migrations force restore before installation',()=>{assert.deepEqual(phasePlan('verify'),['verify']);assert.deepEqual(phasePlan('status'),[]);assert.deepEqual(phasePlan('report'),[]);assert.equal(parseArgs(['report','abc123']).command,'report');assert.deepEqual(phasePlan('preflight'),['upload','preflight']);assert.deepEqual(phasePlan('rehearse'),['upload','preflight','backup','offsite','rehearse']);const p=phasePlan('deploy',true);assert(p.indexOf('rehearse')<p.indexOf('deploy'));assert(!phasePlan('deploy').includes('rehearse'));});
test('nested assets are rejected before deployment because the application serves flat asset names',()=>fixture(dir=>{fs.mkdirSync(path.join(dir,'assets/nested'));fs.writeFileSync(path.join(dir,'assets/nested/app.js'),'');assert.throws(()=>collectBrowserFiles(dir),/static allowlist/);}));
test('resuming an immutable release cannot silently change its migration plan',()=>{assert.throws(()=>parseArgs(['run','existing','--migrations','card-share']));assert.throws(()=>parseArgs(['run','existing','--rehearse']));assert.deepEqual(parseArgs(['--help']).command,'help');});
test('published artifact reuse must match the verified archive and actual program digests',()=>{const e={state:'released',artifactSha256:'archive',indexSha256:'index',backendSha256:'backend'},a={sha256:'archive',manifest:{files:{'dist/index.html':{sha256:'index'},'dist/server.cjs':{sha256:'backend'}}}},b={archiveSha256:'archive',index:'index',backend:'backend'};assertPublishedEvidence(e,a,b);assert.throws(()=>assertPublishedEvidence({...e,artifactSha256:'other'}, {...a,sha256:'other'},b));assert.throws(()=>assertPublishedEvidence(e,{...a,manifest:{files:{'dist/index.html':{sha256:'different'},'dist/server.cjs':{sha256:'backend'}}}},b));});

test('timing report sums non-overlapping recorded stages and counts failures without nested verification twice',()=>{
 const run={id:'fixture',preparedMs:8,phases:{deploy:{status:'failed',durationMs:11,result:{verification:{durationMs:99}}},verify:{status:'passed',durationMs:5}},rolledBack:true};const result=releaseTimingReport(run);assert.equal(result.measuredTotalMs,24);assert.equal(result.failedStageMs,11);assert.equal(result.rolledBack,true);assert.equal(result.phases.deploy.durationMs,11);
});
test('release progress can be queried before a frozen run exists and includes the current browser test',()=>fixture(dir=>{
 assert.equal(parseArgs(['progress']).command,'progress');
 assert.equal(parseArgs(['progress','fixture']).id,'fixture');
 assert.deepEqual(phasePlan('progress'),[]);
 fs.writeFileSync(path.join(dir,'prepare-progress.json'),JSON.stringify({stage:'uiBrowserTests',status:'running',startedAt:'2026-11-06T11:00:00.000Z'}));
 fs.writeFileSync(path.join(dir,'browser-validation-plan.json'),JSON.stringify({mode:'scoped',reason:'exact-registered-page-scope'}));
 fs.writeFileSync(path.join(dir,'ui-browser-progress.log'),'Running 9 tests\n\x1b[1A\x1b[2K[4/9] tests/ui/sample-directory.spec.ts › displays customer\n');
 const result=releaseCore.readReleaseProgress(dir,'fixture',Date.parse('2026-11-06T11:00:42.000Z'));
 assert.equal(result.id,'fixture');assert.equal(result.stage,'uiBrowserTests');assert.equal(result.status,'running');
 assert.equal(result.elapsedMs,42000);assert.equal(result.browser.current,4);assert.equal(result.browser.total,9);
 assert.equal(result.browser.mode,'scoped');assert.equal(result.browser.currentTest,'tests/ui/sample-directory.spec.ts › displays customer');
}));
test('release progress advances from a running remote phase to verified completion from local receipts',()=>fixture(dir=>{
 const runFile=path.join(dir,'run.json');
 const run={id:'fixture',phases:{backup:{status:'passed'},deploy:{status:'running',startedAt:'2026-11-06T11:00:00.000Z'}}};
 fs.writeFileSync(runFile,JSON.stringify(run));
 assert.equal(releaseCore.readReleaseProgress(dir,'fixture').stage,'deploy');
 assert.equal(releaseCore.readReleaseProgress(dir,'fixture').status,'running');
 run.phases={verify:{status:'passed'}};fs.writeFileSync(runFile,JSON.stringify(run));
 fs.writeFileSync(path.join(dir,'release-result.json'),JSON.stringify({state:'released'}));
 assert.equal(releaseCore.readReleaseProgress(dir,'fixture').status,'released');
}));
test('confirmed automatic rollback is retained locally and prevents treating the failed release as resumable',()=>{
 const run={};recordRollbackReceipt(run,{state:'code-rolled-back',databaseRestored:false,newTablesAndBusinessWritesPreserved:true});assert.equal(run.rolledBack,true);assert.equal(run.automaticRollback.databaseRestored,false);const unknown={};recordRollbackReceipt(unknown,{state:'guarded-rollback-failed'});assert.notEqual(unknown.rolledBack,true);assert.equal(unknown.automaticRollback.state,'guarded-rollback-failed');
});

test('UI browser release gate runs from the single repository root, not a retired parent workspace',()=>{
 const cli=fs.readFileSync(new URL('./cli.mjs',import.meta.url),'utf8');
 assert.match(cli,/candidateChecks\(browserValidation,\{root,dir,/);
 assert.match(cli,/candidateChecks\(plan,\{root,dir,/);
 const runner=fs.readFileSync(new URL('./browser-validation.mjs',import.meta.url),'utf8');
 assert.match(runner,/node_modules\/@playwright\/test\/cli\.js/);
 assert.match(runner,/--config=playwright\.ui\.config\.ts/);
 assert.doesNotMatch(cli,/npm --prefix \.\.\/\.\. run test:ui:ux/);
});

test('business simplification requires its registered migration before building a new delete writer',async()=>{const {requireBusinessSimplificationMigration}=await import('./core.mjs');assert.throws(()=>requireBusinessSimplificationMigration(['server/audit/deletionAudit.ts'],[]),/requires/);assert.doesNotThrow(()=>requireBusinessSimplificationMigration(['server/audit/deletionAudit.ts'],['business-simplification']));assert.deepEqual(parseArgs(['prepare','--migrations','business-simplification']).migrations,['business-simplification']);});
test('automatic product cards require their registered supplement before release',async()=>{
 const {requireProductCardsMigration}=await import('./core.mjs');
 assert.deepEqual(parseArgs(['prepare','--migrations','product-auto-cards']).migrations,['product-auto-cards']);
 assert.throws(()=>requireProductCardsMigration(['server/product-master/productsV2.ts'],[]),/requires/);
 assert.doesNotThrow(()=>requireProductCardsMigration(['server/product-master/productsV2.ts'],['product-auto-cards']));
});
test('product image category reuse requires its registered schema migration before release',async()=>{
 const {requireProductImageCategoryReuseMigration}=await import('./core.mjs');
 assert.deepEqual(parseArgs(['prepare','--migrations','product-image-category-reuse']).migrations,['product-image-category-reuse']);
 assert.throws(()=>requireProductImageCategoryReuseMigration(['server/product-master/productsV2.ts'],[]),/requires/);
 assert.doesNotThrow(()=>requireProductImageCategoryReuseMigration(['server/product-master/productsV2.ts'],['product-image-category-reuse']));
});

test('read-only plan accepts the migration and quick-check options used by preparation',()=>{
 const options=['--quick-ui','--migrations','product-auto-cards,product-image-category-reuse','--rehearse'];
 assert.deepEqual(parseArgs(['plan',...options]).migrations,parseArgs(['prepare',...options]).migrations);
 assert.equal(parseArgs(['plan',...options]).quickUi,true);
 assert.equal(parseArgs(['plan',...options]).rehearse,true);
 assert.throws(()=>parseArgs(['plan','--from-release','old.json']));
});

test('a stopped preparation with no frozen run is shown as interrupted',()=>fixture(dir=>{
 const id='interrupted';
 fs.writeFileSync(path.join(dir,'prepare-progress.json'),JSON.stringify({id,stage:'uiBrowserTests',status:'running',
  ownerPid:2147483647,startedAt:new Date(1000).toISOString()}));
 assert.equal(releaseCore.readReleaseProgress(dir,id,5000).status,'interrupted');
}));

test('full browser approval follows the reviewed files, migrations and baseline, never general release intent',()=>{
 const plan={mode:'full',automaticReason:'added-or-removed-code',migrations:[],requiredSpecs:['example'],regressionCases:[{file:'tests/ui/example.spec.ts',title:'example',priority:'p1'}]};
 const context={baselineReleaseId:'live',current:{files:[{path:'new.ts',sha256:'a'}]}};
 const {fullUiReview,requireBrowserApproval}=releaseCore;
 const key=fullUiReview(plan,context).confirmationKey;
 const regressionKey=releaseCore.regressionReview(plan,context).regressionConfirmationKey;
 const args=parseArgs(['run','--full-ui','--confirm-full-ui',key,'--confirm-regression',regressionKey]);
 assert.throws(()=>parseArgs(['run','--confirm-full-ui',key]));
 assert.throws(()=>parseArgs(['run','--full-ui','--confirm-full-ui','yes']));
 assert.throws(()=>requireBrowserApproval(plan,context,{}),/stopped/);
 assert.throws(()=>requireBrowserApproval(plan,context,{fullUi:true}),/stopped/);
 assert.doesNotThrow(()=>requireBrowserApproval(plan,context,args));
 assert.throws(()=>requireBrowserApproval(plan,context,{fullUi:true,fullUiConfirmation:key}),/Regression stopped/);
 assert.throws(()=>requireBrowserApproval({mode:'scoped'},context,{}),/Precise case review/);
 assert.equal(fullUiReview(plan,context,[],['unreviewed']).confirmationKey,undefined);
 assert.throws(()=>requireBrowserApproval({...plan,missingChecks:['missing']},context,args),/evidence/);
 for(const changed of [{...plan,migrations:['new']},{...plan,requiredSpecs:['other']}])
  assert.throws(()=>requireBrowserApproval(changed,context,args));
 assert.throws(()=>requireBrowserApproval(plan,{...context,baselineReleaseId:'other'},args));
 context.current.files[0].sha256='b';
 assert.throws(()=>requireBrowserApproval(plan,context,args));
});

test('reviewed product batch runtime delta does not repeat the two previously applied migrations; drift does',async()=>{
 const {requireProductCardsMigration,requireProductImageCategoryReuseMigration}=await import('./core.mjs');
 const file='server/product-master/productsV2.ts';
 const unchanged={
  'server/customer-samples/productCardBackfill.ts':'f312040e311ecc2d5aba8b398b2aa19ae8b962f24aef86bda310b549939ae749',
  'server/product-master/productImageCategoryReuseSchema.ts':'3777c899dff1bb3c01107fda79ab470d980d89be434990499e982138350886ea',
  'server/product-master/schema.ts':'56d62932d59214fb90d88957b296468a2e68c1cff8af65232019548618bce17a',
  'server/product-master/schemaContract.ts':'8e1359c081c3d39b3288c9719bc859300809e062c346b1133265e0fd98c63af9'
 };
 const ctx={baselineReleaseId:'20261227t123133969-56b8f054',productMigrationEvidence:'7063bcac3f4fe8610b9956ba7bd1c28faa548f7890e59f18fba489e546b7a9d5',previous:{files:[...Object.entries(unchanged).map(([path,sha256])=>({path,sha256})),{path:file,sha256:'363fa47ac657e7c296c854dd01afd8b3a652d45bd93ced4c436002a921f1fc17'}]},
 current:{files:[...Object.entries(unchanged).map(([path,sha256])=>({path,sha256})),{path:file,sha256:'e3c43b01bb9c22b8c49995efcaee1170aa7caa706706d4527b56169182b8c10e'}]}};
 for(const check of [requireProductCardsMigration,requireProductImageCategoryReuseMigration]){
  assert.doesNotThrow(()=>check([file],[],ctx));
  const drift=structuredClone(ctx);drift.current.files.find(f=>f.path===file).sha256='other';
  assert.throws(()=>check([file],[],drift),/requires/);
  const schemaDrift=structuredClone(ctx);schemaDrift.current.files[0].sha256='other';
  assert.throws(()=>check([file],[],schemaDrift),/requires/);
  assert.throws(()=>check([file],[],{...ctx,baselineReleaseId:'other'}),/requires/);
  assert.throws(()=>check([file],[],{...ctx,productMigrationEvidence:undefined}),/requires/);
 }
});

test('every executable regression scope requires separate approval bound to exact cases, source, baseline and checks',()=>{
 const {regressionReview,requireBrowserApproval}=releaseCore;
 const item={file:'tests/ui/company-settings.spec.ts',title:'开单设置真实入口',priority:'p1'};
 const p0={file:'tests/ui/internal-table-chrome.spec.ts',title:'public smoke'};
 const plan={mode:'scoped',caseFilter:true,reason:'reviewed',migrations:[],requiredCases:[{file:item.file,title:item.title}],
  regressionCases:[{...p0,priority:'p0'},item],priorities:{p0:[p0],p1:[item.file]},unitFiles:['tests/unit.test.ts'],postBuildScripts:[],releaseChecks:[]};
 const context={baselineReleaseId:'live',current:{files:[{path:'src/a.ts',sha256:'abc'}]}};
 const review=regressionReview(plan,context);assert.equal(review.regressionScope.browserCases.length,2);assert.equal(review.regressionApprovalRequired,true);assert.ok(review.regressionConfirmationKey);
 assert.throws(()=>requireBrowserApproval(plan,context,{}),/wait for confirmation/);
 const args=parseArgs(['run','--confirm-regression',review.regressionConfirmationKey]);
 assert.equal(requireBrowserApproval(plan,context,args).confirmationKey,review.regressionConfirmationKey);
 assert.equal(parseArgs(['self-test','--confirm-regression',review.regressionConfirmationKey]).selfTest,true);
 assert.throws(()=>parseArgs(['run','already-prepared','--confirm-regression',review.regressionConfirmationKey]));
 assert.throws(()=>parseArgs(['run','--confirm-regression','confirmed']));
 assert.throws(()=>parseArgs(['plan','--regression-scope','../scope.json']));
 assert.throws(()=>requireBrowserApproval({...plan,caseFilter:false},context,args),/Precise case review/);
 assert.throws(()=>requireBrowserApproval({...plan,regressionCases:[{...p0,priority:'p0'}]},context,args),/differ/);
 assert.throws(()=>requireBrowserApproval({...plan,unitFiles:['another.test.ts']},context,args),/confirmation/);
 assert.throws(()=>requireBrowserApproval(plan,{...context,baselineReleaseId:'other'},args),/confirmation/);
 assert.throws(()=>requireBrowserApproval(plan,{...context,current:{files:[{path:'src/a.ts',sha256:'def'}]}},args),/confirmation/);
 assert.doesNotThrow(()=>requireBrowserApproval(plan,{...context,current:{...context.current,git:{head:'metadata-only'}}},args));
 const units={mode:'none',reason:'unit-only',unitFiles:['src/a.test.ts']};
 assert.throws(()=>requireBrowserApproval(units,context,{}),/confirmation/);
 assert.equal(requireBrowserApproval({mode:'none',reason:'no-checks'},context,{}),null);
});
