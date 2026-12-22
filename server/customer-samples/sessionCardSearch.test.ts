import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import express from 'express';
import {createSampleSessionManualRouter} from './sessionManualRoutes';
import {CardSelectionFixture} from './sessionCardSelection.testFixture';

test('private card search pages cards and exposes only eligible card-contained products, with no QR payload',async()=>{
 const db=new CardSelectionFixture();const pool={async getConnection(){const tx=await db.getConnection();const query=tx.query;
  tx.query=async(sql:string,args:unknown[]=[])=>{
   if(sql.includes('COUNT(*) AS total')&&sql.includes('FROM sample_cards'))return [[{total:21}],[]];
   if(sql.includes('c.card_no')&&sql.includes('FROM sample_cards')){
    assert(sql.includes('c.deleted_at IS NULL'));assert(sql.includes('c.is_active=1'));assert(sql.includes('m.is_active=1'));assert(sql.includes('f.is_active=1'));
    assert.match(sql,/ORDER BY .*REGEXP_REPLACE.* DESC.* LIMIT \? OFFSET \?/);
    assert(args.includes('%棉!%!_%'),'literal wildcard escaping');
    return [[{id:'44',card_no:'0012-F018',fabric_name:'棉麻',composition:null,weight_value:'180',weight_unit:'gsm',width_value:'145',master_id:'12',fabric_id:'18'}],[]];
   }
   if(sql.includes('SELECT sc.id AS card_id')){
    assert(sql.includes('p.is_available_for_sampling=1'));assert(sql.includes('cw.is_active=1'));
    return [[{card_id:'44',id:'8',product_no:'0012-1-F018',colorway_no:1,pattern_no:'0012-1',pattern_image_asset_id:'dddddddd-4444-4444-8444-444444444444'},
     {card_id:'44',id:'9',product_no:'0012-2-F018',colorway_no:2,pattern_no:'0012-2',pattern_image_asset_id:null}],[]];
   }
   return query(sql,args);
  };return tx;}};
 let authorized=true;
 const app=express();app.use('/api/v2/customer-samples',createSampleSessionManualRouter((_req,res,next)=>{
  if(!authorized){res.status(401).end();return;}
  res.locals.principal={userId:'6',sessionId:'1',role:'sales'};next();
 },pool));
 const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
 const address=server.address();assert(address&&typeof address!=='string');const url=`http://127.0.0.1:${address.port}/api/v2/customer-samples/sessions/11/cards`;
 try{
  let response=await fetch(url+'?query='+encodeURIComponent('棉%_')+'&sort=numberDesc&limit=20&offset=20');assert.equal(response.status,200);
  const result=await response.json();assert.equal(result.total,21);assert.equal(result.offset,20);
  assert.equal(result.items[0].cardNo,'0012-F018');assert.deepEqual(result.items[0].products.map((x:{id:string})=>x.id),['8','9']);assert(!JSON.stringify(result).includes('qrPayload'));
  assert.equal(result.items[0].products[0].patternNo,'0012-1');
  assert.equal(result.items[0].products[0].patternImageAssetId,'dddddddd-4444-4444-8444-444444444444');
  assert.equal(result.items[0].products[1].patternImageAssetId,null);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  for(const suffix of ['?limit=101','?productNo=x','?offset=-1','?query=a&query=b','?sort=wrong','?sort=numberAsc&sort=numberDesc'])assert.equal((await fetch(url+suffix)).status,400);
  db.grant=false;assert.equal((await fetch(url)).status,404);db.grant=true;
  authorized=false;assert.equal((await fetch(url)).status,401);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});

import {parseSelectionCardFilters,searchSelectionCards} from './sessionCardSearch';
test('AC-84 full product number narrows an eligible card to one color without changing card search',async()=>{
 const sql=new DatabaseSync(':memory:');
 const fixture=new CardSelectionFixture();
 const pool={async getConnection(){
  const tx=await fixture.getConnection(),query=tx.query;
  tx.query=async(statement,args=[])=>statement.includes('FROM sample_cards ')
   ?[sql.prepare(statement).all(...args as (string|number)[]),[]]:query(statement,args);
  return tx;
 }};
 const lookup=(query:string)=>searchSelectionCards(pool,{userId:'6',sessionId:'1',role:'sales',username:'sales',displayName:'Sales',canManageOwnOrders:false,canManageProducts:false},null,parseSelectionCardFilters({query}));
 try{
  sql.exec(`
   CREATE TABLE sample_cards(id,master_id,fabric_id,card_no,deleted_at,is_active);
   CREATE TABLE sample_card_tokens(card_id,revoked_at);
   CREATE TABLE pattern_masters(id,master_no,is_active);
   CREATE TABLE v2_fabrics(id,fabric_no,fabric_name,is_active,composition,weight_value,weight_unit,width_value);
   CREATE TABLE pattern_colorways(id,master_id,colorway_no,is_active,pattern_image_asset_id);
   CREATE TABLE v2_products(id,product_no,pattern_colorway_id,fabric_id,is_active,is_available_for_sampling);
   INSERT INTO sample_cards VALUES('1',1,1,'G0008-F001',NULL,1),('2',1,2,'G0008-F002',NULL,1);
   INSERT INTO sample_card_tokens VALUES('1',NULL),('2',NULL);
   INSERT INTO pattern_masters VALUES(1,'G0008',1);
   INSERT INTO v2_fabrics VALUES(1,'F001','府绸',1,NULL,NULL,NULL,NULL),(2,'F002','棉麻',1,NULL,NULL,NULL,NULL);
   INSERT INTO pattern_colorways VALUES(1,1,1,1,NULL),(2,1,2,1,NULL);
   INSERT INTO v2_products VALUES('101','G0008-1-F001',1,1,1,1),('102','G0008-2-F001',2,1,1,1),('103','G0008-2-F002',2,2,1,1);
  `);
  const exact=await lookup(' G0008-2-F001 ');
  assert.equal(exact.total,1);
  assert.deepEqual(exact.items[0].products.map(p=>p.id),['102']);
  assert.equal((await lookup('G0008-F001')).items[0].products.length,2);
  assert.equal((await lookup('G0008')).total,2);
  sql.exec("UPDATE v2_products SET is_available_for_sampling=0 WHERE id='102'");
  assert.equal((await lookup('G0008-2-F001')).total,0);
  assert.equal((await lookup('G0008-2-F002')).total,1);
  sql.exec("UPDATE sample_card_tokens SET revoked_at=1 WHERE card_id='2'");
  assert.equal((await lookup('G0008-2-F002')).total,0);
 }finally{sql.close();}
});
test('scan workspace queries only session-owned previously added cards even when unchecked',async()=>{
 const filters=parseSelectionCardFilters({selected:'true',limit:'20',offset:'0'});assert.equal(filters.selected,true);
 assert.throws(()=>parseSelectionCardFilters({selected:'false'}));
 const db=new CardSelectionFixture(),seen:string[]=[];
 const pool={async getConnection(){const tx=await db.getConnection(),original=tx.query;tx.query=async(sql:string,args:unknown[]=[])=>{
  if(sql.includes('FROM sample_cards c JOIN')){seen.push(sql);assert.match(sql,/customer_sample_selected_cards/);assert.match(sql,/selected_card.session_id=\?/);assert(args.includes('11'));return sql.includes('COUNT(*)')?[[{total:0}],[]]:[[],[]];}return original(sql,args);
 };return tx;}};
 await searchSelectionCards(pool,{userId:'6',sessionId:'1',role:'sales'} as any,'11',filters);assert.equal(seen.length,2);
 assert(!seen.some(sql=>sql.includes('removed_at IS NULL')));
});
