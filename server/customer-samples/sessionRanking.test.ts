// AC-142
import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import express from 'express';
import type {SamplePool} from './scanRepository';
import {createSampleSessionDirectoryRouter} from './sessionDirectoryRoutes';

test('AC-142 customer selection ranks authorized sessions, deduplicates per SKU and respects Beijing day boundaries',async()=>{
 const db=new DatabaseSync(':memory:');
 db.function('UNIX_TIMESTAMP',value=>Date.parse(String(value))/1000);
 db.exec(`
  CREATE TABLE customer_sample_sessions(id INTEGER,created_at TEXT,deleted_at TEXT);
  CREATE TABLE customer_sample_items(session_id INTEGER,product_id INTEGER,removed_at TEXT);
  CREATE TABLE customer_session_links(session_id INTEGER,customer_id INTEGER);
  CREATE TABLE customer_sample_session_access(session_id INTEGER,user_id INTEGER,can_manage INTEGER);
  CREATE TABLE customers(id INTEGER,owner_user_id INTEGER);
  CREATE TABLE customer_access(customer_id INTEGER,user_id INTEGER,permission TEXT);
  CREATE TABLE v2_products(id INTEGER,product_no TEXT,pattern_colorway_id INTEGER,fabric_id INTEGER);
  CREATE TABLE v2_fabrics(id INTEGER,fabric_name TEXT);
  CREATE TABLE pattern_colorways(id INTEGER,pattern_image_asset_id TEXT);
  INSERT INTO customers VALUES(1,6),(2,7),(3,7);
  INSERT INTO customer_access VALUES(3,6,'view');
  INSERT INTO customer_session_links VALUES(1,1),(2,1),(3,2),(4,3),(5,1),(6,1),(7,1);
  INSERT INTO customer_sample_session_access VALUES(3,6,1),(8,6,1),(9,7,1);
  INSERT INTO customer_sample_sessions VALUES
   (1,'2026-12-17T16:00:00Z',NULL),(2,'2026-12-18T15:59:59Z',NULL),
   (3,'2026-12-18T00:00:00Z',NULL),(4,'2026-12-18T00:00:00Z',NULL),
   (5,'2026-12-18T00:00:00Z','deleted'),(6,'2026-12-18T16:00:00Z',NULL),
   (7,'2026-12-17T15:59:59Z',NULL),(8,'2026-12-18T03:00:00Z',NULL),(9,'2026-12-18T03:00:00Z',NULL);
  INSERT INTO v2_fabrics VALUES(1,'人丝顺纡绉'),(2,'棉麻');
  INSERT INTO pattern_colorways VALUES(1,'00000000-0000-4000-8000-000000000001'),(2,NULL);
  INSERT INTO v2_products VALUES(1,'G0393-1-F001',1,1),(2,'G0393-2-F001',2,1),(3,'G0393-1-F002',1,2);
  INSERT INTO customer_sample_items VALUES(1,1,NULL),(1,1,NULL),(1,2,NULL),(2,1,NULL),(2,2,'removed'),
   (3,2,NULL),(4,3,NULL),(5,1,NULL),(6,1,NULL),(7,1,NULL),(8,1,NULL),(9,1,NULL);
 `);
 let profiles=true,revoked=false;
 const pool:SamplePool={async getConnection(){return {
  customerProfilesEnabled:profiles,async beginTransaction(){},async commit(){},async rollback(){},release(){},
  async query(sql,args=[]){
   if(sql.includes('FROM v2_access_users'))return [[{role:args[0]==='1'?'admin':'sales',is_active:1}],[]];
   if(sql.includes('FROM v2_access_sessions'))return [revoked?[]:[{id:'4'}],[]];
   assert.match(sql,/^SELECT/i);
   return [db.prepare(sql).all(...args as (string|number)[]),[]];
  }
 };}};
 const app=express();
 app.use(createSampleSessionDirectoryRouter((req,res,next)=>{
  const userId=req.headers.authorization;
  if(!userId){res.sendStatus(401);return;}
  res.locals.principal={userId,role:userId==='1'?'admin':'sales',sessionId:'4'};next();
 },pool));
 const server=app.listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 const address=server.address();assert(address&&typeof address!=='string');
 const url='http://127.0.0.1:'+address.port+'/selection-ranking';
 const range='?from=2026-12-18&to=2026-12-18';
 const get=(query='',authorization='6')=>fetch(url+query,{headers:{authorization}});
 try{
  assert.equal((await fetch(url)).status,401);
  for(const query of ['?ownerId=7','?limit=100','?from=2026-02-29','?to=2026-12-17&from=2026-12-18','?to=1&to=2'])
   assert.equal((await get(query)).status,400);
  const result=await get(range);
  assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');
  const first={productNo:'G0393-1-F001',fabricName:'人丝顺纡绉',patternImageAssetId:'00000000-0000-4000-8000-000000000001',selectionCount:3};
  assert.deepEqual(await result.json(),{items:[first,{...first,productNo:'G0393-1-F002',fabricName:'棉麻',selectionCount:1},
   {productNo:'G0393-2-F001',fabricName:'人丝顺纡绉',patternImageAssetId:null,selectionCount:1}]});
  assert.equal((await (await get()).json()).items[0].selectionCount,5);
  assert.equal((await (await get(range,'1')).json()).items[1].selectionCount,2);
  assert.equal((await (await get(range,'7')).json()).items[0].selectionCount,1);
  profiles=false;
  assert.equal((await (await get(range)).json()).items.length,2);
  profiles=true;
  assert.deepEqual(await (await get('?from=2026-12-20')).json(),{items:[]});
  // Customer 1 selected F001 twice in session 1 and again in session 2.
  // Add the same colorway on F002 to session 2.
  db.exec('INSERT INTO customer_sample_items VALUES(2,3,NULL)');
  const counts=await (await get(range)).json();
  assert.deepEqual(counts.items.map((row:{productNo:string;selectionCount:number})=>[row.productNo,row.selectionCount]),[
   ['G0393-1-F001',3], // Sessions 1, 2 and 8
   ['G0393-1-F002',2], // Sessions 2 and 4
   ['G0393-2-F001',1],
  ]);
  db.exec('DELETE FROM customer_sample_items WHERE session_id=2 AND product_id=3');
  for(let i=100;i<125;i++)db.exec(`INSERT INTO v2_products VALUES(${i},'Z${i}',2,1);INSERT INTO customer_sample_items VALUES(1,${i},NULL);`);
  const top=(await (await get()).json()).items;
  assert.equal(top.length,20);assert.equal(top[19].productNo,'Z116');
  revoked=true;assert.equal((await get()).status,403);
 }finally{server.close();db.close();}
});
