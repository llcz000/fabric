/**
 * Lightweight, cross-agent development feedback ledger.
 * Stores only task metadata and measured workflow signals; never prompts, customer data or credentials.
 * Token count is optional and must be supplied only when the host exposes an actual count.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const DEFAULT_FILE=path.resolve('artifacts/development-feedback/events.jsonl');
const TIERS=new Set(['P1','P2','P3']);
const STATUSES=new Set(['done','blocked','cancelled']);
const CATEGORIES=new Set(['overread-context','overbroad-tests','scope-creep','regression','stale-knowledge','missing-coverage','repeated-failure','release-mismatch','other']);
const CAUSES=new Set(['missing-router','domain-candidate-as-test','no-source-of-truth','stale-static-brief','unclear-acceptance','wrong-impact-map','missing-regression-test','shared-entrypoint','gate-overreach','missing-feedback-loop','stale-knowledge-entry','feedback-metric-bug','unknown']);
const FIXES=new Set(['router-added','rule-updated','test-mapping-added','doc-pruned','code-fixed','manual-review','not-fixed']);
const isFullSuiteCommand=command=>{
  if (/\btest:all\b/i.test(command)) return true;
  if (!/\btest:(?:unit|ui:ux)\b/i.test(command)) return false;
  const selectors=command.split(/\s--\s/,2)[1]??'';
  return !/(?:^|\s)["']?(?:\.\/)?(?:src|server|tests|scripts|tools)[/\\][^\s"']+\.(?:test|spec)\.[cm]?[jt]sx?(?=["']?(?:\s|$))/i.test(selectors);
};
const now=()=>new Date().toISOString();
const safeRelative=value=>typeof value==='string'&&value.length>0&&!path.posix.isAbsolute(value)&&!value.includes('\\')&&!value.split('/').some(part=>!part||part==='.'||part==='..')&&path.posix.normalize(value)===value;
function gitState(root) {
  const head=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
  // Match diff --name-only --no-renames -z below. Quoted paths miscount Chinese documents.
  const status=spawnSync('git',['status','--porcelain=v1','-z','--no-renames','--untracked-files=all'],{cwd:root,encoding:'utf8'});
  const paths=status.status===0?status.stdout.split('\0').filter(Boolean).map(line=>line.slice(3)):[];
  const files=paths.map(file=>{const target=path.resolve(root,file);let sha256=null;try{if(fs.lstatSync(target).isFile())sha256=createHash('sha256').update(fs.readFileSync(target)).digest('hex');}catch{}return {path:file,sha256};});
  return {head:head.status===0?head.stdout.trim():null,paths,files};
}
function load(file) {
  if(!fs.existsSync(file)) return [];
  return fs.readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
}
function append(file,event) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.appendFileSync(file,JSON.stringify({...event,observedAt:now()})+'\n','utf8');
}
function runEvents(events,run) { return events.filter(event=>event.run===run); }
function ensureRun(events,run) {
  if(!/^[a-z0-9][a-z0-9-]{5,80}$/.test(run)) throw new Error('Invalid run ID');
  const rows=runEvents(events,run);
  if(!rows.some(event=>event.type==='begin')) throw new Error('Unknown run ID');
  if(rows.some(event=>event.type==='finish')) throw new Error('Run already finished');
  return rows;
}
export function summarizeEvents(events) {
  const byRun=new Map();
  for(const event of events) {
    if(!byRun.has(event.run)) byRun.set(event.run,[]);
    byRun.get(event.run).push(event);
  }
  const completed=[];
  const issueCounts={};
  let contextTotal=0,contextSamples=0,testCommands=0,fullSuiteP1=0,tokenTotal=0,tokenSamples=0;
  for(const [run,rows] of byRun) {
    const begin=rows.find(row=>row.type==='begin'),finish=rows.find(row=>row.type==='finish');
    if(!begin) continue;
    const issues=rows.filter(row=>row.type==='issue');
    const rework=rows.filter(row=>row.type==='rework').length;
    issues.forEach(issue=>issueCounts[issue.category]=(issueCounts[issue.category]??0)+1);
    if(finish) {
      const elapsedSeconds=Math.max(0,Math.round((Date.parse(finish.observedAt)-Date.parse(begin.observedAt))/1000));
      const tests=finish.tests??[];
      testCommands+=tests.length;
      if(finish.contextFiles!==null){contextTotal+=finish.contextFiles;contextSamples++;}
      if(begin.tier==='P1'&&tests.some(isFullSuiteCommand))fullSuiteP1++;
      if(finish.tokens!==null){tokenTotal+=finish.tokens;tokenSamples++;}
      completed.push({run,tier:begin.tier,kind:finish.correctedKind??begin.kind,status:finish.status,elapsedSeconds,
        contextFiles:finish.contextFiles,tests:tests.length,rework,changedFiles:finish.changedFiles});
    }
  }
  // Missing workflow evidence is unknown, including all legacy runs.
  const cohorts=new Map();
  for(const task of completed){
    if(task.status!=='done'||task.kind==='governance')continue;
    const rows=byRun.get(task.run),finish=rows.find(row=>row.type==='finish');
    const workflow=finish.workflow;
    if(!['docs','skills'].includes(workflow))continue;
    const {kind,tier}=task,key=JSON.stringify([kind,tier,workflow]);
    const group=cohorts.get(key)??{kind,tier,workflow,tasks:[]};
    const tests=finish.tests??[];
    group.tasks.push({...task,firstPass:finish.firstPass,repeated:tests.length-new Set(tests).size,
      broad:rows.some(row=>row.type==='issue'&&row.category==='overbroad-tests')});
    cohorts.set(key,group);
  }
  const issueRecords=events.filter(event=>event.type==='issue'&&byRun.get(event.run)?.some(row=>row.type==='begin'));
  const startedAt=run=>{
    const begin=byRun.get(run)?.find(row=>row.type==='begin');
    return Date.parse(begin?.startedAt??begin?.observedAt);
  };
  const rootCauseFollowup=issueRecords.map(issue=>{
    const finish=byRun.get(issue.run).find(row=>row.type==='finish');
    const fixed=finish?.status==='done'&&!['not-fixed','manual-review'].includes(issue.fix);
    const fixAvailableAt=fixed?Date.parse(finish.finishedAt??finish.observedAt):NaN;
    const laterCompleted=completed.filter(item=>item.run!==issue.run&&item.status==='done'&&item.kind!=='governance'&&
      startedAt(item.run)>fixAvailableAt).length;
    // A repeat is actionable even when that task blocks or no fix has been confirmed yet.
    const recurrence=issueRecords.some(other=>other.run!==issue.run&&other.category===issue.category&&other.cause===issue.cause&&
      Date.parse(other.observedAt)>Math.max(Date.parse(issue.observedAt),Number.isFinite(fixAvailableAt)?fixAvailableAt:0));
    return {run:issue.run,category:issue.category,cause:issue.cause,fix:issue.fix,followUpCompletedTasks:laterCompleted,
      status:recurrence?'recurrence-detected':laterCompleted>=5?'no-repeat-observed-after-5-tasks':'pending-follow-up'};
  });
  const average=(total,count)=>count?Math.round((total/count)*10)/10:null;
  const statusCounts=Object.fromEntries([...STATUSES].map(status=>[status,completed.filter(item=>item.status===status).length]));
  const workflowMetrics=[...cohorts.values()].map(({tasks,...key})=>{
    const mean=field=>{
      const values=tasks.map(t=>t[field]).filter(Number.isFinite);
      return average(values.reduce((sum,v)=>sum+v,0),values.length);
    };
    const observed=tasks.filter(t=>typeof t.firstPass==='boolean');
    return {...key,samples:tasks.length,averageElapsedSeconds:mean('elapsedSeconds'),averageContextFiles:mean('contextFiles'),
      firstPassSamples:observed.length,firstPassRate:observed.length?observed.filter(t=>t.firstPass).length/observed.length:null,
      averageRepeatedCommands:mean('repeated'),averageRework:mean('rework'),noReworkCount:tasks.filter(t=>!t.rework).length,
      overbroadTestTasks:tasks.filter(t=>t.broad).length};
  });
  return {workflowMetrics,sampleRuns:byRun.size,closedRuns:completed.length,completedRuns:statusCounts.done,statusCounts,averageElapsedSeconds:average(completed.reduce((s,x)=>s+x.elapsedSeconds,0),completed.length),
    averageContextFiles:average(contextTotal,contextSamples),averageTestCommands:average(testCommands,completed.length),
    averageChangedFiles:average(completed.reduce((sum,item)=>sum+item.changedFiles,0),completed.length),
    averageRework:average(completed.reduce((sum,item)=>sum+item.rework,0),completed.length),p1FullSuiteViolations:fullSuiteP1,
    actualTokenReports:tokenSamples,averageTokens:tokenSamples?Math.round(tokenTotal/tokenSamples):null,
    issueCounts,rootCauseFollowup,latest:completed.slice(-10)};
}
function parseOptions(args) {
  const out={flags:{},multi:{}};
  for(let i=0;i<args.length;i++) {
    const key=args[i];
    if(!key.startsWith('--')) throw new Error('Expected option, got '+key);
    const name=key.slice(2),value=args[i+1];
    if(value===undefined||value.startsWith('--')) throw new Error('Missing value for '+key);
    i++;
    if(name==='test') (out.multi.test??=[]).push(value);
    else if(name in out.flags) throw new Error('Duplicate option '+key);
    else out.flags[name]=value;
  }
  return {...out.flags,tests:out.multi.test??[]};
}
function required(options,key) {
  const value=options[key];
  if(value===undefined||value==='') throw new Error('Missing --'+key);
  return value;
}
function countOption(options,key,{optional=false}={}) {
  if(options[key]===undefined&&optional) return null;
  const n=Number(required(options,key));
  if(!Number.isSafeInteger(n)||n<0) throw new Error('Invalid --'+key);
  return n;
}
export function recordBegin(file,root,options,clock=now) {
  const tier=required(options,'tier'),kind=required(options,'kind'),selector=required(options,'selector');
  if(!TIERS.has(tier)) throw new Error('Tier must be P1, P2 or P3');
  if(!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(selector)&&!safeRelative(selector)) throw new Error('Selector must be a requirement/AC ID or safe project-relative path, not freeform task text');
  const events=load(file),stamp=clock();
  const run='dev-'+Date.parse(stamp).toString(36)+'-'+(events.length+1).toString(36);
  const state=gitState(root);
  append(file,{type:'begin',run,tier,kind,selector,head:state.head,baselineDirtyFiles:state.files,startedAt:stamp});
  return run;
}
export function recordIssue(file,run,options) {
  const events=load(file);ensureRun(events,run);
  const category=required(options,'category'),cause=required(options,'cause'),fix=required(options,'fix');
  for(const [key,value,allowed] of [['category',category,CATEGORIES],['cause',cause,CAUSES],['fix',fix,FIXES]])
    if(!allowed.has(value))throw new Error('Allowed --'+key+' values: '+[...allowed].join(', '));
  append(file,{type:'issue',run,category,cause,fix});
}
export function recordRework(file,run,options) {
  const events=load(file);ensureRun(events,run);
  const cause=required(options,'cause');
  if(!CAUSES.has(cause)) throw new Error('Allowed --cause values: '+[...CAUSES].join(', '));
  append(file,{type:'rework',run,cause});
}
export function recordFinish(file,root,run,options) {
  const events=load(file),rows=ensureRun(events,run),status=required(options,'status');
  if(!STATUSES.has(status)) throw new Error('Status must be done, blocked or cancelled');
  const contextFiles=countOption(options,'context-files',{optional:true});
  const tokens=countOption(options,'tokens',{optional:true});
  const changedFilesOverride=countOption(options,'changed-files',{optional:true});
  const state=gitState(root),begin=rows.find(row=>row.type==='begin');
  const correction=options.kind&&options.kind!==begin.kind;
  if(correction&&(options.kind!=='governance'||!/^scripts\/(?:release\/browser-validation|fabric-(?:change-router|dev-feedback|knowledge-graph))\.mjs$/.test(begin.selector)))
    throw new Error('Only registered workflow tools may be corrected to governance');
  const baseline=new Map((begin.baselineDirtyFiles??[]).map(item=>[item.path,item.sha256]));
  const current=new Map(state.files.map(item=>[item.path,item.sha256]));
  const changed=new Set(state.paths.filter(file=>!baseline.has(file)));
  for(const [file,sha256] of baseline) if(current.get(file)!==sha256) changed.add(file);
  if(changedFilesOverride===null&&begin.head&&state.head&&begin.head!==state.head){
    const committed=spawnSync('git',['diff','--name-only','--no-renames','-z',begin.head,state.head,'--'],{cwd:root,encoding:'utf8'});
    if(committed.status!==0) throw new Error('Cannot measure committed files; supply --changed-files after reviewing the diff');
    for(const file of committed.stdout.split('\0').filter(Boolean)) changed.add(file);
  }
  const changedFiles=changedFilesOverride??changed.size;
  const tests=options.tests??[];
  const workflow=options.workflow;
  const first=options['first-pass'];
  if(first!==undefined&&!['yes','no'].includes(first))throw Error('Expected --first-pass yes or no');
  if(workflow!==undefined&&!['docs','skills'].includes(workflow))throw Error('Expected --workflow docs or skills');
  if(tests.some(test=>typeof test!=='string'||test.length>160)) throw new Error('Test command labels must be <=160 characters');
  append(file,{type:'finish',run,status,contextFiles,tokens,tests,changedFiles,headAtFinish:state.head,
    ...(workflow?{workflow}:{}),...(first?{firstPass:first==='yes'}:{}),...(correction?{correctedKind:options.kind}:{}),
    rework:rows.filter(row=>row.type==='rework').length,finishedAt:now()});
  return summarizeEvents(load(file));
}
function usage() {
  return [
    'begin --tier P1|P2|P3 --kind KIND --selector ID',
    'issue RUN --category CATEGORY --cause CAUSE --fix FIX',
    'rework RUN --cause CAUSE',
    'finish RUN --status done|blocked|cancelled --context-files N [--changed-files N] [--test COMMAND] [--tokens N] [--kind governance]',
    '--category '+[...CATEGORIES].join('|'),'--cause '+[...CAUSES].join('|'),'--fix '+[...FIXES].join('|'),
    'finish also accepts --workflow docs|skills and --first-pass yes|no for observed results only',
    'report'
  ].join('\n');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const [action,...args]=process.argv.slice(2),file=process.env.FABRIC_DEV_FEEDBACK_FILE?path.resolve(process.env.FABRIC_DEV_FEEDBACK_FILE):DEFAULT_FILE,root=process.cwd();
    if(action==='begin') console.log(recordBegin(file,root,parseOptions(args)));
    else if(action==='issue') {const [run,...rest]=args;recordIssue(file,run,parseOptions(rest));console.log('Issue recorded');}
    else if(action==='rework') {const [run,...rest]=args;recordRework(file,run,parseOptions(rest));console.log('Rework recorded');}
    else if(action==='finish') {const [run,...rest]=args;console.log(JSON.stringify(recordFinish(file,root,run,parseOptions(rest)),null,2));}
    else if(action==='report'&&args.length===0) console.log(JSON.stringify(summarizeEvents(load(file)),null,2));
    else console.log(usage());
  } catch(error) {console.error('Development feedback refused: '+error.message);process.exitCode=1;}
}
