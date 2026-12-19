import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {recordBegin,recordIssue,recordRework,recordFinish,summarizeEvents} from './fabric-dev-feedback.mjs';

test('workflow metrics separate observed use, missing evidence and comparable tasks',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-workflow-'));
  const file=path.join(dir,'events.jsonl');
  try {
    for(const [workflow,kind,pass] of [['docs','behavior'],['skills','behavior','no'],[undefined,'behavior'],['skills','governance','yes']]){
      const run=recordBegin(file,dir,{tier:'P2',kind,selector:'AC-164'});
      assert.throws(()=>recordFinish(file,dir,run,{status:'done',workflow:'guessed'}),/workflow/);
      recordFinish(file,dir,run,{status:'done',workflow,'first-pass':pass,tests:['check','check'],'context-files':'4'});
    }
    const rows=summarizeEvents(fs.readFileSync(file,'utf8').trim().split('\n').map(JSON.parse)).workflowMetrics;
    assert.deepEqual(rows.map(r=>r.workflow).sort(),['docs','skills']);
    for(const r of rows){
      assert.equal(r.samples,1);assert.equal(r.averageRepeatedCommands,1);
      assert.equal(r.averageContextFiles,4);assert.equal(r.noReworkCount,1);
      assert.equal(r.firstPassRate,r.workflow==='skills'?0:null);
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('development feedback records a minimal task lifecycle without storing prompts',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-dev-feedback-'));
  const file=path.join(dir,'events.jsonl');
  try {
    let tick=0;
    const clock=()=>new Date(Date.UTC(2026,11,13,0,0,tick++)).toISOString();
    const run=recordBegin(file,dir,{tier:'P1',kind:'visual',selector:'AC-164'},clock);
    recordIssue(file,run,{category:'overbroad-tests',cause:'domain-candidate-as-test',fix:'router-added'});
    recordIssue(file,run,{category:'stale-knowledge',cause:'missing-feedback-loop',fix:'rule-updated'});
    recordRework(file,run,{cause:'wrong-impact-map'});
    const result=recordFinish(file,dir,run,{status:'done','context-files':'4','changed-files':'2',tests:['node --test focused.spec.ts']});
    assert.equal(result.sampleRuns,1);
    assert.equal(result.completedRuns,1);
    assert.equal(result.statusCounts.done,1);
    assert.equal(result.averageChangedFiles,2);
    assert.equal(result.latest[0].rework,1);
    assert.equal(result.issueCounts['overbroad-tests'],1);
    assert.equal(result.issueCounts['stale-knowledge'],1);
    const raw=fs.readFileSync(file,'utf8');
    assert(!raw.includes('prompt'));
    assert(!raw.includes('customer data'));
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('feedback report checks whether a fixed root cause recurs in the next five completed tasks',()=>{
 const rows=[];
 const addTask=(run,index,issue=false)=>{
  const at=new Date(Date.UTC(2026,11,13,0,0,index*2)).toISOString();
  rows.push({type:'begin',run,tier:'P2',kind:'behavior',selector:'AC-01',observedAt:at});
  if(issue)rows.push({type:'issue',run,category:'overbroad-tests',cause:'domain-candidate-as-test',fix:'router-added',observedAt:at});
  rows.push({type:'finish',run,status:'done',contextFiles:2,tests:[],changedFiles:1,tokens:null,observedAt:new Date(Date.parse(at)+1000).toISOString()});
 };
 addTask('dev-run-1',0,true);
 for(let i=1;i<=5;i++)addTask('dev-run-'+(i+1),i,false);
 assert.equal(summarizeEvents(rows).rootCauseFollowup[0].status,'no-repeat-observed-after-5-tasks');
 const recurring=[...rows];
 addTaskTo(recurring,'dev-run-7',7);
 function addTaskTo(target,run,index){
  const at=new Date(Date.UTC(2026,11,13,0,0,index*2)).toISOString();
  target.push({type:'begin',run,tier:'P2',kind:'behavior',selector:'AC-01',observedAt:at});
  target.push({type:'issue',run,category:'overbroad-tests',cause:'domain-candidate-as-test',fix:'router-added',observedAt:at});
  target.push({type:'finish',run,status:'done',contextFiles:2,tests:[],changedFiles:1,tokens:null,observedAt:new Date(Date.parse(at)+1000).toISOString()});
 }
 assert.equal(summarizeEvents(recurring).rootCauseFollowup[0].status,'recurrence-detected');
});

function feedbackWindow({originStatus='done',fix='rule-updated',tasks=[]}={}) {
 const rows=[];
 const at=second=>new Date(Date.UTC(2026,11,13,0,0,second)).toISOString();
 const begin=(run,start,kind='behavior')=>rows.push({type:'begin',run,tier:'P2',kind,observedAt:at(start)});
 const issue=(run,time,fix)=>rows.push({type:'issue',run,category:'overbroad-tests',cause:'gate-overreach',fix,observedAt:at(time)});
 const finish=(run,end,status)=>rows.push({type:'finish',run,status,contextFiles:null,tokens:null,tests:[],changedFiles:1,observedAt:at(end)});
 begin('dev-origin',0,'governance');
 issue('dev-origin',2,fix);
 finish('dev-origin',10,originStatus);
 tasks.forEach(({start=12,end=20,status='done',kind='behavior',recurs=false},i)=>{
  const run='dev-later-'+i;
  begin(run,start,kind);
  if(recurs)issue(run,end-1,'not-fixed');
  finish(run,end,status);
 });
 rows.sort((a,b)=>a.observedAt.localeCompare(b.observedAt));
 return summarizeEvents(rows).rootCauseFollowup[0];
}

test('blocked, cancelled, governance and pre-fix tasks do not confirm a fix',()=>{
 const result=feedbackWindow({tasks:[{status:'blocked'},{status:'cancelled'},{kind:'governance'},{start:5},{start:10},{}]});
 assert.equal(result.followUpCompletedTasks,1);
 assert.equal(result.status,'pending-follow-up');
});

test('five eligible completions count only after the originating fix task succeeds',()=>{
 const tasks=Array.from({length:5},()=>({}));
 assert.equal(feedbackWindow({tasks}).status,'no-repeat-observed-after-5-tasks');
 assert.equal(feedbackWindow({tasks,originStatus:'blocked'}).status,'pending-follow-up');
 assert.equal(feedbackWindow({tasks,fix:'not-fixed'}).status,'pending-follow-up');
});

test('an observed recurrence still surfaces when the follow-up task is blocked',()=>{
 const result=feedbackWindow({tasks:[{status:'blocked',recurs:true}]});
 assert.equal(result.followUpCompletedTasks,0);
 assert.equal(result.status,'recurrence-detected');
});

test('report separates successful completions from all closed tasks',()=>{
 const rows=['done','blocked','cancelled'].flatMap((status,i)=>[
  {type:'begin',run:'dev-status-'+i,tier:'P2',kind:'behavior',observedAt:'2026-12-13T00:00:00Z'},
  {type:'finish',run:'dev-status-'+i,status,contextFiles:null,tokens:null,tests:[],changedFiles:0,observedAt:'2026-12-13T00:00:01Z'}
 ]);
 const report=summarizeEvents(rows);
 assert.equal(report.completedRuns,1);
 assert.equal(report.closedRuns,3);
 assert.deepEqual(report.statusCounts,{done:1,blocked:1,cancelled:1});
});
test('dirty Chinese paths count once across a commit and still detect edits to an existing draft',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-dev-paths-'));
 const git=(...args)=>execFileSync('git',['-c','user.name=Fabric Test','-c','user.email=fabric@example.invalid',...args],{cwd:dir,stdio:'ignore'});
 try {
  git('init');
  fs.writeFileSync(path.join(dir,'.gitignore'),'events.jsonl\n');
  git('add','.');git('commit','-m','Initial');
  const file=path.join(dir,'events.jsonl'),draft=path.join(dir,'项目 现状.md');
  fs.writeFileSync(draft,'first');
  const run=recordBegin(file,dir,{tier:'P2',kind:'behavior',selector:'docs/project'});
  const begin=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(begin.baselineDirtyFiles[0].path,'项目 现状.md');
  assert.match(begin.baselineDirtyFiles[0].sha256,/^[a-f0-9]{64}$/);
  fs.writeFileSync(draft,'second');
  assert.equal(recordFinish(file,dir,run,{status:'done'}).averageChangedFiles,1);
  const next=recordBegin(file,dir,{tier:'P2',kind:'behavior',selector:'docs/project'});
  git('add','.');git('commit','-m','Record draft');
  assert.equal(recordFinish(file,dir,next,{status:'done'}).latest.at(-1).changedFiles,1);
 } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('a tooling task can correct its kind at finish without rewriting original events',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-feedback-kind-'));
 try{
  const file=path.join(dir,'events.jsonl');
  const run=recordBegin(file,dir,{tier:'P3',kind:'behavior',selector:'scripts/release/browser-validation.mjs'});
  const before=fs.readFileSync(file,'utf8');
  assert.equal(recordFinish(file,dir,run,{status:'done',kind:'governance'}).latest[0].kind,'governance');
  assert(fs.readFileSync(file,'utf8').startsWith(before));
  const business=recordBegin(file,dir,{tier:'P2',kind:'behavior',selector:'AC-142'});
  assert.throws(()=>recordFinish(file,dir,business,{status:'done',kind:'governance'}),/governance/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('issue and rework errors list valid codes without echoing free text',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-feedback-codes-'));
 try{
  const file=path.join(dir,'events.jsonl'),run=recordBegin(file,dir,{tier:'P3',kind:'governance',selector:'scripts/release'});
  assert.throws(()=>recordIssue(file,run,{category:'bad',cause:'unknown',fix:'not-fixed'}),/overbroad-tests/);
  assert.throws(()=>recordRework(file,run,{cause:'bad'}),/wrong-impact-map/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('files committed during a task still count in a clean checkout',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-dev-committed-'));
 const git=(...args)=>execFileSync('git',['-c','user.name=Fabric Test','-c','user.email=fabric@example.invalid',...args],{cwd:dir,stdio:'ignore'});
 try {
  git('init');
  fs.writeFileSync(path.join(dir,'.gitignore'),'events.jsonl\n');
  fs.writeFileSync(path.join(dir,'source.mjs'),'export const state=1;\n');
  git('add','.');git('commit','-m','Initial source');
  const file=path.join(dir,'events.jsonl');
  const run=recordBegin(file,dir,{tier:'P2',kind:'behavior',selector:'source.mjs'});
  fs.writeFileSync(path.join(dir,'source.mjs'),'export const state=2;\n');
  git('add','source.mjs');git('commit','-m','Complete change');
  assert.equal(recordFinish(file,dir,run,{status:'done'}).averageChangedFiles,1);
 } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('P1 feedback metric distinguishes targeted browser specs from full-suite commands',()=>{
 const make=command=>summarizeEvents([
  {type:'begin',run:'dev-scope-1',tier:'P1',kind:'visual',selector:'AC-01',observedAt:'2026-12-13T00:00:00.000Z'},
  {type:'finish',run:'dev-scope-1',status:'done',contextFiles:1,tests:[command],changedFiles:1,tokens:null,observedAt:'2026-12-13T00:00:01.000Z'}
 ]).p1FullSuiteViolations;
 assert.equal(make('npm run test:ui:ux -- tests/foo.spec.ts'),0);
 assert.equal(make('npm run test:ui:ux'),1);
 assert.equal(make('npm run test:unit'),1);
 assert.equal(make('npm run test:unit -- src/lib/foo.test.ts'),0);
});

  test('actual token count remains unknown unless explicitly supplied',()=>{
  const result=summarizeEvents([
    {type:'begin',run:'dev-abc-1',tier:'P2',kind:'behavior',selector:'AC-01',observedAt:'2026-12-13T00:00:00.000Z'},
    {type:'finish',run:'dev-abc-1',status:'done',contextFiles:3,tests:[],changedFiles:1, tokens:null, observedAt:'2026-12-13T00:00:05.000Z'}
  ]);
  assert.equal(result.averageTokens,null);
  assert.equal(result.actualTokenReports,0);
});
