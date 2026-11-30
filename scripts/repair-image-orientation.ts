import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import COS from 'cos-nodejs-sdk-v5';
import { config } from 'dotenv';
import { createPool, type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import sharp from 'sharp';
import { CosStorageAdapter, type CosSdkBoundary } from '../server/image-assets/cosStorage';
import { getAssetPolicy } from '../server/image-assets/policy';
import { generateImageVariants, type ProcessedVariant } from '../server/image-assets/processor';
import { assetObjectKey, type StorageAdapter } from '../server/image-assets/storage';
import { validateImageBuffer } from '../server/image-assets/validator';

interface Candidate extends RowDataPacket {
 id: string;
 sha256: string;
 originalKey: string;
 originalBytes: number;
 originalMime: string;
 displayKey: string;
 displayBytes: number;
 thumbnailKey: string;
 thumbnailBytes: number;
}

const digest=(body:Buffer)=>createHash('sha256').update(body).digest('hex');

function derivativeKey(candidate:Candidate,variant:ProcessedVariant){
 const key=assetObjectKey(candidate.sha256,variant.variant,variant.extension);
 return key.replace(/\.webp$/,`-oriented-${digest(variant.body)}.webp`);
}

async function prepare(candidate:Candidate,storage:StorageAdapter){
 const policy=getAssetPolicy('product_image');
 const original=await storage.read(candidate.originalKey,policy.maxBytes);
 const {orientation}=await sharp(original,{limitInputPixels:policy.maxPixels}).metadata();
 if(!orientation||orientation===1)return [];
 const info=await validateImageBuffer(original,{mime:candidate.originalMime,byteSize:original.length},policy);
 if(info.sha256!==candidate.sha256||original.length!==Number(candidate.originalBytes))throw Error('Stored original does not match its recorded source');
 const variants=await generateImageVariants(original,info,{...policy,variants:['display','thumbnail']});
 const changes=[];
 for(const variant of variants){
  const display=variant.variant==='display';
  const oldKey=display?candidate.displayKey:candidate.thumbnailKey;
  const oldBytes=Number(display?candidate.displayBytes:candidate.thumbnailBytes);
  const newKey=derivativeKey(candidate,variant);
  if(oldKey===newKey&&oldBytes===variant.byteSize)continue;
  const previous=await storage.read(oldKey,policy.maxBytes);
  if(previous.equals(variant.body))continue;
  changes.push({variant,oldKey,oldBytes,newKey,orientation});
 }
 return changes;
}

async function applyRepair(pool:Pool,storage:StorageAdapter,candidate:Candidate,changes:Awaited<ReturnType<typeof prepare>>){
 for(const {variant,newKey} of changes){
  if(!await storage.exists(newKey))await storage.put(newKey,variant.body,variant.mime);
  const stored=await storage.read(newKey,variant.byteSize);
  if(!stored.equals(variant.body))throw Error('New image variant failed readback');
 }
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [ready]=await conn.execute<RowDataPacket[]>("SELECT id FROM image_assets WHERE id=? AND sha256=? AND status='ready' FOR UPDATE",
   [candidate.id,candidate.sha256]);
  if(!ready.length)throw Error('Image status changed during repair');
  for(const {variant,oldKey,oldBytes,newKey} of changes){
   const [result]=await conn.execute<ResultSetHeader>(
    'UPDATE image_asset_variants SET object_key=?,mime=?,byte_size=?,width=?,height=? WHERE asset_id=? AND variant=? AND object_key=? AND byte_size=?',
    [newKey,variant.mime,variant.byteSize,variant.width,variant.height,candidate.id,variant.variant,oldKey,oldBytes]);
   if(result.affectedRows!==1)throw Error('Image variant changed during repair');
  }
  await conn.commit();
 }catch(error){
  await conn.rollback();
  throw error;
 }finally{
  conn.release();
 }
}

async function main(){
 const {values}=parseArgs({options:{
  product:{type:'string'},all:{type:'boolean'},after:{type:'string',default:''},limit:{type:'string',default:'50'},apply:{type:'boolean'},
 }});
 const limit=Number(values.limit);
 if(Boolean(values.product)===Boolean(values.all)||!Number.isInteger(limit)||limit<1||limit>100||!/^[-a-f0-9]{0,36}$/i.test(values.after))
  throw Error('Use --product <product number> or --all, with optional --after <asset ID>, --limit 1–100 and --apply');
 config({quiet:true});
 const {DB_HOST:host,DB_USER:user,DB_PASSWORD:password,DB_DATABASE:database,DB_PORT:port,
  COS_BUCKET:bucket,COS_REGION:region,COS_SECRET_ID:SecretId,COS_SECRET_KEY:SecretKey}=process.env;
 if(!host||!user||password===undefined||!database||!bucket||!region||!SecretId||!SecretKey)throw Error('MySQL and COS configuration is required');
 const pool=createPool({host,user,password,database,port:port?Number(port):3306,connectionLimit:2});
 const sdk=new COS({SecretId,SecretKey,Timeout:15000});
 const storage=new CosStorageAdapter({bucket,region},sdk as unknown as CosSdkBoundary);
 try{
  const [candidates]=await pool.query<Candidate[]>(`
   SELECT a.id,a.sha256,o.object_key originalKey,o.byte_size originalBytes,o.mime originalMime,
    d.object_key displayKey,d.byte_size displayBytes,t.object_key thumbnailKey,t.byte_size thumbnailBytes
   FROM image_assets a
   JOIN image_asset_variants o ON o.asset_id=a.id AND o.variant='original'
   JOIN image_asset_variants d ON d.asset_id=a.id AND d.variant='display'
   JOIN image_asset_variants t ON t.asset_id=a.id AND t.variant='thumbnail'
   WHERE a.id>? AND a.purpose='product_image' AND a.status='ready' AND a.storage_provider='cos'
     AND (? IS NULL OR EXISTS(SELECT 1 FROM v2_product_image_assets l JOIN v2_products p ON p.id=l.product_id
       WHERE l.asset_id=a.id AND l.deleted_at IS NULL AND p.product_no=?))
   ORDER BY a.id LIMIT ?`,[values.after,values.product??null,values.product??null,limit]);
  let changed=0,failed=0;
  for(const candidate of candidates){
   try{
    const changes=await prepare(candidate,storage);
    if(!changes.length)continue;
    if(values.apply)await applyRepair(pool,storage,candidate,changes);
    changed++;
    console.log(JSON.stringify({asset:candidate.id,orientation:changes[0].orientation,
     variants:changes.map(({variant})=>({name:variant.variant,width:variant.width,height:variant.height}))}));
   }catch(error){
    failed++;
    console.error(JSON.stringify({asset:candidate.id,error:error instanceof Error?error.message:'Image repair failed'}));
   }
  }
  console.log(JSON.stringify({mode:values.apply?'applied':'dry-run',scanned:candidates.length,changed,failed,
   nextAfter:candidates.length===limit?candidates.at(-1)?.id:null}));
  if(failed)process.exitCode=1;
 }finally{
  await pool.end();
 }
}

void main().catch(error=>{
 console.error(error instanceof Error?error.message:'Image repair failed');
 process.exitCode=1;
});
