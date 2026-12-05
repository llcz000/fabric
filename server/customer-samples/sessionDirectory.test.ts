import assert from 'node:assert/strict';
import test from 'node:test';
import {createSampleSession,listSampleSessions,readShipmentProgress,updateSampleSession,deleteSampleSession} from './sessionDirectory';
import {readSampleSession} from './sessionRead';
import type {AppPrincipal} from '../access/types';
import {fixture,sales,admin,outsider,key} from '../customers/service.testFixture';
const actor={userId:'6',sessionId:'9',role:'sales'} as AppPrincipal;
function detailFixture(){
 const f=fixture();
 f.db.exec(`
  CREATE TABLE pattern_masters(id INTEGER PRIMARY KEY,master_no TEXT);
  CREATE TABLE v2_fabrics(id INTEGER PRIMARY KEY,fabric_no TEXT,fabric_name TEXT,composition TEXT,weight_value DECIMAL,weight_unit TEXT,width_value DECIMAL);
  ALTER TABLE pattern_colorways ADD COLUMN pattern_image_asset_id TEXT;
  ALTER TABLE sample_cards ADD COLUMN card_no TEXT;
  ALTER TABLE customer_sample_items ADD COLUMN id INTEGER;
 `);
 return f;
}
class Db{
 deleted=false;name='客户甲';
 status:'open'|'closed'='open';conflict=false;
 active=true;login=true;grant=true;failGrant=false;commits=0;rollbacks=0;calls:{sql:string;args:unknown[]}[]=[];
 async getConnection(){return {beginTransaction:async()=>{},commit:async()=>{this.commits++;},rollback:async()=>{this.rollbacks++;},release:()=>{},query:async(sql:string,args:unknown[]=[]):Promise<[unknown,unknown]>=>{
  this.calls.push({sql,args});
  if(sql.startsWith('SELECT id,customer_reference'))return [this.deleted?[]:[{id:'41',customer_reference:this.name,status:this.status}],[]];
  if(sql.startsWith('UPDATE customer_sample_sessions SET customer_reference=')){if(this.conflict)return [{affectedRows:0},[]];this.name=String(args[0]);return [{affectedRows:1},[]];}
  if(sql.startsWith('UPDATE customer_sample_sessions SET deleted_at=')){this.deleted=true;return [{affectedRows:1},[]];}
  if(sql.includes('FROM v2_access_users'))return [this.active?[{role:'sales',is_active:1}]:[],[]];
  if(sql.includes('FROM v2_access_sessions'))return [this.login?[{id:'9'}]:[],[]];
  if(sql.startsWith('INSERT INTO customer_sample_sessions'))return [{affectedRows:1,insertId:'41'},[]];
  if(sql.startsWith('INSERT INTO customer_sample_session_access')){if(this.failGrant)throw Error('db secret');return [{affectedRows:1},[]];}
  if(sql.includes('SELECT id FROM customer_sample_sessions'))return [this.deleted?[]:[{id:'41',status:this.status}],[]];
  if(sql.includes('SELECT can_manage'))return [this.grant?[{can_manage:1}]:[],[]];
  if(sql.includes('AS shipped_quantity'))return [[{selected_products:'2',shipped_products:'1',shipped_quantity:'7'}],[]];
  if(sql.includes('COUNT(*) AS total'))return [[{total:this.deleted?'0':'1'}],[]];
  if(sql.includes('customer_sample_session_access'))return [this.deleted?[]:[{id:'41',customer_reference:this.name,status:'open',created_on:'2026-10-18',created_at_ms:'1792283400000',selected_card_count:'2',selected_product_count:'6'}],[]];
  if(sql.startsWith('INSERT INTO business_delete_events'))return [{affectedRows:1},[]];
  throw Error('Unexpected SQL '+sql);
 }};}
}

test('selection rename uses current name CAS; deletion is a timestamp/actor marker without losing history and disappears from reads',async()=>{
 const db=new Db();assert.equal((await updateSampleSession(db,actor,'41',{customerReference:'客户乙',expectedCustomerReference:'客户甲'})).customerReference,'客户乙');
 await assert.rejects(updateSampleSession(db,actor,'41',{customerReference:'错误覆盖',expectedCustomerReference:'客户甲'}));
 const before=db.calls.length;await deleteSampleSession(db,actor,'41');
 assert(db.calls.slice(before).some(c=>c.sql.includes('deleted_at=UTC_TIMESTAMP()')&&c.args[0]==='6'));
 assert(!db.calls.some(c=>/^DELETE FROM|UPDATE customer_sample_items|UPDATE sample_ship/.test(c.sql)));
 assert.equal((await listSampleSessions(db,actor,{})).items.length,0);
 await assert.rejects(readShipmentProgress(db,actor,'41'));
 const denied=new Db();denied.grant=false;await assert.rejects(deleteSampleSession(denied,actor,'41'));assert(!denied.deleted);
});

test('legacy closed session allows authorized maintenance without lifecycle transitions',async()=>{
 const db=new Db();db.status='closed';
 assert.equal((await updateSampleSession(db,actor,'41',{customerReference:'客户乙',expectedCustomerReference:'客户甲'})).customerReference,'客户乙');
 assert.equal(db.name,'客户乙');
});
test('new customer selection stores actor and its explicit grant in one transaction',async()=>{
 const db=new Db();assert.deepEqual(await createSampleSession(db,actor,{customerReference:' 客户甲 '}),{id:'41',customerReference:'客户甲'});
 assert.deepEqual(db.calls.find(x=>x.sql.startsWith('INSERT INTO customer_sample_sessions'))?.args,['客户甲','6']);
 assert.deepEqual(db.calls.find(x=>x.sql.startsWith('INSERT INTO customer_sample_session_access'))?.args,['41','6']);assert.equal(db.commits,1);
});
test('new session grant failure rolls back and invalid customer/spoofed owner performs no writes',async()=>{
 const db=new Db();db.failGrant=true;await assert.rejects(createSampleSession(db,actor,{customerReference:'客户甲'}));assert.equal(db.rollbacks,1);
 for(const input of [{customerReference:''},{customerReference:'客户',ownerId:'7'},{customerReference:'x\n'},{customerReference:'a'.repeat(161)}]){
  const clean=new Db();await assert.rejects(createSampleSession(clean,actor,input));assert.equal(clean.calls.length,0);
 }
});
test('directory filters by current explicit grant and safely binds literal search/pagination',async()=>{
 const db=new Db();const result=await listSampleSessions(db,actor,{query:'客%_',limit:20,offset:0});assert.equal(result.items[0].id,'41');
 const queries=db.calls.filter(x=>x.sql.includes('customer_sample_session_access'));
 assert.equal(queries.length,2);assert(queries.every(x=>x.sql.includes('a.user_id=?')&&x.sql.includes('a.can_manage=1')));
 assert.deepEqual(queries[0].args,['6','%客!%!_%']);assert.equal(db.commits,1);
});
test('directory binds the full order number losslessly under the legacy access scope',async()=>{
 const db=new Db();
 const orderNo='18446744073709551615';
 await listSampleSessions(db,actor,{query:'#'+orderNo});
 const queries=db.calls.filter(call=>call.sql.includes('customer_sample_session_access'));
 assert.equal(queries.length,2);
 for(const query of queries){
  assert.match(query.sql,/a\.user_id=\?.*s\.deleted_at IS NULL AND s\.id=CAST\(\? AS UNSIGNED\)/);
  assert.deepEqual(query.args.slice(0,2),['6',orderNo]);
 }
});

test('directory order number search finds only the exact accessible order and excludes deleted orders',async()=>{
 const f=detailFixture();try{
  const first=await f.service.withSampleSession(sales,{requestId:key(970),profile:{displayName:'Exact order customer'}});
  await f.service.withSampleSession(sales,{requestId:key(971),profile:{displayName:first.session.id+' Fabric'}});
  for(const query of [first.session.id,'  #'+first.session.id+'  ']){
   const page=await listSampleSessions(f.pool,sales,{query});
   assert.equal(page.total,1);
   assert.deepEqual(page.items.map(item=>item.id),[first.session.id]);
  }
  assert.equal((await listSampleSessions(f.pool,outsider,{query:first.session.id})).total,0);
  assert.equal((await listSampleSessions(f.pool,sales,{query:'999999'})).total,0);
  f.db.prepare('UPDATE customer_sample_sessions SET deleted_at=? WHERE id=?').run('2026-10-28 00:00:00',first.session.id);
  assert.equal((await listSampleSessions(f.pool,admin,{query:'#'+first.session.id})).total,0);
 }finally{f.db.close();}
});
test('revoked or disabled identities cannot list/create, and missing session grant cannot expose progress',async()=>{
 for(const property of ['active','login'] as const){const db=new Db();db[property]=false;await assert.rejects(listSampleSessions(db,actor,{}));assert.equal(db.commits,0);}
 const db=new Db();db.grant=false;await assert.rejects(readShipmentProgress(db,actor,'41'));assert(!db.calls.some(x=>x.sql.includes('AS shipped_quantity')));
});
test('shipment progress counts complete current selection and all actual batches, including historical shipped quantity',async()=>{
 const db=new Db();assert.deepEqual(await readShipmentProgress(db,actor,'41'),{sessionId:'41',selectedProducts:2,shippedProducts:1,pendingProducts:1,shippedQuantity:7});
 const query=db.calls.find(x=>x.sql.includes('AS shipped_quantity'))!;assert(query.sql.includes('removed_at IS NULL'));assert(!query.sql.includes('LIMIT'));assert(query.sql.includes('SUM(si.quantity)'));
});

test('directory returns stored creation date without changing grant, sorting or records',async()=>{
 const db=new Db(),result=await listSampleSessions(db,actor,{});assert.equal((result.items[0] as {createdOn?:string}).createdOn,'2026-10-18');
 const query=db.calls.find(x=>x.sql.includes('ORDER BY s.created_at DESC,s.id DESC'))!;assert(query.sql.includes("DATE_FORMAT(s.created_at,'%Y-%m-%d') AS created_on"));assert(!db.calls.some(x=>/^(UPDATE|INSERT|DELETE)/.test(x.sql)));
});

test('directory preserves separate dated selections with precise UTC creation and selected card count',async()=>{
 const db=new Db(),result=await listSampleSessions(db,actor,{});
 assert.equal(result.items[0].createdAt,'2026-10-18T00:30:00.000Z');
 assert.equal(result.items[0].selectedCardCount,2);assert.equal(result.items[0].selectedProductCount,6);
 assert(db.calls.some(x=>x.sql.includes('ORDER BY s.created_at DESC,s.id DESC')));
});

test('growing directory stays server-paged, stable-sortable and counts only requested rows',async()=>{
 const db=new Db();await listSampleSessions(db,actor,{limit:20,offset:0});
 const query=db.calls.find(x=>x.sql.includes('ORDER BY s.created_at DESC,s.id DESC'))!;
 assert.match(query.sql,/LIMIT \? OFFSET \?/);assert(query.sql.includes('FROM (SELECT s.id,s.customer_reference,s.created_at'));
 assert(query.sql.indexOf('FROM (SELECT s.id,s.customer_reference,s.created_at')>query.sql.indexOf('AS selected_card_count'));
 assert.deepEqual(query.args.slice(-2),[20,0]);
 assert(query.sql.includes('selected_product_count'));
 assert(query.sql.includes('removed_at IS NULL'));
 assert(query.sql.includes('selected_card_count'));
});


test('customer rename updates existing selection displays and search while preserving stored snapshots',async()=>{
 const f=detailFixture();try{
  const first=await f.service.withSampleSession(sales,{requestId:key(950),profile:{displayName:'Original customer',contacts:[{name:' Alice ',phone:'private-phone',wechat:'private-wechat'},{name:'Alice',phone:null,wechat:null},{name:'',phone:'private-only-phone',wechat:null},{name:'Bob',phone:null,wechat:null}],notes:'private-notes'}});
  const second=await f.service.withSampleSession(sales,{requestId:key(951),customerId:first.customer.id});
  const directory=await listSampleSessions(f.pool,sales,{});
  assert.equal(directory.items.length,2);assert.notEqual(directory.items[0].id,directory.items[1].id);
  for(const item of directory.items){assert.equal(item.contactName,null);assert.equal(item.customerReference,'Original customer');}
  assert(!JSON.stringify(directory).includes('private-'));
  await f.service.update(sales,first.customer.id,{expectedRowVersion:first.customer.rowVersion,profile:{...first.customer.profile,displayName:'Renamed customer',contacts:[{name:'Carol',phone:null,wechat:null}]}});
  assert.equal((await readSampleSession(f.pool,sales,first.session.id)).session.customerReference,'Renamed customer');
  const refreshed=await listSampleSessions(f.pool,sales,{query:'Renamed customer'});
  assert.equal(refreshed.total,2);
  for(const item of refreshed.items){assert.equal(item.contactName,null);assert.equal(item.customerReference,'Renamed customer');}
  assert.deepEqual(new Set(refreshed.items.map(item=>item.id)),new Set([first.session.id,second.session.id]));
  assert.equal((await listSampleSessions(f.pool,sales,{query:'Original customer'})).total,0);
  assert.equal((await listSampleSessions(f.pool,outsider,{query:'Renamed customer'})).total,0);
  assert.deepEqual((await f.service.activity(sales,first.customer.id,{})).items.map(item=>item.summary),['Renamed customer','Renamed customer']);
  assert.deepEqual(f.db.prepare('SELECT customer_reference FROM customer_sample_sessions ORDER BY id').all().map(row=>row.customer_reference),['Original customer','Original customer']);
 }finally{f.db.close();}
});

test('directory never exposes contacts through legacy grants and preserves authorized deleted customer history and unlinked records',async()=>{
 const f=detailFixture();try{
  const saved=await f.service.withSampleSession(sales,{requestId:key(952),profile:{displayName:'Private customer',contacts:[{name:'Private contact',phone:'secret',wechat:null}]}});
  f.db.prepare('INSERT INTO customer_sample_session_access(session_id,user_id,can_manage) VALUES(?,?,1)').run(saved.session.id,outsider.userId);
  assert.deepEqual((await listSampleSessions(f.pool,outsider,{})).items,[]);
  f.db.prepare("INSERT INTO customer_access VALUES(?,?,'view',?)").run(saved.customer.id,outsider.userId,admin.userId);
  const viewed=(await listSampleSessions(f.pool,outsider,{})).items[0];assert.equal(viewed.contactName,'Private contact');assert.equal(viewed.canManage,false);assert.equal(viewed.canDelete,false);
  // A historical state predating the active-selection deletion guard.
  const renamed={...saved.customer.profile,displayName:'Renamed private customer'};
  f.db.prepare('UPDATE customers SET display_name=?,profile_json=? WHERE id=?').run(renamed.displayName,JSON.stringify({...renamed,deletedAt:'2026-10-27T00:00:00.000Z'}),saved.customer.id);
  const historical=(await listSampleSessions(f.pool,sales,{})).items[0];assert.equal(historical.contactName,'Private contact');assert.equal(historical.canManage,false);assert.equal(historical.canDelete,true);
  assert.equal(historical.customerReference,'Private customer');
  assert.equal((await readSampleSession(f.pool,sales,saved.session.id)).session.customerReference,'Private customer');
  assert.equal((await listSampleSessions(f.pool,sales,{query:renamed.displayName})).total,0);
  f.db.prepare('UPDATE customer_session_links SET customer_id=NULL WHERE session_id=?').run(saved.session.id);
  assert.equal((await listSampleSessions(f.pool,sales,{})).items[0].contactName,null);
  assert.equal((await readSampleSession(f.pool,sales,saved.session.id)).session.customerReference,'Private customer');
  const legacy=await listSampleSessions(new Db(),actor,{});assert.equal(legacy.items[0].contactName,null);
 }finally{f.db.close();}
});
