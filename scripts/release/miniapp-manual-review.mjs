import fs from 'node:fs';
import path from 'node:path';
import {hash} from './core.mjs';

export const miniappManualChecks=Object.freeze([
 'product-gallery', 'fabric-related-gallery', 'theme-and-featured', 'fabric-spotlight',
 'company-contact', 'selection-revision', 'prepare-once', 'keyboard-and-narrow',
]);

export const miniappManualBaseline='20261129t030440253-fe08c1d5';
export const miniappManualSource='a39bf14d9345af410bf4d865bf5b7cb80de7152d';

export function miniappManualPlan(candidate){
 if(candidate.baselineReleaseId!==miniappManualBaseline)throw Error('Manual miniapp review requires the verified gallery baseline');
 return {version:1,mode:'none',reason:'source-bound-manual-miniapp-review',baselineReleaseId:candidate.baselineReleaseId,
  candidateManifestSha256:candidate.sourceSha256,changedFiles:candidate.changed,profiles:['miniapp-manual-review'],
  specs:[],postBuildScripts:[],releaseChecks:['node','python'],manualChecks:miniappManualChecks,
  unitFiles:['server/miniapp','server/image-assets/companyImages.test.ts','src/lib/companyImageState.test.ts',
   'server/customer-samples/sessionPreparation.test.ts','server/customers/service.test.ts',
   'server/product-master/relatedProducts.test.ts','src/components/product-master-v2/ProductCatalogV2.test.ts',
   'src/components/product-master-v2/samplePreparationModel.test.ts']};
}

export function requireMiniappManualReview({root,plan,review,subsequentChanges}){
 const policyFiles=new Set(['scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/miniapp-manual-review.mjs',
  'scripts/release/miniapp-manual-review.test.mjs','docs/operations/统一发布工具.md']);
 if(subsequentChanges.some(file=>!policyFiles.has(file)))throw Error('Manual miniapp review is restricted to the original candidate and review tooling');
 if(review.status!=='pass'||review.required===false||!review.reportSha256||
    review.sourceManifestSha256!==plan.candidateManifestSha256)throw Error('Manual review must be bound to the checked candidate');
 const read=(relative,expectedHash)=>{
  const file=path.resolve(root,relative);
  if(!file.startsWith(path.join(root,'artifacts')+path.sep)||!file.endsWith('.json'))throw Error('Manual review evidence path must be under artifacts');
  const bytes=fs.readFileSync(file);
  if(hash(bytes)!==expectedHash)throw Error('Manual review evidence changed');
  return JSON.parse(bytes);
 };
 const report=read(review.report,review.reportSha256);
 const {interaction}=report;
 const regression=read(interaction.browserEvidence,interaction.browserSha256);
 if(regression.method!=='manual'||regression.reviewer!==report.reviewer||
    regression.reviewIdentity!==review.reviewIdentity||regression.baselineReleaseId!==plan.baselineReleaseId)
  throw Error('Manual browser evidence must name the reviewer and match the candidate UI and release baseline');
 const ids=regression.checks.map(check=>check.id);
 if(ids.length!==plan.manualChecks.length||new Set(ids).size!==ids.length||
    regression.checks.some(check=>!plan.manualChecks.includes(check.id)||check.result!=='pass'||
     typeof check.observed!=='string'||!check.observed.trim()))
  throw Error('Manual browser evidence must record each required check with its observed result');
 return {method:'manual',reviewer:report.reviewer,passed:ids.length,checks:ids,reportSha256:review.reportSha256};
}
