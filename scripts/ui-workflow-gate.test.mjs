import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {activeWorkspace,inspectUiScope,preflight,uiSourceHash,verify,seal} from './ui-workflow-gate.mjs';

const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const {active}=activeWorkspace();
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const rel=file=>path.relative(active,file).replaceAll('\\','/');

function png(width=30,height=30){
 const crc=bytes=>{
  let c=0xffffffff;
  for(const byte of bytes){c^=byte;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;}
  return (c^0xffffffff)>>>0;
 };
 const chunk=(tag,data)=>{
  const label=Buffer.from(tag),size=Buffer.alloc(4),tail=Buffer.alloc(4);
  size.writeUInt32BE(data.length);tail.writeUInt32BE(crc(Buffer.concat([label,data])));
  return Buffer.concat([size,label,data,tail]);
 };
 const ihdr=Buffer.alloc(13);
 ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;
 const scan=Buffer.alloc(height*(width*4+1));
 const random=randomBytes(width*height*4);
 for(let row=0;row<height;row++)random.copy(scan,row*(width*4+1)+1,row*width*4,(row+1)*width*4);
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}
test('startup checks authoritative rules and accepts synced active workspace without writing',()=>{
 const check=preflight({root,active});
 assert.equal(check.status,'pass');assert.equal(check.writes,0);
 assert.equal(activeWorkspace().pointer.currentRelease.id,JSON.parse(fs.readFileSync(path.join(active,'docs/project/fabric-v2-active-workspace.json'),'utf8')).currentRelease.id);
 assert(check.canonicalFiles>=15);
 assert.equal(check.uiRulesSha256.length,64);
});
test('P1-lite accepts stylesheet-only visual evidence without preview or browser interaction',()=>{
 const folder=fs.mkdtempSync(path.join(active,'artifacts','ui-workflow-lite-test-'));
 const releaseId='ui-lite-fixture-'+randomBytes(6).toString('hex');
 const releaseDir=path.join(active,'artifacts','releases',releaseId);
 let sealedFolder;
 try{
  const cssPath='src/components/product-master-v2/sampleDirectory.css';
  const candidate=path.join(folder,'source-manifest.json');
  fs.mkdirSync(path.join(releaseDir,'package'),{recursive:true});
  const files=[];
  const walk=dir=>{for(const entry of fs.readdirSync(path.join(active,dir),{withFileTypes:true})){
   const name=dir+'/'+entry.name;
   if(entry.isDirectory())walk(name);
   else if(/\.(?:tsx?|jsx?|css|scss|sass|less)$/i.test(name)&&!/[.](?:test|spec)[.][jt]sx?$/.test(name)&&!name.includes('/__tests__/'))
    files.push({path:name,sha256:sha(path.join(active,name))});
  }};
  walk('src');
  const candidateManifest={files};
  const oldManifest={files:files.map(file=>file.path===cssPath?{...file,sha256:'old-stylesheet-hash'}:file)};
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify(oldManifest));
  fs.writeFileSync(candidate,JSON.stringify(candidateManifest));
  const shot=path.join(folder,'relevant-viewport.png');fs.writeFileSync(shot,png(1200,30));
  const evidence=path.join(folder,'diff-review.log');fs.writeFileSync(evidence,'P1-lite: stylesheet-only diff; no handlers, state, data or API changes.\\n');
  const pointer={sourceManifest:rel(candidate),currentRelease:{id:releaseId}};
  const scope=inspectUiScope({active,pointer});
  assert.deepEqual(scope.expectedUiFiles,[cssPath]);
  assert.deepEqual(scope.addedUiFiles,[]);
  const reportPath=path.join(active,scope.reportPath);
  fs.mkdirSync(path.dirname(reportPath),{recursive:true});
  const report={version:1,tier:'P1-lite',scopeConfirmation:'visual-only-no-behavior-change',
   page:'样式微调',reviewer:'test automation',uiRulesSha256:preflight({root,active}).uiRulesSha256,
   candidateManifestSha256:sha(candidate),reviewIdentity:scope.reviewIdentity,changedUiFiles:[cssPath],
   uiSourceSha256:uiSourceHash(active,[cssPath]),
   visual:{status:'pass',viewport:'1440x900',screenshots:[{path:rel(shot),sha256:sha(shot)}]},
   interactivePreviews:[],interaction:{status:'not-required'},
   engineering:{status:'pass',evidence:[{path:rel(evidence),sha256:sha(evidence)}]},
   unverified:[],userAcceptance:'pending',production:'not-deployed',releaseReady:false};
  fs.writeFileSync(reportPath,JSON.stringify(report));
  const checked=verify({root,active,pointer,reportPath:scope.reportPath});
  assert.equal(checked.status,'pass');assert.equal(checked.tier,'P1-lite');
  assert.equal(checked.browserChecks,0);assert.equal(checked.interactivePreviews,0);
  assert.equal(checked.userAcceptance,'pending');assert.equal(checked.releaseReady,false);
  const sealed=seal({root,active,pointer,reportPath:scope.reportPath});
  assert.equal(sealed.status,'pass');assert.equal(sealed.tier,'P1-lite');
  const frozen=JSON.parse(fs.readFileSync(reportPath,'utf8')).visual.screenshots;
  sealedFolder=path.dirname(path.join(active,frozen[0].path));
  report.scopeConfirmation='not-visual-only';fs.writeFileSync(reportPath,JSON.stringify(report));
  assert.throws(()=>verify({root,active,pointer,reportPath:scope.reportPath}),/stylesheet-only\/no-behavior-change/);
 }finally{
  fs.rmSync(folder,{recursive:true,force:true});fs.rmSync(releaseDir,{recursive:true,force:true});
  if(sealedFolder)fs.rmSync(sealedFolder,{recursive:true,force:true});
 }
});

test('scoped UI evidence cannot pass with stale code, manifest, visual FAIL or browser errors',()=>{
 const folder=fs.mkdtempSync(path.join(active,'artifacts','ui-workflow-test-'));
 const releaseId='ui-fixture-'+randomBytes(6).toString('hex');
 const releaseDir=path.join(active,'artifacts','releases',releaseId);
  let sealedFolder,singleReport,sealedSingleReport;
 try{
  const candidate=path.join(folder,'source-manifest.json');
  const paths=['src/components/document-product-selector/V2DocumentWorkspace.tsx'];
  fs.mkdirSync(path.join(releaseDir,'package'),{recursive:true});
  const files=[];
  const walk=dir=>{for(const entry of fs.readdirSync(path.join(active,dir),{withFileTypes:true})){const name=dir+'/'+entry.name;if(entry.isDirectory())walk(name);else if(/\.(?:tsx?|jsx?|css|scss)$/i.test(name)&&!/[.](?:test|spec)[.][jt]sx?$/.test(name)&&!name.includes('/__tests__/'))files.push({path:name,sha256:sha(path.join(active,name))});}};
  walk('src');
  const candidateManifest={files},oldManifest={files:files.map(f=>f.path===paths[0]?{...f,sha256:'old'}:f)};
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify(oldManifest));
  fs.writeFileSync(candidate,JSON.stringify(candidateManifest));
  const shots=['desktop.png','mobile.png'].map((name,i)=>{const file=path.join(folder,name);fs.writeFileSync(file,png(i?360:1200,30));return {path:rel(file),sha256:sha(file)};});
  const preview=path.join(folder,'preview.html');
  fs.writeFileSync(preview,'<!doctype html><html><button type="button" onclick="this.hidden=true">Close</button></html>');
  const previewSha256=sha(preview),browser=path.join(folder,'browser.json');
  fs.writeFileSync(browser,JSON.stringify({checks:['modal','empty','keyboard'],errors:[],previewSha256s:[previewSha256]}));
  const engineering=path.join(folder,'engineering.log');
  fs.writeFileSync(engineering,'PASS targeted test\nPASS frontend build\n');
  const reportPath=path.join(folder,'review.json'),pointer={sourceManifest:rel(candidate),currentRelease:{id:releaseId}};
  const record={
   version:1,page:'新建单据',reviewer:'test automation',uiRulesSha256:preflight({root,active}).uiRulesSha256,
   candidateManifestSha256:sha(candidate),changedUiFiles:paths,uiSourceSha256:uiSourceHash(active,paths),
   visual:{status:'pass',desktopViewport:'1440x900',narrowViewport:'360x780',screenshots:shots},
   interactivePreviews:[{path:rel(preview),sha256:previewSha256,delivery:'https://preview.example/review'}],
   interaction:{status:'pass',browserEvidence:rel(browser),browserSha256:sha(browser)},
   engineering:{status:'pass',evidence:[{path:rel(engineering),sha256:sha(engineering)}]},
   userAcceptance:'pending',production:'not-deployed',releaseReady:false,unverified:[]
  };
  const write=()=>fs.writeFileSync(reportPath,JSON.stringify(record));
  write();
  const good=verify({root,active,pointer,reportPath:rel(reportPath)});
  assert.equal(good.status,'pass');
  assert.equal(good.interactivePreviews,1);
  const localPreview=record.interactivePreviews[0],html=fs.readFileSync(preview);
  record.interactivePreviews=[];write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/interactive preview is required/);
  record.interactivePreviews=[localPreview];
  localPreview.delivery='';write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/working delivery link required/);
  localPreview.delivery='sandbox:/workspace/preview.html';write();
  fs.appendFileSync(preview,'different bytes');
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/interactive preview changed/);
  fs.writeFileSync(preview,html);
  fs.writeFileSync(browser,JSON.stringify({checks:['modal'],errors:[],previewSha256s:['0'.repeat(64)]}));
  record.interaction.browserSha256=sha(browser);write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/browser evidence must cover/);
  fs.writeFileSync(browser,JSON.stringify({checks:['modal'],errors:[],previewSha256s:[previewSha256]}));
  record.interaction.browserSha256=sha(browser);write();
  assert.equal(seal({root,active,pointer,reportPath:rel(reportPath)}).status,'pass');
  const frozen=JSON.parse(fs.readFileSync(reportPath,'utf8')).visual.screenshots;
  sealedFolder=path.dirname(path.join(active,frozen[0].path));
  assert.notEqual(frozen[0].path,shots[0].path);
  const original=fs.readFileSync(path.join(active,shots[0].path));
  fs.appendFileSync(path.join(active,shots[0].path),'browser rerun');
  assert.equal(verify({root,active,pointer,reportPath:rel(reportPath)}).status,'pass');
  fs.writeFileSync(path.join(active,shots[0].path),original);
  assert.equal(good.userAcceptance,'pending');
  assert.equal(good.releaseReady,false,'tool cannot impersonate user acceptance');
  // Old candidate/report pairs must not bless UI edits or additions outside the recorded review.
  const outside=files.find(f=>!paths.includes(f.path));assert(outside);
  const stale={files:files.map(f=>f.path===outside.path?{...f,sha256:'0'.repeat(64)}:f)};
  fs.writeFileSync(candidate,JSON.stringify(stale));record.candidateManifestSha256=sha(candidate);write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/candidate UI source manifest is stale/);
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify({files:oldManifest.files.filter(f=>f.path!==outside.path)}));
  fs.writeFileSync(candidate,JSON.stringify({files:files.filter(f=>f.path!==outside.path)}));record.candidateManifestSha256=sha(candidate);write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/candidate UI source manifest is stale/);
  fs.writeFileSync(candidate,JSON.stringify({files:[...files,{path:'src/missing-ui-fixture.tsx',sha256:'0'.repeat(64)}]}));record.candidateManifestSha256=sha(candidate);write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/candidate UI source manifest is stale/);
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify(oldManifest));
  fs.writeFileSync(candidate,JSON.stringify(candidateManifest));record.candidateManifestSha256=sha(candidate);write();
  // Once a UI version is released, that old report is historical rather than a mismatched new review.
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify(candidateManifest));
  const unchanged=verify({root,active,pointer,reportPath:rel(reportPath)});
  assert.equal(unchanged.status,'pass');assert.equal(unchanged.required,false);assert.equal(unchanged.releaseReady,false);
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify(oldManifest));

  record.visual.status='pending';write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/visual review/);
  record.visual.status='pass';record.uiSourceSha256='0'.repeat(64);write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/UI code changed/);
  record.uiSourceSha256=uiSourceHash(active,paths);write();
  fs.writeFileSync(browser,JSON.stringify({checks:['modal'],errors:['page crashed']}));
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/browser evidence/);
  fs.writeFileSync(browser,JSON.stringify({checks:['modal'],errors:[],previewSha256s:[previewSha256]}));
  record.interaction.browserSha256=sha(browser);write();
  record.userAcceptance='accepted';write();
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/cannot attest user acceptance/);
  record.userAcceptance='pending';write();
  fs.writeFileSync(candidate,JSON.stringify({files:[{path:paths[0],sha256:'tampered'}]}));
  assert.throws(()=>verify({root,active,pointer,reportPath:rel(reportPath)}),/different source manifest|candidate UI source manifest is stale/);

  const beforeCommit={...candidateManifest,baseHead:'old',workspacePreservation:{kind:'local-git-preservation'}};
  fs.writeFileSync(candidate,JSON.stringify(beforeCommit));
  const scope=inspectUiScope({active,pointer});
  assert.match(scope.reviewIdentity,/^[a-f0-9]{64}$/);
  singleReport=path.join(active,scope.reportPath);
  fs.mkdirSync(path.dirname(singleReport),{recursive:true});
  fs.writeFileSync(singleReport,JSON.stringify({...record,candidateManifestSha256:sha(candidate),reviewIdentity:scope.reviewIdentity}),{flag:'wx'});
  const afterCommit={...beforeCommit,baseHead:'new',workspacePreservation:{...beforeCommit.workspacePreservation,previousBaseHead:'old',commit:'new'}};
  fs.writeFileSync(candidate,JSON.stringify(afterCommit,null,2));
  assert.notEqual(sha(candidate),scope.candidateManifestSha256);
  const checked=seal({root,active,pointer});
  assert.equal(checked.report,scope.reportPath);
  assert.equal(checked.sourceManifestSha256,sha(candidate));
  assert.equal(checked.reportSha256,sha(singleReport));
  const sealedRecord=JSON.parse(fs.readFileSync(singleReport,'utf8'));
  const frozenShot=path.join(active,sealedRecord.visual.screenshots[0].path);
  sealedSingleReport=path.dirname(frozenShot);
  const differentRules=inspectUiScope({active,pointer,uiRulesSha256:'0'.repeat(64)});
  assert.notEqual(differentRules.reportPath,scope.reportPath);
  assert.equal(differentRules.reportExists,false);
  assert.equal(verify({root,active,pointer}).reportSha256,checked.reportSha256);
  fs.writeFileSync(singleReport,JSON.stringify({...sealedRecord,uiRulesSha256:'0'.repeat(64)}));
  assert.throws(()=>verify({root,active,pointer}),/UI rules changed/);
  fs.writeFileSync(singleReport,JSON.stringify(sealedRecord));
  fs.writeFileSync(candidate,JSON.stringify({...afterCommit,requirements:{sha256:'changed'}}));
  assert.throws(()=>verify({root,active,pointer,reportPath:scope.reportPath}),/different source manifest/);
  fs.writeFileSync(candidate,JSON.stringify(afterCommit));
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify({...oldManifest,baseHead:'another baseline'}));
  assert.throws(()=>verify({root,active,pointer,reportPath:scope.reportPath}),/different source manifest/);
  fs.writeFileSync(path.join(releaseDir,'package','source-manifest.json'),JSON.stringify(oldManifest));
  fs.appendFileSync(frozenShot,'tampered');
  assert.throws(()=>verify({root,active,pointer}),/screenshot changed since review/);
 }finally{
  fs.rmSync(folder,{recursive:true,force:true});fs.rmSync(releaseDir,{recursive:true,force:true});
  if(sealedFolder)fs.rmSync(sealedFolder,{recursive:true,force:true});
  if(singleReport)fs.rmSync(singleReport,{force:true});
  if(sealedSingleReport)fs.rmSync(sealedSingleReport,{recursive:true,force:true});
 }
});
