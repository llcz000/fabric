import sharp from 'sharp';
import {createImageReadCache} from '../image-assets/readCache';
import {workWatermarkMark} from './workWatermarkMark';

const widths={detail:1600,view:960,'detail-thumb':240,cover:640,thumb:320,theme:800} as const;
export type WorkImageSize=keyof typeof widths;

export function createWorkImages(){
 const read=createImageReadCache(32*1024*1024,10*60*1000,(body:Buffer)=>body.length);
 const cacheKey=(revision:string,size:WorkImageSize)=>revision+':'+size;
 const transform=(revision:string,size:WorkImageSize,readImage:()=>Promise<Buffer>)=>read(cacheKey(revision,size),async()=>{
   const source=await readImage();
   const image=sharp(source,{limitInputPixels:40_000_000}).autoOrient();
   const watermark=size==='detail'||size==='view'||size==='detail-thumb';
   const limit=widths[size];
   image.resize({width:limit,height:size==='theme'?1050:limit,fit:'inside',withoutEnlargement:true});
   if(watermark){
    // Measure the resized image so the mark is positioned in its actual output pixels.
    const {data,info:{width,height,channels}}=await image.raw().toBuffer({resolveWithObject:true});
    const shortEdge=Math.min(width,height);
    const inset=Math.floor(shortEdge*.075);
    const mark=await sharp(workWatermarkMark).resize(Math.max(1,Math.round(shortEdge*.34)))
     .png().toBuffer({resolveWithObject:true});
    return sharp(data,{raw:{width,height,channels}}).composite([{input:mark.data,left:width-mark.info.width-inset,top:height-mark.info.height-inset}])
     .webp({quality:size==='detail'?85:82}).toBuffer();
   }
   return image.webp({quality:size==='theme'?82:80}).toBuffer();
 });
 return Object.assign(transform,{get:(revision:string,size:WorkImageSize)=>read.get(cacheKey(revision,size))});
}
