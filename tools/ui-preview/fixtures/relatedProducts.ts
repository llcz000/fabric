import type {CatalogProduct} from '../../../src/components/product-master-v2/catalogModel';
let failed=false,imageFailed=false;
const previewOrderReferences=new Set(['1']);
export function markPreviewProductOrdered(id:string){previewOrderReferences.add(id);}
export function hasPreviewProductOrder(id:string){return previewOrderReferences.has(id);}
export const relatedImageId=(masterId:string)=>'a1111111-1111-4111-8111-'+masterId.padStart(12,'0');
export async function relatedProductImagesPreview(init?:RequestInit):Promise<Response>{
 if(location.search.includes('linkedImageError')&&!imageFailed){imageFailed=true;return new Response('',{status:503});}
 const requests=JSON.parse(String(init?.body)).requests;
 return Response.json({results:requests.map((r:{assetId:string;variant:string})=>({...r,url:location.search.includes('workspace=1')?'https://fabric-related-fixture.invalid/'+r.assetId+'?sample='+(Number(r.assetId.slice(-1))%2?'a':'b'):'https://fabric-related-fixture.invalid/'+(r.variant==='original'?'original/':'')+r.assetId+'.svg'}))});
}
export async function relatedProductsPreview(url:URL,init?:RequestInit):Promise<Response>{
 if(location.search.includes('linkedDelay'))await new Promise(resolve=>setTimeout(resolve,400));
 if(location.search.includes('linkedError')&&!failed){failed=true;return new Response('',{status:503});}
 const colorway=url.searchParams.get('colorwayId');
 const pattern=url.searchParams.get('masterId')??(colorway?colorway.slice(0,-2):null);
 const fabric=url.searchParams.get('fabricId');
 const catalogGrid=location.search.includes('catalogGrid=1')&&fabric==='1';
 const patternFixtureCount=location.search.includes('grid-review')?2:21;
 // A card lookup must return the same product IDs and card membership as the catalog.
 const cardLookup=catalogGrid&&!!pattern;
 let total=cardLookup?72:pattern?(pattern==='76'?patternFixtureCount:0):fabric==='1'?(catalogGrid?72:location.search.includes('linkedMany=1')?55:5):fabric==='2'?2:0;
 const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||20);
 if(offset>0&&location.search.includes('linkedNextError=1')&&!failed){failed=true;return new Response('',{status:503});}
 let items:CatalogProduct[]=Array.from({length:total},(_,i)=>{
  const masterId=cardLookup?String(76-i):pattern||String(76-i),masterNo='G'+masterId.padStart(4,'0');
  const fabricId=fabric||String(i+1),fabricNo=fabricId==='1'?'F018':fabricId==='2'?'F032':'F'+fabricId.padStart(3,'0');
  return {id:String(i+1),productNo:masterNo+'-1-'+fabricNo,masterId,masterNo,colorwayNo:1,
   patternColorwayId:colorway??String(Number(masterId)*100+1),fabricId,fabricNo,
   fabricName:fabricId==='2'||catalogGrid&&i%2===1?'高密棉麻':'轻薄印花雪纺',composition:fabricId==='2'?'棉 65% / 亚麻 35%':'聚酯纤维 100%',
   weightValue:fabricId==='2'?16.5:80,weightUnit:fabricId==='2'?'mm':'gsm',widthCm:fabricId==='2'?148:145,
   fabricRemark:'适合裙装、衬衫',remark:'这是产品备注，不应充当面料备注',
   isActive:true,isAvailableForSampling:true,masterActive:true,colorwayActive:true,fabricActive:true,isSelectable:true,
   rowVersion:'1',patternImageAssetId:location.search.includes('linkedImages=1')&&i!==4?relatedImageId(masterId):null,topicTags:[],colorTags:[],
   imageCounts:{fabricDisplay:0,detail:0,aiEffect:0},totalImages:0,
   hasOrderReference:previewOrderReferences.has(String(i+1)),
   ...(catalogGrid?{sampleCard:i%3===0?{id:String(i+1),cardNo:masterNo+'-F018',isActive:true,needsReprint:false}:null}:
    location.search.includes('orderStatusReview=1')?{sampleCard:i===0?{id:'76',cardNo:'G0076-F018',isActive:true,needsReprint:true}:null}:{})};
 });
 if(location.search.includes('sorting=1')){
  const template=items[0];
  const numbers=[8,15,100,...Array.from({length:35},(_,i)=>i+1).filter(n=>n!==8&&n!==15)];
  items=numbers.flatMap((number,index)=>[2,10].flatMap((colorwayNo,colorIndex)=>['F999','F001'].map((fabricNo,fabricIndex)=>{
   const masterNo='G'+number,id=String(index*4+colorIndex*2+fabricIndex+1);
   return {...template,id,masterId:String(number),masterNo,colorwayNo,fabricId:String(fabricIndex+1),fabricNo,
    patternColorwayId:String(number*100+colorwayNo),productNo:masterNo+'-'+colorwayNo+'-'+fabricNo,
    hasOrderReference:previewOrderReferences.has(id)};
  })));
 }
 const query=(url.searchParams.get('productNo')??'').toLowerCase();
 const fabricName=(url.searchParams.get('fabricName')??'').toLowerCase();
 const cardAssociation=url.searchParams.get('cardAssociation');
 const productId=url.searchParams.get('productId');
 const orderStatus=url.searchParams.get('orderStatus');
 items=items.filter(item=>(!cardLookup||item.masterId===pattern)&&(!productId||item.id===productId)&&item.productNo.toLowerCase().includes(query)&&
  item.fabricName.toLowerCase().includes(fabricName)&&
  (cardAssociation==='linked'?!!item.sampleCard:cardAssociation==='unlinked'?!item.sampleCard:true)&&
  (orderStatus==='ordered'?item.hasOrderReference:orderStatus==='unordered'?!item.hasOrderReference:true));
 total=items.length;
 const sort=url.searchParams.get('sort');
 if(sort==='numberAsc'||sort==='numberDesc'){
  const direction=sort==='numberAsc'?1:-1;
  items.sort((a,b)=>direction*(Number(a.masterNo.slice(1))-Number(b.masterNo.slice(1))||a.colorwayNo-b.colorwayNo||Number(a.id)-Number(b.id)));
 }
 if(location.search.includes('linkedMismatch')&&items[0])items[0].masterId='999';
 return Response.json({items:items.slice(offset,offset+limit),total,limit,offset});
}
