import sharp from 'sharp';
import {workWatermarkMark} from './workWatermarkMark';

export type WorkImageSize='detail'|'cover'|'thumb';
const maxBytes=32*1024*1024;
const ttlMs=10*60*1000;

export function createWorkImages(){
 const cache=new Map<string,{body:Buffer;expires:number}>();
 const pending=new Map<string,Promise<Buffer>>();
 let bytes=0;

 return async function workImage(assetId:string,size:WorkImageSize,readImage:()=>Promise<Buffer>){
  const key=assetId+':'+size;
  const cached=cache.get(key);
  if(cached){
   cache.delete(key);
   if(cached.expires>Date.now()){
    cache.set(key,cached);
    return cached.body;
   }
   bytes-=cached.body.length;
  }
  const existing=pending.get(key);
  if(existing)return existing;

  const task=(async()=>{
   const source=await readImage();
   const image=sharp(source,{limitInputPixels:40_000_000}).autoOrient();
   if(size==='detail'){
    const {width,height}=(await image.metadata()).autoOrient;
    const shortEdge=Math.min(width,height);
    const inset=Math.floor(shortEdge*.075);
    const mark=await sharp(workWatermarkMark).resize(Math.max(1,Math.round(shortEdge*.34)))
     .png().toBuffer({resolveWithObject:true});
    image.composite([{input:mark.data,left:width-mark.info.width-inset,top:height-mark.info.height-inset}]);
   }else{
    const limit=size==='cover'?640:320;
    image.resize({width:limit,height:limit,fit:'inside',withoutEnlargement:true});
   }
   const body=await image.webp({quality:size==='detail'?85:80}).toBuffer();
   while(bytes+body.length>maxBytes&&cache.size){
    const oldest=cache.keys().next().value!;
    bytes-=cache.get(oldest)!.body.length;
    cache.delete(oldest);
   }
   if(body.length<=maxBytes){
    cache.set(key,{body,expires:Date.now()+ttlMs});
    bytes+=body.length;
   }
   return body;
  })();
  pending.set(key,task);
  try{return await task;}
  finally{pending.delete(key);}
 };
}
