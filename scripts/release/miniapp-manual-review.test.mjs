import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {hash,parseArgs} from './core.mjs';
import {miniappManualBaseline,miniappManualPlan,requireMiniappManualReview} from './miniapp-manual-review.mjs';

test('manual review is limited to a new miniapp-schema release',()=>{
 const flag=['--manual-miniapp-ui','--migrations','miniapp-schema'];
 assert.equal(parseArgs(['prepare',...flag]).manualMiniappUi,true);
 for(const args of [['run','old',...flag],['prepare','--full-ui',...flag],
  ['prepare','--migrations','sample-contact','--manual-miniapp-ui'],['prepare','--retry-prepared','20261129t000000000-abcd1234',...flag]])
  assert.throws(()=>parseArgs(args));
 assert.throws(()=>miniappManualPlan({baselineReleaseId:'another-release'}),/verified gallery baseline/);
});

test('manual review requires sealed, source-bound evidence for all checks',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'fabric-manual-review-'));
 fs.mkdirSync(path.join(root,'artifacts'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const write=(name,value)=>{
  const contents=JSON.stringify(value);
  fs.writeFileSync(path.join(root,'artifacts',name),contents);
  return hash(contents);
 };
 const sourceSha256='a'.repeat(64);
 const plan=miniappManualPlan({baselineReleaseId:miniappManualBaseline,sourceSha256,changed:['server/miniapp/schema.sql']});
 const review={status:'pass',reviewIdentity:'candidate-ui',sourceManifestSha256:sourceSha256,report:'artifacts/review.json'};
 const regression={method:'manual',reviewer:'QA',reviewIdentity:review.reviewIdentity,baselineReleaseId:miniappManualBaseline,
  checks:plan.manualChecks.map(id=>({id,result:'pass',observed:'Observed in candidate'})),errors:[]};
 const seal=()=>{review.reportSha256=write('review.json',{reviewer:'QA',interaction:{
  browserEvidence:'artifacts/browser.json',browserSha256:write('browser.json',regression)}});};
 const input={root,plan,review,subsequentChanges:['scripts/release/cli.mjs']};
 seal();
 assert.equal(requireMiniappManualReview(input).passed,plan.manualChecks.length);
 assert.throws(()=>requireMiniappManualReview({...input,subsequentChanges:['server/miniapp/orders.ts']}),/restricted/);
 assert.throws(()=>requireMiniappManualReview({...input,review:{...review,sourceManifestSha256:'new'}}),/checked candidate/);
 regression.checks[0].result='fail';
 assert.throws(()=>{write('browser.json',regression);requireMiniappManualReview(input);},/evidence changed/);
 seal();
 assert.throws(()=>requireMiniappManualReview(input),/each required check/);
});
