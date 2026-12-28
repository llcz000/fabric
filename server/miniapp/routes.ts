import {createHmac} from 'node:crypto';
import {Router,json,type Request,type Response,type RequestHandler} from 'express';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import type {AppPrincipal} from '../access/types';
import {requireV2Action} from '../access/middleware';
import {parsePatternCatalogQuery,PatternCatalogError,searchPatternCatalog} from '../product-master/patternCatalog';
import type {SamplePool,SampleTx} from '../customer-samples/scanRepository';
import type {ImageAssetService} from '../image-assets/service';
import {lockSelectionIdentity} from '../customer-samples/sessionManual';
import {customerScope} from '../customers/access';
import {firstEffect,createMiniappCatalog,featuredCandidates,featuredCandidateJoins,featuredLimit,featuredProductForMaster,fetchRows,listInput,stableId,type MiniappMediaKind} from './catalog';
import {createMiniappOrders,editInput,matchInput,miniappError,MiniappError,profileInput,startInput,submitInput} from './orders';
import {createMiniappSpotlights,spotlightInput} from './spotlights';
import {createWorkImages} from './workImages';
import {miniappSigner,type MiniappSigningKeys} from './signing';
import {CONTACT_COMPANY_IMAGE_ROLES} from '../../src/lib/companyImageRoles';

const pageInput=z.coerce.number().int().min(1).max(500).default(1);
const historyInput=z.object({page:pageInput,view:z.literal('summary').optional()});
const thumbnailInput=z.object({items:z.array(z.object({cardId:stableId,productId:stableId}).strict()).min(1).max(40)}).strict();
const coverInput=z.object({backgroundColor:z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),id:stableId.optional(),title:z.string().trim().min(1).max(80),description:z.string().trim().max(160).default(''),coverAssetId:z.string().uuid(),sortOrder:z.number().int().min(0).max(10000),active:z.boolean()}).strict();
const patternThemeInput=z.object({themeId:stableId.nullable()}).strict();
const patternThemeChanges=z.array(patternThemeInput.extend({masterId:stableId,expectedThemeId:stableId.nullable()}))
 .min(1).max(200).refine(changes=>new Set(changes.map(change=>change.masterId)).size===changes.length);
const featuredProductInput=z.object({featured:z.boolean()}).strict();
const orderIds=z.array(stableId).max(5000).refine(ids=>new Set(ids).size===ids.length);
const limitValue=z.number().int().min(0).max(100);
const featuredOrderInput=z.object({productIds:orderIds,expectedOrder:orderIds,
 featuredLimit:limitValue.optional(),expectedLimit:limitValue.optional()}).strict()
 .refine(input=>(input.featuredLimit===undefined)===(input.expectedLimit===undefined));
const featureLimit=z.object({featuredLimit:limitValue}).strict();
const wxaResponse=z.object({openid:z.string().min(1).max(128)});
type Options={db:Pick<SampleTx,'query'>;pool:SamplePool;assetService:Pick<ImageAssetService,'readContent'>;
 authenticate:RequestHandler;key:Buffer;sessionSigning?:MiniappSigningKeys;mediaSigning?:MiniappSigningKeys;
 candidate?:boolean;appId:string;appSecret:string;assignee:string;fetch?:typeof fetch};
const endpoint=(handler:(req:Request,res:Response)=>Promise<void>):RequestHandler=>(req,res)=>{
 void handler(req,res).catch(error=>{
  if(res.headersSent){res.end();return;}
  const result=miniappError(error);
  res.status(result.status).json({error:result.code,...(result.products.length?{productIds:result.products}:{}),...result.details});
 });
};
function parse<T>(schema:z.ZodType<T>,value:unknown):T{
 const result=schema.safeParse(value);
 if(!result.success)throw new MiniappError(400,'invalid_input');
 return result.data;
}
export function createMiniappAuth(identityKey:Buffer,clock=Date.now,sessionSigning:Buffer|MiniappSigningKeys=identityKey){
 const signer=miniappSigner('account',sessionSigning,clock);
 return {
  ownerKey:(openid:string)=>createHmac('sha256',identityKey).update('fabric:miniapp:openid:'+openid).digest('hex'),
  issue:(id:string)=>{
   const body=id+'.'+Math.floor(clock()/1000+7*24*3600);
   return body+'.'+signer.sign(body);
  },
  verify:(header:string|undefined)=>{
   const match=header?.match(/^Bearer ([1-9][0-9]{0,19})\.([0-9]{10,12})\.([A-Za-z0-9_-]{43})$/);
   if(!match||Number(match[2])*1000<=clock()||!stableId.safeParse(match[1]).success
    ||!signer.verify(match[1]+'.'+match[2],match[3]))
    throw new MiniappError(401,'login_required');
   return match[1];
  }
 };
}
export function createMiniappRouters(options:Options){
 const {db,pool,assetService,authenticate,key,assignee}=options;
 const catalog=createMiniappCatalog(db,options.mediaSigning??key),orders=createMiniappOrders(pool,assignee);
 const auth=createMiniappAuth(key,Date.now,options.sessionSigning);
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
  const requestedSize=req.query.size;
  const size=kind!=='work'?kind:
   requestedSize==='thumb'||requestedSize==='view'||requestedSize==='detail-thumb'?requestedSize:'detail';
  const thumbnail=size==='thumb';
  const authorize=()=>catalog.media(kind,id,req.params.sig,imageId,thumbnail);
  const source=await authorize();
  if(!source)throw new MiniappError(404,'not_found');
  const {assetId,revision}=source;
  const readPhoto=async()=>{
   const image=await assetService.readContent(assetId,thumbnail?'thumbnail':'display','public-card-display')
    .catch(error=>{if(!thumbnail)throw error;return assetService.readContent(assetId,'display','public-card-display');});
   if(!['image/webp','image/png','image/jpeg'].includes(image.mime)||image.byteSize>5242880)throw new MiniappError(404,'not_found');
   return image.body;
  };
  let body=workImage.get(revision,size);
  if(!body){
   try{body=await workImage(revision,size,readPhoto);}
   catch{throw new MiniappError(404,'not_found');}
   if((await authorize())?.revision!==revision)throw new MiniappError(404,'not_found');
  }
  res.set('Cache-Control','private, no-cache');
  res.type('image/webp').send(body);
 });
 publicRoutes.use(noStore);
 publicRoutes.use((req,res,next)=>{
  if((req.get('X-Fabric-Miniapp-Candidate')==='1'||req.query.fabric_candidate==='1')&&!options.candidate){
   res.status(403).json({error:'candidate_unconfigured'});return;
  }
  next();
 });
 if(options.candidate)publicRoutes.get('/candidate-status',(_req,res)=>{res.json({candidate:true});});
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
 publicRoutes.get('/colors',endpoint(async(_req,res)=>{res.json(await catalog.tags('color'));}));
 publicRoutes.get('/tags',endpoint(async(_req,res)=>{res.json(await catalog.tags());}));
 publicRoutes.get('/fabrics',endpoint(async(req,res)=>{
  const {q,page}=parse(z.object({q:z.string().trim().max(80).default(''),page:pageInput}),req.query);
  res.json(await catalog.fabrics(q,page));
 }));
 publicRoutes.get('/works',endpoint(async(req,res)=>{res.json(await catalog.list(parse(listInput,req.query)));}));
 publicRoutes.post('/work-thumbnails',accountBody,endpoint(async(req,res)=>{
  const {items}=parse(thumbnailInput,req.body);
  res.json({items:await catalog.selectionThumbnails(items)});
 }));
 publicRoutes.get('/works/:id/bottoms',endpoint(async(req,res)=>{
  const view=parse(z.enum(['display','detail']).optional(),req.query.view);
  const payload=await catalog.otherFabrics(validId(req.params.id),validId(req.query.product),parse(pageInput,req.query.page),view);
  if(!payload)throw new MiniappError(404,'not_found');
  res.json(payload);
 }));
 publicRoutes.get('/works/:id',endpoint(async(req,res)=>{
  const includeFabrics=parse(z.literal('1').optional(),req.query.fabrics)==='1';
  const payload=await catalog.detail(validId(req.params.id),includeFabrics);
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
 publicRoutes.get('/selections',endpoint(async(req,res)=>{
  const account=customer(req),{page,view}=parse(historyInput,req.query);
  res.json(await (view==='summary'?orders.historySummary(db,account,page):orders.history(db,account,page)));
 }));
 publicRoutes.get('/selections/:id',endpoint(async(req,res)=>{
  const order=await orders.detail(db,customer(req),validId(req.params.id));
  const thumbnails=new Map((await catalog.selectionThumbnails(order.items)).map(item=>[item.productId,item.thumbnail]));
  res.json({...order,items:order.items.map(item=>({...item,thumbnail:thumbnails.get(item.productId)??null}))});
 }));
 publicRoutes.post('/selections',accountBody,endpoint(async(req,res)=>{res.status(201).json(await orders.submit(customer(req),parse(submitInput,req.body)));}));
 publicRoutes.put('/selections/:id',accountBody,endpoint(async(req,res)=>{res.json(await orders.edit(customer(req),validId(req.params.id),parse(editInput,req.body)));}));

 staffRoutes.use(noStore,authenticate);
 staffRoutes.put('/featured/order',json({limit:'256kb'}),endpoint(async(req,res)=>{
  const {productIds,expectedOrder,featuredLimit:nextLimit,expectedLimit}=parse(featuredOrderInput,req.body);
  await staffWrite(res,async tx=>{
   await lockExhibition(tx);
   const picks=await fetchRows(tx,`SELECT CAST(fp.product_id AS CHAR) AS id,CAST(cw.master_id AS CHAR) AS master_id
    FROM miniapp_featured_products fp JOIN v2_products p ON p.id=fp.product_id JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id
    ORDER BY fp.featured_order,fp.product_id`);
   const seen=new Set<string>(),current:string[]=[],hidden:string[]=[];
   for(const pick of picks){
    const masterId=String(pick.master_id);
    (seen.has(masterId)?hidden:current).push(String(pick.id));
    seen.add(masterId);
   }
   const currentSet=new Set(current);
   if(current.length!==expectedOrder.length||current.some((id,index)=>id!==expectedOrder[index])||
     productIds.length!==current.length||productIds.some(id=>!currentSet.has(id)))throw new MiniappError(409,'featured_order_conflict');
   if(expectedLimit!==undefined&&await featuredLimit(tx)!==expectedLimit)throw new MiniappError(409,'featured_order_conflict');
   if(productIds.some((id,index)=>id!==current[index])){
    // Keep older duplicate rows behind the effective picks after reordering.
    const ordered=[...productIds,...hidden];
    for(let start=0;start<ordered.length;start+=250){
     const ids=ordered.slice(start,start+250);
     await tx.query('UPDATE miniapp_featured_products SET featured_order=CASE product_id '+ids.map(()=>'WHEN ? THEN ?').join(' ')+
      ' END WHERE product_id IN ('+ids.map(()=>'?').join(',')+')',
      [...ids.flatMap((id,index)=>[id,start+index+1]),...ids]);
    }
   }
   if(nextLimit!==undefined&&nextLimit!==expectedLimit)await tx.query('UPDATE miniapp_settings SET featured_limit=? WHERE id=1',[nextLimit]);
  });
  res.json({saved:true});
 }));
 staffRoutes.use(accountBody);
 staffRoutes.get('/todo',endpoint(async(req,res)=>{
  const query=parse(z.string().trim().max(160).regex(/^[^\p{Cc}\p{Cf}]*$/u).default(''),req.query.query);
  res.json(await orders.todos(db,actor(res),parse(pageInput,req.query.page),query));
 }));
 staffRoutes.get('/todo/:id/customer-match',endpoint(async(req,res)=>{res.json(await orders.customerMatch(actor(res),validId(req.params.id)));}));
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
    (SELECT COUNT(*) FROM miniapp_pattern_themes pt WHERE pt.theme_id=t.id) AS patternCount,
    (SELECT COUNT(*) FROM miniapp_pattern_themes pt WHERE pt.theme_id=t.id AND ${featuredProductForMaster('pt.master_id')} IS NOT NULL) AS featuredCount,
    EXISTS(SELECT 1 FROM image_assets a JOIN image_asset_variants v ON v.asset_id=a.id AND v.variant='display'
     WHERE a.id=t.cover_asset_id AND a.status='ready' AND v.byte_size BETWEEN 1 AND 5242880 AND v.mime IN ('image/webp','image/jpeg','image/png')) AS ready,
    tc.background_color AS backgroundColor,COALESCE(tt.description,'') AS description FROM miniapp_themes t
    LEFT JOIN miniapp_theme_colors tc ON tc.theme_id=t.id LEFT JOIN miniapp_theme_text tt ON tt.theme_id=t.id ORDER BY t.sort_order,t.id`),
   fetchRows(db,'SELECT featured_limit FROM miniapp_settings WHERE id=1')
  ]);
  res.json({themes:themes.map(theme=>({...theme,ready:Boolean(Number(theme.ready)),patternCount:Number(theme.patternCount),featuredCount:Number(theme.featuredCount),active:Number(theme.active)===1,sortOrder:Number(theme.sortOrder)})),featuredLimit:Number(settings[0]?.featured_limit??20)});
 }));
 staffRoutes.get('/pattern-catalog',requireV2Action('products.read'),endpoint(async(req,res)=>{
  try{res.json(await searchPatternCatalog(db,parsePatternCatalogQuery(req.query,true)));}
  catch(error){
   if(error instanceof PatternCatalogError)throw new MiniappError(400,'invalid_input');
   throw error;
  }
 }));
 async function staffWrite(res:Response,work:(tx:SampleTx)=>Promise<void>){
  const tx=await pool.getConnection();
  try{
   await tx.beginTransaction();
   try{await lockSelectionIdentity(tx,actor(res));await work(tx);await tx.commit();}
   catch(error){await tx.rollback();throw error;}
  }finally{tx.release();}
 }
 async function lockExhibition(tx:SampleTx){
  await tx.query('INSERT INTO miniapp_settings(id,featured_limit) VALUES (1,20) ON DUPLICATE KEY UPDATE id=id');
 }
 staffRoutes.put('/theme/order',endpoint(async(req,res)=>{
  const {ids,expected}=parse(z.object({ids:orderIds,expected:orderIds}).strict(),req.body);
  await staffWrite(res,async tx=>{
   await lockExhibition(tx);
   const rows=await fetchRows(tx,'SELECT CAST(id AS CHAR) AS theme_id FROM miniapp_themes ORDER BY sort_order,id FOR UPDATE');
   const previous=new Set(expected);
   if(rows.length!==expected.length||rows.some((row,i)=>String(row.theme_id)!==expected[i])||
     ids.length!==expected.length||ids.some(id=>!previous.has(id)))throw new MiniappError(409,'featured_order_conflict');
   if(ids.length)await tx.query('UPDATE miniapp_themes SET sort_order=CASE id '+ids.map(()=>'WHEN ? THEN ?').join(' ')+
    ' END WHERE id IN ('+ids.map(()=>'?').join(',')+')',[...ids.flatMap((id,i)=>[id,i+1]),...ids]);
  });
  res.json({saved:true});
 }));
 staffRoutes.get('/featured',endpoint(async(_req,res)=>{
  const rows=await fetchRows(db,`SELECT CAST(fp.product_id AS CHAR) AS id,p.product_no,f.fabric_name,t.title,
   ${firstEffect('asset_id')} AS cover_asset_id,
   CASE WHEN t.id IS NULL THEN '未分配主题' WHEN t.is_active=0 THEN '主题已停用'
    WHEN m.is_active=0 OR cw.is_active=0 OR p.is_active=0 OR f.is_active=0 THEN '产品或关联资料已停用'
    WHEN NOT EXISTS(SELECT 1 FROM sample_cards sc WHERE sc.master_id=m.id AND sc.fabric_id=f.id AND sc.is_active=1 AND sc.deleted_at IS NULL)
    THEN '无有效色卡' ELSE '' END AS reason
   FROM miniapp_featured_products fp JOIN v2_products p ON p.id=fp.product_id JOIN v2_fabrics f ON f.id=p.fabric_id
   JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id JOIN pattern_masters m ON m.id=cw.master_id
   LEFT JOIN miniapp_pattern_themes pt ON pt.master_id=m.id LEFT JOIN miniapp_themes t ON t.id=pt.theme_id
   WHERE fp.product_id=${featuredProductForMaster('cw.master_id')}
   ORDER BY fp.featured_order,fp.product_id`);
  res.json({items:rows.map(row=>({id:String(row.id),productNo:String(row.product_no),fabricName:String(row.fabric_name),
    theme:row.title,reason:row.reason,coverAssetId:row.cover_asset_id}))});
 }));
 staffRoutes.put('/featured/:id',endpoint(async(req,res)=>{
  const id=validId(req.params.id),{featured}=parse(featuredProductInput,req.body);
  await staffWrite(res,async tx=>{
   await lockExhibition(tx);
   const [product]=await fetchRows(tx,featured?
    `SELECT CAST(cw.master_id AS CHAR) AS master_id ${featuredCandidateJoins} WHERE p.id=? AND p.is_active=1 FOR SHARE`:
    `SELECT CAST(cw.master_id AS CHAR) AS master_id FROM v2_products p JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id
     WHERE p.id=? FOR SHARE`,[id]);
   if(!product){
    if(featured)throw new MiniappError(409,'featured_product_unavailable');
    return;
   }
   const masterId=String(product.master_id);
   const [current]=await fetchRows(tx,`SELECT CAST(fp.product_id AS CHAR) AS id,fp.featured_order
    FROM pattern_masters m JOIN miniapp_featured_products fp ON fp.product_id=${featuredProductForMaster('m.id')}
    WHERE m.id=?`,[masterId]);
   const alreadySelected=current?.id===id;
   if(featured===alreadySelected)return;
   await tx.query(`DELETE FROM miniapp_featured_products WHERE product_id IN (
    SELECT p.id FROM v2_products p JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id WHERE cw.master_id=?)`,[masterId]);
   if(featured){
    let order=Number(current?.featured_order);
    if(!current){
     const [tail]=await fetchRows(tx,'SELECT COALESCE(MAX(featured_order),0) AS last_order FROM miniapp_featured_products');
     order=Number(tail?.last_order??0)+1;
    }
    await tx.query('INSERT INTO miniapp_featured_products (product_id,featured_order) VALUES (?,?)',[id,order]);
   }
  });
  res.json({saved:true});
 }));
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
  let savedId=id;
  await staffWrite(res,async tx=>{savedId=await spotlights.save(tx,config,id);});
  res.json({saved:true,id:savedId});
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
   await lockExhibition(tx);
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
    await tx.query('UPDATE miniapp_themes SET title=?,cover_asset_id=?,is_active=? WHERE id=?',[input.title,input.coverAssetId,Number(input.active),id]);
   }else{
    await tx.query('INSERT INTO miniapp_themes(title,cover_asset_id,sort_order,is_active) VALUES (?,?,?,?)',fields);
    const [inserted]=await fetchRows(tx,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    id=String(inserted.id);
   }
   if(input.backgroundColor!==undefined){
    await tx.query('DELETE FROM miniapp_theme_colors WHERE theme_id=?',[id]);
    if(input.backgroundColor)await tx.query('INSERT INTO miniapp_theme_colors(theme_id,background_color) VALUES (?,?)',[id,input.backgroundColor.toUpperCase()]);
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
 staffRoutes.delete('/theme/:id',endpoint(async(req,res)=>{
  const id=validId(req.params.id);
  await staffWrite(res,async tx=>{
   await lockExhibition(tx);
   const [theme]=await fetchRows(tx,'SELECT id FROM miniapp_themes WHERE id=? FOR UPDATE',[id]);
   if(!theme)throw new MiniappError(404,'not_found');
   const [linked]=await fetchRows(tx,'SELECT master_id FROM miniapp_pattern_themes WHERE theme_id=? LIMIT 1',[id]);
   if(linked)throw new MiniappError(409,'theme_has_patterns');
   const [text]=await fetchRows(tx,'SELECT managed_cover_id FROM miniapp_theme_text WHERE theme_id=? FOR UPDATE',[id]);
   await tx.query('DELETE FROM miniapp_themes WHERE id=?',[id]);
   if(text?.managed_cover_id)await tx.query('UPDATE image_assets SET ref_count=ref_count-1 WHERE id=? AND ref_count>0',[text.managed_cover_id]);
  });
  res.json({saved:true});
 }));
 staffRoutes.get('/pattern/:id',endpoint(async(req,res)=>{
  const id=validId(req.params.id);
  const [pattern]=await fetchRows(db,`SELECT CAST(pt.theme_id AS CHAR) AS themeId,
   CAST(${featuredProductForMaster('m.id')} AS CHAR) AS featuredProductId FROM pattern_masters m
   LEFT JOIN miniapp_pattern_themes pt ON pt.master_id=m.id WHERE m.id=? AND m.is_active=1`,[id]);
  if(!pattern)throw new MiniappError(404,'not_found');
  const featuredProductId=pattern.featuredProductId==null?null:String(pattern.featuredProductId);
  res.json({themeId:pattern.themeId??null,featuredProductId,products:await featuredCandidates(db,id,featuredProductId)});
 }));
 staffRoutes.put('/pattern/:id/theme',endpoint(async(req,res)=>{
  const id=validId(req.params.id),{themeId}=parse(patternThemeInput,req.body);
  await staffWrite(res,async tx=>{
   await lockExhibition(tx);
   const [master]=await fetchRows(tx,'SELECT id FROM pattern_masters WHERE id=? AND is_active=1 FOR SHARE',[id]);
   if(!master)throw new MiniappError(404,'not_found');
   if(themeId!==null){
    const [theme]=await fetchRows(tx,'SELECT id FROM miniapp_themes WHERE id=? AND is_active=1 FOR SHARE',[themeId]);
    if(!theme)throw new MiniappError(409,'theme_unavailable');
   }
   await writePatternTheme(tx,id,themeId);
  });
  res.json({themeId});
 }));
 staffRoutes.put('/pattern-themes',endpoint(async(req,res)=>{
  const {changes}=parse(z.object({changes:patternThemeChanges}).strict(),req.body);
  await staffWrite(res,async tx=>{
   await lockExhibition(tx);
   const ids=changes.map(change=>change.masterId);
   const masters=await fetchRows(tx,`SELECT CAST(m.id AS CHAR) AS id,CAST(pt.theme_id AS CHAR) AS themeId
    FROM pattern_masters m LEFT JOIN miniapp_pattern_themes pt ON pt.master_id=m.id
    WHERE m.is_active=1 AND m.id IN (${ids.map(()=>'?').join(',')}) FOR SHARE`,ids);
   const current=new Map(masters.map(master=>[String(master.id),master.themeId==null?null:String(master.themeId)]));
   if(current.size!==changes.length)throw new MiniappError(409,'pattern_theme_conflict');
   const pending=changes.filter(change=>current.get(change.masterId)!==change.themeId);
   if(pending.some(change=>current.get(change.masterId)!==change.expectedThemeId))throw new MiniappError(409,'pattern_theme_conflict');
   const themeIds=[...new Set(pending.flatMap(change=>change.themeId===null?[]:[change.themeId]))];
   if(themeIds.length){
    const themes=await fetchRows(tx,`SELECT id FROM miniapp_themes WHERE is_active=1
     AND id IN (${themeIds.map(()=>'?').join(',')}) FOR SHARE`,themeIds);
    if(themes.length!==themeIds.length)throw new MiniappError(409,'theme_unavailable');
   }
   for(const change of pending)await writePatternTheme(tx,change.masterId,change.themeId);
  });
  res.json({saved:true});
 }));
 return {publicRoutes,staffRoutes};
}

async function writePatternTheme(tx:SampleTx,masterId:string,themeId:string|null){
 if(themeId===null)await tx.query('DELETE FROM miniapp_pattern_themes WHERE master_id=?',[masterId]);
 else await tx.query('INSERT INTO miniapp_pattern_themes (master_id,theme_id) VALUES (?,?) ON DUPLICATE KEY UPDATE theme_id=?',[masterId,themeId,themeId]);
}

export function miniappConfig(env:NodeJS.ProcessEnv){
 if(env.FABRIC_MINIAPP_ENABLED!=='true')return null;
 const {FABRIC_MINIAPP_APP_ID:appId,FABRIC_MINIAPP_APP_SECRET:appSecret,FABRIC_MINIAPP_KEY:legacyKey,
  FABRIC_MINIAPP_IDENTITY_KEY:identityKey,FABRIC_MINIAPP_STAFF_ID:assignee,FABRIC_MINIAPP_PREVIOUS_KEYS_UNTIL:deadline}=env;
 const invalid=()=>Error('Miniapp configuration incomplete or inconsistent');
 const readKey=(value:string|undefined)=>{
  if(!value||!/^[0-9a-f]{64}$/i.test(value)||/^0+$/.test(value))throw invalid();
  return Buffer.from(value,'hex');
 };
 if(!appId||!/^wx[0-9a-z]{16}$/i.test(appId)||!appSecret||!stableId.safeParse(assignee).success)throw invalid();
 const key=readKey(identityKey??legacyKey);
 if(legacyKey!==undefined&&!readKey(legacyKey).equals(key))throw invalid();
 const until=deadline?Date.parse(deadline):NaN;
 if(deadline!==undefined&&(!Number.isFinite(until)||new Date(until).toISOString()!==deadline))throw invalid();
 const signing=(name:'SESSION'|'MEDIA'):MiniappSigningKeys=>{
  const active=env[`FABRIC_MINIAPP_${name}_KEY`];
  const previous=env[`FABRIC_MINIAPP_${name}_PREVIOUS_KEY`];
  const current=active===undefined?key:readKey(active);
  if(previous===undefined)return {current};
  const previousKey=readKey(previous);
  if(!Number.isFinite(until)||previousKey.equals(current))throw invalid();
  return {current,previous:{key:previousKey,until}};
 };
 return {appId,appSecret,key,assignee:assignee!,sessionSigning:signing('SESSION'),mediaSigning:signing('MEDIA'),
  candidate:env.FABRIC_MINIAPP_CANDIDATE==='true'};
}
