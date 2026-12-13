import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {verifyReviewWorkflow,findMissingTrackedDocLinks,assertGitTrackedDocLinks} from './check-v2-remote-ci.mjs';

const workflow=readFileSync(new URL('../.github/workflows/fabric-v2-review-build.yml',import.meta.url),'utf8');
test('review workflow runs locked install, offline checks and artifact-only build without deployment',()=>{
 assert.equal(verifyReviewWorkflow(workflow),true);
});
test('review CI checks document navigation once through the knowledge command',()=>{
 const redundant='      - name: Documentation and code evidence links\n        run: node scripts/check-fabric-v2-doc-navigation.mjs\n\n';
 const onePath=workflow.replace(redundant,'');
 assert.equal(verifyReviewWorkflow(onePath),true);
 assert.throws(()=>verifyReviewWorkflow(onePath.replace('npm run knowledge:check','npm run docs:check')),/knowledge check/i);
 assert.throws(()=>verifyReviewWorkflow(onePath,{knowledgeCheck:'node scripts/fabric-knowledge-graph.mjs audit'}),/navigation/i);
 assert.throws(()=>verifyReviewWorkflow(onePath,{knowledgeCheck:'node scripts/check-fabric-v2-doc-navigation.mjs && node scripts/check-fabric-v2-doc-navigation.mjs'}),/navigation/i);
 assert.throws(()=>verifyReviewWorkflow(onePath.replace('      - name: Knowledge authority',redundant+'      - name: Knowledge authority')),/duplicate/i);
});
test('master pushes and PRs have one review pipeline retaining workbench isolation',()=>{
 const core=readFileSync(new URL('../.github/workflows/fabric-v2-core-contracts.yml',import.meta.url),'utf8');
 const masterPush=core.match(/^  push:\r?\n    branches:.*$/m)?.[0];
 assert(masterPush);
 assert.doesNotMatch(masterPush,/\bmaster\b/);
 assert.doesNotMatch(core,/^  pull_request(?:_target)?:/m);
 assert.match(workflow,/^  pull_request:\r?\n    branches:\r?\n      - master\r?$/m);
 const prTrigger="if: github.event_name == 'pull_request' || github.ref == 'refs/heads/master'";
 assert.equal(workflow.split(/\r?\n/).filter(line=>line.trim()===prTrigger).length,3);
 assert.throws(()=>verifyReviewWorkflow(workflow.replace(prTrigger,"if: github.ref == 'refs/heads/master'")),/workbench|structure/i);
 assert.match(workflow,/^  push:\r?\n    branches:\r?\n      - master\b/m);
 for(const command of ['npm ci','npm run knowledge:check','npm run test:unit','npm run build','npm run structure:check']){
  assert.equal(workflow.split(/\r?\n/).filter(line=>line.trim()==='run: '+command).length,1,command);
 }
 for(const required of ['FABRIC_V2_WRITE_FRONTEND: I_ACKNOWLEDGE_V2_WRITE_SANDBOX','scripts/vite-v2-workbench.config.ts',
  'test ! -e dist/tools/v2-sandbox/entries/product-master-v2-workbench.html',
  'test -e tmp/v2-workbench-frontend-dist/tools/v2-sandbox/entries/product-master-v2-workbench.html','npm run structure:check']){
  assert(workflow.includes(required),required);
  assert.throws(()=>verifyReviewWorkflow(workflow.replace(required,'removed')),/workbench|structure/i);
 }
});
test('backend CI shard includes the shared SQL module declaration',()=>{
 const config=JSON.parse(readFileSync(new URL('./tsconfig-ci-backend.json',import.meta.url),'utf8'));
 assert(config.include.includes('../server/**/*.ts'),'backend shard still checks server sources');
 assert(config.include.includes('./release/sql.d.ts'),'backend shard can resolve shared SQL import types');
});
test('no production environment/secrets/write token, SSH or startup can sneak into review CI',()=>{
 for(const malicious of [
  workflow.replace('contents: read','contents: write'),
  workflow.replace(/jobs:\r?\n/,'jobs:\n  deploy:\n    environment: production\n'),
  workflow.replace('npm run build','ssh user@prod deployment'),
  workflow.replace('npm ci','npm install'),
  workflow.replace('persist-credentials: false','persist-credentials: true'),
  workflow.replace('!dist/**/*.map','dist/**/*.map'),
  workflow+'\n  schedule:\n    - cron: "0 0 * * *"\n'
 ])assert.throws(()=>verifyReviewWorkflow(malicious));
});

// A local working tree can contain ignored skills that disappear on Actions checkout.
test('every relative link from committed docs is also committed, not merely present locally',()=>{
 const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
 assert(assertGitTrackedDocLinks(root)>0);
});
test('detects ignored but locally present documentation target in a fresh-checkout preflight',()=>{
 const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
 const tracked=new Set(execFileSync('git',['ls-files','-z'],{cwd:root}).toString('utf8').split('\0').filter(Boolean));
 tracked.delete('.agents/skills/fabric-ui-design/SKILL.md');
 const missing=findMissingTrackedDocLinks(root,tracked);
 assert(missing.some(x=>x.includes('.agents/skills/fabric-ui-design/SKILL.md')));
});

test('review CI verifies patched dependency baseline and publishes live read-only audit risk',()=>{
 assert.match(workflow,/run: node --test scripts\/check-fabric-v2-dependency-baseline\.test\.mjs scripts\/report-fabric-v2-dependency-audit\.test\.mjs/);
 assert.match(workflow,/npm audit --omit=dev --json/);
 assert.match(workflow,/report-fabric-v2-dependency-audit\.mjs/);
 assert.match(workflow,/\$result.*-gt 1/);
});


test('COS 3 actual SDK verification remains mandatory even if the audit report is green',()=>{
 assert.match(workflow,/run: node --test scripts\/check-fabric-v2-cos-sdk-v3\.test\.mjs/);
 assert.throws(()=>verifyReviewWorkflow(
  workflow.replace('node --test scripts/check-fabric-v2-cos-sdk-v3.test.mjs','node -e "console.log(42)"'),
 ));
});
test('OUTPUT-01 browser QA script syntax stays in CI without starting browser or using production data',()=>{
 assert.match(workflow,/run: node --check scripts\/document-output-browser-qa\.mjs/);
 assert.throws(()=>verifyReviewWorkflow(
  workflow.replace('node --check scripts/document-output-browser-qa.mjs','node --check scripts/no-output-qa.mjs'),
 ));
});

test('patched HTTP/image smoke is mandatory for CI review without cloud secrets',()=>{
 assert.match(workflow,/node --test scripts\/check-fabric-v2-patched-http-image\.test\.mjs/);
 assert.throws(()=>verifyReviewWorkflow(
  workflow.replace('node --test scripts/check-fabric-v2-patched-http-image.test.mjs','node -e "console.log(42)"')
 ));
});

test('sandbox-only frontend must never be omitted from review CI gate',()=>{
 assert.match(workflow,/node --test scripts\/check-v2-sandbox-front-config\.test\.mjs/);
 assert.match(workflow,/vite\.js build --config scripts\/vite-v2-sandbox\.config\.ts/);
 assert.throws(()=>verifyReviewWorkflow(workflow.replace(
  'node --test scripts/check-v2-sandbox-front-config.test.mjs',
  'node -e "console.log(1)"')));
});
