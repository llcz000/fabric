/** Browser scope is derived only from verified-release/candidate manifests, never Git dirt. */
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {regressionSourceIdentity,validRegressionScopePath} from './core.mjs';

export const releaseBasics=[
 {file:'tests/ui/internal-table-chrome.spec.ts',title:'shared column settings: keyboard escape closes and returns focus to trigger'},
 {file:'tests/ui/wechat-card-api.spec.ts',title:'whitelist parser blocks unapproved extra fields instead of exposing internal data'},
];
const smoke=releaseBasics.map(test=>test.file);
const editorCases=[
 {file:'tests/ui/pattern-visual-polish.spec.ts',title:'unified gallery batches two pictures and saves tags, dimensions and removals together'},
 {file:'tests/ui/pattern-visual-polish.spec.ts',title:'stable tag popovers, checkmarks, keyboard and pending drafts 360'},
 {file:'tests/ui/deletion-guidance.spec.ts',title:'360px shows colorway scope and recovers from failed precheck and new references'},
 {file:'tests/ui/product-image-upload.spec.ts',title:'AC-05: a TIFF named WebP displays the decoded server thumbnail in the colorway editor'},
 {file:'tests/ui/pattern-visual-polish.spec.ts',title:'desktop gallery counts create'}
];
// Only isolated component changes can use this union. Never infer coverage for an unknown caller.
const patternCases=new Map([
 ['PatternPagination',[
  ['pattern-pagination','both pattern pagination bars jump directly and stay in sync'],
  ['pattern-pagination','76 masters / 144 versions: all four pages complete and unique, last-page controls and filtering reset']]],
 ['PatternDimensionFields',[
  ...[1440,360].map(width=>['pattern-dimensions','master dimensions create edit clear cancel and error at '+width+'px']),
  ['pattern-dimensions','late list response from colorway save cannot overwrite saved master dimensions']]],
 ['PatternTagControls',[
  ...[1440,360].map(width=>['pattern-visual-polish','stable tag popovers, checkmarks, keyboard and pending drafts '+width]),
  ['pattern-dimensions','list edits color family independently and filters the saved master 1440'],
  ['pattern-dimensions','master color selection and filtering at 360']]]
].map(([name,cases])=>['src/components/product-master-v2/'+name+'.tsx',
 cases.map(([spec,title])=>({file:'tests/ui/'+spec+'.spec.ts',title}))]));
const editorPaths=new Set([
 ...['PatternColorwayEditor.tsx','PatternDeleteDialog.tsx','PatternDimensionFields.tsx','PatternTagControls.tsx',
  'TopicTagPicker.tsx','ImageUploadField.tsx','imageUploadField.css','PatternWorkspaceV2.tsx','PatternLibraryV2.tsx',
  'PatternLibraryV2.test.ts','patternWorkspace.css'].map(name=>'src/components/product-master-v2/'+name),
 ...['colorwayIdentity','patternMasters','sharedTags','patternMastersRoutes'].map(name=>'server/product-master/'+name+'.ts'),
 'tools/ui-preview/internalPatternReview.tsx',
 ...['deletion-guidance','pattern-dimensions','pattern-grid','pattern-visual-polish','pattern-workspace-review','product-image-upload']
  .map(name=>'tests/ui/'+name+'.spec.ts')
]);
const specialistSpecs=['tests/ui/fabric-import.spec.ts','tests/ui/sample-card-ux.spec.ts',
 'tests/ui/wechat-card-local-real-media.spec.ts'];
const priorities=(p0=[],p1=[])=>({p0,p1,p2:'manual'});
const tagPattern=tag=>'(?:^|\\s)'+tag+'(?=\\s|$)';

const customerHistoryBaseline='20261110t020116583-0e0eb9e3';
const customerHistoryFiles=['server/customers/service.ts','server/customers/service.testFixture.ts','server/customers/v12.test.ts'];
const customerHistoryToolFiles=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs',
 'scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/release.test.mjs'];
const sampleExcelSortBaseline='20261202t065914597-b039074e';
const sampleExcelSortFiles={
 'server/customer-samples/cardExcel.test.ts':'481ce2e85ced426357026e93347ed6d57afd521499223f80ab79fb4f36cee067',
 'server/customer-samples/cardExcel.ts':'dbe108fda597bf30f686c33c0b21d56c8db36e40e732da1bfcc8bdcc7d6419f6',
};
const printView='src/components/document-product-selector/V2DocumentPrintView.tsx';
const printQa='scripts/document-output-browser-qa.mjs';
const printRegistrationBaseline='20261116t014419464-d2a31ac2';
const scopeRegistrationTools=['scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs'];
// One registration on the verified production baseline. Only the selector and
// its tests can differ from the already reviewed candidate bytes.
const deletionGuidanceBaseline='20261117t142934116-1e66c997';
export const deletionGuidanceReviewedFiles=Object.freeze({
 'scripts/release/candidate.py':'74478e03fa56cf88d1fd99a50b1930630d4692668d9c9b6efb25a5c50593e0c1',
 'scripts/release/cli.mjs':'fe0826dd905f25f36b19bfb538a6ab257b3cd59b296b11c96053646080a7c63f',
 'scripts/release/core.mjs':'43918f12e40e3b370faf5141db5ecb70e7d372b311117407f13b4da16131b9b9',
 'scripts/release/ecosystem.config.cjs':'176204b0ec6fc7edc2860c5c1458e91d613c14ea93199ec939be475165cdffa6',
 'scripts/release/host/certbot-requirements.txt':'50c2d73b6a95966d31e64af4bbd632f4089823fc19b60ef776933f711c1da62f',
 'scripts/release/host/fabric-certbot-renew.service':'f49258d8a37da0d538488f2e5cec7db6e3f21e24a81207107aac4a5591801eb8',
 'scripts/release/host/fabric-certbot-renew.timer':'9a98ffa93163e423d747d6b9930eb186a9f1d653f7418a478eb430a45329a4c0',
 'scripts/release/host/fabric-domain.conf':'dfbd96f81e45911d28e2783437f51a65d9fb14ca33d54bffab66b24b28926772',
 'scripts/release/host/fabric-site.conf':'2c71bee99e39761a69d7033aada1ff03376d1328a44018207c1c8f86e86cc0db',
 'scripts/release/host/fabric-v2-camera.conf':'10ffbf6f9f83817f749a7125ecd1201719a6e5a68bc9f821e0e73ad54f15457f',
 'scripts/release/host/pm2-root.service':'41ba0c739ce492ac21c43b375b1154c0bbb110855084ab86696f17562639acb2',
 'scripts/release/host/pm2-wait-for-fabric.sh':'25d1d352699ddb8ae53f70e4048cb8e54a9d7c58eb31691c3f697ee77dffcb2d',
 'scripts/release/host/reload-nginx-after-certbot.sh':'980197605ee3230c4c4463817ff53a734a5f9c9aa9b6c2b1672cd168a35de8e5',
 'scripts/release/host/start-recovery.cjs':'6f46cfb67ed7f8658558764087ab8e126cf21fb6480abfec6cdf7597d479bf88',
 'scripts/release/host/start-v2.cjs':'70f50fe36a406b5fffcff78b55c3d4f23639d12290f016a4a417b268a99e8186',
 'scripts/release/production.json':'56fbbe5ac2dacce73326ef754258d2ac027006706f2547e7c179574997fba334',
 'scripts/release/release.test.mjs':'7a2ba050935a023e3b82d6157ae8c82c60d2e90e37822bcc44a624ddce0375d4',
 'scripts/release/remote.py':'dc5c648a08df94a1a06523ae73637a74b8ed66b3c742746a1d2de600fc5ba205',
 'scripts/release/remote_test.py':'324e7b432e1b8e2b0f6c7a1e3f9bb243817369a820758d94699b6fe263a89932',
 'server/order-v2/lines.ts':'281575801896d35d8be79f7ebe7821bf5663c61c91ecf6844b7ce51493d65e65',
 'server/order-v2/orderQueries.test.ts':'57771fbf0568dfc7c664bd7ac84fdbe8d32fb7b47392e9da4154c0d1ae0b0dfa',
 'server/order-v2/orderQueries.ts':'d45558cb3e8a41a6ef2a0a8b3b6b3421d8575617b483ca6ed4e2a4165eae7489',
 'server/product-master/catalogExportWorkbook.ts':'3f1e17e5f65c3720c111dd96a63bcd95bc3418a6a8da085dd70745eb85d7014a',
 'server/product-master/colorwayIdentityRoutes.ts':'002f3b3d17fda0fb9d88a1d0cd9324ba76f08f15a1a53fe39572104abbd99a31',
 'server/product-master/p7MediaOrderLifecycle.test.ts':'5688cc70ba20f9855862891be19f560f55aa41f6d601d1122aa000de6188e145',
 'server/product-master/patternCatalog.ts':'648e4b9511d43beefeb7d39c9725b6beabe958258c6ddd0dee0ce2bce12d7062',
 'server/product-master/patternMastersRoutes.ts':'1b3bf31f80772db1c2e6d1936282b91cd25d164b30e90d1ba75e3e1293ab2760',
 'server/product-master/productCardAssociation.test.ts':'ee345b348de98151e76acbb0932b1dd057f83da256c764b9beeea3af89859aa8',
 'server/product-master/productSearch.test.ts':'526acae3c5089564f4f99c37ccf055cbdc67dff3860ec216fae977ab3fd2b6d7',
 'server/product-master/productSearch.ts':'c4de039aee9e59b40a8b45cb4e73b9bf31bdfd6c7d8ebf003d706c9999a40581',
 'server/product-master/productsV2Routes.ts':'699c55dd77b02450995f7129aa681681c7f4e9f41d33a0ae942a4b6872b4bca0',
 'server/product-master/relatedProducts.test.ts':'30f5696bed702a32e1137e9858494e2571f0f8d7c4f4f21ec395d39acd25c20d',
 'src/components/document-product-selector/V2DocumentBrowser.tsx':'0132945b91acd94d7b0f182f4fbdab05261e6117371a231d03b456fd246a4907',
 'src/components/document-product-selector/documentSearchModel.ts':'030c42872679e1bcf0f307d2ccbab097f6ff5e83bc3bb64fd5874c164eac9305',
 'src/components/product-master-v2/PatternColorwayEditor.tsx':'95d2da10e8fb1c06c4e45724187df5d8731432e4209cd89bf945a4550b799d9a',
 'src/components/product-master-v2/PatternDeleteDialog.tsx':'49a3f72331b2afa929b600fae508ed360c2a8b4d7512032c06a5c5dcf1eede9e',
 'src/components/product-master-v2/PatternLibraryV2.tsx':'d285cf9870e6249dd25dc6996fb70e86742fc271017ffdc3ee74f199553bee7d',
 'src/components/product-master-v2/ProductCatalogV2.test.ts':'c65a5accc48bdf9eb5db30f29c7f3cea3f23df01021315cf9c94156caeaf278c',
 'src/components/product-master-v2/ProductCatalogV2.tsx':'6d07a195f3e347ad0aa0bfa605a155daef4290c20e6c23cc011997d61f457668',
 'src/components/product-master-v2/RelatedProductsDialog.tsx':'be08ad90beaf8e3ae0f064cb38bad7d05a57f4c4bbe55858cf40b639e8a5b58f',
 'src/components/product-master-v2/SampleCardLibraryV2.tsx':'0ddab23422e4d0322fbc86bcf99c902fed40f41751dc819f903c06701a6a564e',
 'src/components/product-master-v2/V2App.tsx':'2f1e223a60766771fd313ad0345adc3632ecd5d430543c04589ecde2148d8f65',
 'src/components/product-master-v2/catalogModel.ts':'bacec7bd8aec7e5fedb0b05b898c76fd6bc681001b34aa7a410069c240b0e2d4',
 'src/components/product-master-v2/patternBulkImportModel.ts':'84fe5ce21c7d50752d30f33f91929e2256cf44f719eb75d69572885f42d46813',
 'src/components/product-master-v2/patternModel.ts':'79786749fbb6708e6f925dfa4d2d91968a2bc249f54a48591aa277d64ff7c626',
 'src/components/product-master-v2/uiExperience.test.ts':'fd253ddaf424012da7340268fc551c9fcc579805d677d15bb68c7d41b451c398',
 'tests/ui/catalog-number-sort.spec.ts':'1714d83ab8f90c20b3e5e411e1f42cae1ed23401738fce5a205a0828948bb86a',
 'tests/ui/deletion-guidance.spec.ts':'030652592e87dc0b7e8d1cadfe1866f72aa8ce333b8c2594e882df9938b1e23b',
 'tools/ui-preview/fixtures/relatedProducts.ts':'2246c08596ee3aaeafc57b41800a0ae9a1c5f362aa04828e7af1991653394549',
 'tools/ui-preview/internalFabricReview.tsx':'ab73cf06d0734010589f564b26d796ea7d9101fc3912c085f6c7ef7b5d697c75',
 'tools/ui-preview/internalPatternReview.tsx':'fc3dd9e47e3c0fbadb6bbb51f4179eee2a59c9a0e292093dc54664fac99d5f3b',
});
const adminDocumentLookupBaseline='20261124t055326487-fcc99aa4';
export const adminDocumentLookupReviewedFiles=Object.freeze({
 'server/order-v2/orderQueries.test.ts':'fc5bd5ed3a56473ad32a80f75ac9cc4fc5fb46df5ce5b5f419a8fe89fe10c26f',
 'server/order-v2/orderQueries.ts':'03dd3bd47d96eb5cbb7649101a5e50ab4e0f14fade230e543fa46af73607d41e',
 'src/components/document-product-selector/V2DocumentBrowser.tsx':'6a8992dd20b36c21c3dadacef3a2ed7e4d3d0d06e4d3279163824a413cecd483',
 'src/components/product-master-v2/catalogModel.ts':'6c373ddcc33f6ae41f9d258b9638a658a27448aaf347fa2325d736e5ed986838',
 'src/components/product-master-v2/PatternDeleteDialog.tsx':'a58c52c58929634cd64a79b6ba32489e1ab9aefa8ef71668b73f294ca552132b',
 'src/components/product-master-v2/productCardAssociation.test.ts':'4a8cf78401e5d1d0dda4c28e6301fed9de4edc767d6cdf41388f7b117d048efe',
 'src/components/product-master-v2/ProductCatalogV2.test.ts':'559eedf38aecef3e8bdf069dea3d28facf21f149d399a85ad94daad53e93c09f',
 'src/components/product-master-v2/ProductCatalogV2.tsx':'c107699141f76baec79d83afec9d59f24b25a66878d131a301ffed42053ba956',
 'src/components/product-master-v2/RelatedProductsDialog.tsx':'61f64b50f0edff3793a1bb7a69cf418b540b086c549b1260b7ebd1092723a4bf',
 'src/components/product-master-v2/uiExperience.test.ts':'dfe24308d3e18636afc9cb574f777167e6d3b2c2c8d69fa80fe28f2438910188',
 'src/components/product-master-v2/useV2Identity.ts':'da78809d2d2aa760a330e70f98a23619772def3e4ad9ddbd7f869fba97a7adc8',
 'src/components/product-master-v2/V2App.tsx':'a50753a93f457e1cfa08f2fda27963c1e6c8545b880e493b277806885a621845',
 'tests/ui/catalog-number-sort.spec.ts':'b260d2e4efe06dd936b5f217544644eee9ede44e536b548c9080308d0eff1b48',
 'tests/ui/deletion-guidance.spec.ts':'9464759893d3d8c71cf684061b3fe927dc7240594634097b1375df714bb48b12',
 'tools/ui-preview/fixtures/relatedProducts.ts':'e95a2936781761a270e76e4d5ab01d06d9835bdc327cfd961bfe5f7194fc8cf6',
 'tools/ui-preview/internalFabricReview.tsx':'97b8127bfa4e26321b24b821132e3fafdcdb74d0f64ea978b4d2a3a5c99ace53',
 'tools/ui-preview/internalPatternReview.tsx':'1877fd82428978d42742b6fe0d44b13d3402211eb99bd17bc04eb23bd1077e01',
});
const deletionGuidanceSpecs=['tests/ui/deletion-guidance.spec.ts','tests/ui/catalog-number-sort.spec.ts',
 'tests/ui/related-products.spec.ts','tests/ui/document-delete.spec.ts'];
const deletionGuidanceUnits=[
 'server/product-master/productCardAssociation.test.ts','server/product-master/productSearch.test.ts',
 'server/product-master/catalogExport.test.ts','server/product-master/relatedProducts.test.ts',
 'server/product-master/productsV2.test.ts','server/product-master/productProtection.test.ts',
 'server/product-master/patternDeletion.test.ts','server/product-master/colorwayIdentity.test.ts',
 'server/product-master/v2CatalogAssembly.test.ts','server/product-master/p7MediaOrderLifecycle.test.ts',
 'server/order-v2/orderQueries.test.ts','src/components/product-master-v2/ProductCatalogV2.test.ts',
 'src/components/product-master-v2/PatternLibraryV2.test.ts','src/components/product-master-v2/patternBulkImportModel.test.ts',
 'src/components/product-master-v2/uiExperience.test.ts','src/components/document-product-selector/documentSearchModel.test.ts',
 'src/components/document-product-selector/V2DocumentBrowser.test.ts',
];
const manualSelectionBaseline='20261201t104448337-f789d451';
export const manualSelectionReviewedFiles=Object.freeze({
 'src/components/product-master-v2/ManualSelectionPane.test.ts':'517cc961c3b2198437e8f91bb68a522fbebbfb1c0b85c9527030039a40c05fe2',
 'src/components/product-master-v2/ManualSelectionPane.tsx':'fa022f4eec84ffd1d08eeccaae4e2da11b5949a8ba507ed9854439f74beafc0c',
 'src/components/product-master-v2/v2Experience.css':'5392adb784bf9d7d8ec9989c96cc24c8f5f90b48061945683db57bd2e56af872',
 'tests/ui/card-colorway-flow.spec.ts':'fe24edf3eb44a0e4b847bfefadc2bcef42e981c8db7ded7946980ecba26f74d2',
 'tests/ui/sample-directory.spec.ts':'f7afe5f459d94c2cf5ef1a3e517d3443db30d601fd30f20fb28b8bc8536606eb',
 'tests/ui/scan-selection.spec.ts':'a8c1bcff8e1726def9fe2656a125eca2fd4e49d0c5317d7dedc03623574a65f7',
 'tools/ui-preview/scanSelectionReview.tsx':'a7983656ed0439a99c59275c50feec14d402d93e685ebdf4a7626c1181ad3ecd',
});
const patternSelectionBaseline='20261201t133402883-e271bf6d';
export const patternSelectionReviewedFiles=Object.freeze({
 'server/customer-samples/cardLibrary.test.ts':'cbad12f43de67456157a587fb7c00d639421c13357b92c78b722d04873587d4d',
 'server/customer-samples/cardLibrary.ts':'1bc33271caba6b349528fe6fec3d5907dbe8d905347a1f9c629073ce60aa6f5a',
 'server/customer-samples/sessionCardSearch.test.ts':'3c0c176c6d2612df11730244b477e4639db703b5267cf88c68c5652473a19f8a',
 'server/customer-samples/sessionCardSearch.ts':'5a2947f2b0bf8105eb764a2ec8abebdaa051b677d16a50b0009c761837fbbd78',
 'server/product-master/patternCatalog.test.ts':'128d28ad10f024eed3170ea337d5d8c134729fa172a19c657ac23a0ab4f37aaa',
 'server/product-master/patternCatalog.ts':'fabada017477696f23b7a66c5c483acc19a0534d186c748bee166d39b40d23fc',
 'server/product-master/patternNumberOrder.ts':'0d37d9c7fd4087ac78b5ac84e3a83831c4fac814568359eddd4e12aab05294fc',
 'server/product-master/productSearch.test.ts':'8fce8f49518269c444e77ad9f2d40a06c699cc70f33cc361ed39924a7d29fc1b',
 'server/product-master/productSearch.ts':'535294af3d9e041aa91458f3a45894ac860aa5980397ae98a1405986e5bf98eb',
 'src/components/product-master-v2/ManualSelectionPane.tsx':'70a9f54c9943907f24a3da181bdf67f42dc745e27cfa36e6e1d509c543b9333f',
 'src/components/product-master-v2/PatternColorwayEditor.tsx':'cbcc8037cbac793e6026d274b490ab1711617e3a3ba32c4bd0b4184ffa3f6427',
 'src/components/product-master-v2/PatternLibraryV2.tsx':'7e96a36bb62eaa93b3bb8082336ea0badaf3e41a8bd87a950814dde75c210b06',
 'src/components/product-master-v2/PatternNumberSortControl.tsx':'cd8c2e2d74d6001720d1bf1e89e842f138967b8b5c73cccf4f8c1ada54185112',
 'src/components/product-master-v2/ProductCatalogV2.tsx':'4bea843e89ae4bb8ed7d9a5a9931de616d2a3c4a13b53e3e7b87bcadabd4be2f',
 'src/components/product-master-v2/SampleCardLibraryV2.tsx':'f2f4331f28e32085cf15f863597217a5c5554f3cec5de4dc8cb5fe1901886be0',
 'src/components/product-master-v2/SampleSelectionPanel.test.ts':'571d95b7cfed4cd1f7b634a27079a99985ecc2224a3e6b26474abec408629ad8',
 'src/components/product-master-v2/SampleSelectionPanel.tsx':'123755dd5d775df4a5307f847936bac58c00075469b5af0f74e4e10acfa1e2f6',
 'src/components/product-master-v2/V2App.tsx':'090cde823265eccecbfa08a1f45f27c10d5808a0db975086907d5b1ee699b968',
 'src/components/product-master-v2/manualSelectionModel.ts':'aff89479c7c0a74856b23e32fd90331ea912750af12b2d2f6cdd3ef1dce4f562',
 'src/components/product-master-v2/selectedCardModel.test.ts':'88b1fdfe02bab10855c7044a0b48923742f48ea3b4e5dd78c254dafc7a471b87',
 'src/components/product-master-v2/selectedCardModel.ts':'1c2929007f8f718b132aa3de8410d6678fe2c613f1dfbd6f42dcd92aca21b083',
 'src/lib/patternNumberOrder.ts':'9e71c590f723674da47581407392b9c726739f27660366e6e4957871a1a293a7',
 'tests/ui/card-colorway-flow.spec.ts':'81c3c86c87eb4a7ae68d68d0c195cc197e3f9e0fc316c4aa2fd14df21fbab3fb',
 'tests/ui/catalog-number-sort.spec.ts':'9031e0f7b40ac422dee7226c39381009f352f56a7be4ee8f92476861e777d549',
 'tests/ui/pattern-grid.spec.ts':'cd1d7927dba2f2cb176c931803abee098f0ee882ac75487b05a3f51ed0cd6de0',
 'tools/ui-preview/internalPatternReview.tsx':'60a85f016b754afad2c0db7aac22bd0761c1ff4114988f2a7472c1b79235448b',
 'tools/ui-preview/scanSelectionReview.tsx':'c4982027da698c5afe8337de2e87f6688c77a52e91df6d948dfe9c4853e76d7a',
});
const documentProductPickerBaseline='20261201t141747257-2a2edf51';
export const documentProductPickerReviewedFiles=Object.freeze({
 'scripts/fabric-knowledge-registry.json':'e1c9ca435665953861512ddd8d2a25c8ff660f129a524d94327d6e40338667e9',
 'src/components/document-product-selector/ProductSelectorDialog.test.ts':'75bee151a4611006beffede312553a4a8e310466cfec9802c774bf0fde3c326b',
 'src/components/document-product-selector/ProductSelectorDialog.tsx':'ca4b2b1240f900d5792aaf535273adca96c8176e46ef78785f107630f1ea18d1',
 'tests/ui/document-product-picker.spec.ts':'c6d13173eb00d6cc394c42a3e6d7262e0036e49f33d29fd4cc17efda10e07c94',
 'tools/ui-preview/documentBrowserReview.tsx':'39f224ab59611ea2631610811089d7c81a3ad83061e51562db7557e1aab492de',
 'tools/ui-preview/internalChromeReview.tsx':'ad8f72f7d0e62473cf2b32ebce1c1aef8f542eaa23e9a3ae69e3d1842f4b818e',
});
const documentPickerContinuationBaseline='20261202t030406082-6ddb1d4d';
export const documentPickerContinuationReviewedFiles=Object.freeze({
 'server/product-master/selector.test.ts':'3e1680e3d922240a20f723c2ee842994889cd75d25858b6de4f9519c5c8a1bbc',
 'server/product-master/selector.ts':'c5a00136a3b2970390a2f13b60e9e7b9855d404a73cac8bee82b80e0ae04cee8',
 'src/components/document-product-selector/ProductSelectorDialog.tsx':'b5f4e5c3373287d4fb340818a023c9f3a4611bdb0dcfcef4183ac6d8d326a138',
 'src/components/document-product-selector/V2DocumentWorkspace.tsx':'8f7ad5df0333cdc42a38971739c8389e9427abe8018c0d3bd7ea7a47cb90abc8',
 'tests/ui/document-product-picker.spec.ts':'5d44a9353cea0a3360ab7a378dae73c7e0e45823a0d00d2c62f225d412e7ad55',
});
const documentProductPickerSpecs=['tests/ui/acceptance-layout.spec.ts','tests/ui/document-delete.spec.ts',
 'tests/ui/document-product-picker.spec.ts','tests/ui/product-image-grid.spec.ts'];
// The document workspace also hosts quick customer creation.
const documentProductPickerWorkspaceSpecs=[...documentProductPickerSpecs,'tests/ui/customer-delete-address.spec.ts'];
const documentProductPickerUnits=['src/components/document-product-selector/DocumentItemsTable.test.ts',
 'src/components/document-product-selector/ProductSelectorDialog.test.ts',
 'src/components/document-product-selector/V2DocumentBrowser.test.ts',
 'src/components/document-product-selector/V2DocumentWorkspace.test.ts',
 'src/components/document-product-selector/selection.test.ts','server/product-master/v2CatalogAssembly.test.ts'];
const documentProductPickerContractUnits=[...documentProductPickerUnits,'src/components/customers/CompactCustomerChoice.test.tsx','server/product-master/selector.test.ts',
 'server/product-master/selectorRoutes.test.ts','server/product-master/productSearch.test.ts'];
// Exact reviewed Dec 31 desktop candidate: all changed UI paths and test bytes are bound.
// Do not reuse this narrow case list after any source, test, or baseline drift.
export const desktopReviewInputs=Object.freeze({
 "scripts/fabric-change-router.mjs": "5fbc969f7b74910c32b08f3ed95e80ac1704b7fcedfd5c6c88da596ee49cba7c",
 "scripts/fabric-knowledge-registry.json": "11848842c25fdedc2d26da5984d816019f8810f67431c4b14b4fa5d4a21065b2",
 "scripts/fabric-ui-audit.mjs": "5a33b3ed1e54847db120872387b26e1c6a0ef0277bea19ed36019b4a280214eb",
 "scripts/fabric-ui-audit.test.mjs": "314186362f405a3c131f06faba67f585c1a9dbb9cff7b4cd1d10e345b23fc678",
 "scripts/fabric-ui-selfcheck.mjs": "c1754c3f1a5c489dd8b3b25bab14c165f0a052101b3cc75fe7b423d31835e404",
 "scripts/fabric-ui-selfcheck.test.mjs": "664898e498c798d57fbba2a4400e8f364ffa5e1c5d088f9da670e4439b9f2a2a",
 "scripts/product-batch-limit-browser-qa.mjs": "19a46c9cddfda6e658a1f5348d7e7e76b1b5acc4f510b46dd1bef9c3b2ae49c8",
 "scripts/query-v2-browser-qa.mjs": "d33c6099018a7792559772690330f42e6e84d3485f59773b79e621a0e9997999",
 "scripts/release/cli.mjs": "b8110b587605dbfde8419b24d0ac05a30ac961df9e4a0031a996b8ab7d3508fd",
 "src/components/InventoryManager.tsx": "79af19543568068ec0be039040e478ac5293bbfb1af0646f6e062c1ee4a67db3",
 "src/components/customers/customerWorkspace.css": "29902909df98d75c1592863e385f15137cbfb374d0cb590f513781ec2a8b056b",
 "src/components/document-product-selector/ProductSelectorDialog.tsx": "a1e43b6b19dd1902ca9a1e812ffee7e84b5fac4feec519b7c464fa5ff47854ea",
 "src/components/document-product-selector/V2DocumentBrowser.tsx": "d71c231f2723746f6232511e4328d250f883ffaaeaa9759596251108222d7e74",
 "src/components/document-product-selector/V2DocumentWorkspace.tsx": "558afe5c92d11c95e1ec8af9ddae9ed55ea5e98c15aa3461fd4decfe1e3ba3b3",
 "src/components/document-product-selector/documentBrowser.css": "7f313d3a3dcb76af19fc751e096c3c6923556c4d503b7ec41ced5da71ee14bad",
 "src/components/product-master-v2/FabricLibraryV2.tsx": "ccb52bb9756efa656b725acdae8ce411d7be9c83b72e01ab9de2217709e1ca3c",
 "src/components/product-master-v2/ModelGalleryV2.tsx": "d135b7a8378c471bd880359cf9245ed3fee84c613277cbdff8b1b11612cd559c",
 "src/components/product-master-v2/PatternColorwayEditor.tsx": "da627b03180224fe56677a4897b896b1c8286daf0d5bf76c06b11a136f5acc3f",
 "src/components/product-master-v2/PatternLibraryV2.tsx": "276ad6d7e94bb2cd7d02dd51ac93a129a6c8af77f2e72fd3ff1c2500c3452292",
 "src/components/product-master-v2/ProductCatalogV2.tsx": "6a98f2194d464f17ccb9f634f57d1ddf82c5fc47cd604d565d1b9e3eba0c8bbd",
 "src/components/product-master-v2/SampleCardLibraryV2.tsx": "0d08aeb1bc392c0c4ef3d084b6ee18f0d510a4a05905d5ff7d370b209a09c68d",
 "src/components/product-master-v2/SampleCardTable.tsx": "262c3edabadc4e83e518c9934eb8f08797bbe8e766d9cbc65cf984ee1d64cf1d",
 "src/components/product-master-v2/cardExhibitionLayout.css": "219bac51bdc8aee164d03045fd4dfdda412886038295e9872cb8512304473724",
 "src/components/product-master-v2/imageUploadField.css": "bf01b5c5b0e8cfb3016ced09dca2d8a60693fb0cb0ac06d2717ad46cbb527db2",
 "src/components/product-master-v2/patternWorkspace.css": "e4f90fc1a6f4596c36168fbe164a01c29b0ca842f116e4ae4b487616506108a9",
 "src/components/product-master-v2/productWorkspace.css": "08587c7447dce6d115aa7f132b7d7fa3a16b8af6351bbe98506644ab5d091fa1",
 "src/components/product-master-v2/sampleDirectory.css": "65e7664340021fde2f4739f81be5c09d96187439946a3164f91027a8904fb24c",
 "src/components/product-master-v2/v2Experience.css": "8d4b2f64c6721cf4e16a47d9f12e32b1b50aa13c43dda57ee2951ddccc1451d0",
 "src/components/ui/fabric/Workspace.tsx": "0c731c7a664d9f914b1963a5b5930d27ce900fa0e5bf8441ccccff272a70a46f",
 "src/components/ui/fabric/fabric.css": "16a22a63909dfb83a4d3587cdde9ef187d7389c03c56c314c14c59678c551c06",
 "tests/ui/card-colorway-flow.spec.ts": "86ba4843d92b17544d4e6fb375b2c5f03506ad0804baaec5fe35c1c12eb4d326",
 "tests/ui/control-baseline.ts": "9553efd101bfac293625bd234f31072efabf1bf967e549109bce42be335ba71a",
 "tests/ui/document-delete.spec.ts": "5c76311a7ab90704e1586565a183b6274f3bf03d703615e47eee86cf136c60f1",
 "tests/ui/document-product-picker.spec.ts": "0af232003a5fa5377d12be3aa2dcefdee3b6604c0655b2a5629c87f688bdea58",
 "tests/ui/internal-card-search.spec.ts": "455ae6458dd9656665332365dd0eed18c6d2ef134ed51d3c5736f85832cb4519",
 "tests/ui/internal-fabric-design.spec.ts": "1e2ffc368144f4775d3b8f7d34ec600d2109bcbf10d69d4fca25e43221f04637",
 "tests/ui/library-pagination.spec.ts": "67426f932d0e3cc0c99dc03d3a47c8dfb1b6b8d0ff5b77ca042d79030e7f09bb",
 "tests/ui/miniapp-exhibition.spec.ts": "c41eb764972209f6b6d14c4af943bf17a510c061285d3eb3354435cb1e244f2f",
 "tests/ui/pattern-grid.spec.ts": "47bb99ba9c869d33b6c746ba3bb7f36c7da83817577a1d82be30bc834ed8c066",
 "tests/ui/pattern-pagination.spec.ts": "5e297ff2604e72f59e6f880d8c0f107ed74a6374c60668a51098741a94b90091",
 "tests/ui/pattern-visual-polish.spec.ts": "5c2e1bfe6b500a88bbe9ab508d4114ffcfc14084710807c895f43c67d5790d82",
 "tests/ui/product-image-grid.spec.ts": "de4f76555decb28ac095a3ec05c674095b35e95d1d2d4fefe505c953ef02c62a",
 "tests/ui/sample-directory.spec.ts": "145cacf3d82421bb5982cfa906fe376bed9740b724048538246217e87b3d8f45",
 "tests/ui/sample-product-tile.spec.ts": "bdff63fa37385bc9b2c157d83b70875ee027c06e71b8adaf829d1d730b42e4f2",
 "tools/ui-preview/documentBrowserReview.tsx": "380cf8068cb60cd70e64b1479a13760801fd61a068a6c4c9aa84e332ca5aa680",
 "tools/ui-preview/fabric-ui-workbench.tsx": "ad4b73be5eb22c78b6768d076c5d268f752c65457a4c56f35c059ead9754ac92",
 "tools/ui-preview/fabric-ui.css": "bdb102af1aaa8808c5e70ed62234847a55fafb779891afdd15c480458c4fed14",
 "tools/ui-preview/fabric-ui.mjs": "83dfb6ef88f881cd93245d0f1f504104ece2b81189658196d4c9bf27cc4f9d56",
 "tools/ui-preview/fabric-ui.tsx": "eb8c43fc90f3df7d244809547f5178ce563c307b5f66d3a598a248cd46007c58",
 "tools/ui-preview/internalChromeReview.tsx": "534a93a298edbe49c6b272ce73189aefd53a3294e06c12d29bd4e58965d8d53f"
});
export const desktopReviewCases=Object.entries({
 "card-colorway-flow": [
  "桌面统一控件 inventory",
  "桌面统一控件 models",
  "桌面统一控件 cards",
  "桌面统一控件 patterns",
  "桌面统一控件 products",
  "桌面统一控件 fabrics",
  "桌面统一控件 customers",
  "桌面统一控件 documents",
  "桌面统一控件 stats",
  "桌面统一控件 samples",
  "card gallery scroll appends the next batch, keeps filters visible and table still offers pages",
  "自验负例：桌面列表恢复列设置时不能通过"
 ],
 "library-pagination": [
  "面料库桌面双分页位置与跳转",
  "产品库桌面双分页位置与跳转",
  "色卡库桌面双分页位置与跳转",
  "模特库桌面双分页位置与跳转",
  "单据查询桌面双分页同步，跳转保留已查询条件，调整条数回到首页",
  "自验负例：单据顶部分页删除时不能通过",
  "单据查询窄屏仅保留底部分页"
 ],
 "pattern-pagination": [
  "花型库桌面双分页位置与跳转"
 ],
 "document-delete": [
  "document deletion needs one confirmation without retyping the number, at desktop and 360px",
  "failed deletion keeps the document and allows retry without typing its number",
  "桌面编辑单据沿用次按钮和产品库分段视图"
 ],
 "document-product-picker": [
  "单据选品看图、常驻筛选、右侧选用与取消 1440px",
  "单据选品看图、常驻筛选、右侧选用与取消 360px",
  "列表分页可选库内产品，取消管理员手工录入回到选品窗口"
 ],
 "internal-card-search": [
  "real internal card list search supports clear button and Escape without losing input focus",
  "real color-card table keeps modest fabric name width, 3 actions separated and only card-number header sorting",
  "桌面色卡忽略旧隐藏列设置，窄屏偏好不被覆盖"
 ],
 "internal-fabric-design": [
  "桌面面料库固定全部字段，保留行内编辑和删除确认"
 ],
 "miniapp-exhibition": [
  "花型主题和精选组合筛选跨视图保留，列表显示状态及款数",
  "桌面展示组和看图共用展厅关闭按钮，搜索取消保存遵循产品表单规范"
 ],
 "pattern-grid": [
  "1440px 下平铺列数正确，滚动后仍可搜索和筛选",
  "1280px 下平铺列数正确，滚动后仍可搜索和筛选",
  "360px 下平铺列数正确，滚动后仍可搜索和筛选",
  "看图按配色展示，预览关闭后原位继续，并保留列表查询条件"
 ],
 "pattern-visual-polish": [
  "rendered control baseline across pattern views and dialogs 1440",
  "rendered control baseline across pattern views and dialogs 360",
  "stable tag popovers, checkmarks, keyboard and pending drafts 1440",
  "stable tag popovers, checkmarks, keyboard and pending drafts 360",
  "unified gallery batches two pictures and saves tags, dimensions and removals together",
  "desktop gallery counts create",
  "desktop gallery counts edit"
 ],
 "product-image-grid": [
  "产品库两种视图共用固定筛选栏，原图与产品资料对应 1440px",
  "产品库两种视图共用固定筛选栏，原图与产品资料对应 360px",
  "后续批次失败保留已载入图块，重试后跨批浏览并可查看缺图产品",
  "产品库色卡弹窗共用图块，原图逐层关闭并恢复焦点"
 ],
 "sample-directory": [
  "batch commands replace the entry in place and the two desktop date columns align with their values",
  "one visible search follows the list switch and finds a pending order by number",
  "miniapp customer review compares candidates and requires an explicit contact before preparing",
  "one row action opens delete confirmation and cancel or failure preserves the order",
  "customer selection actions share the document-list button hierarchy at desktop and phone widths",
  "new selection uses approved CustomerPicker dialog and confirms draft without a write",
  "选样单上下分页同步、直接跳转、搜索回首页 1440",
  "选样单上下分页同步、直接跳转、搜索回首页 360"
 ],
 "sample-product-tile": [
  "sample tiles keep checks in the upper right, use regular product numbers and separate picking from detail preview"
 ],
 "model-gallery": [
  "model import reports success and partial failure only in dismissible toast notifications",
  "gallery shows image, editable category, deletion confirmation and keyboard cancellation on desktop + mobile"
 ],
 "customer-delete-address": [
  "customer editing puts the four everyday fields first and fits a full-length address",
  "detailed address labels preserve existing values through display editing and save at both widths"
 ],
 "workspace-review": [
  "workspace review opens seven business templates and preserves keyboard controls"
 ],
 "acceptance-layout": [
  "phone libraries keep actions reachable, fabric swipe hint and product table scrolling"
 ]
}).flatMap(([spec,titles])=>titles.map(title=>({file:'tests/ui/'+spec+'.spec.ts',title})));
const reviewedQuickScopes=[
 {baseline:documentPickerContinuationBaseline,files:documentPickerContinuationReviewedFiles,
  reason:'reviewed-document-picker-continuation',profile:'document-product-picker',
  specs:documentProductPickerWorkspaceSpecs,unitFiles:documentProductPickerContractUnits},
 {baseline:documentProductPickerBaseline,files:documentProductPickerReviewedFiles,
  reason:'reviewed-document-product-picker',profile:'document-product-picker',
  specs:documentProductPickerSpecs,unitFiles:documentProductPickerUnits,
  allowAddedFiles:true},
 {baseline:patternSelectionBaseline,files:patternSelectionReviewedFiles,reason:'reviewed-pattern-selection-gallery',profile:'pattern-selection-gallery',
  specs:['tests/ui/card-colorway-flow.spec.ts','tests/ui/catalog-number-sort.spec.ts','tests/ui/pattern-grid.spec.ts'],
  unitFiles:['server/customer-samples/cardLibrary.test.ts',
   'server/customer-samples/sessionCardSearch.test.ts',
   'server/product-master/patternCatalog.test.ts',
   'server/product-master/productSearch.test.ts',
   'src/components/product-master-v2/SampleSelectionPanel.test.ts',
   'src/components/product-master-v2/selectedCardModel.test.ts',
   'src/components/product-master-v2/PatternLibraryV2.test.ts',
   'src/components/product-master-v2/manualSelectionModel.test.ts',
   'src/components/product-master-v2/patternCreateProductFlow.test.ts'],allowAddedFiles:true},
 {baseline:deletionGuidanceBaseline,files:deletionGuidanceReviewedFiles,reason:'reviewed-deletion-guidance-registration',profile:'deletion-guidance',specs:deletionGuidanceSpecs,unitFiles:deletionGuidanceUnits,allowAddedFiles:true},
 {baseline:adminDocumentLookupBaseline,files:adminDocumentLookupReviewedFiles,reason:'reviewed-admin-document-lookup',profile:'admin-document-lookup',
  specs:deletionGuidanceSpecs,
  unitFiles:[...deletionGuidanceUnits,'src/components/product-master-v2/productCardAssociation.test.ts']},
 {baseline:manualSelectionBaseline,files:manualSelectionReviewedFiles,reason:'reviewed-manual-selection-fix',profile:'manual-selection',
  specs:['tests/ui/card-colorway-flow.spec.ts','tests/ui/sample-directory.spec.ts','tests/ui/scan-selection.spec.ts'],
  unitFiles:['src/components/product-master-v2/ManualSelectionPane.test.ts','src/components/product-master-v2/manualSelectionModel.test.ts',
   'src/components/product-master-v2/manualSelectionPrivateHttp.test.ts','server/customer-samples/sessionCardSearch.test.ts']},
];
const imageAssetPaths=[
 'policy.ts','policy.test.ts','processor.ts','routes.ts','routes.test.ts','service.test.ts','validator.ts',
].map(file=>'server/image-assets/'+file);
const imageAssetChecks=['server/image-assets/policy.test.ts','server/image-assets/routes.test.ts',
 'server/image-assets/service.test.ts','server/image-assets/companyImages.test.ts','src/lib/imageAssets.test.ts'];
const imageScopeMigrations=['product-image-category-reuse','product-auto-cards'];
const sharedImageSchema=['server/product-master/schema.ts','server/product-master/schemaContract.ts',
 'server/product-master/schemaContract.test.ts','server/product-master/v2ProductionMigration.ts'];
const fabricSchemaUnits=['server/product-master/fabricNumberSchema.test.ts','server/product-master/fabrics.test.ts',
 'server/product-master/fabricExcelPreview.test.ts','server/product-master/fabricExcelImport.test.ts'];
// Exact development-only files. Unknown siblings, deletions and runtime tooling stay fail-closed.
const governanceChecks=[
 {id:'fabric-ui-audit',paths:['scripts/fabric-ui-audit.mjs','scripts/fabric-ui-audit.test.mjs'],
  commands:[['--test','scripts/fabric-ui-audit.test.mjs','scripts/fabric-workspace-local-helper.test.mjs']]},
 {id:'change-router',paths:['scripts/fabric-change-router.mjs','scripts/fabric-change-router.test.mjs','scripts/fabric-ui-selfcheck.mjs','scripts/fabric-ui-selfcheck.test.mjs'],
  commands:[['--test','scripts/fabric-change-router.test.mjs','scripts/fabric-ui-selfcheck.test.mjs']]},
 {id:'dev-feedback',paths:['scripts/fabric-dev-feedback.mjs','scripts/fabric-dev-feedback.test.mjs'],
  commands:[['--test','scripts/fabric-dev-feedback.test.mjs']]},
 {id:'knowledge-graph',paths:['scripts/fabric-knowledge-graph.mjs','scripts/fabric-knowledge-graph.test.mjs','scripts/check-fabric-v2-doc-navigation.mjs'],
  commands:[['scripts/fabric-knowledge-graph.mjs','audit'],['scripts/check-fabric-v2-doc-navigation.mjs'],
   ['--test','scripts/fabric-knowledge-graph.test.mjs','scripts/fabric-change-router.test.mjs']]},
 {id:'review-ci',paths:['scripts/check-v2-remote-ci.mjs','scripts/check-v2-remote-ci.test.mjs'],
  commands:[['scripts/check-v2-remote-ci.mjs'],['--test','scripts/check-v2-remote-ci.test.mjs']]},
];
const releaseToolPaths=['scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/release.test.mjs',
 'scripts/release/browser-validation.mjs','scripts/release/browser-validation.test.mjs',
 'scripts/serve-ui-ux-pilot.mjs','playwright.ui.config.ts'];
const migrationToolPaths=['scripts/release/migrations.ts','scripts/release/remote.py','scripts/release/remote_test.py'];
const productImageSpec='tests/ui/product-image-upload.spec.ts';
const patternDimensionsSpec='tests/ui/pattern-dimensions.spec.ts';
const productCatalogSpecs=['tests/ui/automatic-product-cards.spec.ts','tests/ui/catalog-number-sort.spec.ts'];
const productImageSpecs=[productImageSpec,patternDimensionsSpec,...productCatalogSpecs];
const productImageUnits=['server/product-master/productsV2.test.ts','server/product-master/schemaContract.test.ts',
 'server/product-master/v2ProductionMigration.test.ts','server/product-master/productImageCategoryReuseSchema.test.ts',
 'server/product-master/p7MediaOrderLifecycle.test.ts','src/components/product-master-v2/ProductEditorV2.test.ts',
 'src/components/product-master-v2/PatternLibraryV2.test.ts'];
const productImagePaths=['server/product-master/productsV2.ts','server/product-master/productImageCategoryReuseSchema.ts',
 'scripts/check-v2-p7-media-order-readonly.mjs','src/components/product-master-v2/PatternColorwayEditor.tsx',
 'src/components/product-master-v2/PatternLibraryV2.tsx','src/components/product-master-v2/ProductEditorV2.tsx',
 'src/components/product-master-v2/productEditorModel.ts',...productImageSpecs,...productImageUnits];
const patternLibrarySpecs=[patternDimensionsSpec,'tests/ui/pattern-pagination.spec.ts','tests/ui/pattern-visual-polish.spec.ts',
 'tests/ui/pattern-workspace-review.spec.ts','tests/ui/pattern-grid.spec.ts','tests/ui/deletion-guidance.spec.ts','tests/ui/related-products.spec.ts'];
const patternLibraryUnits=['server/product-master/patternImageImport.test.ts','server/product-master/patternCatalog.test.ts',
 ...['PatternLibraryV2','PatternOriginalViewer','TopicFilterDropdown','patternBulkImportModel','nineUiGaps']
  .map(name=>'src/components/product-master-v2/'+name+'.test.ts')];
// Master edit, import and per-colorway routes share these writes. Retain
// ownership, deletion, tag and image-ledger tests even on a backend-only edit.
const patternWritePaths=['colorwayIdentity','patternMasters','sharedTags'].map(name=>'server/product-master/'+name+'.ts');
const patternWriteUnits=['colorwayIdentity','colorwayEditorAtomic','patternMasters','patternDeletion','sharedTags']
 .map(name=>'server/product-master/'+name+'.test.ts');
const swatchSchema='server/product-master/colorSwatchSchema.ts';
const swatchTest='server/product-master/colorSwatchSchema.test.ts';
const swatchControl='src/components/product-master-v2/ColorFilter.tsx';
const colorManagementAdditions=['src/components/product-master-v2/FilterCustomTagManagement.tsx','src/components/product-master-v2/colorCatalog.ts','src/components/product-master-v2/ColorFilter.test.ts'];
const priceSchema='server/product-master/fabricPriceSchema.ts',priceTest='server/product-master/fabricPriceSchema.test.ts';
const fabricPricePaths=["server/product-master/fabricPriceSchema.ts","server/product-master/fabricPriceSchema.test.ts","server/product-master/fabrics.ts","server/product-master/fabrics.test.ts","server/product-master/fabricsRoutes.ts","server/product-master/fabricCatalog.ts","server/product-master/fabricCatalog.test.ts","server/product-master/catalogExport.test.ts","src/components/product-master-v2/FabricImportV2.tsx"];
// These exact inspected shared bytes only add fabric price role forwarding or scoped phone editor styles. Other shared changes still require impact review.
const reviewedPriceShared={"src/components/product-master-v2/V2App.tsx":"306c4b63234330ca7436cf95ede0a4f96b1758260932906e51ba070300cd270c","src/components/product-master-v2/v2Experience.css":"c8be468ac68a3a34011f7d53ac35de0ab54bb75f58fa2f284a1e268fd0bb55db","src/components/product-master-v2/fabricModel.ts":"666ec01b274a48fc52039f654b8dd8c3603c1e3acc41c5f95c5c7cf14d3c15b2","server/product-master/catalogExport.ts":"515cbaa7cf866731c0b74e2b0b953feacd01057043bd73dd4d48f297c2f53e42","server/product-master/catalogExportWorkbook.ts":"47af6e7fd20a3499df56e9ff0d337438899e779021fc4543ef7fd3b11cd139f9"};
const patternLibraryPaths=[swatchSchema,swatchTest,swatchControl,...colorManagementAdditions,'server/product-master/sharedTagsRoutes.ts','server/product-master/patternCatalog.ts',
 ...patternWritePaths,'src/components/product-master-v2/PatternDeleteDialog.tsx',
 ...['patternImageImport','patternMastersRoutes'].map(name=>'server/product-master/'+name+'.ts'),
 ...['PatternBulkImportDialog.tsx','PatternColorwayEditor.tsx','PatternImageGrid.tsx','PatternLibraryV2.tsx','PatternMasterRows.tsx',
  'PatternOriginalViewer.tsx','PatternPagination.tsx','PatternThumbnail.tsx','PatternWorkspaceV2.tsx','TopicFilterDropdown.tsx',
  'PatternTagControls.tsx','TopicTagPicker.tsx','PatternTopicQuickEdit.tsx','PatternDimensionFields.tsx','ImageUploadField.tsx','imageUploadField.css',
  'RelatedProductsDialog.tsx','patternBulkImportModel.ts','patternCreateModel.ts','patternModel.ts','patternWorkspace.css']
  .map(name=>'src/components/product-master-v2/'+name),
 'tools/ui-preview/internalPatternReview.tsx',...patternLibrarySpecs,...patternLibraryUnits
];
const registeredPatternAdditions=[swatchSchema,swatchTest,swatchControl,...colorManagementAdditions,'src/components/product-master-v2/PatternThumbnail.tsx',
 'src/components/product-master-v2/ImageUploadField.tsx','src/components/product-master-v2/imageUploadField.css',
 'src/components/product-master-v2/PatternImageGrid.tsx','src/components/product-master-v2/patternWorkspace.css',
 'tests/ui/pattern-grid.spec.ts','tests/ui/pattern-visual-polish.spec.ts','tests/ui/pattern-workspace-review.spec.ts'];
const productDeletionSchema='server/customer-samples/activeProductReferenceSchema.ts';
const productDeletionMigration='active-sample-product-reference';
const productCatalogSpec='tests/ui/catalog-number-sort.spec.ts';
const productGridSpec='tests/ui/product-image-grid.spec.ts';
const productGridComponent='src/components/product-master-v2/ProductCatalogGrid.tsx';
const productCatalogComponent='src/components/product-master-v2/ProductCatalogV2.tsx';
const productDeletionSpecs=[productCatalogSpec];
const productDeletionUnits=['server/customer-samples/schemaContract.test.ts','server/product-master/productSearch.test.ts',
 'src/components/product-master-v2/ProductCatalogV2.test.ts','src/components/product-master-v2/productCardAssociation.test.ts',
 'src/components/product-master-v2/uiExperience.test.ts'];
const productDeletionPaths=[productDeletionSchema,'server/customer-samples/schemaContract.ts','server/product-master/productsV2Routes.ts',
 productCatalogComponent,'src/components/product-master-v2/catalogModel.ts',
 'src/business-ui-review.tsx','tools/ui-preview/internalFabricReview.tsx','tools/ui-preview/fixtures/relatedProducts.ts',...productDeletionSpecs,...productDeletionUnits];
// Unified product create/edit workspace; exact new files are the only approved additions.
const productWorkspaceRoot='src/components/product-master-v2/';
const productBatchQa='scripts/product-batch-limit-browser-qa.mjs';
const productWorkspaceUnits=['BatchGeneratedProductDetails','BatchSelectedColorways','FabricSearchSelect','ProductBatchCreateV2',
 'ProductCatalogWorkspaceV2','ProductChoiceDialog','patternCreateProductFlow','productBatchModel'].map(name=>productWorkspaceRoot+name+'.test.ts');
const productWorkspacePaths=['BatchGeneratedProductDetails.tsx','BatchSelectedColorways.tsx','FabricSearchSelect.tsx','ProductBatchCreateV2.tsx',
 'ProductCatalogWorkspaceV2.tsx','ProductChoiceDialog.tsx','ProductEditorImageTabs.tsx','ProductFormHeader.tsx','ProductIdentityChoices.tsx',
 'productBatchModel.ts','productWorkspace.css'].map(name=>productWorkspaceRoot+name);
const registeredProductWorkspaceAdditions=['ProductFormHeader.tsx','productWorkspace.css'].map(name=>productWorkspaceRoot+name);
const sharedProductPreview=productWorkspaceRoot+'ProductPatternPreview.tsx';
const sharedProductPreviewSpecs=['product-image-grid','related-products','document-product-picker','scan-selection','sample-product-tile','card-colorway-flow']
 .map(name=>'tests/ui/'+name+'.spec.ts');
const ranking='src/components/document-product-selector/SelectionRanking.tsx';
const dashboardSpec='tests/ui/acceptance-layout.spec.ts';
const dashboardUnits=['server/customer-samples/sessionRanking.test.ts',
 'src/components/document-product-selector/V2DocumentStats.test.ts'];
const dashboardCases=[
 'dashboard date actions fit both viewports and meet the button size rules',
 'AC-142 dashboard selection ranking follows filters and recovers independently',
].map(title=>({file:dashboardSpec,title}));
const dashboardPreview='tools/ui-preview/documentBrowserReview.tsx';
const customerWorkspace='src/components/customers/CustomerWorkspace.tsx';
const customerWorkspaceUnit='src/components/customers/CustomerWorkspace.test.ts';
const directoryFiles=['server/customer-samples/sessionDirectory.ts','server/customer-samples/sessionDirectoryRoutes.ts'];
const queryRoot='src/components/document-product-selector/';
const queryView=queryRoot+'V2DocumentBrowser.tsx',queryStyle=queryRoot+'documentBrowser.css';
const queryQa='scripts/query-v2-browser-qa.mjs',deleteSpec='tests/ui/document-delete.spec.ts';
const queryUnits=[...['V2DocumentBrowser','documentSearchModel','V2DocumentWorkspace','V2DocumentPrintView'].map(name=>queryRoot+name+'.test.ts'),
 'src/product-master-v2-review/documentQueryMockApi.test.ts','server/order-v2/documentDelete.test.ts'];
const queryApiUnits=['server/order-v2/orderQueries.test.ts','server/order-v2/documentNumbers.test.ts',
 'server/order-v2/documents.test.ts','server/order-v2/documentTypeHttp.test.ts',queryRoot+'documentStatsModel.test.ts'];
const queryCases=[
 ...[360,1440].map(width=>({file:dashboardSpec,title:'document result and one preview entry are reachable at '+width})),
 {file:deleteSpec,title:'document deletion needs one confirmation without retyping the number, at desktop and 360px'},
 {file:deleteSpec,title:'failed deletion keeps the document and allows retry without typing its number'},
];
const queryChecks={specs:[dashboardSpec,deleteSpec],unitFiles:queryUnits,postBuildScripts:[queryQa]};
const statementCase={file:deleteSpec,title:'生成对账单：缺少筛选时在按钮旁提示，合法未结清筛选进入真实预览'};
const statementLeafPaths=[...['StatementView.tsx','statementData.ts','statementStyles.ts','statementExcel.ts','statementPdf.ts'].map(name=>queryRoot+name),'src/lib/statement.ts','server/order-v2/statement.test.ts'];
const statementSharedPaths=[queryView,'server/order-v2/orderQueries.ts',dashboardPreview,deleteSpec];
const statementFlow={id:'statement-flow',paths:statementLeafPaths,specs:[deleteSpec],unitFiles:['server/order-v2/statement.test.ts',queryRoot+'V2DocumentBrowser.test.ts'],postBuildScripts:[]};
// Verify the released file bytes before considering a narrowly isolated statement change.
// Any unrecognized difference retains its normal query/dashboard scope.
function verifiedReleasedText(root,previous,file,hash){
 if(!root||!hash||!/^[a-f0-9]{40,64}$/.test(previous?.baseHead??''))return null;
 const r=spawnSync('git',['show',previous.baseHead+':'+file],{cwd:root,maxBuffer:8*1024*1024});
 if(r.status!==0||!r.stdout)return null;
 const bytes=r.stdout,lf=bytes.toString('utf8').replace(/\r\n/g,'\n');
 const current=fs.readFileSync(path.join(root,file),'utf8');
 const endings=current.match(/\r?\n/g)??[],oldLines=lf.split('\n');
 const mixed=endings.length===oldLines.length-1?Buffer.from(oldLines.map((line,i)=>line+(endings[i]??'')).join('')):null;
 for(const candidate of [bytes,Buffer.from(lf),Buffer.from(lf.replace(/\n/g,'\r\n')),mixed].filter(Boolean)){
  if(createHash('sha256').update(candidate).digest('hex')===hash)return lf;
 }
 return null;
}
function statementProjection(file,source){
 if(file==='server/order-v2/orderQueries.ts'){
  const marker='export async function readStatement(';
  const start=source.indexOf(marker);if(start<0||source.indexOf(marker,start+1)>=0)return null;
  const tail=source.slice(start);
  if(/\n(?:export |function |const |class |interface |type )/.test(tail))return null;
  return source.slice(0,start);
 }
 if(file===queryView){
  const start=source.indexOf(' const [statement,setStatement]='),end=source.indexOf(' const controller=useRef<ReturnType<typeof createDocumentSearchController>',start);
  if(start<0||end<0)return null;
  return (source.slice(0,start)+source.slice(end)).replace(/setStatementError\(''\);/g,'')
   .replace(/(const update=\(key:keyof DocumentSearchFilters,value:string\)=>)\{(setFilters\(\{\.\.\.filters,\[key\]:value\}\));\};/,'$1$2;')
   .split('\n').filter(line=>!line.includes('onClick={generate}')&&!line.includes('{statementError&&<p role="alert"')).join('\n');
 }
 if(file===dashboardPreview){
  return source.replace(/,statementRequests:0,statementUrl:'',statementFail:false,statementEmpty:false/,'')
   .replace(/ if\(url==='\/api\/company'\)return json\(\{company_name:[^\n]+\n/,'')
   .replace(/ if\(url\.startsWith\('\/api\/v2\/documents\/statement\?'\)\)\{[\s\S]*?\n \}\n/,'');
 }
 if(file===deleteSpec){
  const marker='// QUERY-04 / AC-184: click the real query entry, not the standalone statement demo.';
  const start=source.indexOf(marker);
  if(start<0)return source.trimEnd();
  const tail=source.slice(start);
  if(!tail.includes(statementCase.title)||!tail.trimEnd().endsWith('});')||tail.split(/\n(?=test\()/).length!==2)return null;
  return source.slice(0,start).trimEnd();
 }
 return null;
}
export function statementSharedImpact({root,previous,old,next,code}){
 const isolated=new Set();
 for(const file of statementSharedPaths){
  if(!code.includes(file)||!old.has(file)||!next.has(file))continue;
  const before=verifiedReleasedText(root,previous,file,old.get(file));if(before===null)continue;
  let bytes;try{bytes=fs.readFileSync(path.join(root,file));}catch{continue;}
  if(createHash('sha256').update(bytes).digest('hex')!==next.get(file))continue;
  const after=bytes.toString('utf8').replace(/\r\n/g,'\n');
  const a=statementProjection(file,before),b=statementProjection(file,after);
  if(a!==null&&b!==null&&a===b)isolated.add(file);
 }
 return isolated;
}

const controlHelper='tests/ui/control-baseline.ts';
const controlSpec='tests/ui/pattern-visual-polish.spec.ts';
const exhibitionSpec='tests/ui/miniapp-exhibition.spec.ts';
const fabricProfiles=[
{id:'fabric-controls',paths:[
  'src/components/ui/ConfirmDialog.tsx',
  'src/components/ui/fabric/Workspace.test.ts',
  'src/components/ui/fabric/Workspace.tsx',
  'src/components/ui/fabric/fabric.css',
  'src/components/ui/fabric/index.test.ts',
  'src/components/ui/fabric/index.tsx',
  'src/components/CompanyProfileEditor.tsx',
  'src/components/product-master-v2/useV2Company.test.ts',
  'tests/ui/company-settings.spec.ts',
  'src/components/product-master-v2/V2Shell.tsx',
  'src/components/product-master-v2/V2MemberManager.tsx',
  'src/components/product-master-v2/selectionManagement.test.ts'],
 specs:[
  'tests/ui/company-settings.spec.ts',
  'tests/ui/workspace-review.spec.ts',
  'tests/ui/internal-table-chrome.spec.ts',
  'tests/ui/acceptance-layout.spec.ts',
  'tests/ui/sample-directory.spec.ts',
  'tests/ui/customer-delete-address.spec.ts',
  'tests/ui/pattern-grid.spec.ts',
  'tests/ui/product-image-grid.spec.ts',
  'tests/ui/document-product-picker.spec.ts',
  'tests/ui/miniapp-exhibition.spec.ts',
  'tests/ui/mobile-library-actions.spec.ts'],
 unitFiles:[
  'src/components/ui/fabric/Workspace.test.ts',
  'src/components/ui/fabric/index.test.ts',
  'src/components/product-master-v2/nineUiGaps.test.ts',
  'src/components/product-master-v2/selectionManagement.test.ts',
  'src/components/product-master-v2/useV2Company.test.ts'],postBuildScripts:[]},
{id:'fabric-sampling',paths:[
  'src/components/customers/customerWorkspace.css',
  'src/components/product-master-v2/MiniappWorkspace.tsx',
  'src/components/product-master-v2/SampleSessionContact.tsx',
  'src/components/product-master-v2/inlineCardCamera.ts',
  'src/components/product-master-v2/miniappCustomerReview.css',
  'src/components/product-master-v2/useSampleCardExport.tsx'],
 specs:[
  'tests/ui/customer-delete-address.spec.ts',
  'tests/ui/sample-mobile.spec.ts',
  'tests/ui/sample-directory.spec.ts',
  'tests/ui/scan-selection.spec.ts',
  'tests/ui/sample-card-review.spec.ts',
  'tests/ui/miniapp-exhibition.spec.ts'],
 unitFiles:[
  ],postBuildScripts:[]},
{id:'fabric-media',paths:[
  'src/components/product-master-v2/CatalogExportButton.tsx',
  'src/components/product-master-v2/GalleryTabs.tsx',
  'src/components/product-master-v2/ProductImageTabs.tsx',
  'src/components/product-master-v2/RankingTile.tsx',
  'src/components/product-master-v2/SampleCardLibraryV2.tsx',
  'src/components/product-master-v2/SampleCardTable.tsx',
  'src/components/product-master-v2/cardExhibitionLayout.css'],
 specs:[
  'tests/ui/acceptance-layout.spec.ts',
  'tests/ui/product-image-grid.spec.ts',
  'tests/ui/product-image-upload.spec.ts',
  'tests/ui/internal-card-search.spec.ts',
  'tests/ui/card-colorway-flow.spec.ts',
  'tests/ui/miniapp-exhibition.spec.ts'],
 unitFiles:[
  ],postBuildScripts:[]},
{id:'internal-card-search-browser',paths:['tests/ui/internal-card-search.spec.ts'],specs:['tests/ui/internal-card-search.spec.ts'],unitFiles:[],postBuildScripts:[]},
{id:'library-pagination-browser',paths:['tests/ui/library-pagination.spec.ts'],specs:['tests/ui/library-pagination.spec.ts'],unitFiles:[],postBuildScripts:[]},
{id:'fabric-previews',paths:[
  'src/components/ui/fabric/RowActions.tsx',
  'tests/ui/sample-mobile.spec.ts',
  'tests/ui/workspace-review.spec.ts',
  'tools/ui-preview/entries/fabric-ui.html',
  'tools/ui-preview/entries/sampling-phone.html',
  'tools/ui-preview/entries/workspace-images.js',
  'tools/ui-preview/entries/workspaces.html',
  'tools/ui-preview/fabric-ui-catalog.mjs',
  'tools/ui-preview/fabric-ui-media.tsx',
  'tools/ui-preview/fabric-ui-reviews.mjs',
  'tools/ui-preview/fabric-ui-workbench.tsx',
  'tools/ui-preview/fabric-ui.css',
  'tools/ui-preview/fabric-ui.mjs',
  'tools/ui-preview/fabric-ui.tsx',
  'tools/ui-preview/workspace-templates.mjs'],
 specs:[
  'tests/ui/workspace-review.spec.ts',
  'tests/ui/sample-mobile.spec.ts'],
 unitFiles:[
  'src/components/ui/fabric/Workspace.test.ts',
  'src/components/ui/fabric/index.test.ts'],postBuildScripts:[]},
];
const fabricAdditions=new Set(fabricProfiles.flatMap(profile=>profile.paths));
const profiles=[...fabricProfiles,statementFlow,{
 id:'pattern-control-check',paths:[controlHelper],specs:[controlSpec],unitFiles:[],postBuildScripts:[],
},{
 id:'exhibition-browser',paths:[exhibitionSpec],specs:[exhibitionSpec],unitFiles:[],postBuildScripts:[],
},{
 id:'shared-pattern-tile',paths:['PatternTile.tsx','patternTile.css'].map(name=>'src/components/product-master-v2/'+name),
 specs:[dashboardSpec,productGridSpec,'tests/ui/document-product-picker.spec.ts','tests/ui/pattern-grid.spec.ts',
  'tests/ui/related-products.spec.ts','tests/ui/card-colorway-flow.spec.ts','tests/ui/sample-product-tile.spec.ts',
  'tests/ui/sample-card-review.spec.ts','tests/ui/sample-directory.spec.ts','tests/ui/scan-selection.spec.ts'],
 unitFiles:[],postBuildScripts:[],
},{
 id:'document-query',paths:[queryView,queryStyle,queryRoot+'documentSearchModel.ts',
  'src/product-master-v2-review/documentQueryMockApi.ts',queryQa,deleteSpec],...queryChecks,
},{
 id:'document-query-api',paths:['server/order-v2/orderQueries.ts'],...queryChecks,
 unitFiles:[...queryUnits,...queryApiUnits,...dashboardUnits],
},{
 id:'dashboard',paths:[ranking,'src/components/document-product-selector/V2DocumentStats.tsx',...directoryFiles,dashboardPreview],
 specs:[dashboardSpec],unitFiles:dashboardUnits,postBuildScripts:[],
},{
 id:'pattern-library',paths:patternLibraryPaths,specs:patternLibrarySpecs,unitFiles:patternLibraryUnits,postBuildScripts:[],
},{
 id:'product-deletion',
 paths:productDeletionPaths,specs:productDeletionSpecs,unitFiles:productDeletionUnits,postBuildScripts:[],
},{
 id:'product-grid',paths:[productCatalogComponent,productGridComponent,productGridSpec],specs:[productGridSpec],
 unitFiles:[],postBuildScripts:[],
},{
 id:'product-workspace',paths:[...productWorkspacePaths,...productWorkspaceUnits,productBatchQa],
 specs:[productGridSpec],unitFiles:productWorkspaceUnits,postBuildScripts:[productBatchQa],
},{
 id:'shared-product-preview',paths:[sharedProductPreview],specs:sharedProductPreviewSpecs,unitFiles:[],postBuildScripts:[],
},{
 id:'public-card-browser',paths:['tests/ui/wechat-card-api.spec.ts','tests/ui/wechat-card-real.spec.ts','tests/ui/dual-qr.spec.ts'],
 specs:['tests/ui/wechat-card-api.spec.ts','tests/ui/wechat-card-real.spec.ts','tests/ui/dual-qr.spec.ts'],
 unitFiles:[],postBuildScripts:[],
},{
 id:'library-table-browser',paths:['tests/ui/internal-table-chrome.spec.ts','tests/ui/mobile-library-actions.spec.ts',
  'tools/ui-preview/internalChromeReview.tsx','src/components/product-master-v2/LibraryTableChrome.tsx'],
 specs:['tests/ui/internal-table-chrome.spec.ts','tests/ui/mobile-library-actions.spec.ts'],
 unitFiles:[],postBuildScripts:[],
},{
 id:'product-image-upload',paths:productImagePaths,
 specs:[productImageSpec],
 unitFiles:productImageUnits,postBuildScripts:[],
},{
 id:'model-gallery',paths:['src/components/product-master-v2/ModelGalleryV2.tsx',
  'tests/ui/model-gallery.spec.ts','tools/ui-preview/modelGalleryReview.tsx',
  'tools/ui-preview/entries/ui-ux-model-gallery.html'],
 specs:['tests/ui/model-gallery.spec.ts'],unitFiles:[],postBuildScripts:[],
},{
 id:'fabric-library',paths:['src/components/product-master-v2/FabricLibraryV2.tsx','src/components/product-master-v2/FabricImportV2.tsx',
  'src/components/product-master-v2/FabricProductsDialog.tsx',
  'src/components/product-master-v2/FabricLibraryV2.test.ts','tests/ui/internal-fabric-design.spec.ts',
  'tests/ui/internal-fabric-weight-unit.spec.ts','tools/ui-preview/internalFabricReview.tsx',
  'tools/ui-preview/entries/ui-ux-internal-fabrics.html'],
 specs:['tests/ui/internal-fabric-design.spec.ts','tests/ui/internal-fabric-weight-unit.spec.ts','tests/ui/related-products.spec.ts'],
 unitFiles:['src/components/product-master-v2/FabricLibraryV2.test.ts'],
 postBuildScripts:['scripts/release/targeted-fabric-ui.mjs'],
},{
 id:'document-product-picker',
 paths:[...Object.keys(documentPickerContinuationReviewedFiles),'src/components/customers/CustomerChoice.tsx',
  queryRoot+'DocumentItemsTable.tsx',queryRoot+'SalesPieceInputs.tsx',queryRoot+'SalesPieceInputs.test.ts'],
 specs:documentProductPickerWorkspaceSpecs,unitFiles:[...documentProductPickerContractUnits,queryRoot+'SalesPieceInputs.test.ts'],postBuildScripts:[],
},{
 id:'document-print',
 paths:[printView,printQa],
 specs:['tests/ui/document-delete.spec.ts'],
 unitFiles:['src/components/document-product-selector/V2DocumentPrintView.test.ts',
  'src/lib/documentPrintModel.test.ts','server/documentExcel.test.ts','server/order-v2/print.test.ts'],
 postBuildScripts:[printQa],
},{
 id:'customer-profile',
 paths:[customerWorkspace,'src/components/customers/CustomerContactPasteDialog.tsx','src/components/customers/CustomerProfileDialog.tsx',
  'src/components/customers/CustomerProfileForm.tsx','src/components/customers/customerContactText.test.ts',
  'src/components/customers/customerContactText.ts','tests/ui/customer-delete-address.spec.ts',
  'tools/ui-preview/customerWorkspaceReview.tsx'],
 specs:['tests/ui/customer-delete-address.spec.ts'],
 unitFiles:['src/components/customers/customerContactText.test.ts','src/components/customers/customerModel.test.ts',
  'src/components/customers/CompactCustomerChoice.test.tsx','src/components/document-product-selector/V2DocumentWorkspace.test.ts'],
 postBuildScripts:[],
},{
 id:'customer-selection',
 paths:[customerWorkspace,'server/customer-samples/sessionDirectory.test.ts',...directoryFiles,
  'server/customer-samples/sessionRead.ts','server/customers/model.ts','server/customers/routes.test.ts',
  'server/customers/routes.ts','server/customers/service.test.ts','server/customers/service.ts',
  'server/customers/sessionBridge.ts','src/components/customers/customerModel.test.ts',
  'src/components/customers/customerModel.ts'],
 specs:['tests/ui/customer-delete-address.spec.ts','tests/ui/sample-directory.spec.ts',
  'tests/ui/scan-selection.spec.ts','tests/ui/sample-card-review.spec.ts'],
 unitFiles:['server/customers/service.test.ts','server/customers/routes.test.ts','server/customers/documentIntegration.test.ts',
  'server/customer-samples/sessionDirectory.test.ts','server/customer-samples/sessionDirectoryRoutes.test.ts',
  'server/customer-samples/sessionRead.test.ts','server/customer-samples/scanRepository.test.ts',
  'server/order-v2/documents.test.ts','src/components/customers/customerModel.test.ts'],
 postBuildScripts:[],
}];
const sampleReviewStyles='src/components/product-master-v2/sampleReview.css';
const sampleTile='src/components/product-master-v2/SampleProductTile.tsx';
const sampleTileSpec='tests/ui/sample-product-tile.spec.ts';
// Only the reviewed Toast class hook and the two sample coverage registry entries.
const sampleTileCompanions=new Map([
 ['src/components/ui/Toast.tsx','407a8a304c6132eb84b1b9e15e4734dc86cba54cb9e0910402029c3ab2dc97c5'],
 ['scripts/fabric-knowledge-registry.json','06fa689a0969ee903993ead505cdd26ea5619e96bbfd4d414354c152ae22e678'],
]);
profiles.push({
 id:'sample-selection-ui',
 paths:[
  'server/customer-samples/scanRepository.ts','server/customer-samples/scanRepository.test.ts',
  'src/components/product-master-v2/SampleSelectionWorkspaceV2.tsx','tools/ui-preview/scanSelectionReview.tsx',
  'src/components/product-master-v2/SampleBusinessWorkspaceV2.tsx',
  'src/components/product-master-v2/SampleBusinessWorkspaceV2.test.ts',
  sampleReviewStyles,sampleTile,sampleTileSpec,
  'src/components/product-master-v2/SampleSessionDirectory.tsx','src/components/product-master-v2/sampleDirectory.css',
  'src/components/product-master-v2/SampleScanCustomerStep.tsx',
  'tests/ui/card-colorway-flow.spec.ts',
  'tests/ui/sample-directory.spec.ts','tests/ui/scan-selection.spec.ts',
 ],
 specs:[
  sampleTileSpec,'tests/ui/acceptance-layout.spec.ts','tests/ui/card-colorway-flow.spec.ts','tests/ui/sample-directory.spec.ts',
  'tests/ui/scan-selection.spec.ts','tests/ui/sample-card-review.spec.ts','tests/ui/sample-preparation.spec.ts',
 ],
 unitFiles:[
  'src/components/product-master-v2/ManualSelectionPane.test.ts','src/components/product-master-v2/SampleBusinessWorkspaceV2.test.ts',
  'src/components/product-master-v2/SampleSelectionPanel.test.ts','server/customer-samples/scanRepository.test.ts',
  'server/customer-samples/cardScan.test.ts','server/customer-samples/cardScanRoutes.test.ts',
 ],
 postBuildScripts:[],
});
// These leaves have separate coverage. A shared selection shell, tile or style still
// uses the encompassing profile so a cross-flow change cannot use the narrow route.
const selectionContractUnitPaths=new Set([
 'src/components/customers/sampleCustomerIntegration.test.ts','src/lib/sampleCardScanLink.test.ts',
]);
const standaloneUnits=new Set(['server/miniapp/miniapp.test.ts',...patternWriteUnits,...selectionContractUnitPaths,...dashboardUnits,...queryUnits,...queryApiUnits,
 customerWorkspaceUnit,'server/product-master/v2CatalogAssembly.test.ts']);
const sampleSelectionRoot='src/components/product-master-v2/';
const sampleSelectionLeaves=[
 {id:'sample-selection-scan',paths:[sampleSelectionRoot+'FocusedSampleSelection.tsx'],
  specs:['tests/ui/scan-selection.spec.ts','tests/ui/sample-directory.spec.ts'],
  unitFiles:['server/customer-samples/scanRepository.test.ts'],postBuildScripts:[]},
 {id:'sample-selection-picker',paths:['ManualSelectionPane.tsx','ManualSelectionPane.test.ts'].map(p=>sampleSelectionRoot+p),
  specs:['tests/ui/scan-selection.spec.ts',sampleTileSpec,'tests/ui/card-colorway-flow.spec.ts'],
  unitFiles:[sampleSelectionRoot+'ManualSelectionPane.test.ts'],postBuildScripts:[]},
 {id:'sample-selection-detail',paths:['SampleSelectionPanel.tsx','SampleSelectionPanel.test.ts'].map(p=>sampleSelectionRoot+p),
  specs:['tests/ui/acceptance-layout.spec.ts','tests/ui/scan-selection.spec.ts',sampleTileSpec,'tests/ui/card-colorway-flow.spec.ts'],
  unitFiles:[sampleSelectionRoot+'SampleSelectionPanel.test.ts'],postBuildScripts:[]},
];
profiles.push(...sampleSelectionLeaves);
const sampleSelectionLeafIds=new Set(sampleSelectionLeaves.map(profile=>profile.id));
const sampleSelectionPaths=new Set(profiles.filter(profile=>profile.id==='sample-selection-ui'||sampleSelectionLeafIds.has(profile.id)).flatMap(profile=>profile.paths));
const sortedUnique=items=>[...new Set(items)].sort();
// Early path hints only. These cannot authorize a scope or take the place of comparing real manifests.
export function releasePathHints(files){
 const paths=files.filter(file=>file!=='AGENTS.md'&&!file.startsWith('docs/'));
 const names=new Set(),unregistered=[];
 for(const file of paths){
  const areas=profiles.filter(profile=>profile.paths.includes(file)).map(profile=>profile.id);
  if(file===dashboardSpec)for(const profile of profiles)
   if(profile.specs.includes(file)&&paths.some(path=>profile.paths.includes(path)))areas.push(profile.id);
  if(governanceChecks.some(check=>check.paths.includes(file)))areas.push('development-governance');
  if(standaloneUnits.has(file))areas.push('registered-unit');
  if([...releaseToolPaths,...migrationToolPaths].includes(file))areas.push('release-tooling');
  if(imageAssetPaths.includes(file))areas.push('image-asset-ingestion');
  if(specialistSpecs.includes(file))areas.push('specialist');
  if(!areas.length)unregistered.push(file);
  areas.forEach(area=>names.add(area));
 }
 return {profiles:sortedUnique(names),unregistered:sortedUnique(unregistered)};
}
function manifestFiles(manifest){
 if(!Array.isArray(manifest?.files))throw Error('Browser validation: manifest files required');
 const result=new Map();
 for(const file of manifest.files){
  if(typeof file?.path!=='string'||typeof file.sha256!=='string'||result.has(file.path))throw Error('Browser validation: invalid/duplicate manifest file');
  result.set(file.path,file.sha256);
 }
 return result;
}
export const PACKAGE_INPUT_SNAPSHOT='source-input-package.json';
const packageBytesSha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function packageSourceHash(manifest){
 const digest=manifestFiles(manifest).get('package.json');
 return /^[a-f0-9]{64}$/.test(digest??'')?digest:null;
}
export function readPackageEvidence({root,baseline,context}){
 const releaseId=context.baselineReleaseId;
 if(baseline?.releaseId!==releaseId||typeof releaseId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(releaseId))return null;
 const old=packageSourceHash(context.previous),next=packageSourceHash(context.current);
 if(!old||!next||old===next||baseline.packageSourceSha256!==old)return null;
 try{
  const read=file=>{
   const stat=fs.lstatSync(file);
   if(!stat.isFile()||stat.size>1024*1024)throw Error('Missing or invalid package evidence');
   return fs.readFileSync(file);
  };
  const previous=read(path.join(root,'artifacts','releases',releaseId,'package',PACKAGE_INPUT_SNAPSHOT));
  const current=read(path.join(root,'package.json'));
  return packageBytesSha(previous)===old&&packageBytesSha(current)===next?{previous,current}:null;
 }catch{return null;}
}
const oldKnowledgeCommand='node scripts/fabric-knowledge-graph.mjs audit && node scripts/check-fabric-v2-doc-navigation.mjs && node --test scripts/fabric-knowledge-graph.test.mjs';
const approvedPackageEdits=new Map([
 ['change:plan',{before:undefined,after:'node scripts/fabric-change-router.mjs',checks:['change-router']}],
 ['test:change-router',{before:undefined,after:'node --test scripts/fabric-change-router.test.mjs',checks:['change-router']}],
 ['dev-feedback',{before:undefined,after:'node scripts/fabric-dev-feedback.mjs',checks:['dev-feedback']}],
 ['test:dev-feedback',{before:undefined,after:'node --test scripts/fabric-dev-feedback.test.mjs',checks:['dev-feedback']}],
 ['knowledge:check',{before:oldKnowledgeCommand,
  after:oldKnowledgeCommand+' && node --test scripts/fabric-change-router.test.mjs scripts/fabric-dev-feedback.test.mjs',
  checks:['knowledge-graph','change-router','dev-feedback']}],
]);
const plainRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function packageDelta(evidence,oldSha,nextSha){
 const fallback={kind:'conservative',reason:'missing-or-unverified-package-input',checks:[]};
 if(!Buffer.isBuffer(evidence?.previous)||!Buffer.isBuffer(evidence?.current)||
  packageBytesSha(evidence.previous)!==oldSha||packageBytesSha(evidence.current)!==nextSha)return fallback;
 try{
  const from=JSON.parse(evidence.previous.toString('utf8')),to=JSON.parse(evidence.current.toString('utf8'));
  if(!plainRecord(from)||!plainRecord(to)||!plainRecord(from.scripts)||!plainRecord(to.scripts))return fallback;
  const {scripts:before,...beforeConfig}=from,{scripts:after,...afterConfig}=to;
  if(!isDeepStrictEqual(beforeConfig,afterConfig))return {...fallback,reason:'package-runtime-or-shared-fields-changed'};
  const names=sortedUnique([...Object.keys(before),...Object.keys(after)]);
  const changedScripts=names.filter(name=>before[name]!==after[name]);
  const allowed=changedScripts.length>0&&changedScripts.every(name=>{
   const rule=approvedPackageEdits.get(name);
   return rule&&before[name]===rule.before&&after[name]===rule.after&&
    !['pre'+name,'post'+name].some(hook=>Object.hasOwn(before,hook)||Object.hasOwn(after,hook))&&
    !names.some(other=>other!==name&&!approvedPackageEdits.has(other)&&[before[other],after[other]]
      .some(command=>typeof command==='string'&&command.includes(name)));
  });
  if(!allowed)return {...fallback,reason:'unreviewed-script-change-or-lifecycle-hook'};
  return {kind:'verified-development-scripts',previousSha256:oldSha,candidateSha256:nextSha,changedScripts,
   checks:sortedUnique(changedScripts.flatMap(name=>approvedPackageEdits.get(name).checks))};
 }catch{return {...fallback,reason:'invalid-package-json'};}
}
// Infer only isolated, direct test dependencies. Never use a directory prefix as a runtime scope.
export function inspectImports(root,previous,current,targets){
 const links=new Map();
 if(!targets.length)return [];
 const names=new Map();
 const ts=createRequire(import.meta.url)('typescript');
 for(const file of new Set([...current.keys(),...targets])){
  links.set(file,new Set());
  for(const name of [file,file.replace(/\.(?:tsx?|jsx?|mjs)$/, ''),file.replace(/\.tsx?$/,'.js')]){
   if(!names.has(name))names.set(name,new Set());
   names.get(name).add(file);
  }
 }
 for(const [file,digest] of current){
  if(!/\.(?:[cm]?[jt]sx?|css)$/.test(file))continue;
  if(file.split('/').includes('..')||/[\\:]/.test(file)||path.isAbsolute(file))throw Error('Unsafe import review path');
  const bytes=fs.readFileSync(path.join(root,file));
  if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Candidate changed during import review: '+file);
  const source=bytes.toString('utf8');
  const refs=file.endsWith('.css')?[...source.matchAll(/@import\s+['"]([^'"]+)['"]/g)].map(m=>m[1]):
   ts.preProcessFile(source,true,true).importedFiles.map(m=>m.fileName);
  for(const ref of refs){
   const target=ref.startsWith('@/')?'src/'+ref.slice(2):ref.startsWith('.')?path.posix.join(path.posix.dirname(file),ref):ref.replace(/^\//,'');
   for(const item of names.get(target)??[])if(item!==file)links.get(item).add(file);
  }
 }
 return targets.map(file=>{
  const consumers=sortedUnique([...links.get(file)]);
  const reachable=new Set(consumers);
  for(const caller of reachable)for(const parent of links.get(caller)??[])if(parent!==file)reachable.add(parent);
  const indirect=sortedUnique([...reachable].filter(p=>!links.get(file).has(p)));
  const testsOnly=/^tests\/ui\/[\w-]+\.ts$/.test(file)&&current.has(file)&&consumers.length>0&&
   indirect.length===0&&consumers.every(p=>/^tests\/ui\/[\w-]+\.spec\.ts$/.test(p)&&previous.has(p)&&profiles.some(profile=>profile.paths.includes(p)));
  return {file,change:!current.has(file)?'removed':previous.has(file)?'modified':'added',consumers,
   indirect,suggestedProfiles:releasePathHints([...reachable]).profiles,testsOnly};
 });
}
// PERF-03: the shared resolver reaches viewers, document thumbnails, ranking and preparation.
// Bind only reviewed changes to this baseline. Normal profiles, P0 and missing-check gates still apply.
export const reviewedImageReads=Object.freeze({
 'server/image-assets/mysqlRepository.ts':'e79d734f87e177d43a53717b42d379f3a96e6a7b205af4a493510d36da264e6b',
 'server/image-assets/repository.ts':'fd499c525bfa5456a2d9aedc8a5f53d9085a74f702de993979056aa6002f536f',
 'server/image-assets/service.ts':'e7b2c0f177c5df5a31a0b47c75a2289dbcd8fea857a1741c880d7c659c8afc9e',
 'src/components/product-master-v2/PatternPreviewDialog.tsx':'9e9477d4b4b9fc9e12ab7744f623dff44eb8fbdf460c73320043f0c95f4fa0db',
 'src/components/product-master-v2/ProductImageTabs.tsx':'f6ac31702a18be6fc3e43ef550ed82de4825922208ba0e02c2baf3cfe3465ecc',
 'src/components/product-master-v2/V2App.tsx':'a87e86b4eff4588e024326e04a8c3528b4f66c057a7322427759488cbd77d3c8',
 'src/components/product-master-v2/cardExhibitionLayout.css':'8d4933dac2451c2ff3926e390b0413e32be05b61cbac39a59617c9057842a69e',
 'src/components/product-master-v2/selectedCardModel.test.ts':'b952b1d27880ecdd903e0a81a06820c5abc8fa911689d0df62f36138da7acf0e',
 'src/components/product-master-v2/selectedCardModel.ts':'15d64a5401e4eaccb24d3398df91b7e94ef5b18f7f3dec62f5eafb17497333c0',
 'tools/ui-preview/internalCardListReview.tsx':'3123a45f077e33a55f173e232329068b503665fdb18a3a2627f61b2605e8f610',
});
const imageReadSpecs=['pattern-grid','product-image-grid','product-image-upload','miniapp-exhibition',
 'related-products','document-product-picker','sample-preparation','sample-product-tile','card-colorway-flow',
 'scan-selection','acceptance-layout','internal-card-search'].map(name=>'tests/ui/'+name+'.spec.ts');
const imageReadUnits=[...imageAssetChecks,'server/image-assets/mysqlRepository.test.ts',
 'server/image-assets/productImages.test.ts','server/products/routes.test.ts','server/customer-samples/sessionRead.test.ts',
 ...['PatternLibraryV2','ProductCatalogV2','SampleSelectionPanel','selectedCardModel','v2AppModel'].map(name=>productWorkspaceRoot+name+'.test.ts'),
 ...['V2DocumentBrowser','V2DocumentPrintView','selection'].map(name=>'src/components/document-product-selector/'+name+'.test.ts')];

export function selectBrowserValidation({root,previous,current,baselineReleaseId,sourceSha256,packageEvidence,migrations=[],fullUi=false,quickUi=false,customerHistoryHotfix=false}){
 const old=manifestFiles(previous),next=manifestFiles(current);
 const changedFiles=sortedUnique([...old.keys(),...next.keys()]).filter(p=>old.get(p)!==next.get(p));
 const specialistChanges=changedFiles.filter(p=>specialistSpecs.includes(p));
 const code=changedFiles.filter(p=>p!=='AGENTS.md'&&!p.startsWith('docs/')&&!specialistSpecs.includes(p));
 const statementScopedShared=migrations.length?new Set():statementSharedImpact({root,previous,old,next,code});
 const unknown=releasePathHints(code).unregistered;
 const importReview=root?inspectImports(root,old,next,sortedUnique([...unknown,...code.filter(p=>!old.has(p)||!next.has(p))])):[];
 const helpers=importReview.filter(item=>item.testsOnly&&unknown.includes(item.file));
 const helperFiles=new Set(helpers.map(item=>item.file));
 const helperSpecs=helpers.flatMap(item=>item.consumers);
 const governancePaths=new Set(governanceChecks.flatMap(check=>check.paths).filter(p=>code.includes(p)&&next.has(p)));
 // Exact Dec 31 knowledge graph path additions only, not a general registry exemption.
 const reviewedRegistry='scripts/fabric-knowledge-registry.json';
 const registryOnly=baselineReleaseId==='20261230t123426289-9904cb12'&&code.includes(reviewedRegistry)&&
  old.get(reviewedRegistry)==='b30a3981faee00bc1b2461187157809cb02645de3816b6a49af423b599758787'&&
  next.get(reviewedRegistry)==='11848842c25fdedc2d26da5984d816019f8810f67431c4b14b4fa5d4a21065b2';
 if(registryOnly)governancePaths.add(reviewedRegistry);
 const packageImpact=code.includes('package.json')?packageDelta(packageEvidence,old.get('package.json'),next.get('package.json')):null;
 if(packageImpact?.kind==='verified-development-scripts')governancePaths.add('package.json');
 const selectedGovernance=governanceChecks.filter(check=>check.paths.some(p=>governancePaths.has(p))||packageImpact?.checks.includes(check.id)||registryOnly&&check.id==='knowledge-graph');
 const contractUnitFiles=code.filter(p=>standaloneUnits.has(p)&&old.has(p)&&next.has(p));
 const contractUnits=new Set(contractUnitFiles);
 const runtimeCode=code.filter(p=>!governancePaths.has(p)&&!contractUnits.has(p));
 const businessChange=code.some(p=>/^(src|server)\//.test(p)&&!p.includes('.test.'));
 const sampleUiChange=code.some(p=>p.startsWith('src/')&&!p.includes('.test.')&&sampleSelectionPaths.has(p));
 const deletionChange=code.some(p=>productDeletionPaths.includes(p)&&/^(src|server)\//.test(p)&&!p.includes('.test.'));
 const browserSpecs=code.filter(p=>p.startsWith('tests/ui/')&&p!==controlHelper&&profiles.some(profile=>profile.paths.includes(p)));
 // A companion test does not activate another page profile, but its own spec must execute.
 // Only the reviewed theme-filter initialization touches PatternLibrary. Shared
 // API, card styles and fixture changes outside these bytes need a fresh review.
 const exhibitionShared={
  'server/miniapp/catalog.ts':'acb2309b09ffc36979fecf2b0ea69a602f361134c08779af9e1deef8bcbdf4c0',
  'server/miniapp/miniapp.test.ts':'4bc7e367c89ead97fd3a2b30c76bd5ad1772a1c4f4b5bab443bb5de34cf92060',
  'server/miniapp/routes.ts':'bcf8b785775b4333bcc3339fbae7d247e0541fd0e02cb6b9942546e714415492',
  'server/miniapp/spotlights.ts':'c466ca0550fb09bb0428a0b47f0c591b976616b4532966992d827d9dbd76a2a1',
  'src/components/product-master-v2/PatternLibraryV2.tsx':'9ec8036a7283ef9f81d29877f1cf654db0f4584edf0ad557ed472196b6ed30b9',
  'src/components/product-master-v2/cardExhibitionLayout.css':'48dbf2e03a00b19418d9eb0fb38e9437dfd37b46769c50f6009775cf8eb476e7',
  'tools/ui-preview/internalCardListReview.tsx':'15acd56c0fc8e413fb29bead26d493e7a6a1a22da8c098b9fe5795a165ac976c',
  'server/miniapp/schemaMigration.ts':'ed3d64a98fe835a94fc762de669eda46c2fdaac5e7fab6eb9c4e45d0858bb423',
  'server/miniapp/schemaContract.ts':'ef30dc84ca1f484f050fd8a77a67018b77af5573982a8de7c7ec114bf374e6bd'
 };
 const exhibitionAsset='src/components/product-master-v2/ExhibitionAsset.tsx';
 const exhibitionPages=[exhibitionAsset,'src/components/product-master-v2/MiniappExhibition.tsx',
  'src/components/product-master-v2/MiniappSpotlightEditor.tsx'];
 const exhibitionChange=code.some(file=>exhibitionPages.includes(file));
 const themeMigration=migrations.length===1&&migrations[0]==='miniapp-schema'&&
  ['server/miniapp/schemaMigration.ts','server/miniapp/schemaContract.ts','server/miniapp/catalog.ts','server/miniapp/routes.ts','server/miniapp/miniapp.test.ts']
   .every(file=>code.includes(file)&&old.has(file)&&next.get(file)===exhibitionShared[file]);
 const exhibitionOnly=exhibitionChange&&baselineReleaseId==='20261228t071935887-a75001a4'&&
  code.every(file=>exhibitionPages.includes(file)||scopeRegistrationTools.includes(file)||file===exhibitionSpec||
   (Object.hasOwn(exhibitionShared,file)&&next.get(file)===exhibitionShared[file]))&&
  code.includes(exhibitionSpec)&&!specialistChanges.length&&
  (themeMigration||(!migrations.length&&!code.includes('server/miniapp/schemaMigration.ts')));
 const selected=profiles.filter(profile=>!(profile.id==='statement-flow'&&migrations.includes('statement-settings'))&&code.some(p=>profile.paths.includes(p)&&!statementScopedShared.has(p)&&
  !(exhibitionOnly&&p==='src/components/product-master-v2/PatternLibraryV2.tsx')&&
  !(profile.id==='dashboard'&&directoryFiles.includes(p)&&!old.has(ranking)&&!next.has(ranking))&&
  !(profile.id==='product-grid'&&!old.has(productGridComponent)&&!next.has(productGridComponent)&&p===productCatalogComponent)&&
  !(businessChange&&browserSpecs.includes(p))&&
  !(profile.id==='pattern-library'&&productImagePaths.includes(p))&&
  !(deletionChange&&profile.id==='fabric-library'&&p==='tools/ui-preview/internalFabricReview.tsx')));
 if(statementScopedShared.size){
  const i=selected.findIndex(p=>p.id==='statement-flow');if(i>=0)selected.splice(i,1);
  selected.push({...statementFlow,paths:[...statementFlow.paths,...statementScopedShared]});
 }
 // Only this reviewed landing-page change is scoped. Other changes to the shared
 // navigation hook (leave guards, roles or history) still need impact review.
 const navigation='src/components/product-master-v2/useV2Navigation.ts';
 if(old.get(navigation)==='1cc4b9c6bd5746165912508737b412887b4441258d2bdb1cd1f60039e950b3fc'&&
    next.get(navigation)==='d076bd65342cd09b5cdfeaa7a55ae59a91590a8432c57bc6eea31e7a0b599ea9'){
  selected.push({id:'mobile-login-entry',paths:[navigation],
   specs:[dashboardSpec,'tests/ui/sample-directory.spec.ts','tests/ui/scan-selection.spec.ts','tests/ui/dual-qr.spec.ts'],
   unitFiles:['src/components/product-master-v2/uiExperience.test.ts','src/components/product-master-v2/v2BackGuard.test.ts',
    'src/lib/sampleCardScanLink.test.ts'],postBuildScripts:[]});
 }
 if(exhibitionChange)selected.push({id:'exhibition-management',
  paths:[...exhibitionPages,...(exhibitionOnly?Object.keys(exhibitionShared):[])],
  specs:[exhibitionSpec],unitFiles:['server/miniapp/miniapp.test.ts','src/components/product-master-v2/PatternLibraryV2.test.ts'],postBuildScripts:[]});
 const readPaths=code.filter(file=>Object.hasOwn(reviewedImageReads,file));
 if(baselineReleaseId==='20261229t023852365-81756934'&&readPaths.length&&!migrations.length&&
    readPaths.every(file=>old.has(file)&&next.get(file)===reviewedImageReads[file])){
  selected.push({id:'image-read-performance',paths:readPaths,specs:imageReadSpecs,unitFiles:imageReadUnits,postBuildScripts:[]});
 }
 // Reviewed shell migration: reversing the colour aliases exactly restores the published stylesheet.
 // Bind both files so a changed layout or fallback cannot inherit this decision.
 const desktopStyle='src/components/product-master-v2/v2Experience.css';
 const palette='src/components/ui/fabric/fabric.css';
 if(baselineReleaseId==='20261230t123426289-9904cb12'&&
    old.get(desktopStyle)==='d55f04aaf467fe3e103ca0729072c337b749622a7f41afbec191f6a05a4d6b15'&&
    next.get(desktopStyle)==='8d4b2f64c6721cf4e16a47d9f12e32b1b50aa13c43dda57ee2951ddccc1451d0'&&
    ['724697ad57d01532f5efc9873ddd8dc61b7cfa11133c9a526b138c2783b505fc','16a22a63909dfb83a4d3587cdde9ef187d7389c03c56c314c14c59678c551c06'].includes(next.get(palette))&&code.includes(palette))
  selected.push({...fabricProfiles[0],id:'fabric-desktop-colors',paths:[desktopStyle]});
 // Reviewed shared catalog style: exactly the legacy cell button padding exclusion.
 // Preserve the complete shared-control browser and unit scope; never narrow the existing plan.
 if(baselineReleaseId==='20261231t094432007-0ed08727'&&code.includes(desktopStyle)&&
    old.get(desktopStyle)==='c8be468ac68a3a34011f7d53ac35de0ab54bb75f58fa2f284a1e268fd0bb55db'&&
    next.get(desktopStyle)==='d807c0d1e5f882b362d49face201be46f431804c1482216923b74089963b8d07')
  selected.push({...fabricProfiles[0],id:'fabric-catalog-control-padding',paths:[desktopStyle]});
 // Reviewed settings focus and narrow-screen action bar: retain every shared-control case, plus the real settings entry.
 if(baselineReleaseId==='20270101t073604227-63ffd1e0'&&code.includes(desktopStyle)&&
    old.get(desktopStyle)==='d807c0d1e5f882b362d49face201be46f431804c1482216923b74089963b8d07'&&
    next.get(desktopStyle)==='175a044eabb85ed3909bc7b4e7be902566bccbf6e444208cafbeca6c8363ee0a')
  selected.push({...fabricProfiles[0],id:'fabric-settings-focus-and-footer',paths:[desktopStyle]});
 // Inventory manager changed only the desktop ledger filter/refresh presentation.
 const inventory='src/components/InventoryManager.tsx';
 if(baselineReleaseId==='20261230t123426289-9904cb12'&&code.includes(inventory)&&
    old.get(inventory)==='4658fae2623fa07436aa847d2adde6c0beb2f125d82fcc1678366de9fe1116e9'&&
    next.get(inventory)==='79af19543568068ec0be039040e478ac5293bbfb1af0646f6e062c1ee4a67db3')
  selected.push({id:'inventory-desktop-ledger',paths:[inventory],specs:['tests/ui/card-colorway-flow.spec.ts'],unitFiles:[],postBuildScripts:[]});
 // Limit runtime and commit-hook review to the audited changes against the verified release.
 if(baselineReleaseId==='20261229t102739164-3f0e7d0e'){
  const sharedStyle='src/components/product-master-v2/v2Experience.css';
  if(code.includes(sharedStyle)&&next.get(sharedStyle)==='d55f04aaf467fe3e103ca0729072c337b749622a7f41afbec191f6a05a4d6b15')
   selected.push({...fabricProfiles[0],id:'fabric-shared-style',paths:[sharedStyle]});
  const runtime='server/product-master/v2ProductionRuntime.ts';
  if(code.includes(runtime)&&code.includes(swatchSchema)&&migrations.includes('color-swatch')&&next.get(runtime)==='f712913c68412d599a2e0ded9f88da53f5f9cb6c6bdd12c7236378a73b33f37b')
   selected.push({id:'swatch-startup',paths:[runtime],specs:[controlSpec],unitFiles:[swatchTest],postBuildScripts:[]});
  const hooks=['scripts/fabric-workspace.mjs','scripts/fabric-workspace-local-helper.test.mjs'];
  if(hooks.every((file,i)=>code.includes(file)&&next.get(file)===['34b98a9a2b4234c8e5f4bcd0f7167132c5886d87a02afa1116a599b58a3fe3a2','a93ff7694bbd2cd7c16602f3f953944c192b7fe243aa234853d12b455e98c746'][i])&&selectedGovernance.some(c=>c.id==='fabric-ui-audit')){
   selected.push({id:'workspace-ui-hook',paths:hooks,specs:[],unitFiles:[],postBuildScripts:[]});
  }
 }
 // The first statement release also renames the bulk label. Bind shared entry
 // points to reviewed hashes. Future unrelated edits require a new review.
 const statementAdditions=[
  "server/order-v2/statement.test.ts",
  "server/product-master/statementSettingsSchema.ts",
  "src/components/document-product-selector/StatementView.tsx",
  "src/components/document-product-selector/statementData.ts",
  "src/components/document-product-selector/statementExcel.ts",
  "src/components/document-product-selector/statementPdf.ts",
  "src/components/document-product-selector/statementStyles.ts",
  "src/lib/statement.ts"
];
 const statementShared={
  "scripts/document-types-browser-qa.mjs": "b3780a90200790aa7ff0a4810a53e0a28e11b5c63faf8901bcc6c4549fc3286f",
  "scripts/document-ui-compact-browser-qa.mjs": "6a06dc1a07609dc09a77cf8cdff79cf86ca756d4248eb1fdfb3b08834c18acf7",
  "scripts/nine-ui-browser-qa.mjs": "ac7d3c80b7a19bbcd65870671a4abc21e26075d8420d4c74f0fd19212a420ab9",
  "server/order-v2/documentRoutes.ts": "0476471122f28b23fed9576099d77139438929bee48c63caa7bad473a0ea2958",
  "server/product-master/v2ProductionRuntime.ts": "0e07707d89bd7b36c29f7dc02407f849f245845e4be127aa36354ec6293371a9",
  "src/components/DocumentEditor.tsx": "21ebf7752b79cd83b258432267ed00515db88391f7d9ecd9680d484f31642330",
  "src/components/DocumentList.tsx": "9a77d528a5066fd526a90dac10ab16b1e233aec13f6ec9cebc20c86058375a37",
  "src/components/StatsDashboard.tsx": "a1a1f94adca4b8caa7036bd87476f0987204f55698a83cf01bbbf35bb459bb68",
  "src/components/product-master-v2/V2App.tsx": "724c5e772ab9dae719a1ebecbc1fb712bdc69566eeca7a4c9957e6195f4914c9",
  "src/components/product-master-v2/useV2Company.ts": "778ff3fbf07d1e68b0d3a588b705d6ed0cc0f93a173224559438ca1dfe77ac14",
  "src/components/product-master-v2/v2AppModel.ts": "ebd07f340a67ee67099d77e9e7f11932a4c55738c489217034e0036547246ad5",
  "src/lib/documentPrintModel.ts": "f8b2b726ecc206ba1f34b7a1d09f536e743a50368650806ad8cd665d927445ae",
  "src/product-master-v2-sandbox/readOnlyPages.tsx": "253b85e6c8392777b800ed961048afb7ec34727e52fa570f580a671df368e10a",
  "src/product-master-v2-workbench/main.tsx": "4ffa3a3a45323873f016244a6f648556d706004d3b0910806d56d32291c4b79f",
  "src/types.ts": "e8b209d082c480261ff825ce5fbd2bca4b42ca67dfb176e1a29602f1d5db7013"
};
 const statementUnits=[
  "server/order-v2/statement.test.ts",
  "server/documentExcel.test.ts",
  "server/documentPrintAdapter.test.ts",
  "server/order-v2/print.test.ts",
  "server/order-v2/orderQueries.test.ts",
  "src/lib/documentPrintModel.test.ts",
  "src/components/product-master-v2/useV2Company.test.ts",
  "src/components/product-master-v2/v2AppModel.test.ts",
  "server/product-master/v2ProductionHttp.test.ts",
  "server/product-master/v2Phase1BusinessAssembly.test.ts"
];
 const statementMigration=migrations.includes('statement-settings')&&statementAdditions.every(p=>next.has(p))&&code.includes('server/product-master/statementSettingsSchema.ts');
 if(statementMigration){
  const shared=Object.keys(statementShared).filter(p=>baselineReleaseId==='20261231t114102466-7b26e829'&&old.has(p)&&next.get(p)===statementShared[p]);
  selected.push({id:'statement-settings',paths:[...statementAdditions,...shared,...statementUnits],specs:[dashboardSpec,deleteSpec,'tests/ui/document-product-picker.spec.ts'],unitFiles:statementUnits,postBuildScripts:[queryQa,printQa]});
 }
 const priceMigration=code.includes(priceSchema)&&next.has(priceSchema)&&next.has(priceTest)&&migrations.includes('fabric-price');
 const sharedPricePaths=Object.keys(reviewedPriceShared).filter(p=>baselineReleaseId==='20261231t062948635-a829a6b0'&&code.includes(p)&&old.has(p)&&next.get(p)===reviewedPriceShared[p]);
 if(priceMigration){selected.push({id:'fabric-price',paths:[...fabricPricePaths,...sharedPricePaths],specs:['tests/ui/internal-fabric-design.spec.ts','tests/ui/internal-fabric-weight-unit.spec.ts'],unitFiles:[priceTest,'server/product-master/fabrics.test.ts','server/product-master/fabricCatalog.test.ts','server/product-master/catalogExport.test.ts','server/product-master/v2CatalogAssembly.test.ts','src/components/product-master-v2/FabricLibraryV2.test.ts','src/components/product-master-v2/FabricImportV2.test.ts','src/components/product-master-v2/uiExperience.test.ts'],postBuildScripts:[]});}
 const applied=selected.some(profile=>profile.id==='sample-selection-ui')
  ?selected.filter(profile=>!sampleSelectionLeafIds.has(profile.id)):selected;
 const productImages=selected.some(profile=>profile.id==='product-image-upload');
 const imageAssets=code.some(p=>imageAssetPaths.includes(p));
 const imageMigration=productImages&&migrations.includes('product-image-category-reuse');
 const productDeletion=selected.some(profile=>profile.id==='product-deletion');
 const colorMigration=code.includes(swatchSchema)&&next.has(swatchSchema)&&next.has(swatchTest)&&migrations.includes('color-swatch');
 const unmappedMigrations=migrations.filter(id=>
  !(statementMigration&&id==='statement-settings')&&!(colorMigration&&id==='color-swatch')&&!(priceMigration&&id==='fabric-price')&&
  !(exhibitionOnly&&themeMigration&&id==='miniapp-schema')&&
  !(imageMigration&&imageScopeMigrations.includes(id))&&!(productDeletion&&id===productDeletionMigration));
 const hasSharedImageSchema=code.some(p=>sharedImageSchema.includes(p));
 const fabricChecks=code.some(p=>/^(?:server\/product-master\/(?:schema|fabrics|fabricExcelImport|fabricExcelPreview|fabricNumberSchema)\.ts)$/.test(p))?fabricSchemaUnits:[];
 const tooling=code.filter(p=>releaseToolPaths.includes(p)||migrationToolPaths.includes(p));
 const toolingOnly=tooling.length===runtimeCode.length;
 // Registration may ship together with the next page edit. Keep the CLI's own checks mandatory.
 const queryRegistration=code.includes(queryQa)&&scopeRegistrationTools.every(p=>code.includes(p));
 const settingsRegistration=code.includes('src/components/CompanyProfileEditor.tsx')&&
  code.includes('src/components/product-master-v2/useV2Company.test.ts')&&
  scopeRegistrationTools.every(file=>code.includes(file));
 const useToolChecks=statementMigration||productImages||productDeletion||selected.some(profile=>profile.id==='pattern-library')||imageAssets||toolingOnly;
 const releaseChecks=[...(tooling.length?['node']:[]),...(tooling.some(p=>migrationToolPaths.includes(p))?['python']:[]),
  ...selectedGovernance.map(check=>check.id)];
 const base={version:1,rulesVersion:'fabric-browser-scope-v11',baselineReleaseId,candidateManifestSha256:sourceSha256,
  changedFiles,migrations,profiles:[],specs:[],unitFiles:fabricChecks,postBuildScripts:[],releaseChecks,
  priorities:priorities(),specialistChanges,...(packageImpact?{packageImpact}:{})};
 const sampleExcelScope=Object.entries(sampleExcelSortFiles);
 const scopeSelector='scripts/release/browser-validation.mjs';
 if(!fullUi&&!migrations.length&&!specialistChanges.length&&baselineReleaseId===sampleExcelSortBaseline&&
  code.length===sampleExcelScope.length+1&&code.includes(scopeSelector)&&old.has(scopeSelector)&&next.has(scopeSelector)&&
  sampleExcelScope.every(([file,digest])=>code.includes(file)&&old.has(file)&&next.get(file)===digest)){
  return {...base,mode:'none',reason:'sample-selection-excel-sort-no-ui-impact',profiles:['sample-selection-excel'],releaseChecks:[]};
 }
 if(customerHistoryHotfix){
  if(baselineReleaseId!==customerHistoryBaseline||migrations.length||fullUi||quickUi||
   customerHistoryFiles.some(p=>!code.includes(p))||
   code.some(p=>!old.has(p)||!next.has(p)||![...customerHistoryFiles,...customerHistoryToolFiles].includes(p)))
   throw Error('Customer history date hotfix requires its verified baseline and exact file scope');
  return {...base,mode:'none',reason:'customer-history-date-hotfix'};
 }
 const reviewedScope=reviewedQuickScopes.find(scope=>scope.baseline===baselineReleaseId);
 if(quickUi&&reviewedScope&&!migrations.length&&!fullUi){
  const reviewed=Object.entries(reviewedScope.files);
  const expected=[...reviewed.map(([p])=>p),...scopeRegistrationTools];
  const specs=sortedUnique([...smoke,...reviewedScope.specs]);
  if(code.length===expected.length&&expected.every(p=>code.includes(p))&&
     scopeRegistrationTools.every(p=>old.has(p)&&next.has(p))&&
     reviewed.every(([p,digest])=>next.get(p)===digest&&(reviewedScope.allowAddedFiles||old.has(p)))&&
     [...specs,...reviewedScope.unitFiles].every(p=>next.has(p))){
   return {...base,mode:'scoped',reason:reviewedScope.reason,profiles:[reviewedScope.profile],
    specs,unitFiles:sortedUnique(reviewedScope.unitFiles),priorities:priorities(releaseBasics,reviewedScope.specs)};
  }
 }
 // Let this registration ship with the reviewed print fix on its original verified baseline.
 const printRegistration=[printView,printQa,...scopeRegistrationTools];
 const registeringPrintScope=quickUi&&baselineReleaseId===printRegistrationBaseline&&
  code.length===printRegistration.length&&printRegistration.every(p=>code.includes(p));
 const sampleTileRelease=baselineReleaseId==='20261212t123231588-b2f0e241'&&code.includes(sampleTile)&&code.includes(sampleTileSpec);
 const queryApi=applied.some(profile=>profile.id==='document-query-api');
 const query=queryApi||applied.some(profile=>profile.id==='document-query');
 const dashboard=queryApi||applied.some(profile=>profile.id==='dashboard');
 const statementFlowActive=applied.some(profile=>profile.id==='statement-flow');
 const statementToolPaths=['scripts/release/cli.mjs','scripts/release/core.mjs','scripts/release/release.test.mjs',...scopeRegistrationTools];
 const statementOnlyImpact=!migrations.length&&statementFlowActive&&applied.every(p=>p.id==='statement-flow')&&runtimeCode.every(file=>statementToolPaths.includes(file)||statementLeafPaths.includes(file)||statementScopedShared.has(file));
 const dashboardAddition=file=>dashboard&&[ranking,dashboardUnits[0]].includes(file);
 const contractArea=file=>selectionContractUnitPaths.has(file)?'sample-selection-contract-unit':'registered-unit';
 const impact=code.map(file=>({file,areas:sortedUnique([
  ...(helperFiles.has(file)?['test-helper']:[]),
  ...(governancePaths.has(file)?['development-governance']:[]),
  ...(contractUnits.has(file)?[contractArea(file)]:[]),
  ...(query&&file===dashboardSpec?[queryApi?'document-query-api':'document-query']:[]),
  ...(dashboard&&(file===dashboardSpec||dashboardUnits.includes(file))?['dashboard']:[]),
  ...(sampleTileRelease&&sampleTileCompanions.has(file)&&sampleTileCompanions.get(file)===next.get(file)?['sample-selection-ui']:[]),
  ...applied.filter(profile=>profile.paths.includes(file)||
   profile.id==='sample-selection-ui'&&sampleSelectionPaths.has(file)).map(profile=>profile.id),
  ...(businessChange&&browserSpecs.includes(file)?['browser-coverage']:[]),
  ...(sampleUiChange&&file==='tests/ui/acceptance-layout.spec.ts'?['sample-selection-ui']:[]),
  ...(imageAssetPaths.includes(file)?['image-asset-ingestion']:[]),
  ...(useToolChecks&&tooling.includes(file)||statementOnlyImpact&&statementToolPaths.includes(file)&&old.has(file)&&next.has(file)?['release-tooling']:[]),
  ...(queryRegistration&&file==='scripts/release/cli.mjs'?['release-tooling']:[]),
  ...((settingsRegistration||sampleUiChange||dashboard||query||exhibitionOnly)&&scopeRegistrationTools.includes(file)?['release-tooling']:[]),
  ...(imageMigration&&(sharedImageSchema.includes(file)||fabricSchemaUnits.includes(file))?['product-image-schema']:[]),
  ...(registeringPrintScope&&scopeRegistrationTools.includes(file)?['document-print']:[]),
 ])}));
 const unmappedFiles=impact.filter(entry=>!entry.areas.length).map(entry=>entry.file);
 base.impact=impact;
 if(importReview.length)base.importReview=importReview;
 const knownAddition=p=>(statementMigration&&statementAdditions.includes(p))||(priceMigration&&[priceSchema,priceTest].includes(p))||fabricAdditions.has(p)||(p===exhibitionAsset&&exhibitionOnly&&code.includes(exhibitionPages[1]))||helperFiles.has(p)||(p===controlHelper&&code.includes(controlSpec)&&old.has(controlSpec))||
  (p===queryStyle&&code.includes(queryView)&&old.has(queryView))||governancePaths.has(p)||dashboardAddition(p)||productImagePaths.includes(p)||registeredPatternAdditions.includes(p)||registeredProductWorkspaceAdditions.includes(p)||p===productGridComponent||p===productGridSpec||[sampleReviewStyles,sampleTile,sampleTileSpec].includes(p);
 const unscopedChanges=code.filter(p=>!next.has(p)||!old.has(p)&&!knownAddition(p)&&p!==productDeletionSchema);
 const stylesheetOnly=runtimeCode.length>0&&runtimeCode.every(p=>/^src\/.*\.(?:css|scss|sass|less)$/i.test(p)&&old.has(p)&&next.has(p));
 const governanceMissing=sortedUnique(selectedGovernance.flatMap(check=>[...check.paths,
  ...check.commands.flatMap(command=>command.filter(arg=>arg.startsWith('scripts/')))]).filter(file=>!next.has(file)));
 const styleReview=stylesheetOnly&&!migrations.length&&!specialistChanges.length&&!unscopedChanges.length&&!governanceMissing.length;
 if(styleReview&&!fullUi)
   return {...base,mode:'none',reason:'stylesheet-only-visual-change',profiles:['stylesheet-visual-review'],specs:[],unitFiles:contractUnitFiles,postBuildScripts:[],releaseChecks};
  const imageNeighbors=productImages?[
  ...productImageSpecs.filter(file=>code.includes(file)),
  ...(code.includes('src/components/product-master-v2/PatternColorwayEditor.tsx')?[patternDimensionsSpec]:[]),
  ...(imageMigration||code.includes('server/product-master/productsV2.ts')?productCatalogSpecs:[]),
 ]:[];
 const editedBrowserSpecs=businessChange?[...browserSpecs,
  ...(sampleUiChange&&code.includes('tests/ui/acceptance-layout.spec.ts')?['tests/ui/acceptance-layout.spec.ts']:[])]:[];
 const affectedSpecs=sortedUnique([...helperSpecs,...applied.flatMap(p=>p.specs),...imageNeighbors,...editedBrowserSpecs,
  ...(code.includes(dashboardPreview)&&!statementScopedShared.has(dashboardPreview)?documentProductPickerWorkspaceSpecs:[])]);
 if(dashboard||query||statementFlowActive)base.requiredCases=[...(dashboard?dashboardCases:[]),...(query?queryCases:[]),...(statementFlowActive?[statementCase]:[])];
 const conflicts=affectedSpecs.filter(file=>specialistSpecs.includes(file));
 if(conflicts.length)throw Error('Browser validation: P2-only specialist registered as required P1: '+conflicts.join(', '));
 const specs=applied.length||affectedSpecs.length?sortedUnique([...smoke,...affectedSpecs]):[];
 const unitFiles=sortedUnique([...contractUnitFiles,...(code.includes('src/components/product-master-v2/ColorFilter.test.ts')||code.includes(swatchControl)&&next.has('src/components/product-master-v2/ColorFilter.test.ts')?['src/components/product-master-v2/ColorFilter.test.ts']:[]),...(code.includes(swatchSchema)||code.includes(swatchTest)?[swatchTest,'server/product-master/sharedTags.test.ts']:[]),...(code.some(file=>patternWritePaths.includes(file))?patternWriteUnits:[]),...applied.flatMap(p=>p.unitFiles),...(imageAssets?imageAssetChecks:[]),
  ...(code.includes(customerWorkspace)?[customerWorkspaceUnit]:[]),...fabricChecks]);
 const postBuildScripts=sortedUnique(applied.flatMap(p=>p.postBuildScripts));
 const required=[...specs,...unitFiles,...postBuildScripts];
 const missingChecks=sortedUnique([...required.filter(p=>!next.has(p)),...governanceMissing]);
 let result;
 if(unmappedMigrations.length)result={...base,mode:'review',reason:'unmapped-migrations',unmappedMigrations,unmappedFiles};
 else if(!code.length)result={...base,mode:'none',reason:specialistChanges.length?'browser-specialist-only':'no-code-changes'};
 else if(unscopedChanges.length)result={...base,mode:'review',reason:'added-or-removed-code',unscopedChanges,unmappedFiles};
 else if(unmappedFiles.length||hasSharedImageSchema&&!imageMigration)result={...base,mode:'review',reason:'unmapped-or-shared-code',unmappedFiles};
 else if(missingChecks.length)result={...base,mode:'review',reason:'missing-required-check',missingChecks};
 else if(!specs.length)result={...base,mode:'none',
  reason:!runtimeCode.length&&contractUnitFiles.length?'registered-unit-tests-only':!runtimeCode.length?'development-governance-only':imageAssets?'server-image-assets-only-no-ui-impact':'release-tooling-only',
  profiles:sortedUnique([...(imageAssets?['image-asset-ingestion']:[]),
   ...(!runtimeCode.length&&governancePaths.size?['development-governance']:[]),
   ...contractUnitFiles.map(contractArea)]),unitFiles};
 else result={...base,mode:'scoped',reason:'exact-registered-page-scope',profiles:sortedUnique(applied.length?applied.map(p=>p.id):imageAssets?['image-asset-ingestion']:[]),
  specs,unitFiles,postBuildScripts,priorities:priorities(releaseBasics,affectedSpecs)};
 if(!fullUi&&result.mode==='scoped'&&!migrations.length&&!specialistChanges.length&&statementOnlyImpact){
  const covered=runtimeCode.filter(file=>statementLeafPaths.includes(file)||statementScopedShared.has(file));
  result={...result,reason:'verified-statement-only-source-impact',caseFilter:true,caseSources:covered.map(file=>({file,cases:[statementCase]})),originalSpecs:result.specs,
   requiredCases:[statementCase],specs:sortedUnique([...smoke,deleteSpec]),priorities:priorities(releaseBasics,[deleteSpec])};
 }
 const components=runtimeCode.filter(file=>!releaseToolPaths.includes(file));
 if(!fullUi&&result.mode==='scoped'&&!migrations.length&&!specialistChanges.length&&components.length&&
    components.every(file=>patternCases.has(file))&&result.profiles.every(name=>name==='pattern-library')){
  const caseSources=components.map(file=>({file,cases:patternCases.get(file)}));
  const requiredCases=caseSources.flatMap(source=>source.cases);
  const files=sortedUnique(requiredCases.map(item=>item.file));
  result={...result,caseFilter:true,caseSources,originalSpecs:result.specs,requiredCases,
   specs:sortedUnique([...smoke,...files]),priorities:priorities(releaseBasics,files)};
 }
 // Actual Dec 28 product workspace release: shared upload and shared preview were reviewed
 // at these exact bytes. Other pattern maintenance cases (pagination, tags, dimensions,
 // deletion) are not affected by the upload-field event change. The changed upload spec
 // runs both cases. The batch QA independently checks the new create/media flow.
 const productReviewedInputs={
  [productWorkspaceRoot+'ImageUploadField.tsx']:'cb73e7e7ca7c0a36a63415febd2d5f013667e4f684fffc2e535c442e468b7649',
  [sharedProductPreview]:'272f72828447343ee515c95c2f5d1eeb06f94a3ec652977a211ab24b9bc2fc4a',
  [productImageSpec]:'8280a0fb15cbfc4b22f1ac3960e94300b01161e86c4308f0ca8bc2293671ae95'
 };
 const productExactPaths=new Set([...productWorkspacePaths,...productWorkspaceUnits,productBatchQa,
  productCatalogComponent,productWorkspaceRoot+'ProductCatalogV2.test.ts',
  productWorkspaceRoot+'ProductEditorV2.tsx',productWorkspaceRoot+'ProductEditorV2.test.ts',productWorkspaceRoot+'productEditorModel.ts',
  'server/product-master/productsV2.ts','server/product-master/productsV2.test.ts',...Object.keys(productReviewedInputs),...releaseToolPaths]);
 if(!fullUi&&result.mode==='scoped'&&!migrations.length&&!specialistChanges.length&&baselineReleaseId==='20261227t123133969-56b8f054'&&
    result.profiles.includes('product-workspace')&&Object.entries(productReviewedInputs).every(([file,digest])=>code.includes(file)&&next.get(file)===digest)&&
    code.every(file=>productExactPaths.has(file))){
  const bySpec={
   'product-image-grid':[
    ...[1440,360].map(w=>'产品库两种视图共用固定筛选栏，原图与产品资料对应 '+w+'px'),
    '后续批次失败保留已载入图块，重试后跨批浏览并可查看缺图产品',
    '产品图片点击遮罩关闭，编辑保存后短暂提示','关联货号直接进入指定产品详情','产品库色卡弹窗共用图块，原图逐层关闭并恢复焦点'],
   'catalog-number-sort':['product deletion links active samples and preserves order protection','product number sorts globally by master and numeric colorway, skips fabrics, resets pagination and clears'],
   'automatic-product-cards':['product and card lists omit manual creation and block deletion of a linked card'],
   'product-image-upload':['AC-06 and AC-07: same file survives upload, save and reopening in both product categories','AC-05: a TIFF named WebP displays the decoded server thumbnail in the colorway editor'],
   'pattern-visual-polish':['select image, show row progress, keep draft on failure, and retry the same file',...[1440,360].map(w=>'drop multiple images, preview and keep sibling drafts '+w)],
   'related-products':[...[1440,360].map(w=>'fabric tiles open the correct original and return to the same tile at '+w+'px')],
   'document-product-picker':[...[1440,360].map(w=>'单据选品看图、常驻筛选、右侧选用与取消 '+w+'px')],
   'scan-selection':['mobile scan toggles a whole tile once and saves the subset before detail preview'],
   'sample-product-tile':['sample tiles keep checks in the upper right, use regular product numbers and separate picking from detail preview'],
   'card-colorway-flow':['details default to image tiles and retain selection when switching to the card list on both screens']
  };
  const requiredCases=Object.entries(bySpec).flatMap(([spec,titles])=>titles.map(title=>({file:'tests/ui/'+spec+'.spec.ts',title})));
  const files=sortedUnique(requiredCases.map(item=>item.file));
  if(files.every(file=>next.has(file)))result={...result,caseFilter:true,originalSpecs:result.specs,requiredCases,
   specs:sortedUnique([...smoke,...files]),priorities:priorities(releaseBasics,files)};
 }
 // Only specialize after all missing-check, mapping and migration decisions.
 if(!fullUi&&result.mode==='scoped'&&!migrations.length&&!specialistChanges.length&&!helperFiles.size&&
    runtimeCode.includes('src/components/product-master-v2/PatternColorwayEditor.tsx')&&
    runtimeCode.every(file=>editorPaths.has(file)||releaseToolPaths.includes(file))&&
    result.profiles.every(name=>['pattern-library','product-image-upload'].includes(name))&&
    editorCases.every(item=>next.has(item.file))){
  const files=sortedUnique(editorCases.map(item=>item.file));
  result={...result,caseFilter:true,originalSpecs:result.specs,requiredCases:editorCases,specs:sortedUnique([...smoke,...files]),
   priorities:priorities(releaseBasics,files)};
 }
 // The Dec 31 candidate changes desktop rendering across existing modules, not backend business logic.
 // Preserve all unit checks, post-build checks, required query/dashboard cases and P0; exact titles replace broad spec-level selection.
 if(!fullUi&&result.mode==='scoped'&&baselineReleaseId==='20261230t123426289-9904cb12'&&!migrations.length&&!specialistChanges.length){
  const reviewed=Object.entries(desktopReviewInputs);
  const expected=[...reviewed.map(([file])=>file),...scopeRegistrationTools];
  if(code.length===expected.length&&expected.every(file=>code.includes(file))&&scopeRegistrationTools.every(file=>old.has(file)&&next.has(file))&&
     reviewed.every(([file,digest])=>next.get(file)===digest)&&desktopReviewCases.every(c=>next.has(c.file))){
   const requiredCases=[...new Map([...(result.requiredCases??[]),...desktopReviewCases].map(c=>[c.file+'\x00'+c.title,c])).values()];
   const files=sortedUnique(requiredCases.map(c=>c.file));
   result={...result,reason:'reviewed-desktop-incremental-cases',caseFilter:true,originalSpecs:result.specs,requiredCases,specs:sortedUnique([...smoke,...files]),priorities:priorities(releaseBasics,files)};
  }
 }
 // Missing impact evidence has no executable fallback, even with an explicit full flag.
 if(fullUi||result.mode==='review'){
  const review=result.mode==='review';
  const automaticReason=styleReview?'stylesheet-only-visual-change':result.reason;
  result={...result,mode:review?'review':'full',reason:review?automaticReason:'explicit-full-ui',automaticReason,
   unscopedChanges,unmappedFiles,unmappedMigrations,missingChecks,
   profiles:sortedUnique([...result.profiles,...applied.map(profile=>profile.id)]),unitFiles,postBuildScripts,
   requiredSpecs:affectedSpecs,specs:[],priorities:review?priorities():priorities(releaseBasics,'all-affected-and-extended')};
 }
 if(quickUi&&(result.mode==='review'||result.mode==='full'||!code.length))throw Error('--quick-ui requires a registered impact scope: '+JSON.stringify(result));

 return result;
}


// Direct case ownership is a reusable contract for a page/component, not a release-ID exception.
// Larger shared changes require reviewed per-file cases; candidate profiles never become execution scope by default.
const settingsCases=[
 '开单设置真实入口的标准边框、单图布局与操作',
 '开单设置和控件库单图及输入框实际样式一致',
 '开单设置必填校验、恢复预设及上传失败可以恢复',
 '开单设置360px上传与吸底按钮完整可达',
].map(title=>({file:'tests/ui/company-settings.spec.ts',title}));
const directCaseContracts=new Map([...patternCases,
 ...['src/components/CompanyProfileEditor.tsx','src/components/product-master-v2/useV2Company.test.ts','tests/ui/company-settings.spec.ts'].map(file=>[file,settingsCases])
]);
const nonBrowserAreas=new Set(['release-tooling','development-governance','registered-unit']);
const caseId=c=>c.file+'\0'+c.title;
const uniqueCases=cases=>[...new Map(cases.map(c=>[caseId(c),{file:c.file,title:c.title}])).values()];
export function regressionImpactFiles(plan){
 return (plan.impact??[]).filter(entry=>entry.areas.some(a=>!nonBrowserAreas.has(a))).map(entry=>entry.file).sort();
}
function exactReviewedCases(plan,sources,caseReview,context){
 const requiredCases=uniqueCases([...(plan.requiredCases??[]),...sources.flatMap(s=>s.cases)]);
 const known=new Set([...plan.specs,...profiles.flatMap(p=>p.specs)]),manifest=new Set(context.current.files.map(f=>f.path));
 if(!requiredCases.length||requiredCases.some(c=>!known.has(c.file)||!manifest.has(c.file)||specialistSpecs.includes(c.file)||releaseBasics.some(b=>caseId(b)===caseId(c))))
  throw Error('Reviewed scope requires known existing P1 cases; P0 is mandatory separately');
 const files=sortedUnique(requiredCases.map(c=>c.file));
 return {...plan,caseFilter:true,caseScopeStatus:'resolved',caseReview,caseSources:sources,originalSpecs:plan.originalSpecs??plan.specs,
  requiredCases,specs:sortedUnique([...smoke,...files]),priorities:priorities(releaseBasics,files)};
}
export function resolveRegressionScope(plan,context,manual){
 if(plan.mode!=='scoped'){
  if(manual)throw Error('A case review cannot override unresolved impact, full or no-browser scope');
  return plan;
 }
 if(plan.caseFilter){
  if(manual)throw Error('Existing exact case contract cannot be overridden by manual scope');
  return {...plan,caseScopeStatus:'resolved'};
 }
 const impacted=regressionImpactFiles(plan);
 const sourceIdentity=regressionSourceIdentity(context);
 if(manual){
  if(manual.version!==1||manual.baselineReleaseId!==context.baselineReleaseId||manual.sourceIdentity!==sourceIdentity||!Array.isArray(manual.decisions))
   throw Error('Case review is not bound to this exact baseline and candidate');
  const decisions=new Map();
  for(const d of manual.decisions){
   if(!impacted.includes(d.file)||decisions.has(d.file)||typeof d.reason!=='string'||d.reason.trim().length<12||
      !Array.isArray(d.cases)||!d.cases.length||d.cases.some(c=>typeof c.file!=='string'||typeof c.title!=='string'||!c.title.trim()))
    throw Error('Each impacted file requires its own case coverage and concrete reason: '+d.file);
   const titles=uniqueCases(d.cases);
   if(titles.length!==d.cases.length)throw Error('Duplicate reviewed case within '+d.file);
   if(d.file.startsWith('tests/ui/')&&d.file.endsWith('.spec.ts')&&!titles.some(c=>c.file===d.file))
    throw Error('Changed browser spec must keep its own reviewed case: '+d.file);
   // A direct registered contract cannot be silently weakened during review.
   for(const c of directCaseContracts.get(d.file)??[])
    if(!titles.some(a=>caseId(a)===caseId(c)))throw Error('Direct case contract omitted: '+c.title);
   decisions.set(d.file,{file:d.file,reason:d.reason.trim(),cases:titles});
  }
  if(impacted.some(f=>!decisions.has(f)))throw Error('Missing per-file impact decisions: '+impacted.filter(f=>!decisions.has(f)).join(', '));
  return exactReviewedCases(plan,impacted.map(f=>decisions.get(f)),{version:1,baselineReleaseId:context.baselineReleaseId,sourceIdentity,kind:'reviewed-case-scope'},context);
 }
 if(impacted.length&&impacted.every(f=>directCaseContracts.has(f))){
  return exactReviewedCases(plan,impacted.map(file=>({file,reason:'Direct reusable case contract',cases:directCaseContracts.get(file)})),
   {version:1,baselineReleaseId:context.baselineReleaseId,sourceIdentity,kind:'direct-case-contract'},context);
 }
 return {...plan,caseScopeStatus:'review-required',caseReviewTemplate:{version:1,baselineReleaseId:context.baselineReleaseId,sourceIdentity,
  decisions:impacted.map(file=>({file,reason:'',cases:directCaseContracts.get(file)??[]}))}};
}
export function readRegressionScope(root,file){
 if(!file)return undefined;
 if(!validRegressionScopePath(file))throw Error('Unsafe regression scope path');
 const base=path.resolve(root,'artifacts/release-scope-review'),full=path.resolve(root,file);
 if(path.dirname(full)!==base||!fs.statSync(full).isFile()||fs.lstatSync(full).isSymbolicLink()||
    path.dirname(fs.realpathSync(full))!==fs.realpathSync(base))throw Error('Invalid reviewed scope file');
 return JSON.parse(fs.readFileSync(full,'utf8'));
}
// Execution and discovery use exactly the same selection grammar.
export function browserSelectionArgs(plan){
 const args=['--grep-invert',tagPattern('@p2')];
 if(plan.mode==='scoped'){
  const affected=plan.priorities.p1.map(file=>path.basename(file));
  if(affected.some(file=>!/^[a-z0-9-]+[.]spec[.]ts$/.test(file)))throw Error('Browser validation: invalid affected spec name');
  const matches=plan.caseFilter?plan.requiredCases.map(item=>tagPattern(item.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))):
   affected.map(file=>tagPattern(file.replaceAll('.','[.]')));
  args.push('--grep',[tagPattern('@p0'),...matches].join('|'));
 }
 return args;
}
export function parseBrowserInventory(report,root){
 if(!report||!Array.isArray(report.suites)||!Array.isArray(report.errors)||report.errors.length||
   path.resolve(report.config?.rootDir??'')!==path.resolve(root,'tests/ui'))throw Error('Invalid Playwright discovery report');
 const cases=[];
 const visit=suites=>{for(const suite of suites??[]){
  for(const spec of suite.specs??[]){
   if(!Array.isArray(spec.tests)||spec.tests.length!==1||spec.tests[0].expectedStatus!=='passed')
    throw Error('List contains skipped, duplicate/project-multiplied or invalid case: '+spec.title);
   const file='tests/ui/'+String(spec.file).replaceAll('\\','/');
   if(!/^tests\/ui\/[a-zA-Z0-9_./-]+\.spec\.ts$/.test(file)||file.includes('..')||typeof spec.title!=='string'||!spec.title.trim())
    throw Error('Invalid listed browser case');
   if(spec.tags?.includes('p2'))throw Error('Specialist case cannot be part of release list');
   cases.push({file,title:spec.title,priority:spec.tags?.includes('p0')?'p0':'p1'});
  }visit(suite.suites);
 }};visit(report.suites);
 if(!cases.length||new Set(cases.map(caseId)).size!==cases.length)throw Error('Empty or duplicate browser case inventory');
 return cases;
}
export function discoverRegressionCases(plan,{root,execPath=process.execPath,discover=(exe,args)=>spawnSync(exe,args,{cwd:root,encoding:'utf8',timeout:30000,maxBuffer:20*1024*1024})}){
 if(!['scoped','full'].includes(plan.mode))return [];
 const args=['node_modules/@playwright/test/cli.js','test','--config=playwright.ui.config.ts','--list','--reporter=json',...browserSelectionArgs(plan),...plan.specs];
 const result=discover(execPath,args);
 if(result.error||result.status!==0)throw Error('Cannot discover exact browser cases before approval');
 const actual=parseBrowserInventory(JSON.parse(result.stdout),root);
 if(plan.caseFilter){
  const expected=[...releaseBasics.map(c=>({...c,priority:'p0'})),...plan.requiredCases.map(c=>({...c,priority:'p1'}))];
  if(actual.length!==expected.length||expected.some(c=>!actual.some(a=>caseId(a)===caseId(c)&&a.priority===c.priority)))
   throw Error('Discovered cases do not exactly match reviewed file/title/priority scope');
 }else if(releaseBasics.some(c=>!actual.some(a=>caseId(a)===caseId(c)&&a.priority==='p0'))){
  throw Error('Required public smoke missing from regression inventory');
 }
 return actual;
}


// A shared browser-input identity for developer receipts and release cases. All project
// source/fixture/runner inputs are conservative, but ports/run IDs are isolated transports.
// Git staging/commit metadata is deliberately excluded; file bytes are authoritative.
export function browserEvidenceInputKey(root){
 const listed=spawnSync('git',['ls-files','-co','--exclude-standard','-z','--','src','server','tests/ui','tools/ui-preview','scripts','package.json','package-lock.json','playwright.ui.config.ts','vite.config.ts','tsconfig.json','index.html'],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
 if(listed.status!==0)throw Error('Cannot bind browser evidence to current source');
 const files=sortedUnique(listed.stdout.split('\0').filter(Boolean));
 const sha=file=>fs.existsSync(path.resolve(root,file))?createHash('sha256').update(fs.readFileSync(path.resolve(root,file))).digest('hex'):null;
 for(const file of ['node_modules/.package-lock.json','node_modules/@playwright/test/package.json','node_modules/playwright-core/package.json','.env','.env.local','.env.production','.env.production.local'])files.push(file);
 const env=['NODE_OPTIONS','NODE_ENV','CI','TZ','PLAYWRIGHT_BROWSERS_PATH','FABRIC_UI_UX_SETTINGS_ONLY'].map(key=>[key,createHash('sha256').update(process.env[key]??'').digest('hex')]);
 const edge=path.join(process.env['ProgramFiles(x86)']??'', 'Microsoft/Edge/Application/msedge.exe');
 const browser=fs.existsSync(edge)?fs.statSync(edge).mtimeMs:null;
 return createHash('sha256').update(JSON.stringify({version:1,files:sortedUnique(files).map(file=>[file,sha(file)]),env,browser,node:process.version,platform:process.platform,arch:process.arch,
  timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,locale:Intl.DateTimeFormat().resolvedOptions().locale})).digest('hex');
}
export function parsePassedCaseEvidence(raw,root){
 let report;try{report=JSON.parse(raw)}catch{throw Error('Invalid raw browser evidence')}
 if(path.resolve(report.config?.rootDir??'')!==path.resolve(root,'tests/ui')||!report.stats||report.stats.expected<=0||report.stats.skipped!==0||
    report.stats.unexpected!==0||report.stats.flaky!==0||!Array.isArray(report.errors)||report.errors.length)throw Error('Browser evidence not clean or bound to this test root');
 const cases=[];
 const visit=suites=>{for(const suite of suites??[]){for(const spec of suite.specs??[]){
   if(spec.tags?.includes('p2')||!Array.isArray(spec.tests)||spec.tests.length!==1)throw Error('Invalid evidence case');
   const test=spec.tests[0],passed=test.results?.filter(r=>r.status==='passed');
   if(test.status!=='expected'||test.results?.length!==1||passed?.length!==1)throw Error('Case evidence failed, skipped or retried');
   const file='tests/ui/'+String(spec.file).replaceAll('\\','/');
   if(!/^tests\/ui\/[a-zA-Z0-9_./-]+\.spec\.ts$/.test(file)||file.includes('..')||typeof spec.title!=='string'||!spec.title.trim())throw Error('Invalid evidence case identity');
   cases.push({file,title:spec.title,priority:spec.tags?.includes('p0')?'p0':'p1',durationMs:passed[0].duration??null});
  }visit(suite.suites);}};visit(report.suites);
 if(cases.length!==report.stats.expected||new Set(cases.map(caseId)).size!==cases.length)throw Error('Browser evidence count or identity mismatch');
 return cases;
}
const caseEvidenceDir='artifacts/regression-case-evidence';
const evidenceHash=raw=>createHash('sha256').update(raw).digest('hex');
export function writeBrowserCaseEvidence(root,{inputKey,raw,expected,receiptKey}){
 if(inputKey!==browserEvidenceInputKey(root)||!/^[a-f0-9]{64}$/.test(receiptKey))throw Error('Browser evidence input drift or malformed receipt');
 const cases=parsePassedCaseEvidence(raw,root);
 if(cases.length!==expected.length||expected.some(c=>!cases.some(a=>caseId(a)===caseId(c))))throw Error('Browser evidence expected scope mismatch');
 const receipt='artifacts/fabric-ui-desktop/selfcheck/receipts/'+receiptKey+'.json',receiptSha256=evidenceHash(fs.readFileSync(path.join(root,receipt)));
 const rawSha256=evidenceHash(raw);
 const body={version:1,inputKey,rawSha256,receipt,receiptSha256,cases,raw};
 const record={...body,binding:evidenceHash(JSON.stringify([inputKey,rawSha256,receipt,receiptSha256,cases]))};
 const relative=caseEvidenceDir+'/'+inputKey+'.'+rawSha256+'.json',file=path.join(root,relative);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 if(fs.existsSync(file)){if(!isDeepStrictEqual(JSON.parse(fs.readFileSync(file,'utf8')),record))throw Error('Existing case evidence differs');}
 else fs.writeFileSync(file,JSON.stringify(record),{flag:'wx'});
 return relative;
}
export function reusableBrowserCases(root,plan,{inputKey=()=>browserEvidenceInputKey(root)}={}){
 // Only exact approved-case plans, never full/migration/specialist scope. Always run the two P0 contracts.
 if(plan.mode!=='scoped'||!plan.caseFilter||plan.migrations?.length||plan.specialistChanges?.length||!plan.regressionCases?.length)return [];
 const dir=path.join(root,caseEvidenceDir);
 if(!fs.existsSync(dir))return [];
 const key=inputKey(),available=new Map();
 for(const name of fs.readdirSync(dir).filter(n=>n.startsWith(key+'.')&&/^[a-f0-9]{64}\.[a-f0-9]{64}\.json$/.test(n)).sort()){
  const relative=caseEvidenceDir+'/'+name,bytes=fs.readFileSync(path.join(root,relative)),record=JSON.parse(bytes);
  if(record.version!==1||record.inputKey!==key||record.rawSha256!==evidenceHash(record.raw)||
     name!==key+'.'+record.rawSha256+'.json'||!/^artifacts\/fabric-ui-desktop\/selfcheck\/receipts\/[a-f0-9]{64}\.json$/.test(record.receipt)||
     record.binding!==evidenceHash(JSON.stringify([key,record.rawSha256,record.receipt,record.receiptSha256,record.cases])))
   throw Error('Corrupt browser case evidence: '+relative);
  const origin=fs.readFileSync(path.join(root,record.receipt));
  if(evidenceHash(origin)!==record.receiptSha256)throw Error('Browser case receipt changed: '+record.receipt);
  const parsed=JSON.parse(origin),{digest,...receiptBody}=parsed;
  if(digest!==evidenceHash(JSON.stringify(receiptBody))||record.receipt!==('artifacts/fabric-ui-desktop/selfcheck/receipts/'+receiptBody.key+'.json'))
   throw Error('Browser case origin receipt invalid');
  const cases=parsePassedCaseEvidence(record.raw,root),expected=receiptBody.result?.checked?.filter(c=>c.level==='page/cross-page')??[];
  if(!isDeepStrictEqual(cases,record.cases)||expected.length!==cases.length||expected.some(c=>!cases.some(a=>caseId(a)===caseId(c))))
   throw Error('Browser case evidence does not match original three-level receipt');
  for(const c of cases)if(c.priority==='p1'&&!available.has(caseId(c)))available.set(caseId(c),{...c,evidence:relative,evidenceSha256:evidenceHash(bytes),inputKey:key});
 }
 return plan.regressionCases.filter(c=>c.priority==='p1'&&available.has(caseId(c))).map(c=>available.get(caseId(c)));
}

export function runBrowserWithProgress(executable,args,{root,log,liveLog,env,timeout}){
 const output=fs.openSync(liveLog,'w');let result;
 try{result=spawnSync(executable,args,{cwd:root,env:{...process.env,...env},timeout,stdio:['ignore',output,output]});}
 finally{fs.closeSync(output);}
 if(result.error||result.status!==0)throw Error('Browser validation failed; inspect '+liveLog);
 return fs.readFileSync(log,'utf8');
}

// Source manifests change their Git metadata at commit time. Bind actual bytes and the
// complete selection, including case titles and order, instead of the mutable envelope.
export function candidateCheckKey(plan,inputs){
 const {candidateManifestSha256,regressionApproval,...selection}=plan;
 return createHash('sha256').update(JSON.stringify({version:1,selection,inputs})).digest('hex');
}
const digestReport=raw=>createHash('sha256').update(raw).digest('hex');
export function candidateChecks(plan,options,{selfTest=false,cache,keyFor}){
 const eligible=plan.mode==='scoped'&&!plan.migrations?.length&&!plan.specialistChanges?.length;
 if(!eligible){
  if(!selfTest)return executeBrowserValidation(plan,options);
  if(plan.mode==='none')return {mode:'none',executed:false,passed:0,reason:plan.reason};
  throw Error('Self-test requires a resolved local scope without migration or specialist changes');
 }
 const key=keyFor(),started=Date.now();
 const proofPath=path.join(cache,key+'.json');
 let proof;
 if(fs.existsSync(proofPath)){
  const saved=JSON.parse(fs.readFileSync(proofPath,'utf8'));
  if(saved.key!==key||saved.sha256!==digestReport(saved.raw)||!isDeepStrictEqual(saved.unitFiles,plan.unitFiles)||
     saved.binding!==digestReport(JSON.stringify([key,saved.sha256,saved.command,saved.at,saved.durationMs])))throw Error('Self-test evidence damaged: '+key);
  proof=saved;
 }
 let raw;
 const run=(exe,args,opts)=>{
  if(opts.label!=='uiBrowserTests')return options.run(exe,args,opts);
  raw=proof?proof.raw:options.run(exe,args,opts);
  return raw;
 };
 // A cached report passes through the very same Playwright parser and coverage assertions.
 const result=executeBrowserValidation(plan,{...options,run,selfTest,reuseUnits:Boolean(proof)});
 if((proof||selfTest)&&keyFor()!==key)throw Error('Self-test inputs changed during validation');
 if(proof){
  if(!isDeepStrictEqual(result.passedCases,proof.passedCases)||result.skipped||result.passed!==result.passedCases.length)
   throw Error('Self-test coverage mismatch');
  const {command,...validated}=result;
  return {...validated,executed:false,reused:true,selfTest:{key,sha256:proof.sha256,at:proof.at,
   durationMs:proof.durationMs,command:proof.command,units:plan.unitFiles.length}};
 }
 if(!selfTest)return {reuseReason:'no-matching-self-test',...result};
 if(result.skipped||result.passed!==result.passedCases.length)throw Error('Incomplete self-test cannot be reused');
 const record={key,unitFiles:plan.unitFiles,at:new Date().toISOString(),durationMs:Date.now()-started,sha256:digestReport(raw),
  command:result.command,passedCases:result.passedCases,raw};
 record.binding=digestReport(JSON.stringify([key,record.sha256,record.command,record.at,record.durationMs]));
 fs.mkdirSync(cache,{recursive:true});
 const temp=proofPath+'.'+process.pid+'.next';
 fs.writeFileSync(temp,JSON.stringify(record),{flag:'wx'});
 fs.renameSync(temp,proofPath);
 return {...result,selfTest:{key,sha256:record.sha256,at:record.at,durationMs:record.durationMs}};
}

export function stageSourceInputs(plan,name,inputs){
 // Only reviewed, standalone QA entry points may vary independently.
 const keys={...inputs};
 for(const file of [queryQa,productBatchQa,printQa,'scripts/release/targeted-fabric-ui.mjs'])
  if(file!==name&&plan.postBuildScripts.includes(file))delete keys[file];
 return keys;
}

// Each receipt points to the immutable original log. Never chain a replay as a fresh pass.
export function prepareStages({dir,cache,keyFor}){
 const id=path.basename(dir),receipts=[];
 function open(name,log){
  const key=keyFor(name),file=path.join(cache,key+'.json'),filename=path.basename(log);
  let prior,raw;
  try{
   const {record,binding}=JSON.parse(fs.readFileSync(file,'utf8'));
   if(binding===digestReport(JSON.stringify(record))&&record.key===key&&record.name===name&&
      record.filename===filename&&record.status==='passed'&&/^[a-z0-9-]+$/.test(record.id)&&record.id!==id){
    const from=path.join(path.dirname(dir),record.id);
    const progress=JSON.parse(fs.readFileSync(path.join(from,'prepare-progress.json'),'utf8'));
    if(progress.id===record.id&&progress.status==='failed'&&!fs.existsSync(path.join(from,'run.json'))){
     const text=fs.readFileSync(path.join(from,filename),'utf8');
     if(text&&digestReport(text)===record.sha256){prior=record;raw=text;}
    }
   }
  }catch(error){
   if(error.code!=='ENOENT'&&!(error instanceof SyntaxError||error instanceof TypeError))throw error;
  }
  const start=Date.now();
  return {raw,finish(){
   if(keyFor(name)!==key)throw Error('Release stage inputs changed: '+name);
   if(prior)fs.writeFileSync(log,raw,{flag:'wx'});
   const text=fs.readFileSync(log,'utf8');
   const record=prior??{key,id,name,filename,status:'passed',sha256:digestReport(text),durationMs:Date.now()-start};
   if(!text||digestReport(text)!==record.sha256)throw Error('Missing or changed release log: '+name);
   if(!prior){
    fs.mkdirSync(cache,{recursive:true});
    const temp=file+'.'+id+'.next';
    fs.writeFileSync(temp,JSON.stringify({record,binding:digestReport(JSON.stringify(record))}),{flag:'wx'});
    fs.renameSync(temp,file);
   }
   receipts.push({...record,reused:Boolean(prior)});
   fs.writeFileSync(path.join(dir,'stage-results.json'),JSON.stringify(receipts,null,2));
   return record;
  }};
 }
 return {open,receipts};
}

function validateFocusedLog(script,text){
 const lines=text.split(/\r?\n/);
 const reports=lines.flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
 if(script===productBatchQa&&lines.filter(line=>line.startsWith('PASS ')).length>=9)return;
 if(script===queryQa&&reports.some(r=>r?.checks>=30&&r.report&&r.screens?.length))return;
 if(script===printQa&&reports.some(r=>r?.passed>0&&r.checks?.length===r.passed&&r.errors?.length===0))return;
 if(script==='scripts/release/targeted-fabric-ui.mjs'&&[390,1440].every(w=>reports.some(r=>r?.width===w&&r.result==='passed')))return;
 throw Error('Incomplete focused browser results: '+script);
}

export function executeBrowserValidation(plan,{root,dir,execPath=process.execPath,run,buildCandidate=()=>{},selfTest=false,reuseUnits=false,stages}){
 if(Array.isArray(plan.regressionCases)&&(plan.regressionCases.length||plan.unitFiles?.length||plan.postBuildScripts?.length||plan.releaseChecks?.length)&&!plan.regressionApproval)
  throw Error('Regression execution has no confirmed scope binding');
 if(plan.missingChecks?.length)throw Error('Browser validation: missing required checks: '+plan.missingChecks.join(', '));
 if(plan.mode==='review')throw Error('Browser validation: unresolved change impact: '+plan.reason);
 if(!['full','scoped','none'].includes(plan.mode))throw Error('Browser validation: invalid mode');
 if(!selfTest){
  if(plan.releaseChecks?.includes('node'))run(execPath,['--test','scripts/release/release.test.mjs','scripts/release/browser-validation.test.mjs'],
   {log:path.join(dir,'release-scope-check.log'),label:'releaseScopeCheck'});
  if(plan.releaseChecks?.includes('python'))run('python',['scripts/release/remote_test.py'],
   {log:path.join(dir,'release-remote-check.log'),label:'releaseRemoteCheck'});
  const governanceUnitFiles=new Set();
  const governanceCommands=new Map();
  for(const check of governanceChecks)if(plan.releaseChecks?.includes(check.id)){
   for(const args of check.commands){
    if(args[0]==='--test')args.slice(1).forEach(file=>governanceUnitFiles.add(file));
    else governanceCommands.set(JSON.stringify(args),args);
   }
  }
  for(const [index,args] of [...governanceCommands.values()].entries())run(execPath,args,
   {log:path.join(dir,'governance-check-'+index+'.log'),label:'developmentGovernanceCheck'});
  if(governanceUnitFiles.size)run(execPath,['--test',...sortedUnique(governanceUnitFiles)],
   {log:path.join(dir,'governance-unit.log'),label:'developmentGovernanceCheck'});
 }
 if(plan.unitFiles.length&&!reuseUnits)run(execPath,['scripts/run-ts-tests.mjs',...plan.unitFiles],
  {log:path.join(dir,'ui-focused-unit.log'),label:'uiFocusedUnit'});
 buildCandidate();
 const resumable=plan.mode==='scoped'&&!selfTest?stages:null;
 if(!selfTest)for(const [index,script] of (plan.postBuildScripts??[]).entries()){
  const argv=script===queryQa?[script,'--release']:[script];
  const log=path.join(dir,index?'ui-focused-browser-'+index+'.log':'ui-focused-browser.log');
  const stage=resumable?.open(script,log);
  if(!stage?.raw)run(execPath,argv,{log,timeout:60000,label:'uiFocusedBrowser'});
  if(stage){
   validateFocusedLog(script,stage.raw??fs.readFileSync(log,'utf8'));
   stage.finish();
  }
 }
 const completed={unitFiles:plan.unitFiles,releaseChecks:selfTest?[]:plan.releaseChecks??[]};
 if(plan.mode==='none')return {mode:'none',passed:0,skipped:0,executed:false,...completed};
 const approvedPlan=plan, reused=plan.reusableBrowserCases??[];
 if(reused.length){
  if(!isDeepStrictEqual(reused,reusableBrowserCases(root,plan)))throw Error('Confirmed reusable case proof changed; re-plan and obtain fresh approval before executing replacements');
  const remaining=plan.requiredCases.filter(c=>!reused.some(a=>caseId(a)===caseId(c)));
  const files=sortedUnique(remaining.map(c=>c.file));
  plan={...plan,requiredCases:remaining,specs:sortedUnique([...smoke,...files]),priorities:priorities(releaseBasics,files),
   regressionCases:plan.regressionCases.filter(c=>!reused.some(a=>caseId(a)===caseId(c)))};
 }
 const runId=path.basename(dir);
 const port=54000+createHash('sha256').update(runId).digest().readUInt16BE(0)%8000;
 const args=['node_modules/@playwright/test/cli.js','test','--config=playwright.ui.config.ts',
  '--output',path.join(dir,'ui-browser-output'),plan.mode==='scoped'&&plan.specs.length>=10?'--max-failures=3':'--max-failures=1',...browserSelectionArgs(plan)];
 // Each spec retains serial ordering and an isolated browser context. Only parallelize large scoped plans.
 if(plan.mode==='scoped'&&plan.specs.length>=20)args.push('--workers=4');
 args.push('--reporter=line,json',...plan.specs);
 const log=path.join(dir,'ui-browser-tests.log');
 const scopedMinutes=Math.min(25,Math.max(10,plan.specs.length));
 const timeout=(plan.mode==='full'?45:scopedMinutes)*60_000;
 const main=!reuseUnits&&resumable?.open('playwright',log);
 const output=main?.raw??run(execPath,args,{log,liveLog:path.join(dir,'ui-browser-progress.log'),
  env:{PLAYWRIGHT_JSON_OUTPUT_FILE:log,FABRIC_UI_UX_RUN_ID:runId,FABRIC_UI_UX_PORT:String(port)},timeout,label:'uiBrowserTests'});
 let report;try{report=JSON.parse(output);}catch{throw Error('Browser validation: malformed Playwright JSON report');}
 if(!report.stats||!Number.isInteger(report.stats.expected)||report.stats.expected<=0||
    !Number.isInteger(report.stats.skipped)||report.stats.skipped<0||report.stats.unexpected!==0||report.stats.flaky!==0||
    !Array.isArray(report.errors)||report.errors.length)throw Error('Browser validation: failed, flaky or zero passing tests');
 const rootDir=path.resolve(root,'tests/ui');
 if(path.resolve(report.config?.rootDir??'')!==rootDir)throw Error('Browser validation: wrong test root');
 const passedFiles=new Set(),passedBasics=new Set(),passedAffectedFiles=new Set();
 const passedCases=[];
 const pendingCases=new Set(plan.requiredCases??[]);
 const requiredFiles=plan.mode==='scoped'?plan.priorities.p1:(plan.requiredSpecs??[]);
 const affectedFiles=new Set(requiredFiles.map(file=>path.resolve(root,file)));
 const visit=suites=>{for(const suite of suites??[]){
  for(const spec of suite.specs??[]){
   if(!spec.tests?.some(t=>t.status==='expected'&&t.results?.some(r=>r.status==='passed')))continue;
   const file=path.resolve(rootDir,spec.file);
   passedFiles.add(file);
   const passed=spec.tests.filter(t=>t.status==='expected').flatMap(t=>t.results.filter(r=>r.status==='passed'));
   for(const result of passed)passedCases.push({file:path.relative(root,file).replaceAll('\\','/'),title:spec.title,
    priority:spec.tags?.includes('p0')?'p0':'p1',durationMs:result.duration??null});
   if(spec.tags?.includes('p0')){
    const basic=releaseBasics.find(test=>path.resolve(root,test.file)===file&&test.title===spec.title);
    if(!basic)throw Error('Browser validation: unregistered P0 test '+spec.title);
    passedBasics.add(basic.file);
   }else{
    if(plan.mode==='scoped'&&!affectedFiles.has(file))throw Error('Browser validation: out-of-scope test '+spec.title);
    passedAffectedFiles.add(file);
    const match=[...pendingCases].find(item=>file===path.resolve(root,item.file)&&spec.title===item.title);
    if(plan.caseFilter&&!match)throw Error('Browser validation: extra or duplicate case '+spec.title);
    pendingCases.delete(match);
   }
   if(spec.tags?.includes('p2'))throw Error('Browser validation: specialist test ran during release '+spec.title);
  }
  visit(suite.suites);
 }};visit(report.suites);
 if(releaseBasics.some(test=>!passedBasics.has(test.file)))
  throw Error('Browser validation: required P0 test omitted or not passed');
 if(pendingCases.size)throw Error('Browser validation: required case not passed: '+[...pendingCases].map(item=>item.title).join(', '));
 if([...affectedFiles].some(file=>!passedAffectedFiles.has(file)))
  throw Error('Browser validation: affected P1 spec omitted or has no passing P1 test');
 if(!passedFiles.size||plan.specs.some(p=>!passedFiles.has(path.resolve(root,p))))
  throw Error('Browser validation: required spec omitted or has no passing test');
 if(plan.caseFilter&&(report.stats.skipped!==0||report.stats.expected!==passedCases.length||
    passedCases.length!==releaseBasics.length+plan.requiredCases.length))
  throw Error('Browser validation: case count mismatch or skipped cases');
 if(plan.regressionCases&&(report.stats.skipped||passedCases.length!==plan.regressionCases.length||
    plan.regressionCases.some(c=>!passedCases.some(a=>caseId(a)===caseId(c)&&a.priority===c.priority))))
  throw Error('Browser validation: actual results differ from user-confirmed scope');
 if(main&&(report.stats.skipped||passedCases.length!==report.stats.expected))
  throw Error('Incomplete release browser report');
 if(main&&!main.raw&&fs.readFileSync(log,'utf8')!==output)throw Error('Browser log drift');
 const origin=main?main.finish():null;
 const combinedCases=[...passedCases,...reused.map(({file,title,priority,durationMs})=>({file,title,priority,durationMs}))];
 if(approvedPlan.regressionCases&&(combinedCases.length!==approvedPlan.regressionCases.length||
    approvedPlan.regressionCases.some(c=>!combinedCases.some(a=>caseId(a)===caseId(c)&&a.priority===c.priority))))
  throw Error('Combined new and reused cases differ from approved regression scope');
 return {mode:plan.mode,executed:!main?.raw,
  ...(main?.raw?{reused:true,reuseReason:'verified-preparation',reusedFromRelease:origin.id}:{}),
  ...(resumable?{stages:resumable.receipts}:{}),passedCases:combinedCases,passed:report.stats.expected+reused.length,skipped:report.stats.skipped,...completed,
  ...(reused.length?{reusableBrowserCases:reused,reusedCasesCount:main?.raw?combinedCases.length:reused.length,executedCasesCount:main?.raw?0:passedCases.length,reuseReason:main?.raw?'verified-preparation':'verified-developer-cases'}:{}),
  passedByPriority:{p0:passedBasics.size,p1:report.stats.expected+reused.length-passedBasics.size},
  command:{executable:execPath,args},passedFiles:sortedUnique([...passedFiles].map(p=>path.relative(root,p).replaceAll('\\','/')).concat(reused.map(c=>c.file)))};
}
