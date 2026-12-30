import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync,type SQLInputValue} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {SaxesParser} from 'saxes';
import express from 'express';
import sharp from 'sharp';
import type {AddressInfo} from 'node:net';
import {createMiniappAuth,createMiniappRouters,miniappConfig} from './routes';
import {createMiniappOrders} from './orders';
import {selectionRanking} from '../customer-samples/sessionDirectory';
import {createMiniappCatalog,listInput} from './catalog';
import {migrateMiniappSchema} from './schemaMigration';
import {createMiniappSpotlights,spotlightInput} from './spotlights';
import {createWorkImages} from './workImages';
import {hydrateContactIds} from '../customers/contactIdentity';
import {parseCustomerProfile} from '../customers/model';
import {customerEnabledPool} from '../customers/sessionBridge';
import {createV2ProductionHttpApp} from '../product-master/v2ProductionHttp';

const staff={userId:'3',sessionId:'1',role:'sales' as const,username:'test',displayName:'Test',canManageOwnOrders:true,canManageProducts:true};
const key=Buffer.alloc(32,7);
const carouselModule={exports:{} as Record<string,(...args:any[])=>any>};
runInNewContext(readFileSync('miniprogram/lib/gallery-carousel.js','utf8'),{module:carouselModule});
const carousel=carouselModule.exports;
const galleryEntry='miniprogram/pages/gallery/index.js';
function registerGallery(scope:Record<string,any>){
 const cache=new Map<string,{exports:any}>();
 function execute(file:string,register?: (page:any)=>void){
  const cached=cache.get(file);
  if(!register&&cached)return cached.exports;
  const module={exports:{}};
  runInNewContext(readFileSync(file,'utf8'),{...scope,module,Page:register,require:(id:string)=>{
   const target=posix.join(posix.dirname(file),id)+'.js';
   if(target.endsWith('/transport.js'))return {storageKey:(key:string)=>key,...scope.require(id)};
   return target.endsWith('/gallery-carousel.js')?scope.require(id):execute(target);
  }});
  if(!register)cache.set(file,module);
  return module.exports;
 }
 const mount=(file:string,register:(page:any)=>void)=>execute(file,register);
 mount(galleryEntry,scope.Page);
 return mount;
}
const profile={company:'测试织造',contact:'林女士',phone:'13800138000',address:'杭州测试路 16 号',brand:'',priceBand:''};
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.function('UTC_TIMESTAMP',()=> '2026-11-27 07:00:00');
 db.function('UNIX_TIMESTAMP',value=>Date.parse(String(value))/1000);
 db.function('CHAR_LENGTH',value=>String(value).length);
 db.exec(`
  CREATE TABLE miniapp_accounts(id INTEGER PRIMARY KEY,openid_hash TEXT UNIQUE,profile TEXT,customer_id INTEGER,contact_id TEXT,confirmed_key TEXT);
  CREATE TABLE miniapp_orders(session_id INTEGER PRIMARY KEY,account_id INTEGER,request_id TEXT,submission_hash TEXT,contact TEXT,selection TEXT,needs_match INTEGER,started_at TEXT,revision INTEGER DEFAULT 1,UNIQUE(account_id,request_id));
  CREATE TABLE miniapp_company_contact(id INTEGER PRIMARY KEY,contact_name TEXT,mobile TEXT,wechat TEXT);
  CREATE TABLE miniapp_company_intro(id INTEGER PRIMARY KEY,introduction TEXT);
  CREATE TABLE company_image_assets(company_id INTEGER,role TEXT,asset_id TEXT);
  CREATE TABLE company_config(id INTEGER PRIMARY KEY,company_name TEXT,phone TEXT,address TEXT,default_terms TEXT);
  INSERT INTO company_config VALUES(1,'演示面料公司','0575-12345678','演示路8号','内部条款');
  CREATE TABLE miniapp_themes(id INTEGER PRIMARY KEY,title TEXT,cover_asset_id TEXT,sort_order INTEGER,is_active INTEGER);
 CREATE TABLE miniapp_pattern_themes(master_id INTEGER PRIMARY KEY,theme_id INTEGER);
 CREATE TABLE miniapp_featured_products(product_id INTEGER PRIMARY KEY,featured_order INTEGER);
 CREATE TABLE shared_tags(id INTEGER PRIMARY KEY,name TEXT,dimension TEXT,is_archived INTEGER,color_hex CHAR(7) NULL);
 CREATE TABLE pattern_master_tag_links(master_id INTEGER,tag_id INTEGER);
  CREATE TABLE miniapp_settings(id INTEGER PRIMARY KEY,featured_limit INTEGER);
  CREATE TABLE miniapp_theme_colors(theme_id INTEGER PRIMARY KEY,background_color TEXT NOT NULL);
  CREATE TABLE miniapp_theme_text(theme_id INTEGER PRIMARY KEY,description TEXT,managed_cover_id TEXT);
  CREATE TABLE miniapp_spotlights(id INTEGER PRIMARY KEY,config TEXT);
  CREATE TABLE miniapp_spotlight_selection(id INTEGER PRIMARY KEY,spotlight_id INTEGER);
  CREATE TABLE sample_cards(id INTEGER PRIMARY KEY,master_id INTEGER,fabric_id INTEGER,card_no TEXT,deleted_at TEXT,is_active INTEGER);
  CREATE TABLE pattern_masters(id INTEGER PRIMARY KEY,master_no TEXT,is_active INTEGER);
  CREATE TABLE v2_fabrics(id INTEGER PRIMARY KEY,fabric_no TEXT,fabric_name TEXT,is_active INTEGER,composition TEXT,width_value REAL,weight_value REAL,weight_unit TEXT);
  CREATE TABLE pattern_colorways(id INTEGER PRIMARY KEY,master_id INTEGER,colorway_no INTEGER,is_active INTEGER);
  CREATE TABLE v2_products(id INTEGER PRIMARY KEY,fabric_id INTEGER,pattern_colorway_id INTEGER,is_active INTEGER,is_available_for_sampling INTEGER,product_no TEXT);
  CREATE TABLE image_assets(id TEXT PRIMARY KEY,status TEXT);
  CREATE TABLE image_asset_variants(asset_id TEXT,variant TEXT,byte_size INTEGER,mime TEXT,width INTEGER DEFAULT 720,height INTEGER DEFAULT 960,object_key TEXT DEFAULT 'fixture');
  CREATE TABLE v2_product_image_assets(id INTEGER PRIMARY KEY,product_id INTEGER,asset_id TEXT,role TEXT,deleted_at TEXT,sort_order INTEGER);
  CREATE TABLE customer_sample_sessions(id INTEGER PRIMARY KEY,customer_reference TEXT,created_by_user_id INTEGER,contact_name TEXT,contact_id TEXT,deleted_at TEXT,created_at TEXT DEFAULT '2026-11-27',status TEXT DEFAULT 'open');
  CREATE TABLE customer_sample_session_access(session_id INTEGER,user_id INTEGER,can_manage INTEGER);
  CREATE TABLE customer_sample_items(id INTEGER PRIMARY KEY,session_id INTEGER,product_id INTEGER,selected_by_user_id INTEGER,removed_at TEXT,removed_by_user_id INTEGER,UNIQUE(session_id,product_id));
  CREATE TABLE customer_sample_manual_events(session_id INTEGER,product_id INTEGER,actor_user_id INTEGER,action TEXT,card_id INTEGER);
  CREATE TABLE customer_sample_selected_cards(id INTEGER PRIMARY KEY,session_id INTEGER,card_id INTEGER,UNIQUE(session_id,card_id));
  CREATE TABLE customer_sample_item_removal_events(session_id INTEGER,product_id INTEGER,actor_user_id INTEGER,removed_at TEXT);
  CREATE TABLE v2_access_users(id INTEGER PRIMARY KEY,role TEXT,is_active INTEGER);
  CREATE TABLE v2_access_sessions(id INTEGER PRIMARY KEY,user_id INTEGER,revoked_at TEXT,expires_at TEXT);
 CREATE TABLE customers(id INTEGER PRIMARY KEY,display_name TEXT,profile_json TEXT,search_text TEXT,owner_user_id INTEGER,created_by_user_id INTEGER,sales_channel TEXT,tier TEXT,relationship_stage TEXT,archived_at TEXT,row_version INTEGER DEFAULT 1);
 CREATE TABLE customer_access(customer_id INTEGER,user_id INTEGER,permission TEXT);
 CREATE TABLE customer_profile_events(customer_id INTEGER,actor_user_id INTEGER,event_type TEXT,detail_json TEXT);
 CREATE TABLE customer_session_links(session_id INTEGER PRIMARY KEY,customer_id INTEGER,linked_by_user_id INTEGER,row_version INTEGER DEFAULT 1);
  INSERT INTO v2_access_users VALUES(3,'sales',1),(9,'sales',1);
  INSERT INTO v2_access_sessions VALUES(1,3,NULL,'2028-01-01'),(9,9,NULL,'2028-01-01');
  INSERT INTO miniapp_accounts(id,openid_hash) VALUES(1,'a'),(2,'b');
  INSERT INTO miniapp_themes VALUES(1,'蓝白','a1',1,1);
  INSERT INTO pattern_masters VALUES(1,'G0008',1);
  INSERT INTO miniapp_pattern_themes VALUES(1,1);
  INSERT INTO miniapp_featured_products VALUES(101,1);
  INSERT INTO shared_tags(id,name,dimension,is_archived) VALUES(7,'条纹','topic',0),(8,'旧标签','topic',1);
  INSERT INTO pattern_master_tag_links VALUES(1,7),(1,8);
  INSERT INTO v2_fabrics VALUES(1,'F001','府绸',1,'全棉',145,120,'gsm'),(2,'F002','棉麻',1,NULL,148,NULL,NULL);
  INSERT INTO sample_cards VALUES(10,1,1,'G0008-F001',NULL,1),(11,1,2,'G0008-F002',NULL,1);
  INSERT INTO pattern_colorways VALUES(1,1,1,1),(2,1,2,1);
  INSERT INTO v2_products VALUES(101,1,1,1,1,'G0008-1-F001'),(102,1,2,1,1,'G0008-2-F001'),(103,2,1,1,1,'G0008-1-F002');
  INSERT INTO image_assets VALUES('a1','ready'),('a2','ready'),('a3','ready');
  INSERT INTO image_asset_variants(asset_id,variant,byte_size,mime) VALUES('a1','display',100,'image/webp'),('a2','display',100,'image/webp'),('a3','display',100,'image/webp');
  INSERT INTO v2_product_image_assets VALUES(10,101,'a1','fabric_display',NULL,2),(11,101,'a2','fabric_display',NULL,1),(12,101,'a3','detail',NULL,1);
 `);
 const query=async(sql:string,args:unknown[]=[]):Promise<[unknown,unknown]>=>{
  const clean=sql.replace('ON DUPLICATE KEY UPDATE description=?,managed_cover_id=?','ON CONFLICT(theme_id) DO UPDATE SET description=?,managed_cover_id=?').replace(/FOR (?:SHARE|UPDATE)/g,'')
   .replace('ON DUPLICATE KEY UPDATE openid_hash=openid_hash','ON CONFLICT(openid_hash) DO NOTHING')
   .replace('ON DUPLICATE KEY UPDATE id=id',sql.includes('miniapp_settings')?'ON CONFLICT(id) DO NOTHING':'ON CONFLICT(session_id,card_id) DO NOTHING')
   .replace('ON DUPLICATE KEY UPDATE theme_id=?','ON CONFLICT(master_id) DO UPDATE SET theme_id=?')
   .replace('ON DUPLICATE KEY UPDATE spotlight_id=?','ON CONFLICT(id) DO UPDATE SET spotlight_id=?');
  if(/^SELECT/i.test(clean.trim()))return [db.prepare(clean).all(...args as SQLInputValue[]),[]];
  const result=db.prepare(clean).run(...args as SQLInputValue[]);
  return [{affectedRows:result.changes,insertId:result.lastInsertRowid},[]];
 };
 const tx={query,beginTransaction:async()=>{db.exec('BEGIN');},commit:async()=>{db.exec('COMMIT');},rollback:async()=>{db.exec('ROLLBACK');},release(){}};
 return {db,query,pool:{getConnection:async()=>tx}};
}

test('a newly photographed fabric inherits the pattern theme and featured keeps the exact product even without an effect',async()=>{
 const f=fixture();
 try{
  const catalog=createMiniappCatalog(f,key);
  assert.deepEqual((await catalog.list({q:'',theme:'1',page:1})).items.map(item=>item.id),['10']);
  f.db.exec("INSERT INTO v2_product_image_assets VALUES(13,103,'a1','fabric_display',NULL,1),(14,102,'a3','ai_effect',NULL,1)");
  assert.deepEqual((await catalog.list({q:'',theme:'1',page:1})).items.map(item=>item.id),['10','11']);
  const [featured]=(await catalog.home()).featured;
  assert.equal(featured.coverProductId,'101');
  assert.equal(featured.cover,null);
  f.db.exec('UPDATE miniapp_themes SET is_active=0 WHERE id=1');
  assert.equal((await catalog.list({q:'',theme:'1',page:1})).items.length,0);
  assert.equal((await catalog.home()).featured.length,0);
  f.db.exec('UPDATE miniapp_themes SET is_active=1 WHERE id=1');
  assert.equal((await catalog.home()).featured[0]?.coverProductId,'101');
  f.db.exec('UPDATE sample_cards SET is_active=0 WHERE id=10');
  assert.deepEqual((await catalog.list({q:'',theme:'1',page:1})).items.map(item=>item.id),['11']);
  assert.equal((await catalog.home()).featured.length,0);
 }finally{f.db.close();}
});

test('curation upgrade rolls back interrupted cleanup and never clears new picks on retry',async()=>{
 const f=fixture();
 const target={database:'fixture',serverUuid:'test'};
 const originalHash=createHash('sha256').update(readFileSync('server/miniapp/schema.sql','utf8').replaceAll('\r\n','\n')).digest('hex');
 f.db.exec(`
  DROP TABLE miniapp_theme_colors;
  CREATE TABLE fabric_v2_migration_ledger(migration_id TEXT PRIMARY KEY,plan_sha256 TEXT,backup_sha256 TEXT,applied_at TEXT);
  CREATE TABLE miniapp_exhibits(card_id INTEGER PRIMARY KEY,theme_id INTEGER);
  CREATE TABLE miniapp_featured_colors(card_id INTEGER PRIMARY KEY,product_id INTEGER);
  INSERT INTO miniapp_exhibits VALUES(10,1);
  INSERT INTO miniapp_featured_colors VALUES(10,101);
  CREATE TRIGGER fail_cleanup BEFORE DELETE ON miniapp_exhibits BEGIN SELECT RAISE(ABORT,'cleanup interrupted'); END;
 `);
 f.db.prepare('INSERT INTO fabric_v2_migration_ledger VALUES(?,?,?,?)')
  .run('20261129-miniapp-schema',originalHash,'a'.repeat(64),'2026-11-29');
 const connection=await f.pool.getConnection();
 const pool={getConnection:async()=>({...connection,query:async(sql:string,args?:unknown[]):Promise<[unknown,unknown]>=>{
  if(sql.includes('@@server_uuid'))return [[{database_name:target.database,server_uuid:target.serverUuid}],[]];
  if(sql.includes('GET_LOCK'))return [[{acquired:1}],[]];
  if(sql.includes('RELEASE_LOCK'))return [[],[]];
  const compatible=sql.replace('INSERT IGNORE','INSERT OR IGNORE')
   .replace(/,\s*KEY [^\n]+/g,'').replace(/ ENGINE=InnoDB DEFAULT CHARSET=utf8mb4/g,'');
  return connection.query(compatible,args);
 }})};
 const count=(table:string)=>f.db.prepare('SELECT COUNT(*) AS count FROM '+table).get()?.count;
 try{
  await assert.rejects(migrateMiniappSchema(pool,target,'b'.repeat(64)),/cleanup interrupted/);
  assert.equal(count('miniapp_featured_colors'),1);
  assert.equal(count('miniapp_exhibits'),1);
  f.db.exec('DROP TRIGGER fail_cleanup');
  assert.equal((await migrateMiniappSchema(pool,target,'b'.repeat(64))).alreadyApplied,false);
  assert.equal(count('miniapp_exhibits'),0);
  assert.equal(count('miniapp_featured_colors'),0);
  assert.equal((await migrateMiniappSchema(pool,target,'b'.repeat(64))).alreadyApplied,true);
  assert.equal(count('miniapp_featured_products'),1);
  assert.equal(count('miniapp_pattern_themes'),1);
  assert.equal(count('miniapp_themes'),1);
  assert.equal(count('sample_cards'),2);
 }finally{f.db.close();}
});

test('staff manages pattern themes and product picks through independent routes',async()=>{
 const f=fixture();
 f.db.exec(`
  ALTER TABLE pattern_masters ADD COLUMN deleted_at TEXT;
  ALTER TABLE pattern_masters ADD COLUMN created_at TEXT;
  ALTER TABLE pattern_masters ADD COLUMN width_cm REAL;
  ALTER TABLE pattern_masters ADD COLUMN height_cm REAL;
  ALTER TABLE pattern_masters ADD COLUMN next_colorway_no INTEGER DEFAULT 3;
  ALTER TABLE pattern_colorways ADD COLUMN pattern_image_asset_id TEXT;
  ALTER TABLE pattern_colorways ADD COLUMN remark TEXT;
  INSERT INTO miniapp_settings VALUES(1,1);
  INSERT INTO miniapp_themes VALUES(2,'已停用','a1',2,0),(3,'新主题','a1',3,1);
  INSERT INTO v2_product_image_assets VALUES(13,103,'a2','ai_effect',NULL,1);
  INSERT INTO pattern_masters(id,master_no,is_active) VALUES(2,'G0009',1);
  INSERT INTO miniapp_pattern_themes VALUES(2,3);
  INSERT INTO sample_cards VALUES(12,2,1,'G0009-F001',NULL,1);
  INSERT INTO pattern_colorways(id,master_id,colorway_no,is_active) VALUES(3,2,1,1);
  INSERT INTO v2_products VALUES(201,1,3,1,1,'G0009-1-F001');
  INSERT INTO miniapp_featured_products VALUES(201,2),(102,3);
 `);
 const {publicRoutes,staffRoutes}=createMiniappRouters({db:f,pool:f.pool,assetService:{readContent:async()=>{throw Error('Unexpected');}},
  authenticate:(_req,res,next)=>{res.locals.principal=staff;next();},key,appId:'test',appSecret:'test',assignee:'3'});
 const server=express().use('/public',publicRoutes).use('/staff',staffRoutes).listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const request=(path:string,method='GET',body?:unknown)=>fetch(url+path,{method,
  ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 try{
  const list=async()=>(await (await request('/staff/featured')).json()).items.map((item:{id:string})=>item.id);
  const home=async()=>await (await request('/public/home')).json();
  const settings=async()=>await (await request('/staff/settings')).json();
  assert.ok((await settings()).themes[0].patternCount>0);
  const reorder=(ids:string[],expected:string[])=>request('/staff/theme/order','PUT',{ids,expected});
  const original=['1','2','3'],moved=['3','2','1'];
  assert.equal((await reorder(moved,original)).status,200);
  assert.deepEqual((await settings()).themes.map((t:{id:string})=>t.id),moved);
  assert.equal((await reorder(moved,original)).status,409);
  assert.equal((await reorder(original,moved)).status,200);
  const coverId='38e8ac83-4abb-45f8-a9c7-a9bd2c38b7cd';
  f.db.exec(`ALTER TABLE image_assets ADD COLUMN purpose TEXT;
   ALTER TABLE image_assets ADD COLUMN created_by TEXT;
   ALTER TABLE image_assets ADD COLUMN ref_count INTEGER DEFAULT 0;
   INSERT INTO image_assets(id,status,purpose) VALUES('${coverId}','ready','product_image');
   INSERT INTO image_asset_variants(asset_id,variant,byte_size,mime) VALUES('${coverId}','display',100,'image/webp');
   UPDATE miniapp_themes SET cover_asset_id='${coverId}' WHERE id=1;`);
  const toggle=(active:boolean,backgroundColor:string|null='#123abc')=>request('/staff/theme','PUT',
   {id:'1',title:'蓝白',coverAssetId:coverId,sortOrder:9,active,backgroundColor});
  assert.equal((await toggle(true,'red;display:none')).status,400);
  assert.equal((await toggle(false)).status,200);
  assert.equal((await (await request('/staff/featured')).json()).items[0].reason,'主题已停用');
  assert.equal((await toggle(true)).status,200);
  assert.equal((await settings()).themes[0].backgroundColor,'#123ABC');
  assert.equal((await home()).themes[0].backgroundColor,'#123ABC');
  assert.equal((await toggle(true,null)).status,200);
  assert.equal((await home()).themes[0].backgroundColor,null);
  const initial=await (await request('/staff/pattern/1')).json();
  assert.equal(initial.themeId,'1');
  assert.equal(initial.featuredProductId,'101');
  assert.deepEqual(initial.products.map((item:{id:string;coverAssetId:string|null})=>[item.id,item.coverAssetId]),
   [['101',null],['103','a2'],['102',null]]);
  assert.deepEqual(await list(),['101','201']);
  assert.equal((await request('/staff/featured/order','PUT',{expectedOrder:['201','101'],productIds:['101','201']})).status,409);
  assert.equal((await request('/staff/featured/order','PUT',{expectedOrder:['101','201'],productIds:['201','101']})).status,200);
  assert.deepEqual(await list(),['201','101']);
  const pick=(id:string,featured=true)=>request('/staff/featured/'+id,'PUT',{featured});
  assert.equal((await pick('103')).status,200);
  assert.deepEqual(await list(),['201','103']);
  assert.equal((await pick('102')).status,200);
  assert.deepEqual(await list(),['201','102']);
  assert.equal((await pick('103')).status,200);
  assert.equal((await pick('102',false)).status,200);
  assert.equal((await request('/staff/featured/999','PUT',{featured:true})).status,409);
  assert.deepEqual(await list(),['201','103']);
  const found=await (await request('/staff/pattern-catalog?themeId=1&featured=selected')).json();
  assert.equal(found.total,1);
  assert.deepEqual(found.items[0].exhibition,{theme:{id:'1',title:'蓝白',active:true},featuredCount:1});
  assert.equal((await request('/staff/pattern-catalog?featured=invalid')).status,400);
  assert.equal((await request('/public/pattern-catalog?featured=selected')).status,404);
  assert.equal((await request('/staff/featured/order','PUT',{expectedOrder:['201','103'],productIds:['103','201']})).status,200);
  assert.equal((await home()).featured[0].coverProductId,'103');
  const drawer=await (await request('/public/works/11?fabrics=1')).json();
  assert.deepEqual(drawer.fabrics.map((item:{id:string})=>item.id),['10','11']);
  assert.deepEqual(drawer.colors.map((item:{id:string})=>item.id),['103']);
  const otherBottom=await (await request('/public/works/10')).json();
  assert.deepEqual(otherBottom.colors.map((item:{id:string})=>item.id),['101','102']);
  assert.equal(otherBottom.fabrics,undefined);
  assert.equal((await request('/staff/theme/1','DELETE')).status,409);
  assert.equal((await request('/staff/theme/2','DELETE')).status,200);
  assert.equal((await request('/staff/pattern/1/theme','PUT',{themeId:null})).status,200);
  assert.equal((await home()).featured[0].coverProductId,'201');
  assert.deepEqual(await list(),['103','201']);
  assert.equal((await request('/staff/pattern/1/theme','PUT',{themeId:'3'})).status,200);
  assert.equal((await home()).featured[0].themeId,'3');
  const assign=(changes:unknown[])=>request('/staff/pattern-themes','PUT',{changes});
  const changes=[{masterId:'1',expectedThemeId:'3',themeId:null},{masterId:'2',expectedThemeId:'3',themeId:'1'}];
  const assignments=()=>f.db.prepare('SELECT master_id,theme_id FROM miniapp_pattern_themes ORDER BY master_id').all()
   .map(row=>[row.master_id,row.theme_id]);
  assert.equal((await assign([changes[0],changes[0]])).status,400);
  assert.equal((await assign([changes[0],{...changes[1],expectedThemeId:'1'}])).status,409);
  assert.equal((await assign([changes[0],{...changes[1],themeId:'99'}])).status,409);
  assert.deepEqual(assignments(),[[1,3],[2,3]]);
  assert.equal((await assign(changes)).status,200);
  assert.equal((await assign(changes)).status,200);
  assert.deepEqual(assignments(),[[2,1]]);
  f.db.exec('INSERT INTO miniapp_featured_products VALUES(101,9)');
  assert.equal((await pick('103',false)).status,200);
  assert.deepEqual(await list(),['201']);
  assert.equal((await home()).featured[0].coverProductId,'201');
 }finally{
  await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  f.db.close();
 }
});

test('showcases group by card, preserve the library image order and revoke downgraded media',async()=>{
 const f=fixture();
 try{
  const catalog=createMiniappCatalog(f,key);
  f.db.exec("INSERT INTO v2_product_image_assets VALUES(13,103,'a1','fabric_display',NULL,1)");
  const home=await catalog.home();
  assert.deepEqual(home.featured.map(item=>item.id),['10']);
  assert.equal(home.featured[0].cover,null);
  assert.equal(home.featured[0].productNo,'G0008-1-F001');
  const works=await catalog.list({q:'G0008',page:1});
  assert.deepEqual(works.items.map(item=>[item.patternNo,item.fabricName]),[['G0008','府绸'],['G0008','棉麻']]);
  assert.deepEqual((await catalog.list({q:'府绸',page:1})).items.map(item=>item.id),['10']);
  assert.deepEqual((await catalog.list({q:'G0008-F002',page:1})).items.map(item=>item.id),['11']);
  assert.deepEqual((await catalog.list({q:'',tag:'7',page:1})).items.map(item=>item.id),['10','11']);
  assert.deepEqual((await catalog.list({q:'棉麻',tag:'7',page:1})).items.map(item=>item.id),['11']);
  f.db.exec("INSERT INTO shared_tags(id,name,dimension,is_archived) VALUES(21,'蓝色','color',0),(22,'粉色','color',0),(23,'旧色','color',1),(24,'未关联','color',0); INSERT INTO pattern_master_tag_links VALUES(1,21),(1,22),(1,23)");
  assert.deepEqual((await catalog.tags('color')).map(t=>t.id).sort(),['21','22']);
  for(const colors of ['21','22','21,22','21,999']){
   const result=await catalog.list(listInput.parse({tags:'7',colors,fabrics:'2'}));
   assert.deepEqual(result.items.map(item=>item.id),['11']);
  }
  for(const colors of ['7','23','24'])assert.deepEqual((await catalog.list(listInput.parse({colors}))).items,[]);
  assert.deepEqual((await catalog.list(listInput.parse({tags:'999,7',fabrics:'2,999'}))).items.map(item=>item.id),['11']);
  assert.deepEqual((await catalog.list(listInput.parse({tags:'7',fabrics:'1,2',q:'府绸'}))).items.map(item=>item.id),['10']);
  const sku={q:'G0008-2-F001',page:1};
  const exact=await catalog.list({...sku,theme:'1',tags:['7'],colors:['21'],fabrics:['1']});
  assert.deepEqual(exact.items.map(x=>[x.id,x.matchedProductId,x.productNo,x.cover]),[['10','102',sku.q,null]]);
  for(const filter of [{theme:'2'},{fabrics:['2']},{colors:['23']},{q:'G0008-2-F002'}]){
   assert.deepEqual((await catalog.list({...sku,...filter})).items,[]);
  }
  f.db.exec("INSERT INTO v2_product_image_assets VALUES(14,102,'a2','fabric_display',NULL,1)");
  assert.match((await catalog.list(sku)).items[0].cover!,/^\/media\/cover\/10\/14\//);
  f.db.exec('DELETE FROM v2_product_image_assets WHERE id=14');
  const native=nativeSelectionPage({request:()=>catalog.detail('10')});
  let opened:Promise<void>|undefined;
  native.openBrowsePage=(view:string,params:any)=>{assert.equal(view,'detail');opened=native.loadDetail(params.id,params.productId);};
  const target={currentTarget:{dataset:{id:'10',productId:exact.items[0].matchedProductId}}};
  native.openWork(target);
  await opened;
  assert.equal(native.data.requestedProduct,'102');
  assert.equal(native.data.color.productNo,sku.q);
  f.db.exec('UPDATE v2_products SET is_active=0 WHERE id=102');
  assert.deepEqual((await catalog.list(sku)).items,[]);
  await native.loadDetail('10','102');
  assert(native.data.error);
  assert.equal(native.data.work,null);
  f.db.exec('UPDATE v2_products SET is_active=1 WHERE id=102');
  assert.deepEqual((await catalog.fabrics('府绸',1)).items,[{id:'1',name:'府绸'}]);
  assert.deepEqual((await catalog.fabrics('F001',1)).items,[]);
  assert.deepEqual((await catalog.list({q:'',tag:'8',page:1})).items,[]);
  f.db.exec('UPDATE sample_cards SET is_active=0 WHERE id=11');
  assert.deepEqual((await catalog.list({q:'',tag:'7',page:1})).items.map(item=>item.id),['10']);
  const detail=await catalog.detail('10',true);
  assert.deepEqual(detail?.fabrics?.map(fabric=>fabric.id),['10']);
  assert.deepEqual(detail?.colors.map(item=>item.id),['101','102']);
  assert.deepEqual(detail?.colors.map(item=>item.productNo),['G0008-1-F001','G0008-2-F001']);
  assert.deepEqual(detail?.colors[0].display.map(src=>src.split('/')[4]),['11','10']);
  const sig=detail!.colors[0].display[0].split('/').at(-1)!;
  assert.equal((await catalog.media('work','10',sig,'11'))?.assetId,'a2');
  assert.equal(await catalog.media('work','11',sig,'11'),null);
  f.db.exec("UPDATE miniapp_themes SET is_active=0 WHERE id=1");
  assert.equal(await catalog.media('work','10',sig,'11'),null);
  assert.equal(await catalog.detail('10'),null);
 }finally{f.db.close();}
});

test('public fabric directory paginates a large catalog and matches names only',async()=>{
 const f=fixture();
 try{
  const addFabric=f.db.prepare("INSERT INTO v2_fabrics VALUES(?,?,?,1,NULL,NULL,NULL,NULL)");
  const addCard=f.db.prepare('INSERT INTO sample_cards VALUES(?,1,?,?,NULL,1)');
  const addPhoto=f.db.prepare("INSERT INTO v2_product_image_assets VALUES(?,?,'a1','fabric_display',NULL,1)");
  const addProduct=f.db.prepare('INSERT INTO v2_products VALUES(?,?,1,1,1,?)');
  for(let i=200;i<320;i++){
   addFabric.run(i,'F'+i,'测试面料 '+i);
   addCard.run(i,i,'G0008-F'+i);
   addProduct.run(i,i,'G0008-1-F'+i);
   addPhoto.run(i,i);
  }
  const catalog=createMiniappCatalog(f,key);
  const pages=await Promise.all(Array.from({length:8},(_,index)=>catalog.fabrics('测试面料',index+1)));
  assert.deepEqual(pages.map(page=>page.items.length),[16,16,16,16,16,16,16,8]);
  assert.equal(new Set(pages.flatMap(page=>page.items.map(item=>item.id))).size,120);
  assert.equal(pages[7].more,false);
  assert.deepEqual((await catalog.fabrics('面料 319',1)).items,[{id:'319',name:'测试面料 319'}]);
  assert.deepEqual((await catalog.fabrics('F319',1)).items,[]);
 }finally{f.db.close();}
});

test('featured takes the first effect of each exact product and keeps collection covers separate',async()=>{
 const f=fixture();
 try{
  f.db.exec(`INSERT INTO v2_product_image_assets VALUES(13,101,'a3','ai_effect',NULL,2),
   (14,101,'a1','ai_effect',NULL,1),(15,102,'a2','ai_effect',NULL,1);
   INSERT INTO miniapp_featured_products VALUES(102,2)`);
  const catalog=createMiniappCatalog(f,key);
  const home=await catalog.home();
  const cover=home.featured[0].cover!;
  assert.equal(cover.split('/')[4],'14');
  assert.deepEqual(home.featured.map(item=>[item.id,item.coverProductId]),[['10','101']]);
  assert.equal((await catalog.media('cover','10',cover.split('/').at(-1)!,'14'))?.assetId,'a1');
  f.db.exec('UPDATE v2_product_image_assets SET sort_order=0 WHERE id=13');
  assert.equal((await catalog.home()).featured[0].cover?.split('/')[4],'13');
  assert.equal((await catalog.list({q:'',page:1})).items[0].cover?.split('/')[4],'11');
  assert.equal((await catalog.detail('10'))?.cover?.split('/')[4],'11');
 }finally{f.db.close();}
});

test('staff can publish either spotlight and only matching, visible product photos can be compared',async()=>{
 const f=fixture();
 try{
  f.db.exec("INSERT INTO v2_product_image_assets VALUES(13,103,'a1','fabric_display',NULL,1)");
  const catalog=createMiniappCatalog(f,key);
  const spotlights=createMiniappSpotlights(catalog.workPhoto);
  const tx=await f.pool.getConnection();
  const first={productId:'101',photos:{display:'11',detail:null}};
  const second={productId:'103',photos:{display:'13',detail:null}};
  const pair=spotlightInput.parse({mode:'compare',title:'',note:'同配色',members:[first,second]});
  await assert.rejects(spotlights.save(tx,{...pair,members:[first,{...second,photos:first.photos}]}),/spotlight_unavailable/);
  await spotlights.save(tx,pair);
  assert.equal(await spotlights.public(f),null);
  await spotlights.activate(tx,'1');
  const activePair=await spotlights.public(f);
  assert.deepEqual(activePair?.members.map(item=>item.fabricId),['1','2']);
  assert.deepEqual(activePair?.members.map(({composition,weight,weightUnit,width})=>[composition,weight,weightUnit,width]),
   [['全棉',120,'gsm',145],[null,null,null,148]]);
  assert.deepEqual((await catalog.otherFabrics('10','101',1))?.items.map(item=>item.productId),['103']);
  const availableViews=(await catalog.detail('10'))?.colors.map(color=>color.comparisonViews);
  assert.deepEqual(availableViews,[['display'],[]]);
  assert.deepEqual((await catalog.otherFabrics('10','101',1,'detail'))?.items,[]);
  const match=(await catalog.otherFabrics('10','101',1,'display'))?.items[0];
  assert.equal(match?.productNo,'G0008-1-F002');
  assert.equal(match?.photos.display?.split('/')[4],'13');
  assert.deepEqual((await catalog.otherFabrics('10','102',1))?.items,[]);
  assert.deepEqual((await catalog.list({q:'',page:1,fabric:'2'})).items.map(item=>item.id),['11']);
  await spotlights.save(tx,{mode:'recommend',title:'本期面料',note:'',members:[second]});
  await spotlights.activate(tx,'2');
  assert.equal((await spotlights.public(f))?.title,'本期面料');
  f.db.exec('UPDATE sample_cards SET is_active=0 WHERE id=11');
  assert.equal(await spotlights.public(f),null);
  await assert.rejects(spotlights.activate(tx,'1'),/spotlight_unavailable/);
  await spotlights.activate(tx,null);
  assert.equal((await spotlights.list(f)).activeId,null);
 }finally{f.db.close();}
});

test('AC-181: recommendation groups chosen images in product order with dimensions and legacy URLs',async()=>{
 const f=fixture();
 try{
  f.db.exec(`UPDATE image_asset_variants SET width=960,height=720 WHERE asset_id='a2';
   INSERT INTO v2_product_image_assets VALUES(13,101,'a1','ai_effect',NULL,2);`);
  const spotlights=createMiniappSpotlights(createMiniappCatalog(f,key).workPhoto);
  const tx=await f.pool.getConnection();
  const slides=[{kind:'effect',id:'13'},{kind:'display',id:'10'},{kind:'detail',id:'12'},{kind:'display',id:'11'}];
  const config=spotlightInput.parse({mode:'recommend',title:'面料故事',note:'',members:[{productId:'101',slides}]});
  await spotlights.save(tx,config);
  await spotlights.activate(tx,'1');
  const member=(await spotlights.public(f))?.members[0];
  assert.deepEqual(member?.slides.map(slide=>[slide.id,slide.kind,slide.width,slide.height]),
   [['12','detail',720,960],['11','display',960,720],['10','display',720,960],['13','effect',720,960]]);
  assert.ok(member?.photos.display?.includes('/11/'));
  assert.ok(member?.slides[3].cover.includes('/cover/'));
  assert.deepEqual((await spotlights.images(f,'101')).map(image=>image.kind).sort(),['detail','display','display','effect']);
  const invalid=spotlightInput.parse({...config,members:[{productId:'101',slides:[{kind:'display',id:'12'}]}]});
  await assert.rejects(spotlights.save(tx,invalid,'1'),/spotlight_unavailable/);
  assert.equal(spotlightInput.safeParse({...config,members:[{productId:'101',slides:[slides[0],slides[0]]}]}).success,false);
 }finally{f.db.close();}
});

test('formal selection writes only chosen colors, rejects a different account and serializes edits with preparation',async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  const body={requestId:'request-id-12345678',profile,productIds:['101','103']};
  const submit=await orders.submit('1',body);
  assert.deepEqual(await orders.submit('1',body),submit);
  await assert.rejects(orders.submit('1',{...body,profile:{...profile,address:'另一个地址'}}),{
   message:'submission_conflict',details:{orderId:submit.id}
  });
  assert.equal(f.db.prepare('SELECT COUNT(*) AS count FROM customer_sample_sessions').get()?.count,1);
  assert.deepEqual(f.db.prepare('SELECT product_id,card_id FROM customer_sample_manual_events ORDER BY product_id').all().map(row=>[row.product_id,row.card_id]),[[101,10],[103,11]]);
  assert.deepEqual(await orders.history(f,'2',1),{items:[],more:false});
  const initial=(await orders.history(f,'1',1)).items[0];
  assert.equal(initial.profile.address,profile.address);
  const first={revision:1,selectionVersion:initial.selectionVersion};
  await assert.rejects(orders.edit('2',submit.id,{...first,address:profile.address,productIds:['101']}),{message:'not_found'});
  await assert.rejects(orders.prepare(staff,submit.id,first),{message:'match_customer'});
  f.db.exec('UPDATE miniapp_orders SET needs_match=0');
  f.db.exec("UPDATE customer_sample_items SET removed_at='2026-11-27',removed_by_user_id=3 WHERE product_id=103");
  await assert.rejects(orders.edit('1',submit.id,{...first,address:'新地址',productIds:['102']}),{message:'selection_conflict'});
  await assert.rejects(orders.prepare(staff,submit.id,first),{message:'selection_conflict'});
  const current=(await orders.history(f,'1',1)).items[0];
  assert.deepEqual(current.items.map(item=>item.productId),['101']);
  await orders.edit('1',submit.id,{revision:current.revision,selectionVersion:current.selectionVersion,address:'新地址',productIds:['102']});
  const latest=(await orders.history(f,'1',1)).items[0];
  const prepare={revision:latest.revision,selectionVersion:latest.selectionVersion};
  await orders.prepare(staff,submit.id,prepare);
  await orders.prepare(staff,submit.id,prepare);
  await assert.rejects(orders.edit('1',submit.id,{revision:latest.revision,selectionVersion:latest.selectionVersion,address:'旧地址',productIds:['101']}),{message:'preparation_started'});
  assert.deepEqual(f.db.prepare('SELECT product_id FROM customer_sample_items WHERE removed_at IS NULL').all().map(row=>row.product_id),[102]);
  const saved=(await orders.history(f,'1',1)).items[0];
  assert.equal(saved.profile.address,'新地址');
  assert.equal(saved.started,true);
  assert.equal(saved.prepared,true);
  assert.equal(saved.revision,latest.revision+1);
  await orders.shipping(staff,submit.id,{value:'人工修正地址',revision:saved.revision});
  assert.equal((await orders.history(f,'1',1)).items[0].profile.address,'人工修正地址');
  const prepared=(await orders.history(f,'1',1)).items[0];
  assert.equal(prepared.prepared,true);
  assert.equal((await orders.shipping(staff,submit.id))?.prepared,true);
  await assert.rejects(orders.edit('1',submit.id,{revision:prepared.revision,selectionVersion:prepared.selectionVersion,address:'已冻结',productIds:['102']}),{message:'preparation_started'});
 }finally{f.db.close();}
});

test('AC-182: retained picks can be edited and prepared after leaving the public exhibition',async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  const {id}=await orders.submit('1',{requestId:'retained-selection-123',profile,productIds:['101','103']});
  f.db.exec('UPDATE miniapp_orders SET needs_match=0; UPDATE sample_cards SET is_active=0 WHERE id=11');
  const initial=await orders.detail(f,'1',id);
  await orders.edit('1',id,{revision:initial.revision,selectionVersion:initial.selectionVersion,address:'新地址',productIds:['102','103']});
  const edited=await orders.detail(f,'1',id);
  assert.deepEqual(edited.items.map(item=>item.productId).sort(),['102','103']);
  assert.equal(edited.items.find(item=>item.productId==='103')?.cardNo,'G0008-F002');
  f.db.exec('UPDATE miniapp_themes SET is_active=0; UPDATE v2_products SET is_available_for_sampling=0 WHERE id=103');
  await assert.rejects(orders.prepare(staff,id,edited),{message:'unavailable_for_preparation',products:['103'],details:{productNos:['G0008-1-F002']}});
  assert.equal((await orders.detail(f,'1',id)).prepared,false);
  await assert.rejects(orders.submit('1',{requestId:'new-selection-invalid',profile,productIds:['102']}),{message:'unavailable_colors'});
  f.db.exec('UPDATE v2_products SET is_available_for_sampling=1 WHERE id=103');
  await orders.prepare(staff,id,edited);
  assert.equal((await orders.detail(f,'1',id)).prepared,true);
 }finally{f.db.close();}
});

test('AC-182: same-name check is limited to the assigned order and discloses no foreign customer data',async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  const {id}=await orders.submit('1',{requestId:'match-name-check-123',profile,productIds:['101']});
  assert.deepEqual(await orders.customerMatch(staff,id),{nameStatus:'available'});
  f.db.prepare('INSERT INTO customers(id,display_name,profile_json,owner_user_id,created_by_user_id) VALUES (9,?,?,9,9)').run(profile.company,'{}');
  assert.deepEqual(await orders.customerMatch(staff,id),{nameStatus:'restricted'});
  await assert.rejects(orders.customerMatch({...staff,userId:'9',sessionId:'9'},id),{message:'not_found'});
  f.db.exec("INSERT INTO customer_access VALUES (9,3,'edit')");
  assert.deepEqual(await orders.customerMatch(staff,id),{nameStatus:'editable'});
 }finally{f.db.close();}
});

test('invalidated colors and downstream write failures leave no partial selection or profile',async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  const body={requestId:'request-id-12345678',profile,productIds:['101','103']};
  f.db.exec('UPDATE v2_products SET is_available_for_sampling=0 WHERE id=103');
  await assert.rejects(orders.submit('1',body),{message:'unavailable_colors',products:['103']});
  f.db.exec(`UPDATE v2_products SET is_available_for_sampling=1 WHERE id=103;
   CREATE TRIGGER fail_item BEFORE INSERT ON customer_sample_manual_events BEGIN SELECT RAISE(ABORT,'stop'); END;`);
  await assert.rejects(orders.submit('1',body),/stop/);
  for(const table of ['customer_sample_sessions','customer_sample_items','miniapp_orders'])
   assert.equal(f.db.prepare('SELECT COUNT(*) AS count FROM '+table).get()?.count,0);
  assert.equal(await orders.profile(f,'1'),null);
 }finally{f.db.close();}
});

test('an order exposes only its own visible thumbnails and edits the recipient seen by staff',async()=>{
 const f=fixture();
 const orders=createMiniappOrders(f.pool,'3');
 const {publicRoutes,staffRoutes}=createMiniappRouters({db:f,pool:f.pool,assetService:{readContent:async()=>{throw Error('Unexpected');}},
  authenticate:(_req,res,next)=>{res.locals.principal=staff;next();},key,appId:'test',appSecret:'test',assignee:'3'});
 const server=express().use('/customer',publicRoutes).use('/staff',staffRoutes).listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const auth=createMiniappAuth(key);
 const headers={Authorization:'Bearer '+auth.issue('1'),'Content-Type':'application/json'};
 try{
  const {id}=await orders.submit('1',{requestId:'recipient-edit-1234',profile,productIds:['101','103']});
  const path=url+'/customer/selections/'+id;
  assert.equal((await fetch(path)).status,401);
  assert.equal((await fetch(path,{headers:{Authorization:'Bearer '+auth.issue('2')}})).status,404);
  const before=await (await fetch(path,{headers})).json();
  assert.deepEqual(before.items.map((item:{productId:string;thumbnail:string|null})=>[item.productId,Boolean(item.thumbnail)]),[['101',true],['103',false]]);
  assert.match(before.items[0].thumbnail,/\/media\/work\/10\/11\/.+\?size=thumb$/);
  const recipient={contact:'周女士',phone:'13900139000',address:'上海市示例路\n15号二楼'};
  const input={...recipient,revision:before.revision,selectionVersion:before.selectionVersion,productIds:['101','103']};
  const put=(value:object)=>fetch(path,{method:'PUT',headers,body:JSON.stringify(value)});
  assert.equal((await put({...input,phone:'12'})).status,400);
  assert.equal((await put(input)).status,200);
  assert.equal((await put(input)).status,409);
  for(const endpoint of [path,url+'/staff/order/'+id+'/shipping']){
   const saved=await (await fetch(endpoint,{headers})).json();
   assert.deepEqual(saved.profile,{...profile,...recipient});
   assert.equal(saved.revision,before.revision+1);
  }
  const todo=await (await fetch(url+'/staff/todo')).json();
  assert.deepEqual(todo.items[0].profile,{...profile,...recipient});
  assert.equal(f.db.prepare('SELECT contact_name FROM customer_sample_sessions WHERE id=?').get(id)?.contact_name,recipient.contact);
  assert.deepEqual(await orders.profile(f,'1'),profile);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS count FROM customer_sample_manual_events').get()?.count,2);
  f.db.exec('UPDATE miniapp_themes SET is_active=0');
  const hidden=await (await fetch(path,{headers})).json();
  assert.equal(hidden.items[0].thumbnail,null);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));f.db.close();}
});

test('first customer confirmation checks the assignee, then binds the selected contact and keeps repeat selections independent',async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  const input={requestId:'first-customer-123456',profile,productIds:['101']};
  const {id}=await orders.submit('1',input);
  await assert.rejects(orders.confirmCustomer({...staff,userId:'9',sessionId:'9'},id,{revision:1}),{message:'not_found'});
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM customers').get()?.n,0);
  await orders.confirmCustomer(staff,id,{revision:1});
  assert.equal(f.db.prepare('SELECT display_name FROM customers').get()?.display_name,profile.company);
  assert.equal(f.db.prepare('SELECT contact_name FROM customer_sample_sessions').get()?.contact_name,profile.contact);
  assert.match(String(f.db.prepare('SELECT contact_id FROM customer_sample_sessions').get()?.contact_id),/^[0-9a-f]{32}$/);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM customer_session_links').get()?.n,1);
  assert.equal((await orders.history(f,'1',1)).items[0].needsMatch,false);
  const linked=await orders.detail(f,'1',id);
  await orders.edit('1',id,{revision:linked.revision,selectionVersion:linked.selectionVersion,address:profile.address,contact:'新收件人',productIds:['101']});
  assert.equal((await orders.detail(f,'1',id)).profile.contact,'新收件人');
  assert.equal(f.db.prepare('SELECT contact_name FROM customer_sample_sessions WHERE id=?').get(id)?.contact_name,profile.contact);
  f.db.prepare('UPDATE customer_sample_sessions SET contact_id=NULL,contact_name=NULL WHERE id=?').run(id);
  const noContact=await orders.detail(f,'1',id);
  await orders.edit('1',id,{revision:noContact.revision,selectionVersion:noContact.selectionVersion,address:profile.address,contact:'另一个收件人',productIds:['101']});
  assert.equal((await orders.detail(f,'1',id)).profile.contact,'另一个收件人');
  assert.equal(f.db.prepare('SELECT contact_name FROM customer_sample_sessions WHERE id=?').get(id)?.contact_name,null);
  const second=await orders.submit('1',{...input,requestId:'second-customer-123456',profile:{...profile,contact:'陈女士'}});
  assert.notEqual(id,second.id);
  assert.equal((await orders.history(f,'1',1)).items[0].needsMatch,true);
 }finally{f.db.close();}
});

for(const existing of [false,true])test('multiline order address remains intact when linking '+(existing?'a new contact':'a new customer'),async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  if(existing)f.db.prepare('INSERT INTO customers(id,display_name,profile_json,owner_user_id) VALUES (?,?,?,?)')
   .run(20,profile.company,JSON.stringify(parseCustomerProfile({displayName:profile.company})),3);
  const address='园区一路 1 号\r\n 北区\n三楼\t301';
  const {id}=await orders.submit('1',{requestId:'customer-multiline-001',profile:{...profile,address},productIds:['101']});
  const result=await orders.confirmCustomer(staff,id,{revision:1,...(existing?{customerId:'20'}:{})});
  assert.equal(result.revision,2);
  const row=f.db.prepare('SELECT profile_json FROM customers').get()!;
  const saved=JSON.parse(String(row.profile_json));
  assert.equal(saved.contacts[0].address,'园区一路 1 号 北区 三楼 301');
  if(!existing)assert.equal(saved.region,saved.contacts[0].address);
  assert.equal((await orders.detail(f,'1',id)).profile.address,address);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM customers').get()?.n,1);
 }finally{f.db.close();}
});

test('administrators can process an existing unmatched miniapp order while the assigned salesperson retains access',async()=>{
 const f=fixture();
 try{
  const admin={...staff,userId:'8',sessionId:'8',role:'admin' as const};
  const otherSales={...staff,userId:'9',sessionId:'9'};
  f.db.exec("INSERT INTO v2_access_users VALUES(8,'admin',1); INSERT INTO v2_access_sessions VALUES(8,8,NULL,'2028-01-01');");
  const orders=createMiniappOrders(customerEnabledPool(f.pool),'3');
  const input={requestId:'admin-todo-original-01',profile,productIds:['101']};
  const {id}=await orders.submit('1',input);
  const todoIds=async(actor:typeof admin|typeof staff)=>(await orders.todos(f,actor,1)).items.map(item=>item.id);
  assert.deepEqual(await todoIds(admin),[id]);
  assert.deepEqual(await todoIds(staff),[id]);
  assert.deepEqual(await todoIds(otherSales),[]);
  assert.deepEqual((await orders.todos(f,staff,1,'#'+id)).items.map(item=>item.id),[id]);
  assert.deepEqual((await orders.todos(f,staff,1,profile.contact)).items.map(item=>item.id),[id]);
  assert.deepEqual((await orders.todos(f,staff,1,'无匹配待办')).items,[]);
  assert.deepEqual((await orders.todos(f,otherSales,1,'#'+id)).items,[]);
  await assert.rejects(orders.confirmCustomer(otherSales,id,{revision:1}),{message:'not_found'});
  await orders.confirmCustomer(admin,id,{revision:1});
  const customer=f.db.prepare('SELECT owner_user_id,created_by_user_id FROM customers').get();
  assert.equal(customer?.owner_user_id,3);
  assert.equal(customer?.created_by_user_id,8);
  assert.deepEqual(await todoIds(staff),[id]);
  assert.deepEqual(await todoIds(otherSales),[]);
  const [matched]=(await orders.todos(f,admin,1)).items;
  assert.equal(matched.needsMatch,false);
  await orders.prepare(admin,id,{revision:matched.revision,selectionVersion:matched.selectionVersion});
  assert.deepEqual(await todoIds(admin),[]);
  assert.equal((await orders.history(f,'1',1)).items[0].prepared,true);
  const repeat=await orders.submit('1',{...input,requestId:'admin-todo-repeat-0001'});
  assert.notEqual(repeat.id,id);
  assert.equal((await orders.history(f,'1',1)).items[0].needsMatch,false);
  assert.deepEqual(await todoIds(staff),[repeat.id]);
 }finally{f.db.close();}
});

test('a verified WeChat account keeps using the same contact in a pre-existing customer profile',async()=>{
 const f=fixture();
 try{
  const orders=createMiniappOrders(f.pool,'3');
  const existing=parseCustomerProfile({displayName:profile.company,contacts:[{name:profile.contact,phone:profile.phone,wechat:null}]});
  f.db.prepare('INSERT INTO customers(id,display_name,profile_json,owner_user_id) VALUES (?,?,?,?)')
   .run(20,profile.company,JSON.stringify(existing),3);
  const contactId=hydrateContactIds(existing,'20').contacts[0].id!;
  const input={requestId:'legacy-customer-first-01',profile,productIds:['101']};
  const first=await orders.submit('1',input);
  f.db.prepare('INSERT INTO customer_session_links(session_id,customer_id,linked_by_user_id,row_version) VALUES (?,NULL,3,2)').run(first.id);
  assert.deepEqual(await orders.confirmCustomer(staff,first.id,{revision:1,customerId:'20',contactId}),{
   id:first.id,revision:2,association:{company:existing.displayName,contact:profile.contact}
  });
  assert.equal(f.db.prepare('SELECT row_version FROM customer_session_links WHERE session_id=?').get(first.id)?.row_version,3);
  const second=await orders.submit('1',{...input,requestId:'legacy-customer-repeat-02'});
  assert.notEqual(first.id,second.id);
  assert.equal((await orders.history(f,'1',1)).items[0].needsMatch,false);
  assert.equal(f.db.prepare('SELECT customer_id FROM customer_session_links WHERE session_id=?').get(second.id)?.customer_id,20);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM customers').get()?.n,1);
 }finally{f.db.close();}
});

test('login keeps raw WeChat identity out of the database and refuses tampered or stale credentials',async()=>{
 const now=1_800_000_000_000;
 const auth=createMiniappAuth(key,()=>now);
 const token=auth.issue('8');
 assert.equal(auth.verify('Bearer '+token),'8');
 assert.notEqual(auth.ownerKey('example-openid'),'example-openid');
 assert.throws(()=>auth.verify('Bearer '+token.replace(/^8/,'9')),{message:'login_required'});
 assert.throws(()=>createMiniappAuth(key,()=>now+8*86_400_000).verify('Bearer '+token),{message:'login_required'});
 assert.equal(miniappConfig({}),null);
 assert.throws(()=>miniappConfig({FABRIC_MINIAPP_ENABLED:'true'}),/configuration/);
});

test('AC-182: independent signing rotation, overlap and rollback keep the same account and order',async()=>{
 const f=fixture(),openId='synthetic-wechat-identity';
 f.db.exec("INSERT INTO v2_product_image_assets VALUES(13,101,'a3','ai_effect',NULL,1)");
 const identity=key.toString('hex'),session=Buffer.alloc(32,8).toString('hex'),media=Buffer.alloc(32,9).toString('hex');
 const today=new Date(),until=new Date(today.getTime()+86_400_000).toISOString();
 const env={FABRIC_MINIAPP_ENABLED:'true',FABRIC_MINIAPP_APP_ID:'wx1234567890abcdef',FABRIC_MINIAPP_APP_SECRET:'fixture',FABRIC_MINIAPP_STAFF_ID:'3'};
 const options={db:f,pool:f.pool,assetService:{readContent:async()=>({body:source,mime:'image/png',byteSize:source.length,etag:'"sample"'})},
  authenticate:(_req:any,res:any)=>res.sendStatus(401),fetch:async()=>new Response(JSON.stringify({openid:openId}))};
 const source=await sharp({create:{width:64,height:64,channels:3,background:'#485a69'}}).png().toBuffer();
 const app=express();
 const mount=(name:string,keys:Record<string,string>)=>app.use('/'+name,createMiniappRouters({...options,...miniappConfig({...env,...keys})!}).publicRoutes);
 const legacy={FABRIC_MINIAPP_KEY:identity};
 const split={FABRIC_MINIAPP_IDENTITY_KEY:identity,FABRIC_MINIAPP_SESSION_KEY:session,FABRIC_MINIAPP_MEDIA_KEY:media};
 const overlap={FABRIC_MINIAPP_SESSION_PREVIOUS_KEY:identity,FABRIC_MINIAPP_MEDIA_PREVIOUS_KEY:identity,FABRIC_MINIAPP_PREVIOUS_KEYS_UNTIL:until};
 mount('legacy',legacy);
 mount('candidate',{...legacy,FABRIC_MINIAPP_CANDIDATE:'true'});
 mount('split',{...split,...overlap});
 mount('expired',{...split,...overlap,FABRIC_MINIAPP_PREVIOUS_KEYS_UNTIL:today.toISOString()});
 mount('rollback',{...legacy,FABRIC_MINIAPP_SESSION_PREVIOUS_KEY:session,FABRIC_MINIAPP_MEDIA_PREVIOUS_KEY:media,FABRIC_MINIAPP_PREVIOUS_KEYS_UNTIL:until});
 assert.throws(()=>miniappConfig({...env,...legacy,FABRIC_MINIAPP_IDENTITY_KEY:session}),/configuration/i);
 assert.throws(()=>miniappConfig({...env,...split,FABRIC_MINIAPP_MEDIA_PREVIOUS_KEY:identity}),/configuration/i);
 const server=app.listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const login=async(phase:string)=>{
  const res=await fetch(url+'/'+phase+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'fake'})});
  assert.equal(res.status,200);return (await res.json()).token as string;
 };
 const request=(phase:string,path:string,token?:string)=>fetch(url+'/'+phase+path,{headers:token?{Authorization:'Bearer '+token}:{}});
 try{
  const before=await login('legacy'),accountId=createMiniappAuth(key).verify('Bearer '+before);
  const order=await createMiniappOrders(f.pool,'3').submit(accountId,{requestId:'rotation-sample-order',profile,productIds:['101']});
  const oldPhoto=(await (await request('legacy','/home')).json()).featured[0].cover;
  assert.equal((await fetch(url+'/legacy/login',{method:'POST',headers:{'X-Fabric-Miniapp-Candidate':'1'}})).status,403);
  assert.equal((await fetch(url+'/legacy'+oldPhoto+'?fabric_candidate=1')).status,403);
  assert.equal((await fetch(url+'/legacy/candidate-status')).status,404);
  assert.deepEqual(await (await fetch(url+'/candidate/candidate-status')).json(),{candidate:true});
  assert.equal((await fetch(url+'/candidate/home',{headers:{'X-Fabric-Miniapp-Candidate':'1'}})).status,200);
  assert.equal((await fetch(url+'/candidate'+oldPhoto+'?fabric_candidate=1')).status,200);
  const after=await login('split');
  assert.notEqual(after,before);
  const fresh=(await (await request('split','/home')).json()).featured[0].cover;
  assert.notEqual(fresh,oldPhoto);
  for(const [phase,token] of [['split',before],['split',after],['expired',after],['rollback',after],['rollback',await login('rollback')]]){
   const detail=await request(phase,'/selections/'+order.id,token);
   assert.equal(detail.status,200);assert.equal((await detail.json()).id,order.id);
  }
  assert.equal((await request('expired','/selections/'+order.id,before)).status,401);
  assert.equal((await request('split',oldPhoto)).status,200);
  assert.equal((await request('expired',oldPhoto)).status,404);
  assert.equal((await request('rollback',fresh)).status,200);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM miniapp_accounts').get()?.n,3);
  f.db.exec('UPDATE miniapp_themes SET is_active=0 WHERE id=1');
  for(const path of [oldPhoto,fresh])assert.equal((await request('split',path)).status,404);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));f.db.close();}
});

test('AC-182: history summaries and missing bag photo batches avoid reading full details',async()=>{
 const f=fixture();
 const order=await createMiniappOrders(f.pool,'3').submit('1',{requestId:'summary-fixture-order',profile,productIds:['101','102']});
 f.db.exec("INSERT INTO v2_product_image_assets VALUES(15,102,'a3','detail',NULL,1)");
 let queries=0;
 const {publicRoutes}=createMiniappRouters({db:{query:(...args)=>{queries++;return f.query(...args);}},pool:f.pool,
  assetService:{readContent:async()=>{throw Error('unexpected media bytes');}},authenticate:(_req,res)=>{res.sendStatus(401);},key,appId:'test',appSecret:'test',assignee:'3'});
 const server=express().use(publicRoutes).listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const headers={Authorization:'Bearer '+createMiniappAuth(key).issue('1')};
 try{
  const legacy=await (await fetch(url+'/selections',{headers})).text();
  const legacyQueries=queries;
  queries=0;
  const summary=await (await fetch(url+'/selections?view=summary',{headers})).text();
  const summaryQueries=queries;
  queries=0;
  const cards=await Promise.all(['10','11'].map(id=>fetch(url+'/works/'+id).then(res=>res.text())));
  const detailQueries=queries;
  queries=0;
  const response=await fetch(url+'/work-thumbnails',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:[
   {cardId:'10',productId:'101'},{cardId:'10',productId:'102'},{cardId:'11',productId:'101'}]})});
  const batch=await response.text();
  console.log('Miniapp read fixture:',JSON.stringify({history:{old:{bytes:Buffer.byteLength(legacy),queries:legacyQueries},summary:{bytes:Buffer.byteLength(summary),queries:summaryQueries}},bag:{old:{requests:2,queries:detailQueries,bytes:cards.reduce((sum,body)=>sum+Buffer.byteLength(body),0)},batch:{requests:1,queries,bytes:Buffer.byteLength(batch)}}}));
  const list=JSON.parse(summary);
  assert.deepEqual(list,{items:[{id:order.id,date:JSON.parse(legacy).items[0].date,count:2,prepared:false}],more:false});
  assert.equal(summaryQueries,1);assert.ok(summary.length<legacy.length);
  assert.equal(response.status,200);assert.equal(queries,1);
  const {items}=JSON.parse(batch);
  assert.deepEqual(items.map((item:any)=>[item.cardId,item.productId]),[['10','101'],['10','102']]);
  assert.match(items.find((item:any)=>item.productId==='102').thumbnail,/\/media\/work\/10\/15\/.+\?size=thumb$/);
  assert.ok(JSON.parse(legacy).items[0].profile.contact);
  f.db.exec("UPDATE customer_sample_items SET removed_at='now' WHERE product_id=102; UPDATE miniapp_orders SET started_at='now'");
  const updated=await (await fetch(url+'/selections?view=summary',{headers})).json();
  assert.deepEqual(updated,{items:[{...list.items[0],count:1,prepared:true}],more:false});
  const other=await (await fetch(url+'/selections?view=summary',{headers:{Authorization:'Bearer '+createMiniappAuth(key).issue('2')}})).json();
  assert.deepEqual(other,{items:[],more:false});
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));f.db.close();}
});

test('native developer preview, experience and release share the online host; explicit developer candidates stay isolated',async()=>{
 const production='https://grandtex.vip/api/public/miniapp';
 const candidate='https://candidate.example/api/public/miniapp';
 function transport(envVersion:string,candidateApi:string,isIsolated=true){
  type Transport={restore():Promise<void>;request(path:string):Promise<unknown>;privateRequest(path:string,method?:string,data?:unknown):Promise<unknown>;media(path:string):string;storageKey(key:string):string};
  const module={exports:{} as Transport},urls:string[]=[],headers:Record<string,string>[]=[],methods:string[]=[],storage=new Map();
  runInNewContext(readFileSync('miniprogram/lib/transport.js','utf8'),{module,require:()=>({candidateApi}),wx:{
   getAccountInfoSync:()=>({miniProgram:{envVersion}}),
   request(options:any){
    urls.push(options.url);headers.push(options.header);methods.push(options.method);
    const checking=options.url.endsWith('/candidate-status');
    options.success({statusCode:checking&&!isIsolated?404:200,data:checking?{candidate:isIsolated}:{token:'fixture'}});
   },
   login(options:any){options.success({code:'fake'});},setStorageSync:(key:string,value:boolean)=>storage.set(key,value)
  }});
  return {...module.exports,urls,headers,methods,storage};
 }
 const release=transport('release',candidate);
 await release.restore();
 assert.deepEqual(release.urls,[production+'/login']);
 assert.equal(release.storageKey('fabric.gallery.bag'),'fabric.gallery.bag');
 for(const [version,address] of [['develop',''],['trial',''],['trial',candidate]]){
  const preview=transport(version,address);
  await preview.request('/home');
  await preview.restore();
  await preview.privateRequest('/selections','POST',{productIds:['101']});
  assert.deepEqual(preview.urls,[production+'/home',production+'/login',production+'/selections']);
  assert.deepEqual(preview.methods,['GET','POST','POST']);
  assert.ok(preview.headers.every(header=>!header['X-Fabric-Miniapp-Candidate']));
  assert.equal(preview.headers[2].Authorization,'Bearer fixture');
  assert.equal(preview.media('/media/theme/1/signed'),production+'/media/theme/1/signed');
  assert.equal(preview.storageKey('fabric.gallery.bag'),release.storageKey('fabric.gallery.bag'));
 }
 const dev=transport('develop',candidate);
 await dev.restore();
 assert.deepEqual(dev.urls,[candidate+'/candidate-status',candidate+'/login']);
 assert.equal(dev.headers[0]['X-Fabric-Miniapp-Candidate'],'1');
 assert.equal(dev.media('/media/theme/1/signed'),candidate+'/media/theme/1/signed?fabric_candidate=1');
 assert.notEqual(dev.storageKey('fabric.gallery.bag'),release.storageKey('fabric.gallery.bag'));
 const wrongTarget=transport('develop',candidate,false);
 await assert.rejects(wrongTarget.restore(),{message:'candidate_unconfigured'});
 assert.deepEqual(wrongTarget.urls,[candidate+'/candidate-status']);
 for(const address of [production,'https://grandtex.vip:443/api/public/miniapp']){
  const blocked=transport('develop',address);
  await assert.rejects(blocked.request('/home'),{message:'candidate_unconfigured'});
  assert.deepEqual(blocked.urls,[]);
 }
});

test('public HTTP exposes only published contact QR codes and never reads private profiles or staff settings',async()=>{
 const f=fixture(),routes=express.Router(),extras=express.Router();
 f.db.exec('ALTER TABLE image_assets ADD COLUMN purpose TEXT');
 const qr=Buffer.from('qr-fixture');
 const router=createMiniappRouters({db:f,pool:f.pool,assetService:{readContent:async(id,variant)=>{
  assert.equal(id,'a2');assert.equal(variant,'original');
  return {body:qr,mime:'image/png',byteSize:qr.length,etag:'"test"'};
 }},
  authenticate:(_req,res)=>{res.sendStatus(401);},key,appId:'test',appSecret:'test',assignee:'3'});
 extras.use('/api/public/miniapp',router.publicRoutes);
 routes.use('/miniapp',router.staffRoutes);
 const app=createV2ProductionHttpApp(routes,async()=>true,extras);
 const server=app.listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api';
 const publicUrl=url+'/public/miniapp';
 try{
  const home=await fetch(publicUrl+'/home');
  assert.equal(home.status,200);
  const body=await home.json();
  assert.equal(body.featured[0].id,'10');
  assert.equal(body.themes[0].id,'1');
  const initialContact=await (await fetch(publicUrl+'/company-contact')).json();
  assert.deepEqual(initialContact,{companyName:'演示面料公司',contactName:'',phone:'0575-12345678',address:'演示路8号',introduction:'',wechatQr:null,xiaohongshuQr:null});
  f.db.exec(`INSERT INTO miniapp_company_contact VALUES(1,'林女士','13800138000','fabric_demo');
   INSERT INTO miniapp_company_intro VALUES(1,'原创印花面料展厅');
   UPDATE image_assets SET purpose='company_qr' WHERE id IN ('a2','a3');
   INSERT INTO company_image_assets VALUES(1,'miniapp_wechat_qr','a2'),(1,'wechat_qr','a3'),(1,'miniapp_xiaohongshu_qr','a3');`);
  const contact=await fetch(publicUrl+'/company-contact');
  assert.equal(contact.headers.get('cache-control'),'no-store');
  const data=await contact.json();
  assert.deepEqual(data,{...initialContact,contactName:'林女士',phone:'13800138000',introduction:'原创印花面料展厅',wechatQr:'/company-contact/code/wechat'});
  assert.equal(await (await fetch(publicUrl+data.wechatQr)).text(),qr.toString());
  assert.equal((await fetch(publicUrl+'/company-contact/code/xiaohongshu')).status,404);
  f.db.exec("DELETE FROM company_image_assets WHERE role='miniapp_wechat_qr'");
  assert.equal((await fetch(publicUrl+data.wechatQr)).status,404);
  assert.equal((await fetch(url+'/disabled-legacy-route')).status,410);
  assert.equal((await fetch(publicUrl+'/profile')).status,401);
  assert.equal((await fetch(url+'/v2/miniapp/settings')).status,401);
  assert.equal((await fetch(publicUrl+'/works/10')).status,200);
  const response=await fetch(publicUrl+'/profile',{headers:{Authorization:'Bearer '+createMiniappAuth(key).issue('1')}});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));f.db.close();}
});

test('public work photos put the mark into detail pixels and preserve clean, bounded covers and thumbnails',async()=>{
 const f=fixture();
 f.db.exec("INSERT INTO v2_product_image_assets VALUES(13,101,'a3','ai_effect',NULL,1)");
 let original=await sharp({create:{width:1000,height:1000,channels:3,background:'#485a69'}}).png().toBuffer();
 let reads=0;
 let queries=0;
 const {publicRoutes}=createMiniappRouters({db:{query:(...args)=>{queries++;return f.query(...args);}},pool:f.pool,assetService:{readContent:async()=>{
  reads++;
  return {body:original,mime:'image/png',byteSize:original.length,etag:'"test"'};
 }},authenticate:(_req,res)=>{res.sendStatus(401);},key,appId:'test',appSecret:'test',assignee:'3'});
 const server=express().use(publicRoutes).listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 try{
  const home=await (await fetch(url+'/home')).json();
  const detail=await (await fetch(url+'/works/10')).json();
  const work=detail.colors[0].display[0];
  assert.equal(detail.coverProductId,'101');
  assert.notEqual(home.featured[0].cover,work);
  assert.equal((await fetch(url+work.replace('/media/work/','/media/cover/'))).status,404);
  queries=0;
  const coldStart=performance.now();
  const view=await fetch(url+work);
  assert.equal(view.status,200);
  const stamped=Buffer.from(await view.arrayBuffer());
  const cold={queries,ms:Math.round(performance.now()-coldStart),bytes:stamped.length,reads};
  const marked=await sharp(stamped).raw().toBuffer({resolveWithObject:true});
  assert.equal(marked.info.width,1000);
  assert.ok(marked.data.some((channel,index)=>index%3===0&&channel>150),'detail pixels contain the light brand mark');
  queries=0;
  const warmStart=performance.now();
  const repeated=await fetch(url+work,{cache:'force-cache',headers:{'If-None-Match':view.headers.get('etag')!}});
  const revisit=await repeated.arrayBuffer();
  console.log('Miniapp image fixture:',JSON.stringify({cold,warm:{queries,ms:Math.round(performance.now()-warmStart),bytes:revisit.byteLength,reads:reads-cold.reads}}));
  assert.equal(view.headers.get('cache-control'),'private, no-cache');
  assert.equal(repeated.status,304);
  assert.equal(revisit.byteLength,0);
  assert.equal(queries,1);
  assert.equal(reads,1);
  const clean=async(path:string,width:number)=>{
   const response=await fetch(url+path);
   assert.equal(response.status,200);
   const image=await sharp(Buffer.from(await response.arrayBuffer())).raw().toBuffer({resolveWithObject:true});
   assert.equal(image.info.width,width);
   assert.ok(image.data.every(channel=>channel<150));
  };
  await clean(home.featured[0].cover,640);
  await clean(work+'?size=thumb',320);
  const theme = home.themes[0].cover;
  const firstTheme = await fetch(url+theme);
  const themeImage = await sharp(Buffer.from(await firstTheme.arrayBuffer())).metadata();
  assert.equal(themeImage.width,800);
  const beforeThemeRevalidation=reads;
  const etag=firstTheme.headers.get('etag');
  assert.ok(etag);
  assert.equal((await fetch(url+theme,{cache:'force-cache',headers:{'If-None-Match':etag}})).status,304);
  assert.equal(reads,beforeThemeRevalidation);
  const detailThumb=await fetch(url+work+'?size=detail-thumb');
  const detailThumbPixels=await sharp(Buffer.from(await detailThumb.arrayBuffer())).raw().toBuffer({resolveWithObject:true});
  assert.equal(detailThumbPixels.info.width,240);
  assert.ok(detailThumbPixels.data.some(channel=>channel>150));
  const mobileDetail=await fetch(url+work+'?size=view');
  assert.equal((await sharp(Buffer.from(await mobileDetail.arrayBuffer())).metadata()).width,960);
  const previousReads=reads;
  original=await sharp({create:{width:660,height:990,channels:3,background:'#604a50'}}).png().toBuffer();
  f.db.exec("UPDATE image_asset_variants SET object_key='changed' WHERE asset_id='a2' AND variant='display'");
  const replacements=await Promise.all(Array.from({length:3},()=>fetch(url+work,{cache:'force-cache',headers:{'If-None-Match':view.headers.get('etag')!}})));
  for(const replacement of replacements){
   assert.equal(replacement.status,200);
   assert.equal((await sharp(Buffer.from(await replacement.arrayBuffer())).metadata()).width,660);
  }
  assert.equal(reads-previousReads,1,'concurrent cold requests for the same rendition read it once');
  f.db.exec("UPDATE v2_product_image_assets SET deleted_at='now' WHERE id=11");
  assert.equal((await fetch(url+work,{cache:'force-cache',headers:{'If-None-Match':view.headers.get('etag')!}})).status,404);
  f.db.exec('UPDATE miniapp_themes SET is_active=0 WHERE id=1');
  assert.equal((await fetch(url+theme,{cache:'force-cache',headers:{'If-None-Match':etag}})).status,404);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));f.db.close();}
});

test('work photos honor embedded orientation before framing the detail watermark',async()=>{
 const original=await sharp({create:{width:800,height:500,channels:3,background:'#485363'}})
  .jpeg().withMetadata({orientation:8}).toBuffer();
 const render=createWorkImages();
 const detail=await render('rotated','detail',async()=>original);
 const {info,data}=await sharp(detail).raw().toBuffer({resolveWithObject:true});
 assert.deepEqual([info.width,info.height],[500,800]);
 assert.ok(data.subarray(info.width*info.channels*600).some(value=>value>150));
 const cover=await sharp(await render('rotated','cover',async()=>original)).metadata();
 assert.deepEqual([cover.width,cover.height],[400,640]);
});

test('native gallery distinguishes an undeployed home endpoint from a network error',async()=>{
 const transport=readFileSync('miniprogram/lib/transport.js','utf8');
 const module={exports:{request:async(_path:string)=>{}}};
 const wx={getAccountInfoSync:()=>({miniProgram:{envVersion:'release'}}),request(options:{success:(response:object)=>void}){
  options.success({statusCode:410,data:{error:'Legacy endpoint disabled during V2 cutover'}});
 }};
 runInNewContext(transport,{wx,module,require:()=>({candidateApi:''})});
 await assert.rejects(module.exports.request('/home'),{message:'gallery_unavailable',status:410});
 await assert.rejects(module.exports.request('/works'),{message:'Legacy endpoint disabled during V2 cutover',status:410});
 let registration:any;
 registerGallery({wx,require:(id:string)=>id.endsWith('gallery-carousel')?carousel:module.exports,Page(page:unknown){registration=page;}});
 const page={...registration,data:{...registration.data},setData(patch:object){Object.assign(this.data,patch);}};
 await page.loadHome();
 assert.equal(page.data.error,'展厅暂未开放，请稍后再来');
});

test('native gallery keeps the first login and form in sequence and carries only explicitly picked colors',async()=>{
 let registration:any;
 const calls:unknown[]=[];
 const store=new Map();
 const wx={getStorageSync:(k:string)=>store.get(k),setStorageSync:(k:string,v:unknown)=>store.set(k,v),
  removeStorageSync:(k:string)=>store.delete(k),pageScrollTo(){},showToast(){}};
 let active=false;
 registerGallery({wx,Page(page:unknown){registration=page;},require:(id:string)=>id.endsWith('gallery-carousel')?carousel:({
  restore:async()=>{active=true;},
  privateRequest:async(path:string,method?:string,body?:unknown)=>{
   if(!active)throw Error('login_required');
   calls.push([path,method,body]);
   return path==='/profile'?null:{id:'41'};
  },media:(value:string)=>value
 })});
 const page={...registration,data:{...registration.data},setData(patch:object){Object.assign(this.data,patch);}};
 const ids=['101','102','103'];
 page.data.work={id:'10',patternNo:'G0008',fabricName:'府绸',colors:ids.map((id,index)=>({id,no:index+1,available:true,display:[],detail:[],effect:[]}))};
 page.setBag([]);
 page.viewColor({currentTarget:{dataset:{index:1}}});
 assert.equal(page.data.bags.length,0);
 page.detailSample();
 assert.equal(page.data.bags.length,1);
 assert.equal(page.data.bags[0].productId,'102');
 await page.begin();
 assert.equal(page.data.panel,'login');
 await page.login();
 assert.equal(page.data.panel,'contact');
 assert.equal(page.data.contactComplete,false);
 assert.equal(page.data.optionalOpen,false);
 page.toggleOptionalContact();
 assert.equal(page.data.optionalOpen,true);
 page.toggleOptionalContact();
 await page.saveContact();
 assert.match(page.data.error,/公司名称/);
 assert.equal(page.data.contactInvalid,'company');
 page.setData({profile:{...profile,phone:'123'}});
 await page.saveContact();
 assert.equal(page.data.contactInvalid,'phone');
 assert.match(page.data.error,/有效手机号/);
 assert.equal(calls.some(([path])=>path==='/selections'),false);
 page.setData({profile});
 await page.saveContact();
 assert.equal(page.data.panel,'');
 assert.equal(page.data.receipt,'41');
 assert.equal(page.data.receiptCount,1);
 let opened:undefined|(()=>void);
 page.openBrowsePage=(view:string,params:any,success:()=>void)=>{
  assert.equal(view,'order');
  assert.equal(params.order.id,'41');
  opened=success;
 };
 page.openReceiptOrder();
 assert.equal(page.data.receipt,'41');
 opened!();
 assert.equal(page.data.receipt,null);
 assert.equal(store.has('fabric.gallery.submission'),false);
 assert.equal(JSON.stringify(calls).includes('"productIds":["102"]'),true);
});

function deferred<T>(){
 let resolve!:(value:T)=>void;
 let reject!:(reason:unknown)=>void;
 const promise=new Promise<T>((done,fail)=>{resolve=done;reject=fail;});
 return {promise,resolve,reject};
}

function nativeSelectionPage(transport:object,store=new Map<string,any>(),context?:{makePage?:()=>any}){
 if(!context?.makePage){
  let registration:any;
  const wx={getStorageSync:(key:string)=>store.get(key),setStorageSync:(key:string,value:unknown)=>store.set(key,value),
   removeStorageSync:(key:string)=>store.delete(key),pageScrollTo(){},showToast(){}};
  registerGallery({wx,Page(page:unknown){registration=page;},
   clearTimeout,require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(src:string)=>src,...transport}});
  const makePage=()=>({...registration,data:{...registration.data},setData(patch:object){Object.assign(this.data,patch);}});
  if(context)context.makePage=makePage;
  return makePage();
 }
 return context.makePage();
}

test('AC-182: late selection receipt preserves later picks and a re-added color',async()=>{
 const {promise,resolve}=deferred<{id:string}>();
 const store=new Map<string,any>(),context={};
 const first=nativeSelectionPage({privateRequest:()=>promise},store,context);
 const work={id:'10',cardNo:'G0008-F001',fabricName:'府绸'};
 const color=(id:string)=>({id,display:[],detail:[],effect:[]});
 first.addColors(work,[color('101'),color('102')]);
 const sending=first.submit(profile);
 first.onUnload();
 const second=nativeSelectionPage({},store,context);
 second.data.tab='bag';
 second.onShow();
 second.saveBag(second.data.bags.filter((item:{productId:string})=>item.productId!=='101'));
 second.addColors(work,[color('101'),color('103')]);
 resolve({id:'41'});
 await sending;
 assert.deepEqual(Array.from(store.get('fabric.gallery.bag'),(item:any)=>item.productId),['101','103']);
 assert.deepEqual(Array.from(second.data.bags,(item:any)=>item.productId),['101','103']);
 assert.equal(first.data.receipt,undefined);
 assert.equal(second.data.receipt,undefined);
 second.onHide();
 second.onShow();
 assert.equal(second.data.receipt,'41');
 assert.ok(second.data.receiptCount>0);
});

test('AC-182: retries the same unconfirmed batch after the booklet changes',async()=>{
 const calls:any[]=[];
 const page=nativeSelectionPage({privateRequest:async(_path:string,_method:string,body:unknown)=>{
  calls.push(body);
  if(calls.length===1)throw Error('network');
  return {id:'41'};
 }});
 const work={id:'10',cardNo:'G0008-F001',fabricName:'府绸'};
 const color=(id:string)=>({id,display:[],detail:[],effect:[]});
 page.data.tab='bag';page.data.panel='contact';
 page.addColors(work,[color('101')]);
 await page.submit(profile);
 page.addColors(work,[color('102')]);
 await page.submit(profile);
 assert.equal(calls[0].requestId,calls[1].requestId);
 assert.deepEqual(Array.from(calls[1].productIds),['101']);
 assert.deepEqual(Array.from(page.data.bags,(item:any)=>item.productId),['102']);
});

test('AC-182: an older pending batch survives an upgrade and an empty booklet',async()=>{
 const draft={signature:'["101"]',requestId:'old-request-id-1234'};
 const store=new Map<string,any>([['fabric.gallery.submission',draft],['fabric.gallery.bag',[]]]);
 const calls:any[]=[];
 const page=nativeSelectionPage({privateRequest:async(path:string,_method:string,body:unknown)=>{
  if(path==='/profile')return profile;
  calls.push(body);
  return {id:'41'};
 }},store);
 page.data.tab='bag';
 page.onShow();
 assert.equal(page.data.pendingCount,1);
 await page.begin();
 assert.equal(page.data.panel,'contact');
 await page.submit(profile);
 assert.equal(calls[0].requestId,draft.requestId);
 assert.deepEqual(Array.from(calls[0].productIds),['101']);
 assert.equal(page.data.receipt,'41');
});

test('AC-182: an older server can confirm a previously submitted request without returning the order number',async()=>{
 const page=nativeSelectionPage({privateRequest:async()=>{
  throw Object.assign(Error('submission_conflict'),{status:409});
 }});
 page.data.tab='bag';page.data.panel='contact';
 page.saveBag([{productId:'101'}]);
 await page.submit(profile);
 assert.equal(page.data.receipt,true);
 assert.equal(page.data.receiptRecovered,true);
 assert.equal(page.data.bags.length,0);
});

test('AC-182: a pending first submission remains visible after returning to an empty booklet',async()=>{
 const sending=deferred<never>();
 const page=nativeSelectionPage({privateRequest:()=>sending.promise});
 page.data.tab='bag';page.data.panel='contact';
 page.saveBag([{productId:'101'}]);
 const awaiting=page.submit(profile);
 page.back();
 page.saveBag([]);
 sending.reject(Error('network'));
 await awaiting;
 assert.equal(page.data.bags.length,0);
 assert.equal(page.data.pendingCount,1);
 assert.equal(page.data.panel,'');
});

test('AC-182: discarded profile and history responses cannot change another tab',async()=>{
 const details=deferred<null>(),history=deferred<never>();
 const page=nativeSelectionPage({privateRequest:(path:string)=>path==='/profile'?details.promise:history.promise});
 page.data.tab='bag';page.data.tabPage=true;page.data.themes=[{id:'1'}];
 page.setBag([{productId:'101'}]);
 const opening=page.begin();
 page.activateTab('works');
 details.resolve(null);
 await opening;
 assert.equal(page.data.panel,'');
 page.data.tab='mine';
 const loading=page.loadHistory(false);
 page.activateTab('bag');
 history.reject(Error('network'));
 await loading;
 assert.equal(page.data.error,'');
 assert.equal(page.data.historyError||'','');
});

test('AC-182: weak-network profile reads stay in the booklet and can retry',async()=>{
 let reads=0;
 const page=nativeSelectionPage({privateRequest:async()=>{
  if(++reads===1)throw Error('network');
  return profile;
 }});
 page.data.tab='bag';page.setBag([{productId:'101'}]);
 await page.begin();
 assert.equal(page.data.panel,'');
 assert.match(page.data.error,/网络/);
 await page.begin();
 assert.equal(page.data.panel,'contact');
 assert.equal(page.data.error,'');
});

test('AC-182: returning from contact details leaves history pagination usable',async()=>{
 const rows=deferred<{items:{id:string}[];more:boolean}>();
 const page=nativeSelectionPage({privateRequest:()=>rows.promise});
 page.data.tab='mine';
 page.data.orderHistory=[{id:'1'}];
 page.historyPage=1;
 const loading=page.loadHistory(true);
 page.editProfile();
 page.back();
 rows.resolve({items:[{id:'2'}],more:false});
 await loading;
 assert.equal(page.data.historyLoading,false);
 assert.deepEqual(Array.from(page.data.orderHistory,(item:any)=>item.id),['1','2']);
});

test('AC-182: a receipt received in the background is shown when its form returns',async()=>{
 const sending=deferred<{id:string}>();
 const page=nativeSelectionPage({privateRequest:()=>sending.promise});
 page.data.tab='bag';page.data.panel='contact';
 page.saveBag([{productId:'101'}]);
 const awaiting=page.submit(profile);
 page.onHide();
 sending.resolve({id:'41'});
 await awaiting;
 assert.equal(page.data.receipt,undefined);
 page.onShow();
 assert.equal(page.data.receipt,'41');
 assert.equal(page.data.bags.length,0);
});

test('AC-182: retries the failed work page with the same scope and keeps existing results',async()=>{
 const paths:string[]=[];
 const page=nativeSelectionPage({request:async(path:string)=>{
  paths.push(path);
  if(paths.length===2)throw Error('network');
  return {items:[{id:String(paths.length)}],more:true};
 }});
 await page.showBrowseList({theme:'15',searchTerm:'真丝'});
 await page.loadWorks(true);
 await page.retryWorks();
 assert.deepEqual(paths.map(path=>path.match(/page=(\d+)/)?.[1]),['1','2','2']);
 assert.ok(paths.every(path=>path.endsWith('&theme=15')));
 assert.deepEqual(Array.from(page.data.works,(item:any)=>item.id),['1','3']);
});

test('native image preview keeps gallery browsing and disables the long-press menu',()=>{
 let registration:any;
 const previews:unknown[]=[];
 registerGallery({
  wx:{previewImage(options:unknown){previews.push(options);}},
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{}
 });
 registration.imagePreview({currentTarget:{dataset:{src:'detail-2',images:['detail-1','detail-2']}}});
 registration.imagePreview({currentTarget:{dataset:{src:'spotlight'}}});
 assert.deepEqual(JSON.parse(JSON.stringify(previews)),[
  {current:'detail-2',urls:['detail-1','detail-2'],showmenu:false},
  {current:'spotlight',urls:['spotlight'],showmenu:false}
 ]);
});

test('native history opens a distinct order page, retries thumbnails, and restores My orders after editing',async()=>{
 let registration:any;
 const calls:Record<string,unknown>[]=[];
 const picks=[{productId:'101',cardId:'10',thumbnail:'/image?size=thumb'}];
 const savedBag=[{productId:'other',cardId:'20'}];
 let order={id:'41',date:'2026-11-27',profile,items:picks,revision:1,selectionVersion:'version',started:false};
 let nextPage:any;
 let backCount=0;
 let openerEvents:Record<string,(value:any)=>void>;
 registerGallery({
  wx:{getStorageSync:()=>savedBag,pageScrollTo(){},showToast(){},setNavigationBarTitle(){},
   navigateTo(opts:any){nextPage=opts;},navigateBack(){backCount++;}},clearTimeout,
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(url:string)=>url?'origin'+url:'',
   privateRequest:async(path:string,method?:string,input?:Record<string,any>)=>{
    assert.equal(path,'/selections/41');
    if(method==='PUT'&&input){
     calls.push(input);
     order={...order,revision:2,profile:{...profile,contact:input.contact,phone:input.phone,address:input.address}};
     return {id:'41',revision:2};
    }
    return order;
   }}
 });
 const makePage=(data:object={})=>({...registration,data:{...registration.data,...data},
  getOpenerEventChannel(){return {emit(name:string,value:any){openerEvents?.[name]?.(value);}};},
  setData(patch:Record<string,any>){for(const [key,value] of Object.entries(patch)){
   const [parent,field]=key.split('.');
   if(field)this.data[parent][field]=value;else this.data[parent]=value;
  }}});
 const mine=makePage({tab:'mine',orderHistory:[order]});
 mine.onPageScroll({scrollTop:480});
 mine.openOrder({currentTarget:{dataset:{id:'41'}}});
 assert.match(nextPage.url,/^\/pages\/selection-order\/index\?browse=/);
 assert.equal(mine.data.panel,'');
 openerEvents=nextPage.events;
 const page=makePage();
 const options={browse:nextPage.url.split('=')[1]};
 nextPage.complete();
 const loading=page.onLoad(options);
 assert.equal(page.data.order.items.length,0);
 await loading;
 assert.equal(page.data.order.items[0].thumbnail,'origin/image?size=thumb');
 const image={currentTarget:{dataset:{src:page.data.order.items[0].thumbnail}}};
 page.imageError(image);
 assert.equal(page.data.errorPhotos[page.data.order.items[0].thumbnail],true);
 page.retryImage(image);
 assert.ok(!page.data.errorPhotos[page.data.order.items[0].thumbnail]);
 page.editOrder();
 for(const [key,value] of Object.entries({contact:' 周女士 ',phone:'13900139000',address:'新地址'})){
  page.updateField({currentTarget:{dataset:{key,editing:true}},detail:{value}});
 }
 await page.saveEdit();
 assert.deepEqual(JSON.parse(JSON.stringify(calls)),[{revision:1,selectionVersion:'version',contact:'周女士',phone:'13900139000',address:'新地址',productIds:['101']}]);
 assert.equal(page.data.panel,'order');
 assert.equal(page.data.order.profile.contact,'周女士');
 assert.equal(page.data.bags[0].productId,'other');
 page.editOrder();
 await page.cancelEdit();
 assert.equal(page.data.order.profile.address,'新地址');
 assert.equal(calls.length,1);
 page.back();
 assert.equal(backCount,1);
 assert.equal(mine.scrollTop,480);
 assert.deepEqual(JSON.parse(JSON.stringify(mine.data.orderHistory[0])),{id:'41',date:'2026-11-27',count:1,prepared:false});
 page.imageError(image);
 mine.openOrder({currentTarget:{dataset:{id:'41'}}});
 nextPage.complete();
 openerEvents=nextPage.events;
 const reopened=makePage();
 const reopening=reopened.onLoad({browse:nextPage.url.split('=')[1]});
 assert.equal(reopened.data.order.items.length,0);
 await reopening;
 assert.equal(reopened.data.order.items[0].thumbnail,'origin/image?size=thumb');
 assert.deepEqual(Object.keys(reopened.data.errorPhotos),[]);
});

test('native sample photos open the exact color and return to the selection booklet position',async()=>{
 let registration:any;
 const scrolls:number[]=[];
 let navigation:any;
 let backCount=0;
 const colors=[
  {id:'101',no:1,available:true,display:['cover'],detail:[],effect:[]},
  {id:'102',no:2,available:true,display:['second-color'],detail:[],effect:[]}
 ];
 let work={id:'10',cover:'cover',colors};
 registerGallery({
  wx:{
   navigateTo(opts:any){navigation=opts;},
   navigateBack(){backCount++;},
   getStorageSync:()=>[{cardId:'20',productId:'5'}],
   pageScrollTo({scrollTop}:{scrollTop:number}){scrolls.push(scrollTop);},
   getWindowInfo(){return {windowWidth:390,windowHeight:720};},
   createSelectorQuery(){return {
    select(){return this;},
    boundingClientRect(callback:(rect:object)=>void){callback({left:330,top:620,bottom:640,width:20});return this;},
    exec(){}
   };}
  },
  clearTimeout,
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(value:string)=>value,request:async()=>work}
 });
 const makePage=(data:object={})=>({...registration,data:{...registration.data,...data},
  setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();}});
 const page=makePage({browsePage:'order',tab:'bag',editId:'41',editRecipient:{address:'收货地址'}});
 const item={cardId:'10',productId:'102',cardNo:'G0008-F001',fabricName:'府绸'};
 const tap={currentTarget:{dataset:{id:'102'}}};
 page.setBag([item]);
 page.onPageScroll({scrollTop:380});
 const openDetail=async()=>{
  page.openSample(tap);
  const child=makePage();
  navigation.complete();
  await child.onLoad({browse:navigation.url.split('=')[1]});
  return child;
 };
 const detail=await openDetail();
 assert.equal(detail.data.panel,'detail');
 assert.equal(detail.data.color.id,'102');
 assert.equal(detail.data.sections[0].images[0],'second-color');
 assert.equal(detail.data.bagProducts['102'],true);
 detail.onPageScroll({scrollTop:35});
 await detail.retryDetail();
 detail.back();
 assert.equal(backCount,1);
 assert.deepEqual(scrolls,[0,0]);
 assert.equal(page.scrollTop,380);
 assert.equal(page.data.tab,'bag');
 assert.equal(page.data.panel,'');
 assert.equal(page.data.bags.length,1);
 assert.equal(page.data.editId,'41');
 assert.equal(page.data.editRecipient.address,'收货地址');

 work={...work,colors:[colors[0]]};
 const unavailable=await openDetail();
 assert.equal(unavailable.data.work,null);
 assert.equal(unavailable.data.error,'此配色已下架');
 unavailable.back();
 page.askRemoveSample(tap);
 assert.equal(page.data.removePrompt.above,true);
 assert.equal(page.data.bags.length,1);
 page.dismissRemovePrompt();
 assert.equal(page.data.removePrompt,null);
 assert.equal(page.data.bags.length,1);
 page.askRemoveSample(tap);
 page.confirmRemoveSample();
 assert.equal(page.data.bags.length,0);
 assert.equal(page.data.editId,'41');
});

test('native booklet restores the second color’s own photo when the first color has no main photo',async()=>{
 let registration:any;
 const draft={requestId:'keep-this-draft'};
 const colors=[{id:'101',no:1,display:[],detail:['/first-detail'],effect:[]},
  {id:'102',no:2,productNo:'G0008-2-F001',display:['/second-main'],detail:['/second-detail'],effect:[]}];
 const work={id:'10',cardNo:'G0008-F001',fabricName:'府绸',colors};
 const second={cardId:'10',productId:'102',thumbnail:''};
 const stored=new Map<string,any>([['fabric.gallery.bag',[second]],['fabric.gallery.submission',draft]]);
 const reads:string[]=[];
 let oldServer=false;
 registerGallery({
  wx:{setStorageSync:(key:string,value:unknown)=>stored.set(key,value),removeStorageSync:(key:string)=>stored.delete(key),showToast(){}},
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{
   media:(path:string)=>'https://gallery.example'+path,request:async(path:string,method?:string,body?:any)=>{
    reads.push(path);
    if(path==='/works/10')return work;
    assert.equal(method,'POST');
    assert.deepEqual(JSON.parse(JSON.stringify(body)),{items:[{cardId:'10',productId:'102'}]});
    if(oldServer)throw Object.assign(Error('not_found'),{status:404});
    return {items:[{cardId:'10',productId:'102',productNo:'G0008-2-F001',thumbnail:'/second-main?size=thumb'}]};
   }
  }
 });
 const page={...registration,data:{...registration.data,tab:'bag',active:true},
  setData(patch:object){Object.assign(this.data,patch);}};
 page.setBag([second]);
 await page.loadBagThumbnails();
 const expected='https://gallery.example/second-main?size=thumb';
 assert.deepEqual(reads,['/work-thumbnails']);
 assert.equal(page.data.bags[0].thumbnail,expected);
 assert.equal(stored.get('fabric.gallery.bag')[0].thumbnail,expected);
 assert.equal(stored.get('fabric.gallery.submission'),draft);
 oldServer=true;
 page.setBag([second]);
 await page.loadBagThumbnails();
 assert.deepEqual(reads,['/work-thumbnails','/work-thumbnails','/works/10']);
 assert.equal(page.data.bags[0].thumbnail,expected);
 page.setBag([]);
 page.addColors(work,[colors[1]]);
 assert.equal(page.data.bags.length,1);
 assert.equal(page.data.bags[0].productId,'102');
 assert.equal(page.data.bags[0].thumbnail,expected);
});

test('native carousels keep the same neighboring slots through wrap and preload a bounded window',()=>{
 const items=Array.from({length:12},(_,index)=>({id:String(index)}));
 const first=carousel.layout(items,0,0);
 const last=carousel.layout(items,0,-1);
 assert.equal(first.find((card:any)=>card.key==='-1').index,11);
 assert.ok(last.find((card:any)=>card.key==='-1').center);
 assert.equal(first.length,5);
 assert.equal(carousel.layout(items.slice(0,1),0,0).length,1);
 assert.equal(carousel.nextPosition(1,1,2),1);
 assert.equal(carousel.nextPosition(1,-1,2),0);
 const sideRotation=Number(first[3].style.match(/rotateY\(([^)]+)deg\)/)[1]);
 assert.ok(sideRotation>=-52&&sideRotation<=-50);
 const scale=(frames:any[],slot:string)=>Number(frames.find(card=>card.key===slot).style.match(/scale\(([^)]+)\)/)[1]);
 let outgoing=scale(first,'0');
 let incoming=scale(first,'1');
 for(let step=1;step<=100;step++){
  const frames=carousel.layout(items,0,step/100);
  assert.deepEqual(frames.map((card:any)=>card.key),first.map((card:any)=>card.key));
  const nextOutgoing=scale(frames,'0');
  const nextIncoming=scale(frames,'1');
  assert.ok(nextOutgoing<=outgoing&&outgoing-nextOutgoing<.008);
  assert.ok(nextIncoming>=incoming&&nextIncoming-incoming<.008);
  outgoing=nextOutgoing;
  incoming=nextIncoming;
 }
 assert.ok(outgoing>=.68&&outgoing<=.72);
 assert.equal(incoming,1);
 assert.equal(carousel.swipeDirection(-90,400,390),1);
 assert.equal(carousel.swipeDirection(24,500,390),0);
});

test('native featured keeps loaded images mounted across loops and bounds the large-exhibition window',()=>{
 const featured=Array.from({length:13},(_,index)=>({id:String(index),cover:'/cover/'+index}));
 for(const count of [3,4,7,12]){
  const items=featured.slice(0,count);
  const loaded=new Map();
  const initial=carousel.featuredLayout(items,0,0,loaded);
  assert.equal(initial.filter((frame:any)=>frame.ready).length,5);
  for(let step=1;step<=2*count+1;step++){
   const next=carousel.featuredLayout(items,step,step,loaded);
   assert.deepEqual(next.map((frame:any)=>frame.key),initial.map((frame:any)=>frame.key));
   assert.equal(next.find((frame:any)=>frame.center).index,step%count);
  }
  assert.equal(loaded.size,initial.length);
 }
 assert.equal(carousel.featuredLayout(featured,4,4,new Map()).length,5);
});

test('native featured uses the dimensions of each loaded cover without restarting the carousel',()=>{
 let registration:any;
 registerGallery({
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{}
 });
 const featured=[{cover:'portrait'},{cover:'landscape'},{cover:'unknown'}];
 const updates:Record<string,unknown>[]=[];
 const page={...registration,data:{...registration.data,featured,current:1},
  setData(patch:Record<string,unknown>){updates.push(patch);Object.assign(this.data,patch);}};
 const load=(src:string,width:number,height:number)=>page.measureFeaturedCover({currentTarget:{dataset:{src}},detail:{width,height}});
 load('portrait',600,1000);
 load('landscape',1600,1000);
 load('portrait',600,1000);
 load('replaced',800,800);
 load('unknown',0,0);
 assert.deepEqual({...page.data.featuredCoverRatios},{portrait:.6,landscape:1.6,unknown:.77});
 assert.equal(updates.length,3);
 assert.ok(updates.every(update=>Object.keys(update).join(',')==='featuredCoverRatios'));
});

test('native discovery shares the public gallery with a cover sized for each WeChat menu',async()=>{
 let registration:any;
 let scene=1047;
 const menuUpdates:string[]=[];
 registerGallery({
  wx:{
   getEnterOptionsSync:()=>({scene}),
   showShareMenu:({menus}:{menus:string[]})=>menuUpdates.push('show:'+menus.join(',')),
   hideShareMenu:({menus}:{menus:string[]})=>menuUpdates.push('hide:'+menus.join(','))
  },
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{}
 });
 const show=(tab='home',tabPage=false)=>registration.onShow.call({
  data:{tab,tabPage},returningFromBrowse:true,
  refreshRecent(){},selectionShown(){},setData(){},autoplay(){},loadBagThumbnails(){}
 });
 show();
 show('bag',true);
 show('mine',true);
 scene=1154;
 show();
 assert.deepEqual(menuUpdates,[
  'show:shareAppMessage,shareTimeline',
  'hide:shareAppMessage,shareTimeline',
  'hide:shareAppMessage,shareTimeline'
 ]);
 const friend=registration.onShareAppMessage();
 const timeline=registration.onShareTimeline();
 assert.equal(friend.path,'/pages/gallery/index');
 assert.match(friend.title,/^歌朗印花面料/);
 assert.equal(timeline.title,friend.title);
 const chatImage=await sharp(`miniprogram${friend.imageUrl}`).metadata();
 const timelineImage=await sharp(`miniprogram${timeline.imageUrl}`).metadata();
 assert.equal(chatImage.width*4,chatImage.height*5,'WeChat chat share cover must be 5:4');
 assert.equal(timelineImage.width,timelineImage.height,'WeChat Moments cover must be square');
});

test('native discovery search focuses a clean works search and reuses the public results',async()=>{
 let registration:any;
 let navigation:any;
 const paths:string[]=[];
 registerGallery({
  wx:{pageScrollTo(){},getStorageSync(){return [];},navigateTo(options:any){navigation=options;}},clearTimeout,
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{
   media:(cover:string)=>cover,
   request:async(path:string)=>{paths.push(path);return {items:[{id:'12',cover:'/cover'}],more:false};}
  }
 });
 const makePage=(data:object={})=>({...registration,data:{...registration.data,...data},setData(patch:object){Object.assign(this.data,patch);}});
 const root=makePage({themes:[{id:'1'}]});
 root.openDiscoverySearch();
 const page=makePage({q:'旧搜索',filterCount:1,filters:{tags:{old:'旧题材'},fabrics:{}}});
 await page.onLoad({browse:navigation.url.split('=')[1]});
 navigation.complete();
 assert.equal(root.data.tab,'home');
 assert.equal(page.data.tab,'works');
 assert.equal(page.data.worksSearchFocused,true);
 assert.equal(page.data.q,'');
 assert.equal(page.data.filterCount,0);
 assert.deepEqual(paths,[]);
 page.searchInput({detail:{value:' 真丝 '}});
 page.search();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(page.data.worksSearchFocused,false);
 assert.equal(page.data.showThemeWall,false);
 assert.equal(page.data.works[0].id,'12');
 assert.deepEqual(paths,['/works?page=1&q='+encodeURIComponent('真丝')]);
 page.showTab({currentTarget:{dataset:{tab:'works'}}});
 assert.equal(page.data.worksSearchFocused,false);
 page.openDiscoverySearch();
 page.blurWorksSearch();
 assert.equal(page.data.worksSearchFocused,false);
});

test('AC-180: theme search retains the current theme for filtering, pagination and clearing',async()=>{
 let registration:any;
 const paths:string[]=[];
 let finishDrawer:(()=>void)|undefined;
 registerGallery({
  wx:{pageScrollTo(){},navigateTo(){assert.fail('theme filters stay on their original page');}},clearTimeout,
  setTimeout(callback:()=>void){finishDrawer=callback;return 1;},Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(src:string)=>src,request:async(path:string)=>{
   if(path==='/tags'||path==='/colors')return [];
   if(path.startsWith('/fabrics?'))return {items:[],more:false};
   paths.push(path);return {items:[{id:String(paths.length),cover:'/cover'}],more:true};
  }}
 });
 const page={...registration,data:{...registration.data},setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();}};
 await page.showBrowseList({theme:'15',themeTitle:'田园碎花'});
 page.toggleThemeSearch();
 assert.equal(page.data.themeSearchOpen,true);
 assert.equal(page.data.worksSearchFocused,true);
 page.searchInput({detail:{value:' 真丝 '}});
 await page.search();
 assert.equal(page.data.themeTitle,'田园碎花');
 assert.equal(page.data.worksSearchFocused,false);
 page.openFilters();
 assert.equal(page.data.filtersOpen,true);
 page.setFilterDraft({tags:{'21':'油画花卉'},fabrics:{'45':'真丝双绉'}});
 page.closeFilters();finishDrawer?.();
 assert.equal(page.data.filterCount,0);
 assert.equal(page.data.works.length,1);
 assert.equal(paths.length,2);
 page.openFilters();
 page.setFilterDraft({tags:{'21':'油画花卉'},fabrics:{'45':'真丝双绉'}});
 page.toggleFilter({currentTarget:{dataset:{group:'colors',id:'31',name:'蓝色'}}});
 page.applyFilters();finishDrawer?.();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(page.data.themeSearchOpen,true);
 assert.equal(page.data.filterCount,3);
 assert.equal(page.data.themeTitle,'田园碎花');
 await page.loadWorks(true);
 assert.equal(page.data.works.length,2);
 page.searchInput({detail:{value:'未提交'}});
 page.toggleThemeSearch();
 assert.equal(page.data.themeSearchOpen,false);
 assert.equal(page.data.searchTerm,'真丝');
 assert.equal(page.data.q,'真丝');
 await page.clearThemeSearch();
 assert.equal(page.data.searchTerm,'');
 assert.equal(page.data.theme,'15');
 assert.equal(page.data.works.length,1);
 assert.deepEqual(paths,['/works?page=1&q=&theme=15','/works?page=1&q=%E7%9C%9F%E4%B8%9D&theme=15',
  '/works?page=1&q=%E7%9C%9F%E4%B8%9D&theme=15&tags=21&colors=31&fabrics=45',
  '/works?page=2&q=%E7%9C%9F%E4%B8%9D&theme=15&tags=21&colors=31&fabrics=45','/works?page=1&q=&theme=15&tags=21&colors=31&fabrics=45']);
 assert.equal(page.data.appliedFilters.map((f:any)=>f.name).join(','),'油画花卉,蓝色,真丝双绉');
 await page.removeAppliedFilter({currentTarget:{dataset:{group:'colors',id:'31'}}});
 assert.equal(paths.at(-1),'/works?page=1&q=&theme=15&tags=21&fabrics=45');
 page.searchInput({detail:{value:'尚未提交'}});
 await page.removeAppliedFilter({currentTarget:{dataset:{group:'tags',id:'21'}}});
 assert.equal(page.data.filterCount,1);
 assert.equal(page.data.q,'尚未提交');
 assert.equal(paths.at(-1),'/works?page=1&q=&theme=15&fabrics=45');
 await page.resetEmptyResults();
 assert.equal(page.data.appliedFilters.length,0);
 assert.equal(page.data.q,'');
 assert.equal(paths.at(-1),'/works?page=1&q=&theme=15');
 page.openFilters();
 page.resetFilters();
 page.applyFilters();finishDrawer?.();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(page.data.filterCount,0);
 assert.equal(page.data.theme,'15');
 assert.equal(paths.at(-1),'/works?page=1&q=&theme=15');
});

test('a single featured tap opens the image sheet, pauses autoplay, and keeps the centered artwork',async()=>{
 let registration:any;
 let failFabric=true;
 let nextTimer=0;
 const timers=new Map<number,()=>void>();
 registerGallery({
  wx:{setStorageSync(){},removeStorageSync(){},showToast(){}},Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{
   media:(path:string)=>path,request:async(path:string)=>{
    if(path==='/works/2'){
     if(failFabric){failFabric=false;throw new Error('network');}
     return {id:'2',cardNo:'G0008-F002',fabricName:'棉麻',colors:[
      {id:'203',no:3,available:true,display:['bottom-2-color-3'],detail:[],effect:[]},
      {id:'204',no:4,available:true,display:['bottom-2-color-4'],detail:[],effect:[]}
     ]};
    }
    return {id:'1',coverProductId:'102',fabrics:[{id:'1'},{id:'2'}],colors:[
    {id:'101',no:1,available:false,display:['cover'],detail:[],effect:[]},
    {id:'102',no:2,available:true,display:['fabric-1','fabric-2'],detail:['detail-1','detail-2'],effect:['effect','effect-2']},
    {id:'103',no:3,available:true,display:['fabric-3'],detail:[],effect:['effect-3']}
   ]};}
  },
  setTimeout(fn:()=>void){const id=++nextTimer;timers.set(id,fn);return id;},
  clearTimeout(id:number){timers.delete(id);}
 });
 const page={...registration,data:{...registration.data,active:true,visible:true,featured:[{id:'1',cover:'effect'},{id:'2'},{id:'3'}]},
  setData(patch:Record<string,unknown>,done?:()=>void){for(const [key,value] of Object.entries(patch)){
   if(key.startsWith('drawer.'))this.data.drawer[key.slice(7)]=value;else this.data[key]=value;
  }done?.();}};
 const main={currentTarget:{dataset:{index:0,slot:'0'}}};
 page.autoplay();
 assert.equal(timers.size,1);
 await page.openFeatured(main);
 assert.equal(page.data.drawer.work.id,'1');
 assert.equal(page.data.drawerTall,false);
 assert.equal(page.data.drawerVisible,true);
 assert.equal(page.data.drawer.loading,true);
 const tick=()=>{
  const [id,callback]=[...timers.entries()][0];
  timers.delete(id);callback();
 };
 assert.equal(timers.size,1);
 tick();
 assert.equal(page.data.drawerVisible,true);
 assert.equal(timers.size,0);
  assert.equal(page.data.drawer.color.id,'102');
  assert.equal(page.data.drawer.color.shortNo,'02');
  page.toggleDrawerFabrics();
  assert.equal(page.data.drawer.fabricsOpen,true);
  page.toggleDrawerFabrics();
  assert.equal(page.data.drawer.fabricsOpen,false);
  assert.equal(page.data.drawer.images.join(','),'fabric-1,fabric-2');
  const slide=(current:number,color='102',source='touch')=>page.drawerSlide({currentTarget:{dataset:{color}},detail:{current,source}});
  slide(1);
  assert.equal(page.data.drawer.imageIndex,1);
  slide(2);
  assert.equal(page.data.drawer.kind,'detail');
  assert.equal(page.data.drawer.images.join(','),'detail-1,detail-2');
  assert.equal(page.data.drawer.imageIndex,0);
  slide(4);
  assert.equal(page.data.drawer.kind,'effect');
  assert.equal(page.data.drawer.imageIndex,0);
  slide(3);
  assert.equal(page.data.drawer.kind,'detail');
  assert.equal(page.data.drawer.imageIndex,1);
  slide(1);
  assert.equal(page.data.drawer.kind,'display');
  assert.equal(page.data.drawer.imageIndex,1);
  slide(4,'101');
  slide(4,'102','');
  assert.equal(page.data.drawer.slideIndex,1);
  assert.equal(page.data.drawer.categories.map((item:{title:string})=>item.title).join(','),'面料大图,面料细节,成衣效果图');
  page.drawerKind({currentTarget:{dataset:{key:'effect'}}});
  assert.equal(page.data.drawer.images.join(','),'effect,effect-2');
  assert.equal(page.data.drawer.slideIndex,4);
  page.drawerImage({currentTarget:{dataset:{index:1}}});
  assert.equal(page.data.drawer.imageIndex,1);
  assert.equal(page.data.drawer.slideIndex,5);
  page.setData({work:page.data.drawer.work});
  page.viewColor({currentTarget:{dataset:{index:1}}});
  assert.equal(page.data.sections.find((item:{key:string})=>item.key==='effect').images.join(','),'effect,effect-2');
  page.drawerSample();
  page.drawerSample();
  assert.equal(page.data.bags.length,1);
  assert.equal(page.data.bags[0].productId,'102');
  page.drawerColor({currentTarget:{dataset:{index:0}}});
  assert.equal(page.data.drawer.kind,'effect');
  assert.equal(page.data.drawer.images.length,0);
  assert.equal(page.data.drawer.otherColorEffects,true);
  assert.ok(page.data.drawer.categories.some((item:{key:string})=>item.key==='effect'));
  page.drawerSample();
  assert.equal(page.data.bags.length,1);
  page.selectPrintColor({currentTarget:{dataset:{index:2}}});
  assert.equal(page.data.drawer.slideIndex,1);
  slide(0,'103');
  assert.equal(page.data.drawer.kind,'display');
  slide(1,'103');
  assert.equal(page.data.drawer.kind,'effect');
  page.toggleDrawerFabrics();
  await page.drawerFabric({currentTarget:{dataset:{id:'2'}}});
  assert.equal(page.data.drawer.fabricsOpen,true);
  assert.equal(page.data.drawer.work.id,'1');
  assert.equal(page.data.drawer.fabricError,'网络连接失败，请重试');
  await page.drawerFabric({currentTarget:{dataset:{id:'2'}}});
  assert.equal(page.data.drawer.work.id,'2');
  assert.equal(!!page.data.drawer.fabricsOpen,false);
  assert.equal(page.data.drawer.color.shortNo,'03');
  assert.equal(page.data.drawer.color.id,'203');
  assert.equal(page.data.drawer.fabrics.length,2);
  page.drawerColor({currentTarget:{dataset:{index:1}}});
  page.drawerSample();
  assert.equal(page.data.bags[1].productId,'204');
  assert.equal(page.data.bags[1].cardId,'2');
  await page.drawerFabric({currentTarget:{dataset:{id:'1'}}});
  assert.equal(page.data.drawer.color.id,'102');
 page.closeDrawer();
 assert.equal(page.data.current,0);
 assert.equal(page.data.drawerVisible,false);
 assert.equal(page.data.drawer.work.id,'1');
 tick();
 assert.equal(page.data.drawer,null);
 assert.equal(timers.size,1);
 page.toggleAutoplay();
 assert.equal(timers.size,0);
 await page.openFeatured(main);
 assert.equal(page.data.drawer.loading,true);
 page.closeDrawer();
 assert.equal(page.pendingDrawer,null);
 assert.equal(timers.size,1);
 tick();
 assert.equal(page.data.drawer,null);
 assert.equal(timers.size,0);
});

test('tapping an adjacent featured work previews that work immediately and centers it for the return',async()=>{
 let registration:any;
 registerGallery({
  wx:{},Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{
   media:(path:string)=>path,request:async()=>({id:'3',colors:[{display:['cover'],detail:['detail'],effect:[]}]})
  },
  setTimeout(){return 1;},clearTimeout(){}
 });
 const page={...registration,data:{...registration.data,featured:[{id:'1'},{id:'2'},{id:'3'}]},
  setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();}};
 await page.openFeatured({currentTarget:{dataset:{index:2,slot:'-1'}}});
 assert.equal(page.data.drawer.work.id,'3');
 assert.equal(page.data.current,2);
 page.closeDrawer();
 assert.equal(page.data.current,2);
});

test('AC-182 / AC-142 exact SKUs survive native filters, recent views, two submissions and staff ranking',async()=>{
 const f=fixture();
 const {publicRoutes}=createMiniappRouters({db:f,pool:f.pool,assetService:{readContent:async()=>{throw Error('Unexpected');}},
  authenticate:(_req,res,next)=>{res.locals.principal=staff;next();},key,appId:'test',appSecret:'test',assignee:'3'});
 const server=express().use(publicRoutes).listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const token=createMiniappAuth(key).issue('1');
 const send=async(path:string,method='GET',body?:unknown,authenticated=false)=>{
  const response=await fetch(origin+path,{method,headers:{'Content-Type':'application/json',
   ...(authenticated?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  assert.equal(response.status,method==='POST'&&path==='/selections'?201:200,path);
  return response.json();
 };
 try{
  f.db.exec(`
   ALTER TABLE pattern_colorways ADD COLUMN pattern_image_asset_id TEXT;
   INSERT INTO shared_tags(id,name,dimension,is_archived) VALUES(21,'蓝色','color',0);
   INSERT INTO pattern_master_tag_links VALUES(1,21);
   INSERT INTO v2_products VALUES(104,2,2,1,1,'G0008-2-F002');
   INSERT INTO v2_product_image_assets VALUES(13,103,'a1','fabric_display',NULL,1),(14,102,'a2','fabric_display',NULL,1);
  `);
  const page=nativeSelectionPage({request:send,privateRequest:(path:string,method:string,body:unknown)=>send(path,method,body,true)});
  page.getOpenerEventChannel=()=>({emit(){}});
  page.openBrowsePage=(_view:string,params:any)=>{page.target=params;};
  const activePool={getConnection:async()=>({...await f.pool.getConnection(),customerProfilesEnabled:true})};
  const rank=async(actor=staff)=>(await selectionRanking(activePool,actor,{})).items.map(row=>[row.productNo,row.selectionCount]);
  const first='G0008-2-F001',second='G0008-2-F002';
  for(const [sku,fabric,id] of [[first,'1','102'],[second,'2','104']]){
   page.setData({tab:'works',panel:'',theme:'1',searchTerm:sku,filters:{tags:{7:'条纹'},colors:{21:'蓝色'},fabrics:{[fabric]:fabric}}});
   await page.loadWorks(false);
   assert.equal(page.data.works.length,1,page.data.worksError);
   const hit=page.data.works[0];
   assert.equal(hit.productNo,sku);
   assert.equal(Boolean(hit.cover),sku===first);
   page.openWork({currentTarget:{dataset:{id:hit.id,productId:hit.matchedProductId}}});
   await page.loadDetail(page.target.id,page.target.productId);
   assert.equal(page.data.color.id,id);
   page.detailSample();page.detailSample();page.finishRecent();
  }
  assert.deepEqual(Array.from(page.data.bags,(x:any)=>x.productNo),[first,second]);
  assert.deepEqual(await rank(),[]);
  page.setData({tab:'bag',panel:''});
  await page.begin();
  assert.equal(page.data.panel,'contact');
  page.setData({profile});
  await page.saveContact();
  const receipt=page.data.receipt;
  assert.ok(receipt,page.data.error);
  assert.equal(page.data.bags.length,0);
  await page.showOrder({id:receipt});
  assert.deepEqual(Array.from(page.data.order.items,(x:any)=>x.productNo).sort(),[first,second]);
  const original=page.data.order;
  assert.deepEqual(await rank(),[[first,1],[second,1]]);
  page.setData({panel:'recent',tab:'mine'});page.refreshRecent();
  assert.deepEqual(Array.from(page.data.recentItems,(x:any)=>x.productNo),[second,first]);
  page.revisit({currentTarget:{dataset:{id:'102'}}});
  await page.loadDetail(page.target.id,page.target.productId);
  assert.equal(page.data.color.productNo,first);
  page.detailSample();page.finishRecent();page.resetRecent();
  page.setData({panel:'',tab:'bag',receipt:null});
  await page.begin();
  assert.equal(page.data.contactComplete,true);
  await page.saveContact();
  assert.ok(page.data.receipt,page.data.error);
  assert.notEqual(page.data.receipt,receipt);
  assert.deepEqual(await rank(),[[first,2],[second,1]]);
  assert.deepEqual(await rank({...staff,userId:'9',sessionId:'9'}),[]);
  const {contact,phone,address}=profile;
  await send('/selections/'+receipt,'PUT',{contact,phone,address,revision:original.revision,
   selectionVersion:original.selectionVersion,productIds:['104']},true);
  assert.deepEqual(await rank(),[[first,1],[second,1]]);
  await page.showOrder({id:receipt});
  assert.deepEqual(Array.from(page.data.order.items,(x:any)=>x.productNo),[second]);
 }finally{server.close();f.db.close();}
});

test('AC-182 recent views keep explicit previews and final colors across pages without storing or uploading history',async()=>{
 let registration:any,confirm=false;
 const paths:string[]=[];
 const colors=[1,2,3,4].map(no=>({id:String(20+no),no,productNo:'G0008-'+no+'-F001',display:['/img/'+no],detail:[],effect:[]}));
 const work={id:'10',fabricName:'府绸',colors,coverProductId:'21',fabrics:[{id:'10'},{id:'11'}]};
 const other={...work,id:'11',fabricName:'棉麻',colors:[{...colors[1],id:'32',productNo:'G0008-2-F002'}]};
 registerGallery({Page(value:unknown){registration=value;},clearTimeout,setTimeout,
  wx:{pageScrollTo(){},setNavigationBarTitle(){},previewImage(){},showModal(opts:any){opts.success({confirm});}},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(v:string)=>v,request:async(path:string)=>{
   paths.push(path);
   if(path==='/works/10'||path==='/works/10?fabrics=1')return work;
   if(path==='/works/11')return other;
   throw Error('not_found');
  }}});
 const page=()=>({...registration,data:structuredClone(registration.data),
  setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();}});
 const tap=(dataset:object)=>({currentTarget:{dataset}});
 const history=page();
 history.loadBrowsePage({view:'recent',params:{},tab:'mine'});
 const ids=()=>{history.refreshRecent();return Array.from(history.data.recentItems,(row:any)=>row.productId);};
 const detail=page();
 await detail.loadDetail('10');
 detail.viewColor(tap({index:1}));
 detail.imagePreview(tap({preview:'/img/2'}));
 detail.viewColor(tap({index:2}));
 detail.viewColor(tap({index:3}));
 detail.onUnload();
 assert.deepEqual(ids(),['24','22']);
 assert.equal(history.data.recentItems[0].thumbnail,'/img/4?size=thumb');
 const drawer=page();
 drawer.setData({drawer:{loading:true},drawerVisible:true});
 await drawer.loadDrawer({...work,coverProductId:'22'});
 await drawer.drawerFabric(tap({id:'11'}));
 drawer.closeDrawer();drawer.onUnload();
 assert.deepEqual(ids(),['32','24','22']);
 let opened:string[]=[];
 history.openWorkDetail=(card:string,product:string)=>{opened=[card,product];};
 history.revisit(tap({id:'32'}));
 assert.deepEqual(opened,['11','32']);
 const comparison=page();
 comparison.setData({panel:'comparison',comparison:{members:[{cardId:'10',productId:'22',productNo:'G0008-2-F001',photo:'/img/2',fabricName:'府绸'}]}});
 comparison.imagePreview(tap({position:0,preview:'/img/2'}));
 assert.deepEqual(ids(),['22','32','24']);
 const unavailable=page();
 await unavailable.loadDetail('10','999');
 unavailable.onUnload();
 assert.deepEqual(ids(),['22','32','24']);
 history.toggleRecent();
 const paused=page();await paused.loadDetail('10');paused.onUnload();
 assert.deepEqual(ids(),['22','32','24']);
 history.toggleRecent();history.manageRecent();
 history.removeRecent(tap({id:'32'}));history.clearRecent();
 assert.deepEqual(ids(),['22','24']);
 const late=page();await late.loadDetail('10');
 confirm=true;history.clearRecent();late.onUnload();
 assert.deepEqual(ids(),[]);
 assert.equal(history.data.recentManaging,false);
 assert.deepEqual(paths,['/works/10','/works/10?fabrics=1','/works/11','/works/10','/works/10','/works/10']);
 for(let i=1;i<=31;i++){
  history.stageRecent(work,{...colors[0],id:String(i),productNo:'P'+i});
  history.finishRecent();
 }
 assert.equal(ids().length,30);assert.equal(ids()[0],'31');assert.equal(ids().at(-1),'2');
 history.resetRecent();
 assert.deepEqual(ids(),[]);
});

test('native theme index locates later covers and stays in sync with a swipe',()=>{
 let registration:any;
 const scrolls:unknown[]=[];
 registerGallery({
  wx:{pageScrollTo(options:unknown){scrolls.push(options);}},
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{}
 });
 const themes=Array.from({length:18},(_,index)=>({id:String(index+1),title:'主题 '+(index+1)}));
 const page={...registration,data:{...registration.data,themes},
  setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();}};
 page.locateTheme({currentTarget:{dataset:{id:'15'}}});
 assert.equal(page.data.themeSlide,14);
 assert.equal(page.data.tab,'home');
 assert.equal((scrolls[0] as {selector:string}).selector,'#home-theme-heading');
 page.themeChanged({detail:{current:1,source:''}});
 assert.equal(page.data.themeSlide,14);
 page.themeChanged({detail:{current:15,source:'touch'}});
 assert.equal(page.data.themeSlide,15);
 page.locateTheme({currentTarget:{dataset:{id:'removed'}}});
 assert.equal(page.data.themeSlide,15);
 assert.equal(scrolls.length,1);
});

test('native browse pages pop one level without rebuilding the list or losing selected samples',async()=>{
 let registration:any;
 const stack:any[]=[];
 const paths:string[]=[];
 let pending:Promise<unknown>;
 let saved:any[]=[];
 let failNextNavigation=false;
 let toast='';
 const first={id:'21',productNo:'G0008-1-F001',no:1,available:true,display:['cover'],detail:[],effect:[]};
 const second={...first,id:'22',productNo:'G0008-2-F001',no:2,display:['second'],comparisonViews:['display']};
 function createPage(events:Record<string,(...args:any[])=>void>={}){
  return {...registration,data:structuredClone(registration.data),
   setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();},
   getOpenerEventChannel(){return {emit(name:string,...args:any[]){events[name]?.(...args);}};}};
 }
 function systemBack(){stack.pop().onUnload();stack.at(-1).onShow();}
 const wx={
  getStorageSync(){return saved;},setStorageSync(_key:string,items:any[]){saved=items;},removeStorageSync(){},
  showToast(options:{title:string}){toast=options.title;},pageScrollTo(){},
  setNavigationBarTitle({title}:{title:string}){assert.equal(title,'最近浏览');},
  navigateTo(options:any){
   const url=new URL(options.url,'https://fabric.invalid');
   assert.match(url.pathname,/^\/pages\/(gallery|works|work|bottoms)\/index$/);
   if(failNextNavigation){options.fail();options.complete();failNextNavigation=false;return;}
   stack.at(-1).onHide();
   const previous=registration;
   mount('miniprogram'+url.pathname+'.js',page=>{registration=page;});
   const child=createPage(options.events);registration=previous;stack.push(child);
   pending=Promise.resolve(child.onLoad(Object.fromEntries(url.searchParams)));
   child.onShow();options.success?.();options.complete?.();
  },
  navigateBack({delta}:{delta:number}){assert.equal(delta,1);systemBack();}
 };
 const mount=registerGallery({
  wx,clearTimeout,Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(src:string)=>src,request:async(path:string)=>{
   paths.push(path);
   if(path.startsWith('/works?page'))return {items:[{id:'12',cover:'cover'}],more:true};
   if(path.includes('/bottoms?')){
    if(path.endsWith('&page=2'))return {items:[{productId:'33',photos:{display:'last-fabric'}}],more:false};
    return {items:[{productId:'32',photos:{display:'another-fabric'}}],more:true};
   }
   return {id:'12',cardNo:'G0008-F001',cover:'cover',colors:[first,second]};
  },privateRequest:async(path:string)=>path==='/profile'?profile:{items:[],more:false}}
 });
 const root=createPage();stack.push(root);
 root.setData({active:true,tab:'works',works:[{id:'old'}],q:'旧筛选',themeSlide:4});
 root.scrollTop=720;
 failNextNavigation=true;
 root.openWork({currentTarget:{dataset:{id:'12'}}});
 assert.equal(stack.length,1);assert.equal(root.returningFromBrowse,false);
 assert.match(toast,/重试/);assert.deepEqual(paths,[]);
 root.openTheme({currentTarget:{dataset:{id:'15',title:'田园碎花'}}});await pending!;
 const list=stack.at(-1);
 assert.equal(list.data.theme,'15');
 assert.equal(list.data.themeTitle,'田园碎花');
 list.scrollTop=480;
 list.openWork({currentTarget:{dataset:{id:'12'}}});await pending!;
 const work=stack.at(-1);
 work.selectPrintColor({currentTarget:{dataset:{index:1}}});
 assert.equal(work.data.color.shortNo,'02');
 work.scrollTop=260;
 work.comparePrint();await pending!;
 const comparison=stack.at(-1);
 assert.equal(comparison.data.panel,'comparison');
 assert.equal(comparison.data.comparison.members[0].shortNo,'02');
 assert.equal(comparison.data.comparison.rows[0].indices.join(','),'0,1');
 assert.match(paths.at(-1)??'',/\/works\/12\/bottoms\?product=22/);
 assert.equal(paths.length,3);
 await comparison.loadComparison('display',true);
 assert.match(paths[3],/bottoms.*&page=2$/);
 assert.equal(comparison.data.comparison.rows[1].indices.join(','),'2');
 assert.equal(comparison.data.comparison.members[2].productId,'33');
 comparison.comparisonSample({currentTarget:{dataset:{id:'22'}}});
 systemBack();
 assert.equal(stack.at(-1),work);
 assert.equal(work.data.color.id,'22');assert.equal(work.scrollTop,260);
 assert.equal(work.data.bagProducts['22'],true);
 work.back();
 assert.equal(stack.at(-1),list);
 assert.equal(list.scrollTop,480);assert.equal(list.data.works[0].id,'12');
 assert.equal(list.data.bagProducts['22'],true);
 list.back();
 assert.equal(stack.at(-1),root);
 assert.equal(root.data.q,'旧筛选');assert.equal(root.scrollTop,720);
 assert.equal(root.data.works[0].id,'old');assert.equal(root.data.bagProducts['22'],true);
 assert.equal(paths.length,4);
 root.setData({tab:'bag'});
 root.openSample({currentTarget:{dataset:{id:'22'}}});await pending!;
 assert.equal(stack.at(-1).data.color.id,'22');
 systemBack();
 assert.equal(root.data.tab,'bag');assert.equal(root.scrollTop,720);
 const drawer={work:{id:'12'},color:second};
 root.setData({tab:'home',drawer,drawerVisible:true});
 root.drawerCompare();await pending!;
 systemBack();
 assert.equal(root.data.drawer,drawer);
 assert.equal(root.data.drawerVisible,true);
 assert.equal(paths.some(path=>path==='/home'),false);
 const selectTab=(page:any,tab:string)=>page.selectNavigation({currentTarget:{dataset:{tab}}});
 root.setData({drawer:null,drawerVisible:false,themes:[{id:'15'}]});
 for(const returnHome of [(page:any)=>selectTab(page,'home'),systemBack]){
  for(const tab of ['works','bag','mine']){
   selectTab(root,tab);
   assert.equal(stack.length,2);
   const section=stack.at(-1);
   assert.equal(section.data.tab,tab);
   assert.equal(section.data.tabPage,true);
   returnHome(section);
   assert.equal(stack.length,1);
   assert.equal(stack.at(-1),root);
   assert.equal(root.data.tab,'home');
   assert.equal(root.scrollTop,720);
   assert.equal(root.data.bagProducts['22'],true);
   await pending!;
  }
 }
 selectTab(root,'works');await pending!;
 const section=stack.at(-1);
 selectTab(section,'bag');
 selectTab(section,'mine');
 assert.equal(stack.length,2);
 assert.equal(section.data.tab,'mine');
 assert.equal(section.data.recentCount,1);
 const reads=paths.length;
 section.openRecent();await pending!;
 const recent=stack.at(-1);
 assert.equal(recent.data.panel,'recent');
 assert.equal(recent.data.recentItems[0].productNo,'G0008-2-F001');
 assert.equal(paths.length,reads);
 recent.revisit({currentTarget:{dataset:{id:'22'}}});await pending!;
 assert.equal(stack.at(-1).data.color.id,'22');
 assert.equal(paths.at(-1),'/works/12');
 systemBack();
 assert.equal(stack.at(-1),recent);
 assert.equal(recent.data.recentItems.length,1);
 recent.resetRecent();systemBack();
 assert.equal(section.data.recentCount,0);
 assert.equal(section.data.bagProducts['22'],true);
 selectTab(section,'home');
 assert.equal(stack.at(-1),root);
 assert.equal(paths.some(path=>path==='/home'),false);
});

test('native filter results preserve their opener and can be refined within the same result page',async()=>{
 let registration:any;
 let closeDrawer:(()=>void)|undefined;
 let navigation:any;
 const paths:string[]=[];
 const backs:number[]=[];
 const wx={getStorageSync(){return [];},navigateTo(options:any){navigation=options;options.complete();},
  navigateBack({delta}:{delta:number}){backs.push(delta);},pageScrollTo(){}};
 registerGallery({
  wx,clearTimeout,setTimeout(callback:()=>void){closeDrawer=callback;return 1;},
  Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(src:string)=>src,request:async(path:string)=>{
   paths.push(path);
   if(path==='/works/12')return {id:'12',cover:'cover',colors:[{id:'21',display:['cover'],detail:[],effect:[]}]};
   return {items:[{id:'12',cover:'cover'}],more:false};
  }}
 });
 const createPage=()=>({...registration,data:structuredClone(registration.data),
  setData(patch:object,done?:()=>void){Object.assign(this.data,patch);done?.();}});
 const root=createPage();
 root.setData({tab:'works',q:' 真丝 ',works:[{id:'old'}],filtersOpen:true});
 root.scrollTop=480;
 root.setFilterDraft({tags:{'21':'油画花卉'},fabrics:{'45':'真丝双绉'}});
 root.applyFilters();closeDrawer?.();
 assert.match(navigation?.url??'',/\/pages\/works\/index\?browse=/);
 assert.equal(root.data.filtersOpen,false);
 assert.equal(root.data.filterCount,0);assert.equal(root.data.works[0].id,'old');
 assert.equal(root.scrollTop,480);assert.deepEqual(paths,[]);
 const result=createPage();
 await result.onLoad(Object.fromEntries(new URL(navigation.url,'https://fabric.invalid').searchParams));
 assert.equal(result.data.browsePage,'filters');assert.equal(result.data.tab,'works');
 assert.equal(result.data.q,' 真丝 ');assert.equal(result.data.filterCount,2);
 assert.equal(result.data.works[0].id,'12');
 const query='/works?page=1&q='+encodeURIComponent('真丝');
 assert.deepEqual(paths,[query+'&tags=21&fabrics=45']);
 navigation=undefined;
 result.setData({filtersOpen:true});
 result.setFilterDraft({tags:{'22':'格纹'},fabrics:{}});
 result.applyFilters();closeDrawer?.();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(navigation,undefined);assert.equal(result.data.filterCount,1);
 assert.deepEqual(paths,[query+'&tags=21&fabrics=45',query+'&tags=22']);
 result.setData({filtersOpen:true});
 result.closeFilters();closeDrawer?.();
 assert.equal(result.data.filterCount,1);assert.equal(paths.length,2);
 result.scrollTop=560;
 result.openWork({currentTarget:{dataset:{id:'12'}}});
 const detail=createPage();
 await detail.onLoad(Object.fromEntries(new URL(navigation.url,'https://fabric.invalid').searchParams));
 assert.equal(detail.data.work.id,'12');
 detail.back();
 assert.equal(result.scrollTop,560);assert.equal(result.data.filterCount,1);
 assert.equal(result.data.works[0].id,'12');
 result.searchInput({detail:{value:'未提交的新关键词'}});
 await result.removeAppliedFilter({currentTarget:{dataset:{group:'tags',id:'22'}}});
 assert.equal(paths.at(-1),query);
 assert.equal(result.data.q,'未提交的新关键词');
 assert.equal(result.data.filterCount,0);
 result.setData({themes:[{id:'15'}],searchTerm:'',filters:{tags:{22:'格纹'},fabrics:{}},filterCount:1});
 await result.removeAppliedFilter({currentTarget:{dataset:{group:'tags',id:'22'}}});
 assert.equal(result.data.showThemeWall,true);
 assert.equal(result.data.q,'未提交的新关键词');
 assert.equal(result.data.appliedFilters.length,0);
 result.back();
 assert.deepEqual(backs,[1,1]);assert.equal(root.scrollTop,480);assert.equal(root.data.works[0].id,'old');
});

test('AC-181: fabric spotlight syncs native swipes with tabs and opens the featured color',async()=>{
 let registration:any;
 let navigation:any;
 let preview:any;
 let reveal:((entry:{intersectionRatio:number})=>void)|undefined;
 let disconnects=0;
 const member={cardId:'12',productId:'22',fabricId:'49',fabricName:'金银丝人丝顺纡绉',
  composition:'98%人丝2%聚酯薄膜纤维',weight:'66.000',weightUnit:'gsm',width:'128.00',
  photos:{display:'/large',detail:'/detail'},covers:{display:'/cover-large',detail:'/cover-detail'}};
 let spotlight:any={mode:'recommend',title:'褶皱里的微光｜金银丝人丝顺纡绉',note:'细闪藏在绉纹里。垂下时褶线柔和。',members:[member]};
 const paths:string[]=[];
 registerGallery({
  wx:{getStorageSync(){return [];},pageScrollTo(){},previewImage(options:any){preview=options;},
   navigateTo(options:any){navigation=options;options.complete();}},
  clearTimeout,Page(page:unknown){registration=page;},
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(src:string)=>src,request:async(path:string)=>{
   paths.push(path);
   if(path==='/home')return {featured:[],themes:[],spotlight};
   if(path==='/works/12')return {id:'12',cover:'/other',colors:[
    {id:'21',display:['/other'],detail:[],effect:[]},{id:'22',display:['/large'],detail:['/detail'],effect:[]}]};
   return {items:[],more:false};
  }}
 });
 const createPage=()=>({...registration,data:structuredClone(registration.data),
  createIntersectionObserver(){
   return {relativeToViewport(){return this;},
    observe(selector:string,callback:typeof reveal){assert.equal(selector,'#spotlight-more');reveal=callback;},
    disconnect(){disconnects+=1;}};
  },
  setData(patch:Record<string,unknown>,done?:()=>void){
   for(const [key,value] of Object.entries(patch)){
    const [parent,field]=key.split('.');
    if(field)this.data[parent][field]=value;
    else this.data[parent]=value;
   }
   done?.();
  }});
 const root=createPage();
 const openNext=()=>createPage().onLoad(Object.fromEntries(new URL(navigation.url,'https://fabric.invalid').searchParams));
 await root.loadHome();
 assert.equal(root.data.spotlight.kinds[0].key,'detail');
 assert.equal(root.data.spotlight.slideIndex,0);
 assert.equal(root.data.spotlight.headline,'褶皱里的微光');
 assert.equal(root.data.spotlight.subheading,member.fabricName);
 assert.deepEqual(Array.from(root.data.spotlight.notes,(item:{text:string})=>item.text),['细闪藏在绉纹里。','垂下时褶线柔和。']);
 const spec=root.data.spotlight.members[0];
 assert.equal(spec.composition,member.composition);
 assert.equal(spec.weightLabel,'66gsm');
 assert.equal(spec.widthLabel,'128 cm');
 assert.equal(root.data.spotlightCue,false);
 reveal?.({intersectionRatio:0.25});
 assert.equal(root.data.spotlightCue,false);
 reveal?.({intersectionRatio:0.8});
 assert.equal(root.data.spotlightCue,true);
 assert.equal(disconnects,1);
 root.spotlightSlide({detail:{current:1,source:'touch'}});
 assert.equal(root.data.spotlight.slideIndex,1);
 root.spotlightChange({currentTarget:{dataset:{slide:0}}});
 root.spotlightSlide({detail:{current:1,source:''}});
 assert.equal(root.data.spotlight.slideIndex,0);
 root.imagePreview({currentTarget:{dataset:{preview:'/detail',images:root.data.spotlight.members[0].previews}}});
 assert.equal(preview.showmenu,false);
 assert.deepEqual(Array.from(preview.urls),['/detail','/large']);
 root.openSpotlightWork();
 const detail=createPage();
 await detail.onLoad(Object.fromEntries(new URL(navigation.url,'https://fabric.invalid').searchParams));
 assert.equal(detail.data.color.id,'22');
 assert.equal(paths.at(-1),'/works/12');
 root.openSpotlightFabric();
 await openNext();
 assert.match(paths.at(-1)??'',/fabrics=49/);

 spotlight={mode:'recommend',members:[{...member,photos:{display:'/large',detail:null}}]};
 await root.loadHome();
 assert.equal(root.data.spotlight.kinds[0].key,'display');
 assert.equal(root.data.spotlight.kinds.length,1);
 root.spotlightSlide({detail:{current:1,source:'touch'}});
 assert.equal(root.data.spotlight.slideIndex,0);
 spotlight={mode:'compare',members:[member,{...member,composition:null,weight:'16.500',weightUnit:'mm',width:'137.25'}]};
 await root.loadHome();
 root.spotlightChange({currentTarget:{dataset:{index:1}}});
 const other=root.data.spotlight.members[root.data.spotlight.selected];
 assert.equal(other.compositionLabel,'未标注');
 assert.equal(other.weightLabel,'16.5mm');
 assert.equal(other.widthLabel,'137.25 cm');
 spotlight={mode:'recommend',members:[{...member,slides:[
  {id:'4',kind:'effect',url:'/look',cover:'/cover-look',width:640,height:960},
  {id:'1',kind:'detail',url:'/detail',cover:'/cover-detail',width:720,height:960},
  {id:'3',kind:'display',url:'/large',cover:'/cover-large',width:960,height:720},
  {id:'2',kind:'detail',url:'/weave',cover:'/cover-weave',width:640,height:960},
 ]}]};
 await root.loadHome();
 assert.deepEqual(Array.from(root.data.spotlight.kinds,(item:{start:number})=>item.start),[0,2,3]);
 assert.deepEqual(Array.from(root.data.spotlight.members[0].slides,(item:{ratio:number})=>item.ratio),[116,116,75,116]);
 root.spotlightSlide({detail:{current:1,source:'touch'}});
 root.spotlightChange({currentTarget:{dataset:{slide:2}}});
 root.spotlightSettled({detail:{current:1}});
 assert.equal(root.data.spotlight.frameIndex,0);
 root.spotlightSettled({detail:{current:2}});
 assert.equal(root.data.spotlight.frameIndex,2);
 root.imagePreview({currentTarget:{dataset:{preview:'/look',images:root.data.spotlight.members[0].previews}}});
 assert.equal(preview.current,'/look');
 assert.deepEqual(Array.from(preview.urls),['/detail','/weave','/large','/look']);
});

test('AC-182: native browsing and order detail have registered page entries',()=>{
 const {pages}=JSON.parse(readFileSync('miniprogram/app.json','utf8'));
 assert.equal(pages[0],'pages/gallery/index');
 for(const path of ['pages/works/index','pages/work/index','pages/bottoms/index','pages/selection-order/index']){
  assert.ok(pages.includes(path),path);
  for(const extension of ['js','json','wxml','wxss'])assert.ok(readFileSync(`miniprogram/${path}.${extension}`,'utf8').trim());
 }
});

test('AC-180: featured autoplay and its transition work with a legacy motion preference',()=>{
 const timers=new Map<number,()=>void>();
 let page:any;
 registerGallery({wx:{getStorageSync:(key:string)=>key==='fabric.gallery.reduceMotion'?true:undefined},
  setTimeout:(task:()=>void,delay:number)=>{timers.set(delay,task);return delay;},
  clearTimeout:(delay:number)=>timers.delete(delay),
  require:(id:string)=>id.endsWith('gallery-carousel')?carousel:{media:(src:string)=>src},Page(value:unknown){page=value;}});
 page.setData=function(patch:object){Object.assign(this.data,patch);};
 page.selectionShown=()=>{};
 page.loadHome=()=>{};
 Object.assign(page.data,{visible:true,featured:[{id:'12'},{id:'13'},{id:'14'}]});
 page.onShow();
 assert.deepEqual([...timers.keys()],[4400]);
 timers.get(4400)!();
 assert.equal(page.data.current,1);
 assert.equal(page.data.featuredMoving,true);
 assert.deepEqual([...timers.keys()],[495]);
 timers.get(495)!();
 assert.equal(page.data.featuredMoving,false);
 assert.deepEqual([...timers.keys()],[4400]);
 page.toggleAutoplay();
 assert.deepEqual([...timers.keys()],[]);
 page.turnCarousel(1);
 assert.equal(page.data.featuredMoving,true,'pausing autoplay keeps swipe transitions');
 assert.equal(page.data.current,2);
});

test('native bottom navigation opens immediately and hands rapid taps to the page already opening',()=>{
 let registration:any;
 const pushes:any[]=[];
 const pops:any[]=[];
 const scrolls:any[]=[];
 registerGallery({require:()=>({}),Page(page:unknown){registration=page;},
  wx:{navigateTo:(options:unknown)=>pushes.push(options),navigateBack:(options:unknown)=>pops.push(options),
   pageScrollTo:(options:unknown)=>scrolls.push(options),getStorageSync:()=>undefined,showToast(){}},
  setTimeout:()=>1,clearTimeout(){}});
 const visits:string[]=[];
 const makePage=()=>({...registration,data:{...registration.data},setData(patch:object){Object.assign(this.data,patch);},setBag(){}});
 const home=makePage();
 const browse=makePage();
 const select=(page:any,tab:string)=>page.selectNavigation({currentTarget:{dataset:{tab}}});
 select(home,'works');
 assert.equal(pushes.length,1,'opens in the same tap handler');
 assert.equal(home.data.tab,'home','the source keeps its own selected tab while the push opens');
 pushes[0].complete();
 select(home,'bag');
 assert.equal(pushes.length,1);
 assert.equal(home.data.tab,'home');
 const key=new URLSearchParams(pushes[0].url.split('?')[1]).get('browse');
 browse.activateTab=(tab:string)=>{visits.push(tab);browse.setData({tab});};
 browse.onLoad({browse:key});
 assert.deepEqual(visits,['bag']);
 select(browse,'bag');
 assert.deepEqual(visits,['bag'],'tapping the selected tab does not reopen it');
 assert.equal(scrolls.length,0);

 browse.activateTab=registration.activateTab;
 select(browse,'home');
 select(browse,'home');
 assert.equal(pops.length,1,'returns immediately without duplicating a native pop');
 assert.equal(browse.data.tab,'bag','the source keeps its own selected tab while returning');
 pops[0].fail();
 assert.equal(browse.data.tab,'bag');
 select(browse,'home');
 assert.equal(pops.length,2,'retries after a failed native pop');
});

test('native gallery WXML has matching tags and references registered event handlers',()=>{
 const wxml=readFileSync('miniprogram/pages/gallery/index.wxml','utf8');
 let registration:any;
 registerGallery({require:()=>({}),Page(page:unknown){registration=page;}});
 const markup=wxml.replace(/\{\{[\s\S]*?\}\}/g,'EXPRESSION').replace(/\s+(lazy-load|scroll-x|auto-height)(?=[\s/>])/g,' $1="true"')
  .replace(/\s+(wx:(?:else))(?=[\s/>])/g,' $1="true"');
 const parser=new SaxesParser();
 const names=new Set<string>();
 parser.on('opentag',node=>{for(const [attribute,value] of Object.entries(node.attributes))if(/^(?:bind|catch)[a-z]+$/.test(attribute))names.add(String(value));});
 parser.write('<root>'+markup+'</root>').close();
 for(const name of names)assert.equal(typeof registration[name],'function',name);
 assert.match(wxml,/wx:for="{{works}}"/);
 assert.match(wxml,/wx:for="{{featuredCards}}"/);
 assert.equal(wxml.split('<template is="printIdentity"').length,3);
 assert.equal(wxml.split('<template is="printColors"').length,3);
 assert.doesNotMatch(wxml,/featured-caption|featured-number/);
 assert.match(wxml,/class="tab-icon-window"/);
 assert.match(wxml,/<swiper class="theme-spread"/);
 assert.match(wxml,/<swiper class="spotlight-gallery"[^>]+bindchange="spotlightSlide"/);
 assert.doesNotMatch(wxml,/spotlight-(?:backdrop|count)/);
 assert.match(readFileSync('miniprogram/pages/gallery/index.wxss','utf8'),/\.spotlight-image\{[^}]*border:1px solid var\(--gallery-photo-border\)/);
 assert.ok(wxml.indexOf('class="spotlight-gallery"')<wxml.indexOf('class="spotlight-heading"'));
 assert.match(wxml,/bindtap="openSpotlightWork">查看这款印花<\/button>/);
 assert.match(wxml,/hover-class="theme-tile--pressed"/);
 assert.match(wxml,/<\/swiper>\s*<view[^>]+class="theme-index"/);
 assert.match(wxml,/class="theme-index-entry .*bindtap="locateTheme"/s);
 assert.match(wxml,/class="filter-fabric-row"/);
 assert.match(wxml,/class="collection-wall"/);
 const workCard=wxml.match(/<button class="work-card"[\s\S]*?<\/button>/)?.[0];
 assert.match(workCard??'',/<image[^>]+mode="aspectFill"/);
 assert.equal(JSON.parse(readFileSync('miniprogram/app.json','utf8')).window.navigationBarTitleText,'歌朗印花面料展厅');
 assert.equal(JSON.parse(readFileSync('miniprogram/pages/gallery/index.json','utf8')).navigationBarTitleText,'歌朗印花面料展厅');
 assert.match(wxml,/placeholder="货号、色卡号或品名"/);
 assert.match(wxml,/aria-label="筛选作品"/);
 assert.match(wxml,/已选 {{draftCount}} 项/);
 assert.match(workCard??'',/查看配色详情/);
 assert.match(wxml,/<button class="recent-card"[^>]*bindtap="revisit"[\s\S]*?<template is="sampleCaption"[^>]*\/>\s*<\/button>/);
 assert.match(wxml,/placeholder="搜索面料名称"/);
 assert.match(wxml,/bindtap="applyFilters"/);
 assert.doesNotMatch(wxml,/选择对照底布|同一花型，两种底布/);
 assert.doesNotMatch(wxml,/>浏览作品<|全部花型/);
 assert.match(wxml,/\{\{bags\.length\}\} 个配色/);
 assert.match(wxml,/\{\{item\.count\}\} 个配色/);
 assert.ok(wxml.includes('class="sample-color" wx:for="{{bags}}" wx:key="productId"'));
 assert.ok(wxml.includes('class="sample-fabric">{{item.fabricName}}</text>'));
 assert.doesNotMatch(wxml,/bagGroups/);
 assert.equal(wxml.split('<template is="sampleCaption"').length,4);
 assert.ok(wxml.includes('{{order.items.length}} 个配色'));
 assert.ok(wxml.includes('wx:if="{{!order.started && !order.prepared}}"'));
 assert.match(wxml,/class="sample-number">\{\{item\.productNo\}\}/);
 assert.match(wxml,/class="selection-number">\{\{color\.productNo\}\}/);
 assert.match(wxml,/bindtap="removeAppliedFilter"/);
 assert.match(wxml,/bindtap="resetEmptyResults"/);
 assert.match(wxml,/data-tab="works" bindtap="showTab">浏览作品集<\/button>/);
 assert.match(wxml,/src="\/assets\/nav-{{item.id}}.png"/);
 assert.doesNotMatch(wxml,/再点看细节/);
});

test('theme paper uses contrasting copy, rejects CSS and preserves the original palette on reset',()=>{
 const {themePaletteStyle}=require('../../miniprogram/lib/theme-palette.js');
 assert.match(themePaletteStyle('几何秩序','#101010'),/--theme-copy-ink:#ffffff/);
 assert.match(themePaletteStyle('几何秩序','#FFFFFF'),/--theme-title-ink:#000000/);
 assert.equal(themePaletteStyle('几何秩序',null),themePaletteStyle('几何秩序'));
 assert.equal(themePaletteStyle('自定义','#000000;display:none'),'');
});
