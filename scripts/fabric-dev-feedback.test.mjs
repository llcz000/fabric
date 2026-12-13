import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {recordBegin,recordIssue,recordRework,recordFinish,summarizeEvents} from './fabric-dev-feedback.mjs';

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

test('P1 feedback metric distinguishes targeted browser specs from full-suite commands',()=>{
 const make=command=>summarizeEvents([
  {type:'begin',run:'dev-scope-1',tier:'P1',kind:'visual',selector:'AC-01',observedAt:'2026-12-13T00:00:00.000Z'},
  {type:'finish',run:'dev-scope-1',status:'done',contextFiles:1,tests:[command],changedFiles:1,tokens:null,observedAt:'2026-12-13T00:00:01.000Z'}
 ]).p1FullSuiteViolations;
 assert.equal(make('npm run test:ui:ux -- tests/foo.spec.ts'),0);
 assert.equal(make('npm run test:ui:ux'),1);
 assert.equal(make('npm run test:unit'),1);
});

  test('actual token count remains unknown unless explicitly supplied',()=>{
  const result=summarizeEvents([
    {type:'begin',run:'dev-abc-1',tier:'P2',kind:'behavior',selector:'AC-01',observedAt:'2026-12-13T00:00:00.000Z'},
    {type:'finish',run:'dev-abc-1',status:'done',contextFiles:3,tests:[],changedFiles:1, tokens:null, observedAt:'2026-12-13T00:00:05.000Z'}
  ]);
  assert.equal(result.averageTokens,null);
  assert.equal(result.actualTokenReports,0);
});
