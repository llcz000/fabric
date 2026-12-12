import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {CustomerService} from './service';import {lockCustomerSessionAccess} from './sessionBridge';import {profile} from './customer.testFixture';
import {lockSelectionAccess} from '../customer-samples/sessionManual';
import {removeSampleSessionItems,undoSampleSessionRemoval} from '../customer-samples/sessionRemove';
import {createSampleSession,listSampleSessions,deleteSampleSession} from '../customer-samples/sessionDirectory';
import {fixture,sales,admin,outsider,key} from './service.testFixture';
test('customer + selection atomic idempotency; same key different content conflicts and rollback leaves no orphan',async()=>{
 const f=fixture();try{const a=await f.service.withSampleSession(sales,{requestId:key(1),profile:profile()});const b=await f.service.withSampleSession(sales,{requestId:key(1),profile:profile()});assert.equal(a.session.id,b.session.id);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM customers').get()!.n,1);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM customer_sample_sessions').get()!.n,1);
 await assert.rejects(f.service.withSampleSession(sales,{requestId:key(1),profile:{...profile(),displayName:'另一个'}}),{status:409});
 f.failSession();await assert.rejects(f.service.withSampleSession(sales,{requestId:key(2),profile:{...profile(),displayName:'事务失败客户'}}),/insert failed/);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM customers').get()!.n,1);
 }finally{f.db.close();}
});
test('a first manual selection creates the customer, order and products together and supports exact removal undo',async()=>{
 const f=fixture();
 try{
  f.db.exec(`
   CREATE TABLE pattern_masters(id INTEGER PRIMARY KEY,is_active INTEGER);
   CREATE TABLE v2_fabrics(id INTEGER PRIMARY KEY,is_active INTEGER);
   CREATE TABLE sample_card_tokens(card_id INTEGER,revoked_at TEXT);
   ALTER TABLE v2_products ADD COLUMN is_available_for_sampling INTEGER;
   DROP TABLE customer_sample_items;
   CREATE TABLE customer_sample_items(id INTEGER PRIMARY KEY,session_id INTEGER,product_id INTEGER,selected_by_user_id INTEGER,removed_at TEXT,removed_by_user_id INTEGER);
   ALTER TABLE customer_sample_manual_events ADD COLUMN actor_user_id INTEGER;
   ALTER TABLE customer_sample_manual_events ADD COLUMN action TEXT;
   CREATE TABLE customer_sample_item_removal_events(id INTEGER PRIMARY KEY,session_id INTEGER,product_id INTEGER,actor_user_id INTEGER,removed_at TEXT);
   INSERT INTO pattern_masters VALUES(1,1);
   INSERT INTO v2_fabrics VALUES(1,1);
   INSERT INTO sample_cards VALUES(1,1,1,NULL,1);
   INSERT INTO sample_card_tokens VALUES(1,NULL);
   INSERT INTO pattern_colorways VALUES(1,1,1,1),(2,1,2,1);
   INSERT INTO v2_products VALUES(1,'G0001-1-F001',1,1,1,1),(2,'G0001-2-F001',1,1,2,1);
  `);
  const input={requestId:key(970),profile:{displayName:'首配色事务客户'},initialSelection:{cardId:'1',productIds:['1','2']}};
  await assert.rejects(f.service.withSampleSession(sales,{...input,initialSelection:{cardId:'1',productIds:['1','3']}}),{status:409});
  for(const name of ['customers','customer_sample_sessions','customer_sample_items','customer_requests']){
   assert.equal(f.db.prepare('SELECT COUNT(*) AS total FROM '+name).get()?.total,0);
  }
  const saved=await f.service.withSampleSession(sales,input);
  const repeated=await f.service.withSampleSession(sales,input);
  assert.equal(saved.session.id,repeated.session.id);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS total FROM customer_sample_items').get()?.total,2);
  const removal=await removeSampleSessionItems(f.pool,sales,saved.session.id,['1'],true);
  assert.equal(removal.eventIds?.length,1);
  await assert.rejects(undoSampleSessionRemoval(f.pool,outsider,saved.session.id,removal.eventIds),{status:404});
  const newer=await undoSampleSessionRemoval(f.pool,sales,saved.session.id,removal.eventIds);
  assert.equal(newer.restoredCount,1);
  const again=await removeSampleSessionItems(f.pool,sales,saved.session.id,['1'],true);
  await assert.rejects(undoSampleSessionRemoval(f.pool,sales,saved.session.id,removal.eventIds),{status:409});
  await undoSampleSessionRemoval(f.pool,sales,saved.session.id,again.eventIds);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS total FROM customer_sample_items WHERE removed_at IS NULL').get()?.total,2);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS total FROM customer_sample_manual_events').get()?.total,2);
 }finally{f.db.close();}
});
test('existing name is prioritized in selection search and cannot be created again',async()=>{
 const f=fixture();try{
  const existing=await f.service.create(sales,{requestId:key(501),profile:{displayName:'创享'}});
  await f.service.create(sales,{requestId:key(502),profile:{displayName:'创享服饰'}});
  const page=await f.service.list(sales,{query:'创享',limit:1,preferExactName:'true'});
  assert.equal(page.items[0].id,existing.id);
  assert.equal(page.exactNameMatch,true);
  await assert.rejects(f.service.withSampleSession(sales,{requestId:key(503),profile:{displayName:' 创享 '}}),{status:409,code:'customer_name_taken'});
  await assert.rejects(f.service.create(sales,{requestId:key(504),profile:{displayName:'创享'}}),{status:409,code:'customer_name_taken'});
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM customer_sample_sessions').get()!.n,0);
 }finally{f.db.close();}
});
test('adding a contact during selection is versioned, atomic and replayable',async()=>{
 const f=fixture();try{
  const customer=await f.service.create(sales,{requestId:key(510),profile:{...profile(),region:'默认地址'}});
  const input={requestId:key(511),customerId:customer.id,newContact:{customerVersion:customer.rowVersion,contact:{name:' 周女士 ',address:' 专用地址 '}}};
  const saved=await f.service.withSampleSession(sales,input);
  assert.equal(saved.customer.id,customer.id);
  assert.equal(saved.customer.profile.region,'默认地址');
  assert.deepEqual(saved.customer.profile.contacts.map(({name,address})=>[name,address]),[['王女士',undefined],['周女士','专用地址']]);
  assert.equal(saved.session.contactName,'周女士');
  assert.equal((await f.service.sessionContact(sales,saved.session.id)).selectedIndex,1);
  assert.equal((await f.service.withSampleSession(sales,input)).session.id,saved.session.id);
  await assert.rejects(f.service.withSampleSession(sales,{...input,requestId:key(512)}),{status:409});
  f.failSession();
  await assert.rejects(f.service.withSampleSession(sales,{...input,requestId:key(513),newContact:{customerVersion:saved.customer.rowVersion,contact:{name:'回滚联系人'}}}),/insert failed/);
  assert.equal((await f.service.get(sales,customer.id)).profile.contacts.length,2);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM customer_sample_sessions').get()!.n,1);
 }finally{f.db.close();}
});
test('editable customer matches include partial legacy names and apply permissions before pagination',async()=>{
 const f=fixture();try{
  const own=await f.service.create(sales,{requestId:key(520),profile:{displayName:'杭州云间服饰有限公司'}});
  const readOnly=await f.service.create(outsider,{requestId:key(521),profile:{displayName:'云间服饰'}});
  const editable=await f.service.create(outsider,{requestId:key(522),profile:{displayName:'云间服饰工作室'}});
  await f.service.setAccess(outsider,readOnly.id,sales.userId,{expectedRowVersion:readOnly.rowVersion,permission:'view'});
  await f.service.setAccess(outsider,editable.id,sales.userId,{expectedRowVersion:editable.rowVersion,permission:'edit'});
  f.db.prepare('UPDATE customers SET search_text=? WHERE id=?').run('',own.id);
  const search={query:'云间服饰',editableOnly:'true',preferExactName:'true'};
  const first=await f.service.list(sales,{...search,limit:1});
  assert.equal(first.total,2);
  assert.equal(first.exactNameMatch,false);
  assert.deepEqual(first.items.map(item=>item.id),[editable.id]);
  assert.deepEqual((await f.service.list(sales,{...search,limit:1,offset:1})).items.map(item=>item.id),[own.id]);
  const adminPage=await f.service.list(admin,{...search,limit:1});
  assert.equal(adminPage.exactNameMatch,true);
  assert.equal(adminPage.items[0].id,readOnly.id);
 }finally{f.db.close();}
});
test('ACL scopes search/count/direct IDs and existing linked sessions; view cannot write, revoke overrides old grant',async()=>{
 const f=fixture();try{const a=await f.service.withSampleSession(sales,{requestId:key(1),profile:profile()});assert.equal((await f.service.list(outsider,{})).total,0);await assert.rejects(f.service.get(outsider,a.customer.id),{status:404});
 let c=await f.service.setAccess(sales,a.customer.id,'3',{expectedRowVersion:a.customer.rowVersion,permission:'view'});assert.equal((await f.service.list(outsider,{})).total,1);await assert.rejects(f.service.update(outsider,c.id,{expectedRowVersion:c.rowVersion,profile:profile()}),{status:404});
 const tx=await f.pool.getConnection();await tx.beginTransaction();assert.equal((await lockCustomerSessionAccess(tx,outsider,a.session.id,false))?.canEdit,false);await tx.rollback();await tx.beginTransaction();await assert.rejects(lockCustomerSessionAccess(tx,outsider,a.session.id,true),{status:404});await tx.rollback();
 f.db.prepare('INSERT INTO customer_sample_session_access(session_id,user_id,can_manage) VALUES(?,?,1)').run(a.session.id,3);c=await f.service.setAccess(sales,c.id,'3',{expectedRowVersion:c.rowVersion,permission:null});await tx.beginTransaction();await assert.rejects(lockCustomerSessionAccess(tx,outsider,a.session.id,false),{status:404});await tx.rollback();assert.equal((await f.service.list(admin,{})).total,1);
 }finally{f.db.close();}
});
test('customer updates version conflict, archive restricts new work, contact tasks use explicit date and status',async()=>{
 const f=fixture();try{let c=await f.service.create(sales,{requestId:key(1),profile:profile()});c=await f.service.update(sales,c.id,{expectedRowVersion:c.rowVersion,profile:{...profile(),tier:'A',tierReason:'年度重点开发'}});await assert.rejects(f.service.update(sales,c.id,{expectedRowVersion:'1',profile:profile()}),{status:409});
 await f.service.followup(sales,c.id,{requestId:key(2),contactedOn:'2026-10-19',feedback:'确认',outcome:'安排复样',nextAction:'联系客户',nextFollowupOn:'2026-10-20'});const tasks=await f.service.tasks(sales,{due:'today'});assert.equal(tasks.total,1);const t=tasks.items[0];await f.service.completeTask(sales,t.id,{expectedRowVersion:t.rowVersion,status:'done'});assert.equal((await f.service.tasks(sales,{due:'today'})).total,0);assert.equal((await f.service.tasks(sales,{status:'done'})).total,1);
 c=await f.service.archive(sales,c.id,{expectedRowVersion:c.rowVersion,archived:true});await assert.rejects(f.service.withSampleSession(sales,{requestId:key(3),customerId:c.id}),{status:409});assert.equal((await f.service.get(sales,c.id)).archived,true);
 }finally{f.db.close();}
});
test('saving a renamed customer rejects another active customer name without changing the draft target',async()=>{
 const f=fixture();
 try{
  const target=await f.service.create(sales,{requestId:key(60),profile:{displayName:'原客户名称'}});
  const existing=await f.service.create(outsider,{requestId:key(61),profile:{displayName:'已用客户名称'}});
  assert.equal((await f.service.list(sales,{query:'已用客户名称'})).total,0);
  await assert.rejects(
   f.service.update(sales,target.id,{expectedRowVersion:target.rowVersion,profile:{...target.profile,displayName:' 已用客户名称 ',notes:'编辑草稿'}}),
   {status:409,code:'customer_name_taken'},
  );
  assert.deepEqual(await f.service.get(sales,target.id),target);
  const saved=await f.service.update(sales,target.id,{expectedRowVersion:target.rowVersion,profile:{...target.profile,notes:'编辑草稿'}});
  assert.equal(saved.profile.notes,'编辑草稿');
  await f.service.archive(outsider,existing.id,{expectedRowVersion:existing.rowVersion,archived:true});
  const renamed=await f.service.update(sales,target.id,{expectedRowVersion:saved.rowVersion,profile:{...saved.profile,displayName:'已用客户名称'}});
  assert.equal(renamed.profile.displayName,'已用客户名称');
 }finally{f.db.close();}
});
test('existing sample entry points honor customer revoke, administrator/view grants and require client selection on creation',async()=>{
 const f=fixture();try{const a=await f.service.withSampleSession(sales,{requestId:key(1),profile:profile()});f.db.prepare('INSERT INTO customer_sample_session_access(session_id,user_id,can_manage) VALUES(?,?,1)').run(a.session.id,3);
 const tx=await f.pool.getConnection();await tx.beginTransaction();await assert.rejects(lockSelectionAccess(tx,outsider,a.session.id,false),{status:404});await tx.rollback();
 assert.equal((await listSampleSessions(f.pool,outsider,{})).total,0);assert.equal((await listSampleSessions(f.pool,admin,{})).total,1);
 await assert.rejects(createSampleSession(f.pool,sales,{customerReference:'不能绕过档案'}),{status:400});
 const granted=await f.service.setAccess(sales,a.customer.id,'3',{expectedRowVersion:a.customer.rowVersion,permission:'view'});await tx.beginTransaction();await lockSelectionAccess(tx,outsider,a.session.id,false);await tx.rollback();await assert.rejects(deleteSampleSession(f.pool,outsider,a.session.id),{status:404});
 assert.equal(f.db.prepare('SELECT deleted_at FROM customer_sample_sessions WHERE id=?').get(a.session.id)!.deleted_at,null);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM business_delete_events').get()!.n,0);
 await f.service.setAccess(sales,a.customer.id,'3',{expectedRowVersion:granted.rowVersion,permission:null});
 }finally{f.db.close();}
});
test('explicit historical linking preserves original text and version tombstones prevent stale reassociation',async()=>{
 const f=fixture();try{const c=await f.service.create(sales,{requestId:key(1),profile:profile()});f.db.prepare("INSERT INTO customer_sample_sessions(id,customer_reference,created_by_user_id) VALUES(90,'旧公司称呼',2)").run();f.db.prepare('INSERT INTO customer_sample_session_access(session_id,user_id,can_manage) VALUES(90,2,1)').run();
 let linked=await f.service.linkSession(sales,'90',{customerId:c.id,expectedCustomerId:null,expectedLinkVersion:'0',expectedCustomerReference:'旧公司称呼'});assert.equal(linked.rowVersion,'1');assert.equal(f.db.prepare('SELECT customer_reference FROM customer_sample_sessions WHERE id=90').get()!.customer_reference,'旧公司称呼');
 linked=await f.service.linkSession(sales,'90',{customerId:null,expectedCustomerId:c.id,expectedLinkVersion:'1',expectedCustomerReference:'旧公司称呼'});assert.equal(linked.rowVersion,'2');const tx=await f.pool.getConnection();await tx.beginTransaction();assert.equal(await lockCustomerSessionAccess(tx,sales,'90',false),null);await tx.rollback();
 assert.equal((await listSampleSessions(f.pool,sales,{})).items.some(s=>s.id==='90'),true);
 await assert.rejects(f.service.linkSession(sales,'90',{customerId:c.id,expectedCustomerId:null,expectedLinkVersion:'0',expectedCustomerReference:'旧公司称呼'}),{status:409});
 }finally{f.db.close();}
});
test('multiple customer reads acquire ascending locks while keeping newest-first presentation',async()=>{
 const f=fixture();try{await f.service.create(sales,{requestId:key(1),profile:profile()});await f.service.create(sales,{requestId:key(2),profile:{...profile(),displayName:'第二客户'}});f.locks.length=0;const result=await f.service.list(sales,{});assert.deepEqual(f.locks,['1','2']);assert.deepEqual(result.items.map(c=>c.id),['2','1']);}finally{f.db.close();}
});
test('next action without a date remains an undated task and followup locking matches creation idempotency order',async()=>{
 const f=fixture();try{const c=await f.service.create(sales,{requestId:key(1),profile:profile()});f.calls.length=0;await f.service.followup(sales,c.id,{requestId:key(2),contactedOn:'2026-10-20',feedback:null,outcome:'继续沟通',nextAction:'整理报价',nextFollowupOn:null});const keyLock=f.calls.findIndex(s=>s.startsWith('SELECT payload_hash')),customerLock=f.calls.findIndex(s=>s.startsWith('SELECT * FROM customers'));assert(keyLock<customerLock);const tasks=await f.service.tasks(sales,{});assert.equal(tasks.total,1);assert.equal(tasks.items[0].dueOn,null);}finally{f.db.close();}
});

test('name-only customer creates selection atomically and contact can be added later',async()=>{
 const f=fixture();try{const p={...profile(),contacts:[]};const a=await f.service.withSampleSession(sales,{requestId:key(21),profile:p});assert.deepEqual(a.customer.profile.contacts,[]);const updated=await f.service.update(sales,a.customer.id,{expectedRowVersion:a.customer.rowVersion,profile:{...p,contacts:[{name:'小王',phone:'123',wechat:null}]}});assert.equal(updated.profile.contacts[0].phone,'123');assert.equal((await f.service.get(sales,a.customer.id)).profile.contacts[0].name,'小王');}finally{f.db.close();}
});

test('repeat selections for one customer stay independent and directory counts only cards with a current chosen product',async()=>{
 const f=fixture();try{
  const first=await f.service.withSampleSession(sales,{requestId:key(31),profile:profile()});
  const second=await f.service.withSampleSession(sales,{requestId:key(32),customerId:first.customer.id});
  assert.notEqual(first.session.id,second.session.id);assert.equal(second.customer.id,first.customer.id);
  f.db.prepare("UPDATE customer_sample_sessions SET created_at='2026-10-25 01:00:00' WHERE id=?").run(first.session.id);
  f.db.prepare("UPDATE customer_sample_sessions SET created_at='2026-10-26 01:00:00' WHERE id=?").run(second.session.id);
  f.db.prepare('INSERT INTO customer_sample_selected_cards(session_id,card_id) VALUES(?,501),(?,502),(?,503)').run(first.session.id,first.session.id,first.session.id);
  f.db.prepare("INSERT INTO customer_sample_items(session_id,product_id,removed_at) VALUES(?,100,NULL),(?,101,'2026-10-26'),(?,102,NULL)").run(first.session.id,first.session.id,first.session.id);
  f.db.prepare('INSERT INTO customer_sample_item_sources(session_id,product_id,card_id) VALUES(?,100,501),(?,101,502)').run(first.session.id,first.session.id);
  f.db.prepare('INSERT INTO customer_sample_manual_events(session_id,product_id,card_id) VALUES(?,100,501),(?,102,503),(?,102,503)').run(first.session.id,first.session.id,first.session.id);
  f.db.exec("INSERT INTO pattern_colorways VALUES(1,1,1,1),(2,2,1,1),(3,3,1,1);INSERT INTO v2_products VALUES(100,'P100',1,1,1),(101,'P101',1,1,2),(102,'P102',1,1,3);INSERT INTO sample_cards VALUES(501,1,1,NULL,1),(502,2,1,NULL,1),(503,3,1,NULL,1);");
  const result=await listSampleSessions(f.pool,sales,{});
  assert.deepEqual(result.items.map(x=>x.id),[second.session.id,first.session.id]);
  assert.deepEqual(result.items.map(x=>x.selectedCardCount),[0,2]);
  assert.deepEqual(result.items.map(x=>x.createdAt),['2026-10-26T01:00:00.000Z','2026-10-25T01:00:00.000Z']);
 }finally{f.db.close();}
});

test('sample orders for two contacts at one company keep separate assignments and support a guarded correction',async()=>{
 const f=fixture();
 try{
  const company=await f.service.create(sales,{requestId:key(951),profile:{...profile(),displayName:'Contact company',contacts:[
   {name:'Alice',phone:null,wechat:null},{name:'Bob',phone:null,wechat:null},
  ]}});
  const create=(n:number,contactIndex?:number)=>f.service.withSampleSession(sales,{requestId:key(n),customerId:company.id,
   ...(contactIndex===undefined?{}:{contactChoice:{index:contactIndex,customerVersion:company.rowVersion}})});
  const legacy=await create(952);
  await assert.rejects(f.service.withSampleSession(sales,{requestId:key(955),customerId:company.id,contactChoice:{index:0,customerVersion:'2'}}),{status:409});
  const alice=await create(953,0),bob=await create(954,1);
  assert.equal(legacy.session.contactName,null);
  assert.equal(alice.session.contactName,'Alice');assert.equal(bob.session.contactName,'Bob');
  assert.notEqual(alice.session.id,bob.session.id);
  const options=await f.service.sessionContact(sales,legacy.session.id);
  assert.deepEqual(options.choices,[{index:0,name:'Alice'},{index:1,name:'Bob'}]);
  const edit={expectedLinkVersion:options.linkVersion,contactChoice:{index:1,customerVersion:options.customerVersion}};
  await assert.rejects(f.service.updateSessionContact(outsider,legacy.session.id,edit),{status:404});
  const saved=await f.service.updateSessionContact(sales,legacy.session.id,edit);
  assert.equal(saved.contactName,'Bob');
  assert.equal((await f.service.sessionContact(sales,legacy.session.id)).contactName,'Bob');
  await assert.rejects(f.service.updateSessionContact(sales,legacy.session.id,edit),{status:409});
  assert.equal((await f.service.sessionContact(sales,alice.session.id)).contactName,'Alice');
  const links=f.db.prepare('SELECT DISTINCT customer_id FROM customer_session_links').all();
  assert.deepEqual(links.map(link=>String(link.customer_id)),[company.id]);
  assert.deepEqual((await listSampleSessions(f.pool,sales,{query:'Bob'})).items.map(item=>item.id),[bob.session.id,legacy.session.id]);
  f.db.prepare('UPDATE customer_sample_sessions SET contact_id=NULL WHERE id=?').run(legacy.session.id);
  const before=await f.service.get(sales,company.id);
  await f.service.update(sales,company.id,{expectedRowVersion:before.rowVersion,profile:{...before.profile,contacts:[
   {...before.profile.contacts[1],name:'Robert'},before.profile.contacts[0],
  ]}});
  assert.deepEqual((await listSampleSessions(f.pool,sales,{query:'Robert'})).items.map(item=>item.id),[bob.session.id,legacy.session.id]);
  assert.equal((await listSampleSessions(f.pool,sales,{query:'Bob'})).total,0);
  assert.equal((await f.service.sessionContact(sales,alice.session.id)).contactName,'Alice');

 }finally{f.db.close();}
});
