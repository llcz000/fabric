import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const hash=b=>createHash('sha256').update(b).digest('hex');
export const commands=new Set(['help','test','self-test','plan','prepare','preflight','rehearse','deploy','verify','rollback','status','progress','report','run','resume','baseline','prune']);
export const migrationIds=['sample-contact-identity','sample-contact','sample-card-review','product-auto-cards','business-simplification','card-share','light-customers','customer-v12','fabric-deletion','pattern-deletion','pattern-number-reuse','pattern-dimensions','color-swatch','statement-settings','fabric-price','fabric-number-nonempty','model-gallery','product-image-category-reuse','active-sample-product-reference','miniapp-schema'];
export function parseArgs(argv){
 const [first='help',...rest]=argv;const command=['--help','-h'].includes(first)?'help':first;if(!commands.has(command))throw Error('Unknown release command');
 if(command==='self-test'){
  // Self-test is the same approved scope, never a deployment command.
  const out={command:'plan',selfTest:true,migrations:[],rehearse:false};
  for(let i=0;i<rest.length;i+=2){const flag=rest[i],value=rest[i+1];
   if(flag==='--confirm-regression'&&!out.regressionConfirmation&&/^[a-f0-9]{16}$/.test(value??''))out.regressionConfirmation=value;
   else if(flag==='--regression-scope'&&!out.regressionScope&&validRegressionScopePath(value))out.regressionScope=value;
   else throw Error('self-test accepts only an exact regression scope and confirmation; cannot deploy');
  }return out;
 }
 const result={command,id:undefined,migrations:[],rehearse:false};
 if(command==='resume'&&rest.includes('--offsite-only')){
  rest.splice(rest.indexOf('--offsite-only'),1);result.offsiteOnly=true;
 }
 const regressionScope=rest.indexOf('--regression-scope');
 if(regressionScope>=0){const [,value]=rest.splice(regressionScope,2);if(!['plan','prepare','run'].includes(command)||!validRegressionScopePath(value))throw Error('Regression scope must be a reviewed JSON file under artifacts/release-scope-review');result.regressionScope=value;}
 const regressionApproval=rest.indexOf('--confirm-regression');
 if(regressionApproval>=0){const [,key]=rest.splice(regressionApproval,2);if(!['prepare','run'].includes(command)||!/^[a-f0-9]{16}$/.test(key??''))throw Error('Regression requires the separately confirmed scope key');result.regressionConfirmation=key;}
 const inventory=rest.indexOf('--regression-inventory');
 if(inventory>=0){if(command!=='plan')throw Error('Regression inventory is read-only');rest.splice(inventory,1);result.regressionInventory=true;}
 const summary=rest.indexOf('--summary');
 if(summary>=0&&command==='plan'){rest.splice(summary,1);result.summary=true;}
 const approval=rest.indexOf('--confirm-full-ui');
 if(approval>=0){
  const [,key]=rest.splice(approval,2);
  if(!['prepare','run'].includes(command)||!rest.includes('--full-ui')||!/^[a-f0-9]{16}$/.test(key??''))
   throw Error('Full UI requires separate user confirmation for this candidate');
  result.fullUiConfirmation=key;
 }
 const manualFlag=rest.indexOf('--manual-miniapp-ui');
 if(manualFlag>=0){rest.splice(manualFlag,1);result.manualMiniappUi=true;}
 const galleryReviewFlag=rest.indexOf('--reuse-gallery-review');
 if(galleryReviewFlag>=0){rest.splice(galleryReviewFlag,1);result.reuseGalleryReview=true;}
 const retryFlag=rest.indexOf('--retry-prepared');
 if(retryFlag>=0){
  const [,id]=rest.splice(retryFlag,2);
  if(!['prepare','run'].includes(command)||!/^\d{8}t\d{9}-[a-f0-9]{8}$/.test(id??''))throw Error('A prepared release ID is required for retry');
  result.retryPrepared=id;
 }
 for(let i=0;i<rest.length;i++){const v=rest[i];if(v==='--apply'&&command==='prune'&&!result.apply)result.apply=true;else if(v==='--full-ui'&&['plan','prepare','run'].includes(command))result.fullUi=true;else if(v==='--quick-ui'&&['plan','prepare','run'].includes(command))result.quickUi=true;else if(v==='--reuse-print-review'&&['prepare','run'].includes(command))result.reusePrintReview=true;else if(v==='--customer-history-hotfix'&&['prepare','run'].includes(command))result.customerHistoryHotfix=true;else if(v==='--rehearse')result.rehearse=true;else if(v==='--from-release'&&['prepare','run'].includes(command)){result.fromRelease=rest[++i];if(!result.fromRelease||result.fromRelease.startsWith('-'))throw Error('Published release evidence required');}else if(v==='--evidence'&&command==='baseline'){result.evidence=rest[++i];if(!result.evidence||result.evidence.startsWith('-'))throw Error('Evidence path required');}else if(v==='--migrations'){if(!rest[i+1])throw Error('Missing migration IDs');result.migrations=rest[++i].split(',');if(!result.migrations.length||new Set(result.migrations).size!==result.migrations.length||result.migrations.some(x=>!migrationIds.includes(x)))throw Error('Unknown/duplicate migration');}else if(!v.startsWith('-')&&!result.id&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(v))result.id=v;else throw Error('Unknown/unsafe argument');}
 if(result.fullUi&&command!=='plan'&&!result.fullUiConfirmation)throw Error('Full browser run requires separate user confirmation after plan --summary');
 if(result.reusePrintReview&&(result.id||result.migrations.length||result.rehearse||result.fromRelease||result.quickUi||result.fullUi||result.customerHistoryHotfix))
  throw Error('Print review reuse requires a new build without migrations or other browser options');
 if(result.customerHistoryHotfix&&(result.id||result.migrations.length||result.rehearse||result.fromRelease||result.quickUi||result.fullUi))throw Error('Customer history date hotfix requires a new build without migration or other browser options');
 if(result.retryPrepared&&(result.id||result.fromRelease||result.reusePrintReview||result.customerHistoryHotfix||result.quickUi||result.fullUi||
   result.migrations.join(',')!=='active-sample-product-reference'))throw Error('Prepared retry is limited to the active sample product reference migration');
 if(result.manualMiniappUi&&(!['plan','prepare','run'].includes(command)||command==='run'&&result.id||result.fullUi||result.quickUi||
   result.fromRelease||result.reusePrintReview||result.customerHistoryHotfix||result.retryPrepared||result.migrations.join(',')!=='miniapp-schema'))
  throw Error('Manual miniapp review requires a new candidate and only the miniapp-schema migration');
 if(result.reuseGalleryReview&&(!['plan','prepare','run'].includes(command)||result.id||result.migrations.length||result.rehearse||
   result.fromRelease||result.fullUi||result.quickUi||result.reusePrintReview||result.customerHistoryHotfix||result.retryPrepared||result.manualMiniappUi))
  throw Error('Gallery review reuse requires a new build on the reviewed release baseline');
 if((result.regressionScope||result.regressionConfirmation)&&command==='run'&&result.id)throw Error('Regression options require a new candidate; prepared run is immutable');
 if((result.regressionScope||result.regressionConfirmation)&&(result.fromRelease||result.retryPrepared||result.reusePrintReview||result.reuseGalleryReview))throw Error('Regression approval options cannot replace immutable reviewed artifact checks');
 if(command==='prune'&&(result.id||result.rehearse))throw Error('Prune accepts only --apply');
 if(!['help','test','plan','prepare','run','baseline','progress','prune'].includes(command)&&!result.id)throw Error('Release ID required');
 if((!['plan','prepare','run'].includes(command)||command==='run'&&result.id)&&(result.migrations.length||result.rehearse||result.fromRelease||result.quickUi||result.fullUi&&command!=='plan'))throw Error('Preparation flags require a new prepare/run');if(command==='plan'&&result.id)throw Error('Plan accepts options only');if(result.fullUi&&(result.quickUi||result.fromRelease))throw Error('--full-ui cannot combine with --quick-ui or artifact reuse');return result;
}
// Bind a separate confirmation to the reviewed inputs, not to volatile Git metadata.
export function fullUiReview(plan,context,missingMigrations=[],pending=[]){
 const blockers=[...pending,...missingMigrations,...(plan.missingChecks??[]),...(plan.unmappedMigrations??[])];
 if(plan.mode==='review')blockers.push(plan.reason,...new Set([...(plan.unscopedChanges??[]),...(plan.unmappedFiles??[])]));
 const files=context.current.files.map(f=>[f.path,f.sha256]).sort(([a],[b])=>a.localeCompare(b));
 const key=hash(JSON.stringify([context.baselineReleaseId,files,plan.migrations,plan.rulesVersion,
  plan.automaticReason??plan.reason,plan.requiredSpecs,plan.unitFiles,plan.postBuildScripts])).slice(0,16);
 return {blockers,needsUserConfirmation:plan.mode==='full',...(plan.mode==='full'&&!blockers.length?{confirmationKey:key}:{})};
}
export function validRegressionScopePath(value){
 return typeof value==='string'&&/^artifacts\/release-scope-review\/[a-zA-Z0-9._-]+\.json$/.test(value)&&!value.includes('..');
}
// Bind to actual candidate bytes, not the source-manifest envelope changed by Git commit.
export function regressionSourceIdentity(context){
 const files=context.current.files.map(f=>[f.path,f.sha256]).sort(([a],[b])=>a.localeCompare(b));
 return hash(JSON.stringify([context.baselineReleaseId,files]));
}
const caseKey=c=>c.file+'\0'+c.title+'\0'+c.priority;
export function regressionReview(plan,context,missingMigrations=[],pending=[]){
 const blockers=[...fullUiReview(plan,context,missingMigrations,pending).blockers];
 const browser=['scoped','full'].includes(plan.mode);
 const needsApproval=browser||Boolean(plan.unitFiles?.length||plan.postBuildScripts?.length||plan.releaseChecks?.length);
 if(plan.mode==='scoped'&&(!plan.caseFilter||!Array.isArray(plan.requiredCases)||!plan.requiredCases.length))
  blockers.push('Precise case review required: broad profile specs are candidates, not executable regression scope');
 const cases=plan.regressionCases??[];
 if(browser&&(!Array.isArray(plan.regressionCases)||!cases.length||new Set(cases.map(caseKey)).size!==cases.length||
     cases.some(c=>!['p0','p1'].includes(c.priority)||!c.file||!c.title)))
  blockers.push('Enumerated exact browser cases required before regression confirmation');
 if(plan.mode==='scoped'&&plan.caseFilter&&cases.length){
  const expected=[...(plan.priorities?.p0??[]).map(c=>({...c,priority:'p0'})),...(plan.requiredCases??[]).map(c=>({...c,priority:'p1'}))];
  if(expected.length!==cases.length||expected.some(c=>!cases.some(a=>caseKey(a)===caseKey(c))))blockers.push('Listed browser cases differ from reviewed selection');
 }
 const scope={mode:plan.mode,reason:plan.reason,baselineReleaseId:context.baselineReleaseId,
  sourceIdentity:regressionSourceIdentity(context),migrations:plan.migrations??[],
  browserCases:cases,browserCasesToExecute:cases.filter(c=>!(plan.reusableBrowserCases??[]).some(r=>caseKey(r)===caseKey(c))),
  reusableBrowserCases:plan.reusableBrowserCases??[],unitFiles:plan.unitFiles??[],postBuildScripts:plan.postBuildScripts??[],releaseChecks:plan.releaseChecks??[],
  caseSources:plan.caseSources??[],review:plan.caseReview??null,rulesVersion:plan.rulesVersion};
 const key=hash(JSON.stringify(scope)).slice(0,16);
 return {regressionApprovalRequired:needsApproval,regressionBlockers:[...new Set(blockers)],regressionScope:scope,
  ...(needsApproval&&!blockers.length?{regressionConfirmationKey:key}:{})};
}
export function requireBrowserApproval(plan,context,args){
 if(!plan)return;
 const review=fullUiReview(plan,context);
 if(review.blockers.length)throw Error('Repair missing release evidence first: '+review.blockers.join(', '));
 if(plan.mode==='full'&&(!args.fullUi||!review.confirmationKey||args.fullUiConfirmation!==review.confirmationKey))
  throw Error('Full browser run stopped. Run release plan --summary, repair scope and evidence, then obtain separate user confirmation for this candidate. Reason: '+(plan.automaticReason??plan.reason));
 const regression=regressionReview(plan,context);
 if(regression.regressionBlockers.length)throw Error('Regression stopped: '+regression.regressionBlockers.join(' | '));
 if(regression.regressionApprovalRequired&&args.regressionConfirmation!==regression.regressionConfirmationKey)
  throw Error('Regression stopped. Run release plan --summary, present exact scope to the user, wait for confirmation, then pass --confirm-regression KEY for this candidate.');
 return regression.regressionApprovalRequired?{confirmationKey:regression.regressionConfirmationKey,sourceIdentity:regression.regressionScope.sourceIdentity}:null;
}
export function validateProfile(p){
 const keys=['name','url','production','stageRoot','backupRoot','process','recoveryProcess','starter','nginx','database','serverUuid','port','recoveryPort','sshConfig'];
 if(!p||Object.keys(p).length!==keys.length||keys.some(k=>!(k in p)))throw Error('Invalid release profile fields');
 for(const k of ['production','stageRoot','backupRoot','nginx'])if(typeof p[k]!=='string'||!p[k].startsWith('/')||path.posix.normalize(p[k])!==p[k]||!/^[\w/.-]+$/.test(p[k])||p[k].split('/').length<3)throw Error('Unsafe target '+k);
 if(p.name!=='production'||p.production!=='/opt/fabric'||p.process!=='fabric'||p.recoveryProcess!=='fabric-readonly'||p.starter!=='start-v2.cjs')throw Error('Production must use the fixed Fabric runtime');
 if(p.backupRoot!=='/opt/fabric-backups'||p.stageRoot!==p.backupRoot+'/releases')throw Error('Release storage must use the fixed Fabric backup directory');
 for(const k of ['name','process','recoveryProcess','starter','database'])if(typeof p[k]!=='string'||!(/^[A-Za-z0-9_-]+(?:\.cjs)?$/).test(p[k]))throw Error('Unsafe identity '+k);
 if(p.port===p.recoveryPort||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/).test(p.serverUuid))throw Error('Invalid physical target identity');
 for(const k of ['port','recoveryPort'])if(!Number.isInteger(p[k])||p[k]<1024||p[k]>65535)throw Error('Invalid port');
 const u=new URL(p.url);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Unsafe public URL');
 if(typeof p.sshConfig!=='string'||!path.isAbsolute(p.sshConfig))throw Error('SSH configuration must be an absolute local path');return p;
}
export function assertWritable(r){if(!r||Array.isArray(r)||r.mode!=='v2'||('readOnly' in r&&r.readOnly!==false))throw Error('Invalid writable V2 runtime contract');}
export function safeRelative(name){if(typeof name!=='string'||!name||name.includes('\\')||name.startsWith('/')||name.split('/').some(x=>!x||x==='.'||x==='..')||!(/^[A-Za-z0-9_./-]+$/).test(name))throw Error('Unsafe artifact path');return name;}
export function collectBrowserFiles(dist){
 if(!fs.lstatSync(path.join(dist,'index.html')).isFile())throw Error('Index must be a regular file');
 const names=new Set(['index.html']);const files=(dir,prefix)=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const n=prefix+e.name;if(e.isSymbolicLink())throw Error('Browser asset symlink');if(e.isDirectory())throw Error('Nested assets are outside the production static allowlist');else if(e.isFile()){if(!(/\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico)$/).test(n))throw Error('Unsupported browser asset '+n);names.add(n);}}};
 if(fs.existsSync(path.join(dist,'assets')))files(path.join(dist,'assets'),'assets/');
 function ref(raw,owner){if(!raw||/^(?:https?:|data:|blob:|#|\/\/)/i.test(raw))return;const clean=decodeURIComponent(raw.split(/[?#]/)[0]);const name=clean.startsWith('/')?clean.slice(1):path.posix.join(path.posix.dirname(owner),clean);if(name==='..'||name.startsWith('../'))throw Error('Resource outside dist');safeRelative(name);if(!name.startsWith('assets/')&&!['index.html','favicon.ico','favicon.svg'].includes(name)&&!/^favicon-[a-f0-9]{8}\.svg$/.test(name))throw Error('Resource is outside public static allowlist: '+name);if(!fs.existsSync(path.join(dist,name)))throw Error('Missing browser resource '+name);if(fs.lstatSync(path.join(dist,name)).isSymbolicLink())throw Error('Resource symlink');names.add(name);}
 const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');for(const m of html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g))ref(m[1],'index.html');
 for(const name of [...names])if(name.endsWith('.css'))for(const m of fs.readFileSync(path.join(dist,name),'utf8').matchAll(/url\(\s*["']?([^\s)'";]+)["']?\s*\)/g))ref(m[1],name);
 for(const name of [...names])if(name.endsWith('.js'))for(const m of fs.readFileSync(path.join(dist,name),'utf8').matchAll(/(?:import\s*\(|from\s*)["'](\.[^"']+)["']/g))ref(m[1],name);
 return [...names].sort();
}
export function verifyFiles(root,files){for(const [name,want]of Object.entries(files)){safeRelative(name);const f=path.join(root,name);if(!fs.existsSync(f)||!fs.lstatSync(f).isFile()||hash(fs.readFileSync(f))!==want.sha256||fs.statSync(f).size!==want.size)throw Error('Frozen artifact drift: '+name);}}
export function backupBatch(remote,bytes){
 if(!/^\/[a-zA-Z0-9_./-]+$/.test(remote)||remote.includes('..'))throw Error('Invalid backup path');
 return (bytes?'reget':'get')+' '+remote+' database.sql.gz.enc\n';
}
export function isReadInterruption(r){
 if(r.error?.code==='ETIMEDOUT')return true;
 return r.status!==0&&/connection (reset|(?:to .* )?timed out|to .* closed by remote host)|broken pipe|timeout, server/i.test(r.stderr);
}
export function retryRead(operation,notify){
 function retry(attempt,error){
  if(attempt>=3||!(error.transient||['ECONNRESET','ETIMEDOUT','EPIPE'].includes(error.code)))throw error;
  notify(attempt,error);
  return run(attempt+1);
 }
 function run(attempt){
  try{
   const result=operation(attempt);
   return result instanceof Promise?result.catch(error=>retry(attempt,error)):result;
  }catch(error){return retry(attempt,error);}
 }
 return run(1);
}
export async function runPhases(state,phases,run,save=()=>{}){
 for(const phase of phases){const old=state[phase];if(old?.status==='passed')continue;if(old?.status==='running')throw Error('Stage outcome uncertain: '+phase+'; inspect status before recovery');if(old?.status==='failed')throw Error('Stage failed: '+phase+'; inspect evidence before retry');const start=Date.now();state[phase]={status:'running',startedAt:new Date().toISOString()};save();try{const result=await run(phase);state[phase]={status:'passed',durationMs:Date.now()-start,result};save();}catch(e){state[phase]={status:'failed',durationMs:Date.now()-start,error:e.message};save();throw e;}}
 return state;
}
export function phasePlan(command,rehearse=false){
 if(['verify','rollback'].includes(command))return [command];if(['status','progress','report','plan','help','baseline','test','prepare'].includes(command))return [];
 const ordered=['upload','preflight','backup','offsite',...(rehearse||command==='rehearse'?['rehearse']:[]),'deploy','verify'];
 const last=['run','resume','deploy'].includes(command)?'verify':command;if(!ordered.includes(last))throw Error('No phase plan');return ordered.slice(0,ordered.indexOf(last)+1);
}
export function assertPublishedEvidence(e,a,b){
 if(e.state!=='released'||e.artifactSha256!==a.sha256||e.artifactSha256!==b.archiveSha256||e.indexSha256!==b.index||e.backendSha256!==b.backend||a.manifest.files['dist/index.html']?.sha256!==b.index||a.manifest.files['dist/server.cjs']?.sha256!==b.backend)throw Error('Reuse is limited to the currently verified published version');
}

export function assertPreparedSampleReferenceRetry(run,baseline,original,current){
 const m=run.manifest,report=m.browserValidation?.result;
 if(run.rolledBack!==true||run.automaticRollback?.state!=='code-rolled-back'||
   run.phases.deploy?.error!=='Migration changed existing columns'||run.phases.rehearse?.status!=='passed'||
   m.migrations.join(',')!=='active-sample-product-reference'||m.browserValidation?.mode!=='scoped'||
   report?.executed!==true||report.passedByPriority?.p0!==2||!Number.isInteger(report.passedByPriority?.p1)||
   report.passedByPriority.p1<1||report.passed!==2+report.passedByPriority.p1||
   !m.files['ui-review.json']||!m.files['browser-validation-result.json']||
   ['releaseId','index','backend','starter','nginx','serverUuid'].some(k=>!baseline[k]||m.baseline[k]!==baseline[k]))
  throw Error('Prepared product reference evidence cannot be reused');
 const allowed=new Set(['scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/release.test.mjs',
  'scripts/release/remote.py','scripts/release/remote_test.py']);
 const oldFiles=new Map(original.files.map(f=>[f.path,f.sha256])),newFiles=new Map(current.files.map(f=>[f.path,f.sha256]));
 const changed=[...new Set([...oldFiles.keys(),...newFiles.keys()])].filter(p=>oldFiles.get(p)!==newFiles.get(p));
 if(JSON.stringify(original.requirements)!==JSON.stringify(current.requirements)||!changed.includes('scripts/release/remote.py')||
   changed.some(p=>!allowed.has(p)||!oldFiles.has(p)||!newFiles.has(p)))
  throw Error('Prepared retry requires unchanged application and browser test inputs');
}

export function scopeAcceptance(plan){
 if(!plan)return {status:'missing-plan'};
 const result=plan.result;
 const expected=plan.caseFilter?[...plan.priorities.p0,...plan.requiredCases]:[];
 const actual=result?.passedCases??[];
 const matches=expected.length>0&&expected.length===actual.length&&result?.passed===expected.length&&
  result.skipped===0&&expected.every(e=>actual.some(a=>a.file===e.file&&a.title===e.title));
 const status=!result?'planned':result.reused?'reused':!result.executed?'not-executed':!plan.caseFilter?'case-filter-not-applied':
  matches?'matched':'unverified';
 return {reusedCases:result?.reused?result.passed:result?.reusedCasesCount??0,executedCases:result?.executed?result.executedCasesCount??result.passed:0,
  reuseReason:result?.reuseReason,selfTest:result?.selfTest,status:plan.mode==='review'||plan.caseScopeStatus==='review-required'?'impact-review-required':status,caseSources:plan.caseSources,mode:plan.mode,reason:plan.automaticReason??plan.reason,profiles:plan.profiles,
  originalSpecCount:plan.originalSpecs?.length??null,selectedSpecCount:plan.specs?.length??null,
  excludedSpecs:plan.originalSpecs?.filter(file=>!plan.specs.includes(file)),
  expectedCases:expected.length||null,passed:result?.passed??null,skipped:result?.skipped??null,
  byPriority:result?.passedByPriority,requiredCases:expected.length?expected:undefined};
}
// Collect evidence for the user-facing review. A successful deployment alone
// establishes neither the necessity of a test nor the cause of a delay.
function releaseReview(run,scope,phases,unattributedMs,overTarget,status){
 const plan=run.manifest?.browserValidation;
 const failures=[...(run.previousAttempts??[]),...Object.entries(phases).map(([phase,s])=>({phase,...s}))]
  .filter(step=>step.status==='failed').map(step=>step.phase);
 const triggers=plan?.impact?.map(({file,areas})=>({file,areas}))??[];
 const result=plan?.result;
 const reuse=result?.reused===true&&result.executed===false&&result.selfTest?.key;
 const noBrowser=plan?.mode==='none'&&result?.executed===false;
 const gaps=Object.keys(phases).filter(name=>phases[name].durationMs===null);
 const needsReview=overTarget!==false||status!=='released'||failures.length||gaps.length||run.previousAttempts?.length;
 return {
  '必要性':{evidence:scope.reason&&plan?.changedFiles?.length?'按变更逐项核对':'待补充',
   reason:scope.reason,changedFiles:plan?.changedFiles??[],triggers,
   action:'说明每项检查对应的变更、风险及保留或删除依据'},
  '重复性':{evidence:reuse?'已复用自测':scope.reusedCases>0?'已复用源身份匹配的逐用例证据':noBrowser?'未安排浏览器检查':'待补充',
   reused:scope.reusedCases,executed:scope.executedCases,reason:scope.reuseReason,
   previousAttempts:run.previousAttempts?.length??0,
   action:'对照自测与发布记录，列出重复项、重跑原因和耗时，未找到证据时不得断言没有重复'},
  '根因':{evidence:needsReview?'待补充':'核对是否存在可避免的工作',
   failures,missingTiming:gaps,unattributedMs,overTarget,
   action:'结合日志说明异常原因、消除措施和下次验收标准，未知原因列明取证缺口'}
 };
}
export function releaseTimingReport(run,progress={}){
 const prior=run.previousAttempts??[];
 const {wallElapsedMs=null,status='unknown'}=progress;
 const targetMs=300000;
 const total=wallElapsedMs??null;
 const phases=Object.fromEntries(Object.entries(run.phases??{}).map(([name,s])=>[name,{status:s.status,durationMs:s.durationMs??null,...(s.recoveredFromRemoteReceipt?{recovered:true,remoteDurationMs:s.remoteDurationMs??null}:{}),...(s.error?{error:s.error}:{})}]));
 const duration=(s)=>Number.isFinite(s.durationMs)&&s.durationMs>=0?s.durationMs:0;
 const intervals=[...Object.values(phases),...prior];
 const measuredTotalMs=(run.preparedMs??0)+intervals.reduce((n,s)=>n+duration(s),0);
 const preparationOtherMs=run.preparation&&run.preparedMs!=null?
  Math.max(0,run.preparedMs-Object.values(run.preparation).reduce((sum,ms)=>sum+ms,0)):null;
 const scope=scopeAcceptance(run.manifest?.browserValidation);
 const unattributedMs=total===null?null:Math.max(0,total-measuredTotalMs);
 const overTarget=total===null?null:total>targetMs;
 return {id:run.id,status,wallElapsedMs,targetMs,preparationOtherMs,
  review:releaseReview(run,scope,phases,unattributedMs,overTarget,status),
  scopeAcceptance:scope,substeps:run.substeps??[],
  overTarget,
  overByMs:total===null?null:Math.max(0,total-targetMs),
  withinTarget:status==='released'&&total!==null&&total<=targetMs,
  measuredTotalMs,unattributedMs,
  failedStageMs:intervals.filter(s=>s.status==='failed').reduce((n,s)=>n+duration(s),0),
  previousAttempts:prior,preparationMs:run.preparedMs??null,preparation:run.preparation??null,phases,
  browserValidation:run.manifest?.browserValidation??null,rolledBack:run.rolledBack===true,
  automaticRollback:run.automaticRollback??null,
  note:'以实际起止时间判定五分钟。未归因时间包含等待、恢复查询和缺少记录的阶段，不计作备份耗时。'};
}
export function retainAttempt(run,phase,step){
 (run.previousAttempts??=[]).push({phase,status:step.status,startedAt:step.startedAt,
  durationMs:step.durationMs??null,error:step.error,observedAt:new Date().toISOString()});
}
export function readReleaseProgress(dir,id,now=Date.now()){
 const read=name=>{try{return fs.readFileSync(path.join(dir,name),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;return undefined;}};
 const json=name=>JSON.parse(read(name)??'null');
 const prepare=json('prepare-progress.json'),run=json('run.json'),receipt=json('release-result.json');
 if(run&&run.id!==id)throw Error('Release progress identity mismatch');
 if(!prepare&&!run)throw Error('Release progress not found: '+id);
 const phases=Object.entries(run?.phases??{});
 const [phase,remote]=phases.findLast(([,step])=>['running','failed'].includes(step.status))??phases.at(-1)??[];
 const step=remote?{...remote,stage:phase}:prepare??{stage:'prepare',status:'passed'};
 let status=run?.rolledBack?'rolled-back':receipt?.state==='released'&&run?.phases?.verify?.status==='passed'?'released':step.status;
 if(!run&&status==='running'&&Number.isSafeInteger(prepare?.ownerPid)&&prepare.ownerPid>0){
  try{process.kill(prepare.ownerPid,0);}catch(error){if(error.code==='ESRCH')status='interrupted';}
 }
 const plan=json('browser-validation-plan.json');
 const browser=plan?{mode:plan.mode,reason:plan.reason}:null;
 if(step.stage==='uiBrowserTests'&&browser){
  const log=read('ui-browser-progress.log')??'';
  const test=[...log.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').matchAll(/^\[(\d+)\/(\d+)\]\s+([^\r\n]+)/gm)].at(-1);
  if(test)Object.assign(browser,{current:Number(test[1]),total:Number(test[2]),currentTest:test[3]});
 }
 const elapsedMs=step.durationMs??(step.startedAt?Math.max(0,now-Date.parse(step.startedAt)):null);
 const finishedAt=receipt?.utc?Date.parse(receipt.utc):now;
 const wallElapsedMs=prepare?.releaseStartedAt?Math.max(0,finishedAt-Date.parse(prepare.releaseStartedAt)):null;
 const targetMs=300000;
 if(step.stage==='offsite'){
  const file=path.join(dir,'database.sql.gz.enc');
  if(fs.existsSync(file))step.downloadedBytes=fs.statSync(file).size;
 }
 return {id,stage:step.stage,status,downloadedBytes:step.downloadedBytes,elapsedMs,wallElapsedMs,targetMs,overTarget:targetMs!==null&&wallElapsedMs!==null?wallElapsedMs>targetMs:null,browser,...(step.error?{error:step.error}:{})};
}
export function recordRollbackReceipt(run,receipt){
 if(receipt&&typeof receipt==='object')run.automaticRollback=receipt;
 if(receipt?.state==='code-rolled-back'&&receipt.databaseRestored===false&&receipt.newTablesAndBusinessWritesPreserved===true)run.rolledBack=true;
 return run;
}
export function validateHttpContract(c){
 const route=p=>typeof p==='string'&&/^\/[a-z0-9]+(?:[-/][a-z0-9]+)*$/.test(p);
 if(!c||c.version!==1||Object.keys(c).sort().join(',')!=='anonymousDenied,retiredRoutes,version'||!Array.isArray(c.retiredRoutes)||!Array.isArray(c.anonymousDenied)||!c.retiredRoutes.length||!c.anonymousDenied.length||c.retiredRoutes.some(r=>!r||Object.keys(r).sort().join(',')!=='path,status'||!route(r.path)||![404,410].includes(r.status))||c.anonymousDenied.some(p=>!route(p))||new Set([...c.retiredRoutes.map(r=>r.path),...c.anonymousDenied]).size!==c.retiredRoutes.length+c.anonymousDenied.length)throw Error('Invalid release HTTP contract');
 return c;
}

/** A new deletion writer requires its schema/data migration; no silent table creation at runtime. */
export function requireBusinessSimplificationMigration(changed,migrations){
 if(changed.includes('server/audit/deletionAudit.ts')&&!migrations.includes('business-simplification'))throw Error('This candidate requires --migrations business-simplification and isolated restore rehearsal');
}
export function requireModelGalleryMigration(changed,migrations){
 if(changed.some(p=>['server/product-master/modelGallery.ts','server/product-master/modelGallerySchema.ts','server/product-master/v2CatalogAssembly.ts'].includes(p))&&!migrations.includes('model-gallery'))throw Error('This candidate requires --migrations model-gallery and isolated restore rehearsal');
}
// Exact reviewed batch detail/remark runtime delta. Historical Nov 24 migration proof
// and unchanged schema, contract, backfill hashes are required. All drift fails closed.
function reviewedProductRuntimeOnly(changed,context){
 const file='server/product-master/productsV2.ts';
 if(context?.baselineReleaseId!=='20261227t123133969-56b8f054'||context.productMigrationEvidence!=='7063bcac3f4fe8610b9956ba7bd1c28faa548f7890e59f18fba489e546b7a9d5')return false;
 const old=new Map(context.previous?.files?.map(f=>[f.path,f.sha256])??[]),next=new Map(context.current?.files?.map(f=>[f.path,f.sha256])??[]);
 const unchanged={
 'server/customer-samples/productCardBackfill.ts':'f312040e311ecc2d5aba8b398b2aa19ae8b962f24aef86bda310b549939ae749',
 'server/product-master/productImageCategoryReuseSchema.ts':'3777c899dff1bb3c01107fda79ab470d980d89be434990499e982138350886ea',
 'server/product-master/schema.ts':'56d62932d59214fb90d88957b296468a2e68c1cff8af65232019548618bce17a',
 'server/product-master/schemaContract.ts':'8e1359c081c3d39b3288c9719bc859300809e062c346b1133265e0fd98c63af9'
 };
 return old.get(file)==='363fa47ac657e7c296c854dd01afd8b3a652d45bd93ced4c436002a921f1fc17'&&
 next.get(file)==='e3c43b01bb9c22b8c49995efcaee1170aa7caa706706d4527b56169182b8c10e'&&
 Object.entries(unchanged).every(([p,digest])=>!changed.includes(p)&&old.get(p)===digest&&next.get(p)===digest);
}
export function requireProductCardsMigration(changed,migrations,context){
 if(changed.some(p=>['server/product-master/productsV2.ts','server/customer-samples/productCardBackfill.ts'].includes(p))&&!migrations.includes('product-auto-cards')&&!reviewedProductRuntimeOnly(changed,context))throw Error('This candidate requires --migrations product-auto-cards and isolated restore rehearsal');
}
export function requireProductImageCategoryReuseMigration(changed,migrations,context){
 if(changed.some(p=>['server/product-master/productsV2.ts','server/product-master/schema.ts','server/product-master/schemaContract.ts','server/product-master/productImageCategoryReuseSchema.ts'].includes(p))&&!migrations.includes('product-image-category-reuse')&&!reviewedProductRuntimeOnly(changed,context))throw Error('This candidate requires --migrations product-image-category-reuse and isolated restore rehearsal');
}

export function requireSampleCardReviewMigration(changed,migrations){
 if(changed.some(p=>['server/customer-samples/sessionCardReview.ts','server/customer-samples/sessionCardReviewSchema.ts'].includes(p))&&!migrations.includes('sample-card-review'))throw Error('This candidate requires --migrations sample-card-review and isolated restore rehearsal');
}

export function requireSampleContactMigration(changed,migrations){
 if(changed.includes('server/customer-samples/sessionContactSchema.ts')&&!migrations.includes('sample-contact'))throw Error('This candidate requires --migrations sample-contact and isolated restore rehearsal');
}

export function requireSampleContactIdentityMigration(changed,migrations){
 if(changed.includes('server/customer-samples/sessionContactIdentitySchema.ts')&&!migrations.includes('sample-contact-identity'))throw Error('This candidate requires --migrations sample-contact-identity and isolated restore rehearsal');
}
