const {media}=require('../../lib/transport');
const effectKind={key:'effect',title:'成衣效果图'};
const imageKinds=[{key:'display',title:'面料大图'},{key:'detail',title:'面料细节'},effectKind];
const spotlightKinds=[imageKinds[1],imageKinds[0],effectKind];
function enrich(work){return {...work,cover:media(work.cover)};}
function imageSize(url,size){return url?url+(url.includes('?')?'&':'?')+'size='+size:'';}
function sampleThumbnail(color){
 const path=color.display?.find(Boolean)||color.detail?.find(Boolean)||color.effect?.find(Boolean);
 return imageSize(path&&(path.startsWith('https://')||path.startsWith('http://')?path:media(path)),'thumb');
}
function coverColorIndex(work,summary){
 const index=work.colors.findIndex(color=>color.id===(summary.coverProductId||work.coverProductId)||
  [...color.display,...color.effect].some(src=>media(src)===summary.cover));
 return index>=0?index:Math.max(0,work.colors.findIndex(color=>color.display.length));
}
function colorView(work,index){
 const color=work.colors[index];
 const sections=imageKinds.map(kind=>{
  const images=color[kind.key].map(media);
  return {...kind,images,previews:images.map(url=>imageSize(url,'view'))};
 }).filter(kind=>kind.images.length);
 return {color,colorIndex:index,sections};
}
function comparisonMember(work,color){
 return {productId:color.id,productNo:color.productNo,cardId:work.id,cardNo:work.cardNo,patternNo:work.patternNo,colorNo:color.no,shortNo:color.shortNo,
  fabricId:work.fabricId,fabricName:work.fabricName,composition:work.composition,weight:work.weight,weightUnit:work.weightUnit,
  available:color.available,photos:{display:color.display[0]||null,detail:color.detail[0]||null}};
}

function withColorNumbers(work){
 const colors=work.colors.map(item=>{
  const no=Number(item.no);
  const shortNo=Number.isInteger(no)&&no>0?String(no).padStart(2,'0'):item.productNo;
  return {...item,shortNo};
 });
 return {...work,colors};
}
module.exports={withColorNumbers,imageKinds,spotlightKinds,effectKind,enrich,imageSize,sampleThumbnail,coverColorIndex,colorView,comparisonMember};
