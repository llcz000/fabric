import {verifyColorSwatchSchema} from './colorSwatchSchema';
import {verifySampleContactIdentitySchema} from '../customer-samples/sessionContactIdentitySchema';
import {verifySampleContactSchema} from '../customer-samples/sessionContactSchema';
import {verifySampleCardReviewSchema} from '../customer-samples/sessionCardReviewSchema';
import {verifyPatternNumberReuseSchema} from './patternNumberReuseSchema';
import {verifyPatternDeletionSchema} from './patternDeletionSchema';
import {verifyPatternDimensionsSchema} from './patternDimensionsSchema';
import {verifyModelGallerySchema} from './modelGallerySchema';
import {verifyFabricDeletionSchema} from './fabricDeletionSchema';
import {prepareCustomerRuntime} from '../customers/runtime';
import express,{Router} from 'express';
import path from 'node:path';
import mysql from 'mysql2/promise';
import {z} from 'zod';
import {createV2BusinessRoutes} from './v2CatalogAssembly';
import {createPinnedV2Database,resolveV2ProductionTarget,type V2ProductionTarget} from './v2ProductionTarget';
import {verifyV2ProductionSchema} from './v2ProductionMigration';
import {verifyV2DocumentSupportSchema} from '../order-v2/documentSupportSchema';
import {createV2ProductionHttpApp} from './v2ProductionHttp';
import {requireV2Principal} from '../access/middleware';
import type {AppPrincipal} from '../access/types';
import type {Pool} from '../order-v2/lines';
import {createMiniappRouters,miniappConfig} from '../miniapp/routes';
import {verifyMiniappTables} from '../miniapp/schemaContract';
import {createImageAssetRuntime} from '../image-assets/runtime';
import {startV2ImageProcessor} from './v2ImageProcessor';
import {createImageAssetRouter} from '../image-assets/routes';
import {createCompanyImageRouter,describeCompanyImages,readCompanyImageForExport,omitCompanyLegacyImageValues,type CompanyImageRuntime} from '../image-assets/companyImages';
import type {V2DocumentOutputDependencies} from '../order-v2/documentRoutes';
import {readLegacyImage} from '../image-assets/legacySource';
import {getAssetPolicy} from '../image-assets/policy';
import COS from 'cos-nodejs-sdk-v5';
import {CosStorageAdapter,type CosSdkBoundary} from '../image-assets/cosStorage';
import {createV2InventoryRouter} from './v2Inventory';
import {createFrontendStaticRouter} from '../frontendStatic';
import {companyExportImage} from '../order-v2/companyExportImage';
import type {CompanyImageRole} from '../../src/lib/companyImageRoles';
import {verifyV2DocumentAuditSchema} from '../order-v2/documentAuditSchema';
import {createPatternShareRuntime} from '../customer-share/patternShareRuntime';
import {verifySessionLifecycleSchema} from '../customer-samples/sessionLifecycleSchema';

export async function createV2ProductionRouter(pool:Pool,target:V2ProductionTarget,output?:V2DocumentOutputDependencies,miniappAssignee?:string){
 const baseDb=createPinnedV2Database(pool,target);
 let db=baseDb;
 // This is SELECT only. No bootstrap, automatic ALTER, guessed owner or JSON fallback.
 await verifyV2ProductionSchema(db,target.database);
 await verifyV2DocumentSupportSchema(db);
 await verifyV2DocumentAuditSchema(db);
 await verifySessionLifecycleSchema(db);
 await verifySampleCardReviewSchema(db);
 await verifySampleContactSchema(db);
 await verifySampleContactIdentitySchema(db);
 await verifyFabricDeletionSchema(db);
 await verifyPatternDeletionSchema(db);
 await verifyPatternDimensionsSchema(db);
 await verifyColorSwatchSchema(db);
 await verifyModelGallerySchema(db);
 await verifyPatternNumberReuseSchema(db,true);
 const customers=await prepareCustomerRuntime(baseDb,target);db=customers.pool;
 const routes=createV2BusinessRoutes(db,db,output,{unavailable:customers.unavailable,miniappAssignee});
 return {routes,db};
}

export async function startV2ProductionServer(){
 const target=resolveV2ProductionTarget(process.env);if(!target)throw Error('V2 production target required');
 const miniapp=miniappConfig(process.env);
 if(process.env.ASSET_STORAGE_PROVIDER!=='cos'||process.env.IMAGE_ASSETS_ENABLED!=='true')throw Error('V2 production requires configured private COS');
 const pool=mysql.createPool({host:process.env.DB_HOST??'localhost',port:Number(process.env.DB_PORT??3306),
  user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:target.database,connectionLimit:10,
  dateStrings:true,supportBigNumbers:true,bigNumberStrings:true});
 try{
  const {routes,db}=await createV2ProductionRouter(pool,target,{
   loadCurrentCompany:()=>loadCompany(),
   async loadImages(current){
    const descriptions=await describeCompanyImages(current,{...companyRuntime,miniappContactEnabled:false}),images:NonNullable<import('../documentExcel').DocumentWorkbookInput['images']>={};
    for(const role of ['brand_logo','wechat_qr','alipay_qr'] as const){
     if(!descriptions[role])continue;const image=await readCompanyImageForExport(current,companyRuntime,role);
     if(!image)throw Error('Current company image unavailable');images[role]=await companyExportImage(image);
    }
    return images;
   }
  },miniapp?.assignee);
  const assets=createImageAssetRuntime({env:{...process.env,COMPANY_IMAGE_ASSETS_ENABLED:'true',PRODUCT_IMAGE_ASSETS_ENABLED:'true'},mysqlPool:db});
  if(!assets.service||!assets.worker)throw Error('V2 media unavailable');
  const extras=Router(),authenticate=requireV2Principal(db);
  routes.get('/miniapp-capability',authenticate,(_req,res)=>{res.json({enabled:Boolean(miniapp)});});
  if(miniapp){
   if(!db.customerProfilesEnabled)throw Error('Miniapp requires customer profiles');
   await verifyMiniappTables(db);
   const miniappRouters=createMiniappRouters({...miniapp,db,pool:db,authenticate,assetService:assets.service});
   extras.use('/api/public/miniapp',miniappRouters.publicRoutes);
   routes.use('/miniapp',miniappRouters.staffRoutes);
  }
  const sharing=await createPatternShareRuntime(db,db,target,assets.service,process.env);
 routes.get('/pattern-sharing',authenticate,(_req,res)=>{res.set('Cache-Control','no-store').json({enabled:Boolean(sharing),productsEnabled:sharing?.productsEnabled===true,cardsEnabled:sharing?.cardsEnabled===true});});
 if(sharing){routes.use(sharing.privateRouter);extras.use('/api/public/patterns',sharing.publicRouter);if(sharing.productPublicRouter)extras.use('/api/public/products',sharing.productPublicRouter);if(sharing.cardPublicRouter)extras.use('/api/public/cards',sharing.cardPublicRouter);if(sharing.cardScanPublicRouter)extras.use('/api/public/card-scans',sharing.cardScanPublicRouter);}
  extras.use('/api/image-assets',authenticate,createImageAssetRouter(assets,(_req,res)=>'v2:'+(res.locals.principal as AppPrincipal).userId));
  const loadCompany=async()=>{
   const [data]=await db.query('SELECT * FROM company_config WHERE id=1 LIMIT 1');
   if(!Array.isArray(data)||data.length!==1)throw Error('Current company settings unavailable');
   return data[0] as Record<string,unknown>;
  };
  const companyRuntime:CompanyImageRuntime={enabled:true,miniappContactEnabled:Boolean(miniapp),service:assets.service,
   async findAssociation(role){const [data]=await db.query('SELECT asset_id FROM company_image_assets WHERE company_id=1 AND role=?',[role]);return Array.isArray(data)&&data[0]?String(data[0].asset_id):null;},
   getCompany:loadCompany,
   readLegacy:source=>readLegacyImage(source,{maxBytes:getAssetPolicy('company_logo').maxBytes,localRoot:path.join(process.cwd(),'uploads'),
    cos:{config:{bucket:process.env.COS_BUCKET!,region:process.env.COS_REGION!},storage:new CosStorageAdapter({bucket:process.env.COS_BUCKET!,region:process.env.COS_REGION!},new COS({SecretId:process.env.COS_SECRET_ID!,SecretKey:process.env.COS_SECRET_KEY!}) as unknown as CosSdkBoundary)}})
  };
  const company=Router();company.use(authenticate);
  company.use('/images',createCompanyImageRouter(companyRuntime));
  company.get('/',async(_req,res)=>{
   try{
    const values=await loadCompany();
    const [publicContact]=miniapp?await db.query(`SELECT m.contact_name AS contactName,m.mobile,m.wechat,n.introduction FROM company_config c
      LEFT JOIN miniapp_company_contact m ON m.id=c.id LEFT JOIN miniapp_company_intro n ON n.id=c.id WHERE c.id=1`):[[]];
    const miniappContact=miniapp&&Array.isArray(publicContact)?publicContact[0]:undefined;
    const unavailableImageRoles:CompanyImageRole[]=[];
    const images=await describeCompanyImages(values,companyRuntime,role=>unavailableImageRoles.push(role));
    res.set('Cache-Control','no-store').json({...values,miniappContact,images,unavailableImageRoles});
   }
   catch{res.status(503).json({error:'Current company settings unavailable'});}
  });
  const companyFields=z.object({company_name:z.string().min(1).max(100),brand_name:z.string().max(50),address:z.string().max(200),phone:z.string().max(20),default_terms:z.string().max(16000),deposit_terms:z.string().max(16000),issuer_label:z.string().min(1).max(100),receiver_label:z.string().min(1).max(100),
   statement_settings:z.object({title:z.string().trim().max(60),accountName:z.string().trim().max(100),bank:z.string().trim().max(100),account:z.string().trim().max(48),contact:z.string().trim().max(32),mobile:z.string().trim().max(24),note:z.string().trim().max(120)}).strict().optional(),
   miniappContact:z.object({contactName:z.string().trim().max(50),mobile:z.string().trim().regex(/^(?:\+?\d[\d ()-]{5,20}\d)?$/),wechat:z.string().trim().max(80),introduction:z.string().trim().max(600).optional()}).strict().optional()}).strict();
  company.post('/',express.json({limit:'64kb'}),async(req,res)=>{
   const parsed=companyFields.safeParse(omitCompanyLegacyImageValues(req.body,true));
   if(!parsed.success||(!miniapp&&parsed.data.miniappContact)){res.status(400).json({error:'Invalid company configuration'});return;}
   try{
    const v=parsed.data;
    if(v.statement_settings&&res.locals.principal.role!=='admin'){res.status(403).json({error:'Admin required'});return;}
    const update='UPDATE company_config SET company_name=?,brand_name=?,address=?,phone=?,default_terms=?,deposit_terms=?,issuer_label=?,receiver_label=?'+(v.statement_settings?',statement_settings=?':'')+' WHERE id=1';
    const fields=[v.company_name,v.brand_name,v.address,v.phone,v.default_terms,v.deposit_terms,v.issuer_label,v.receiver_label];
    if(v.statement_settings)fields.push(JSON.stringify(v.statement_settings));
    if(!v.miniappContact)await db.query(update,fields);
    else{
     const tx=await db.getConnection();
     try{
      await tx.beginTransaction();
      await tx.query(update,fields);
      const {contactName,mobile,wechat,introduction}=v.miniappContact;
      await tx.query(`INSERT INTO miniapp_company_contact (id,contact_name,mobile,wechat) VALUES (1,?,?,?)
       ON DUPLICATE KEY UPDATE contact_name=?,mobile=?,wechat=?`,[contactName,mobile,wechat,contactName,mobile,wechat]);
      if(introduction!==undefined)await tx.query('INSERT INTO miniapp_company_intro (id,introduction) VALUES (1,?) ON DUPLICATE KEY UPDATE introduction=?',[introduction,introduction]);
      await tx.commit();
     }catch(error){await tx.rollback();throw error;}
     finally{tx.release();}
    }
    res.json({success:true});
   }
   catch{res.status(503).json({error:'Company settings unavailable'});}
  });
  extras.use('/api/company',company);
  extras.use('/api/inventory',createV2InventoryRouter(db));
  const app=createV2ProductionHttpApp(routes,async()=>{await db.query('SELECT 1');return true;},extras);
 app.use(createFrontendStaticRouter(path.join(process.cwd(),'dist'),{allowPatternShare:Boolean(sharing),allowProductShare:sharing?.productsEnabled===true,allowCardShare:sharing?.cardsEnabled===true}));
  app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
   if(res.headersSent){res.end();return;}
   const status=error&&typeof error==='object'?(error as {status?:unknown}).status:undefined;
   res.status(status===400?400:status===413?413:503).json({error:'V2 request unavailable'});
  });
  const server=app.listen(Number(process.env.PORT??3000),process.env.HOST??'127.0.0.1');
  await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const stopWorker=startV2ImageProcessor(assets.worker);
  let closing=false;const stop=()=>{if(closing)return;closing=true;stopWorker();server.close(()=>void pool.end());};
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
  console.log('[V2] Production runtime ready; MySQL identity/schema verified; legacy APIs disabled');
 }catch{await pool.end();throw Error('V2 production startup refused; verify configuration and schema');}
}
