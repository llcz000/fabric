import {createHmac,timingSafeEqual} from 'node:crypto';
import {Router,json,type Request,type Response,type RequestHandler} from 'express';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import type {AppPrincipal} from '../access/types';
import type {SamplePool,SampleTx} from '../customer-samples/scanRepository';
import type {ImageAssetService} from '../image-assets/service';
import {lockSelectionIdentity} from '../customer-samples/sessionManual';
import {customerScope} from '../customers/access';
import {createMiniappCatalog,featuredColors,fetchRows,listInput,stableId,type MiniappMediaKind} from './catalog';
import {createMiniappOrders,editInput,matchInput,miniappError,MiniappError,profileInput,startInput,submitInput} from './orders';
import {createMiniappSpotlights,spotlightInput} from './spotlights';
import {createWorkImages} from './workImages';
import {verifyMiniappTables} from './schemaContract';
import {CONTACT_COMPANY_IMAGE_ROLES} from '../../src/lib/companyImageRoles';

const pageInput=z.coerce.number().int().min(1).max(500).default(1);
const coverInput=z.object({id:stableId.optional(),title:z.string().trim().min(1).max(80),description:z.string().trim().max(160).default(''),coverAssetId:z.string().uuid(),sortOrder:z.number().int().min(0).max(10000),active:z.boolean()}).strict();
const exhibitInput=z.object({themeId:stableId.nullable(),featured:z.boolean(),sortOrder:z.number().int().min(0).max(10000),featuredProductId:stableId.nullable().optional()}).strict();
const featureLimit=z.object({featuredLimit:z.number().int().min(0).max(100)}).strict();
const wxaResponse=z.object({openid:z.string().min(1).max(128)});
type Options={db:Pick<SampleTx,'query'>;pool:SamplePool;assetService:Pick<ImageAssetService,'readContent'>;
 authenticate:RequestHandler;key:Buffer;appId:string;appSecret:string;assignee:string;fetch?:typeof fetch};
const endpoint=(handler:(req:Request,res:Response)=>Promise<void>):RequestHandler=>(req,res)=>{
 void handler(req,res).catch(error=>{
  if(res.headersSent){res.end();return;}
  const result=miniappError(error);
  res.status(result.status).json({error:result.code,...(result.products.length?{productIds:result.products}:{})});
 });
};
function parse<T>(schema:z.ZodType<T>,value:unknown):T{
 const result=schema.safeParse(value);
 if(!result.success)throw new MiniappError(400,'invalid_input');
 return result.data;
}
export function createMiniappAuth(key:Buffer,clock=()=>Date.now()){
 const mac=(body:string)=>createHmac('sha256',key).update('fabric:miniapp:account:'+body).digest('base64url');
 return {
  ownerKey:(openid:string)=>createHmac('sha256',key).update('fabric:miniapp:openid:'+openid).digest('hex'),
  issue:(id:string)=>{
   const body=id+'.'+Math.floor(clock()/1000+7*24*3600);
   return body+'.'+mac(body);
  },
  verify:(header:string|undefined)=>{
   const match=header?.match(/^Bearer ([1-9][0-9]{0,19})\.([0-9]{10,12})\.([A-Za-z0-9_-]{43})$/);
   if(!match||Number(match[2])*1000<=clock()||!stableId.safeParse(match[1]).success
    ||!timingSafeEqual(Buffer.from(match[3]),Buffer.from(mac(match[1]+'.'+match[2]))))
    throw new MiniappError(401,'login_required');
   return match[1];
  }
 };
}
export function createMiniappRouters(options:Options){
 const {db,pool,assetService,authenticate,key,assignee}=options;
 const catalog=createMiniappCatalog(db,key),orders=createMiniappOrders(pool,assignee),auth=createMiniappAuth(key);
 const spotlights=createMiniappSpotlights(catalog.workPhoto);
 const publicRoutes=Router(),staffRoutes=Router();
 const noStore:RequestHandler=(_req,res,next)=>{res.set('Cache-Control','no-store');next();};
 const customer=(req:Request)=>auth.verify(req.get('Authorization'));
 const actor=(res:Response)=>res.locals.principal as AppPrincipal;
 const accountBody=json({limit:'32kb'});
 const validId=(value:unknown)=>parse(stableId,value);
 const workImage=createWorkImages();
 const photo=(kind:MiniappMediaKind)=>endpoint(async(req,res)=>{
  const id=validId(req.params.id);
  const imageId=kind==='theme'?undefined:validId(req.params.imageId);
  const assetId=await catalog.media(kind,id,req.params.sig,imageId);
  if(!assetId)throw new MiniappError(404,'not_found');
  const size=kind==='cover'?'cover':req.query.size==='thumb'?'thumb':'detail';
  const readPhoto=async()=>{
   const thumbnail=kind==='work'&&size==='thumb';
   const image=await assetService.readContent(assetId,thumbnail?'thumbnail':'display','public-card-display')
    .catch(error=>{if(!thumbnail)throw error;return assetService.readContent(assetId,'display','public-card-display');});
   if(!['image/webp','image/png','image/jpeg'].includes(image.mime)||image.byteSize>5242880)throw new MiniappError(404,'not_found');
   return image;
  };
  let image;
  try{
   image=kind==='theme'?await readPhoto():{
    mime:'image/webp',body:await workImage(assetId,size,async()=>(await readPhoto()).body)
   };
  }
  catch{throw new MiniappError(404,'not_found');}
  if(await catalog.media(kind,id,req.params.sig,imageId)!==assetId)throw new MiniappError(404,'not_found');
  res.type(image.mime).send(image.body);
 });
 publicRoutes.use(noStore);
 const contactCodeRoles={wechat:CONTACT_COMPANY_IMAGE_ROLES[0],xiaohongshu:CONTACT_COMPANY_IMAGE_ROLES[1]} as const;
 const contactCodes=()=>fetchRows(db,`SELECT i.role,i.asset_id FROM company_image_assets i
  JOIN image_assets a ON a.id=i.asset_id AND a.status='ready' AND a.purpose='company_qr'
  WHERE i.company_id=1 AND i.role IN (?,?) AND NOT EXISTS (
   SELECT 1 FROM company_image_assets private_image WHERE private_image.company_id=i.company_id AND private_image.asset_id=i.asset_id
    AND private_image.role IN ('brand_logo','wechat_qr','alipay_qr'))`,Object.values(contactCodeRoles));
 publicRoutes.get('/company-contact',endpoint(async(_req,res)=>{
  const [[row],codes]=await Promise.all([fetchRows(db,`SELECT c.company_name,c.phone,c.address,m.contact_name,m.mobile,n.introduction
   FROM company_config c LEFT JOIN miniapp_company_contact m ON m.id=c.id LEFT JOIN miniapp_company_intro n ON n.id=c.id WHERE c.id=1`),contactCodes()]);
  if(!row)throw new MiniappError(404,'not_found');
  const text=(value:unknown)=>typeof value==='string'?value.trim():'';
  const codeUrl=(channel:keyof typeof contactCodeRoles)=>codes.some(code=>code.role===contactCodeRoles[channel])?'/company-contact/code/'+channel:null;
  res.json({companyName:text(row.company_name),contactName:text(row.contact_name),phone:text(row.mobile)||text(row.phone),
   address:text(row.address),introduction:text(row.introduction),wechatQr:codeUrl('wechat'),xiaohongshuQr:codeUrl('xiaohongshu')});
 }));
 publicRoutes.get('/company-contact/code/:channel',endpoint(async(req,res)=>{
  const channel=parse(z.enum(['wechat','xiaohongshu']),req.params.channel);
  const asset=(await contactCodes()).find(code=>code.role===contactCodeRoles[channel]);
  if(!asset)throw new MiniappError(404,'not_found');
  const image=await assetService.readContent(String(asset.asset_id),'original','public-company-contact').catch(()=>null);
  if(!image||!['image/png','image/jpeg','image/webp','image/gif'].includes(image.mime)||image.byteSize>2*1024*1024||
    !(await contactCodes()).some(code=>code.role===asset.role&&code.asset_id===asset.asset_id))throw new MiniappError(404,'not_found');
  res.set('X-Content-Type-Options','nosniff').type(image.mime).send(image.body);
 }));
 publicRoutes.get('/home',endpoint(async(_req,res)=>{
  const [home,spotlight]=await Promise.all([catalog.home(),spotlights.public(db)]);
  res.json({...home,spotlight});
 }));
 publicRoutes.get('/tags',endpoint(async(_req,res)=>{res.json(await catalog.tags());}));
 publicRoutes.get('/fabrics',endpoint(async(req,res)=>{
  const {q,page}=parse(z.object({q:z.string().trim().max(80).default(''),page:pageInput}),req.query);
  res.json(await catalog.fabrics(q,page));
 }));
 publicRoutes.get('/works',endpoint(async(req,res)=>{res.json(await catalog.list(parse(listInput,req.query)));}));
 publicRoutes.get('/works/:id/bottoms',endpoint(async(req,res)=>{
  const view=parse(z.enum(['display','detail']).optional(),req.query.view);
  const payload=await catalog.otherFabrics(validId(req.params.id),validId(req.query.product),parse(pageInput,req.query.page),view);
  if(!payload)throw new MiniappError(404,'not_found');
  res.json(payload);
 }));
 publicRoutes.get('/works/:id',endpoint(async(req,res)=>{
  const payload=await catalog.detail(validId(req.params.id));
  if(!payload)throw new MiniappError(404,'not_found');
  res.json(payload);
 }));
 publicRoutes.get('/media/theme/:id/:sig',photo('theme'));
 publicRoutes.get('/media/work/:id/:imageId/:sig',photo('work'));
 publicRoutes.get('/media/cover/:id/:imageId/:sig',photo('cover'));
 publicRoutes.post('/login',rateLimit({windowMs:60_000,limit:30,legacyHeaders:false}),accountBody,endpoint(async(req,res)=>{
  const {code}=parse(z.object({code:z.string().trim().min(1).max(160)}).strict(),req.body);
  const url=new URL('https://api.weixin.qq.com/sns/jscode2session');
  url.search=new URLSearchParams({appid:options.appId,secret:options.appSecret,js_code:code,grant_type:'authorization_code'}).toString();
  const response=await (options.fetch??fetch)(url,{signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!response.ok)throw new MiniappError(503,'login_unavailable');
  const user=wxaResponse.safeParse(await response.json());
  if(!user.success)throw new MiniappError(401,'login_required');
  const hash=auth.ownerKey(user.data.openid);
  await db.query('INSERT INTO miniapp_accounts(openid_hash) VALUES (?) ON DUPLICATE KEY UPDATE openid_hash=openid_hash',[hash]);
  const [row]=await fetchRows(db,'SELECT CAST(id AS CHAR) AS id FROM miniapp_accounts WHERE openid_hash=?',[hash]);
  if(!row)throw new MiniappError(503,'login_unavailable');
  res.json({token:auth.issue(String(row.id))});
 }));
 publicRoutes.get('/profile',endpoint(async(req,res)=>{res.json(await orders.profile(db,customer(req)));}));
 publicRoutes.put('/profile',accountBody,endpoint(async(req,res)=>{res.json(await orders.saveProfile(customer(req),parse(profileInput,req.body)));}));
 publicRoutes.get('/selections',endpoint(async(req,res)=>{res.json(await orders.history(db,customer(req),parse(pageInput,req.query.page)));}));
 publicRoutes.get('/selections/:id',endpoint(async(req,res)=>{
  const order=await orders.detail(db,customer(req),validId(req.params.id));
  const thumbnails=await catalog.selectionThumbnails(order.items);
  res.json({...order,items:order.items.map(item=>({...item,thumbnail:thumbnails.get(item.productId)??null}))});
 }));
 publicRoutes.post('/selections',accountBody,endpoint(async(req,res)=>{res.status(201).json(await orders.submit(customer(req),parse(submitInput,req.body)));}));
 publicRoutes.put('/selections/:id',accountBody,endpoint(async(req,res)=>{res.json(await orders.edit(customer(req),validId(req.params.id),parse(editInput,req.body)));}));

 staffRoutes.use(noStore,authenticate,accountBody);
 staffRoutes.get('/todo',endpoint(async(req,res)=>{res.json(await orders.todos(db,actor(res),parse(pageInput,req.query.page)));}));
 staffRoutes.get('/order/:id/shipping',endpoint(async(req,res)=>{res.json(await orders.shipping(actor(res),validId(req.params.id)));}));
 staffRoutes.put('/order/:id/shipping',endpoint(async(req,res)=>{
  const address=parse(z.object({value:profileInput.shape.address,revision:z.number().int().positive()}).strict(),req.body);
  res.json(await orders.shipping(actor(res),validId(req.params.id),address));
 }));
 staffRoutes.put('/todo/:id/customer',endpoint(async(req,res)=>{
  res.json(await orders.confirmCustomer(actor(res),validId(req.params.id),parse(matchInput,req.body)));
 }));
 staffRoutes.put('/todo/:id/start',endpoint(async(req,res)=>{
  res.json(await orders.prepare(actor(res),validId(req.params.id),parse(startInput,req.body)));
 }));
 staffRoutes.get('/settings',endpoint(async(_req,res)=>{
  const [themes,settings]=await Promise.all([
   fetchRows(db,`SELECT CAST(t.id AS CHAR) AS id,t.title,t.cover_asset_id AS coverAssetId,t.sort_order AS sortOrder,t.is_active AS active,
    COALESCE(tt.description,'') AS description FROM miniapp_themes t LEFT JOIN miniapp_theme_text tt ON tt.theme_id=t.id ORDER BY t.sort_order,t.id`),
   fetchRows(db,'SELECT featured_limit FROM miniapp_settings WHERE id=1')
  ]);
  res.json({themes:themes.map(theme=>({...theme,active:Number(theme.active)===1,sortOrder:Number(theme.sortOrder)})),featuredLimit:Number(settings[0]?.featured_limit??20)});
 }));
 async function staffWrite(res:Response,work:(tx:SampleTx)=>Promise<void>){
  const tx=await pool.getConnection();
  try{
   await tx.beginTransaction();
   try{await lockSelectionIdentity(tx,actor(res));await work(tx);await tx.commit();}
   catch(error){await tx.rollback();throw error;}
  }finally{tx.release();}
 }
 staffRoutes.get('/spotlights',endpoint(async(_req,res)=>{res.json(await spotlights.list(db));}));
 staffRoutes.get('/spotlights/products',endpoint(async(req,res)=>{
  const query=parse(z.object({q:z.string().trim().max(100).default(''),anchor:stableId.optional()}),req.query);
  res.json(await spotlights.search(db,query.q,query.anchor));
 }));
 staffRoutes.get('/spotlights/products/:id',endpoint(async(req,res)=>{
  res.json(await spotlights.images(db,validId(req.params.id)));
 }));
 staffRoutes.put('/spotlights',endpoint(async(req,res)=>{
  const {id,config}=parse(z.object({id:stableId.optional(),config:spotlightInput}).strict(),req.body);
  await staffWrite(res,tx=>spotlights.save(tx,config,id));
  res.json({saved:true});
 }));
 staffRoutes.put('/spotlights/selection',endpoint(async(req,res)=>{
  const {id}=parse(z.object({id:stableId.nullable()}).strict(),req.body);
  await staffWrite(res,tx=>spotlights.activate(tx,id));
  res.json({activeId:id});
 }));
 staffRoutes.put('/settings',endpoint(async(req,res)=>{
  const {featuredLimit}=parse(featureLimit,req.body);
  await staffWrite(res,async tx=>{
   await tx.query('INSERT INTO miniapp_settings(id,featured_limit) VALUES (1,?) ON DUPLICATE KEY UPDATE featured_limit=?',[featuredLimit,featuredLimit]);
  });
  res.json({featuredLimit});
 }));
 staffRoutes.put('/theme',endpoint(async(req,res)=>{
  const input=parse(coverInput,req.body);
  await staffWrite(res,async tx=>{
   const [cover]=await fetchRows(tx,`SELECT a.id FROM image_assets a
    JOIN image_asset_variants v ON v.asset_id=a.id AND v.variant='display'
     AND v.byte_size BETWEEN 1 AND 5242880 AND v.mime IN ('image/webp','image/jpeg','image/png')
    WHERE a.id=? AND a.status='ready' AND a.purpose='product_image' AND (a.created_by=? OR EXISTS (
      SELECT 1 FROM v2_product_image_assets i WHERE i.asset_id=a.id AND i.role='fabric_display' AND i.deleted_at IS NULL
    ) OR EXISTS (SELECT 1 FROM miniapp_themes t WHERE t.id=? AND t.cover_asset_id=a.id)) FOR UPDATE`,
   [input.coverAssetId,'v2:'+actor(res).userId,input.id??null]);
   if(!cover)throw new MiniappError(409,'cover_unavailable');
   const fields=[input.title,input.coverAssetId,input.sortOrder,Number(input.active)];
   let id=input.id;
   if(id){
    const [theme]=await fetchRows(tx,'SELECT id FROM miniapp_themes WHERE id=? FOR UPDATE',[id]);
    if(!theme)throw new MiniappError(404,'not_found');
    await tx.query('UPDATE miniapp_themes SET title=?,cover_asset_id=?,sort_order=?,is_active=? WHERE id=?',[...fields,id]);
   }else{
    await tx.query('INSERT INTO miniapp_themes(title,cover_asset_id,sort_order,is_active) VALUES (?,?,?,?)',fields);
    const [inserted]=await fetchRows(tx,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    id=String(inserted.id);
   }
   const [previous]=await fetchRows(tx,'SELECT managed_cover_id FROM miniapp_theme_text WHERE theme_id=? FOR UPDATE',[id]);
   if(previous?.managed_cover_id!==input.coverAssetId){
    await tx.query('UPDATE image_assets SET ref_count=ref_count+1 WHERE id=?',[input.coverAssetId]);
    if(previous?.managed_cover_id)await tx.query('UPDATE image_assets SET ref_count=ref_count-1 WHERE id=? AND ref_count>0',[previous.managed_cover_id]);
   }
   await tx.query(`INSERT INTO miniapp_theme_text(theme_id,description,managed_cover_id) VALUES (?,?,?)
    ON DUPLICATE KEY UPDATE description=?,managed_cover_id=?`,[id,input.description,input.coverAssetId,input.description,input.coverAssetId]);
  });
  res.json({saved:true});
 }));
 staffRoutes.get('/card/:id',endpoint(async(req,res)=>{
  const [row]=await fetchRows(db,`SELECT CAST(e.theme_id AS CHAR) AS themeId,e.featured,e.featured_order AS sortOrder,
   CAST(fc.product_id AS CHAR) AS featuredProductId FROM miniapp_exhibits e
   LEFT JOIN miniapp_featured_colors fc ON fc.card_id=e.card_id WHERE e.card_id=?`,[validId(req.params.id)]);
  res.json(row??null);
 }));
 staffRoutes.get('/card/:id/colors',endpoint(async(req,res)=>{
  res.json(await featuredColors(db,validId(req.params.id)));
 }));
 staffRoutes.put('/card/:id',endpoint(async(req,res)=>{
  const id=validId(req.params.id),input=parse(exhibitInput,req.body);
  await staffWrite(res,async tx=>{
   const [card]=await fetchRows(tx,'SELECT id FROM sample_cards WHERE id=? AND is_active=1 AND deleted_at IS NULL FOR UPDATE',[id]);
   if(!card)throw new MiniappError(404,'not_found');
   if(!input.themeId){await tx.query('DELETE FROM miniapp_exhibits WHERE card_id=?',[id]);return;}
   const [theme]=await fetchRows(tx,'SELECT id FROM miniapp_themes WHERE id=? AND is_active=1 FOR SHARE',[input.themeId]);
   if(!theme)throw new MiniappError(409,'theme_unavailable');
   if(input.featured&&input.featuredProductId&&!(await featuredColors(tx,id,input.featuredProductId)).length)
    throw new MiniappError(409,'featured_color_unavailable');
   const values=[input.themeId,Number(input.featured),input.sortOrder];
   await tx.query('INSERT INTO miniapp_exhibits(card_id,theme_id,featured,featured_order) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE theme_id=?,featured=?,featured_order=?',[id,...values,...values]);
   if(!input.featured||input.featuredProductId===null)await tx.query('DELETE FROM miniapp_featured_colors WHERE card_id=?',[id]);
   else if(input.featuredProductId)await tx.query('INSERT INTO miniapp_featured_colors(card_id,product_id) VALUES (?,?) ON DUPLICATE KEY UPDATE product_id=?',[id,input.featuredProductId,input.featuredProductId]);
  });
  res.json({saved:true});
 }));
 return {publicRoutes,staffRoutes};
}

export function miniappConfig(env:NodeJS.ProcessEnv){
 if(env.FABRIC_MINIAPP_ENABLED!=='true')return null;
 const {FABRIC_MINIAPP_APP_ID: appId,FABRIC_MINIAPP_APP_SECRET:appSecret,FABRIC_MINIAPP_KEY:key,FABRIC_MINIAPP_STAFF_ID:assignee}=env;
 if(!appId||!/^wx[0-9a-z]{16}$/i.test(appId)||!appSecret||!key||!/^[0-9a-f]{64}$/i.test(key)||/^0+$/.test(key)||!stableId.safeParse(assignee).success)
  throw Error('Miniapp configuration incomplete');
 return {appId,appSecret,key:Buffer.from(key,'hex'),assignee:assignee!};
}

export async function requireMiniappSchema(db:Options['db'],assignee:string){
 await verifyMiniappTables(db);
 const [staff]=await fetchRows(db,"SELECT id FROM v2_access_users WHERE id=? AND is_active=1 AND role IN ('sales','admin')",[assignee]);
 if(!staff)throw Error('Miniapp staff account unavailable');
}
