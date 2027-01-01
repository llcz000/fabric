import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import express from 'express';
import {createV2DocumentRouter} from './documentRoutes';
import {paginate,summarize,type Statement} from '../../src/lib/statement';
import {statementData} from '../../src/components/document-product-selector/statementData';
import {workbook} from '../../src/components/document-product-selector/statementExcel';
import {mapV2Company} from '../../src/components/product-master-v2/v2AppModel';
import {initializeStatementSettingsSchema} from '../product-master/statementSettingsSchema';

test('statement reads scoped full orders, rejects ambiguous customers and never sums contracts or legacy sample deposits',async()=>{
 const db=new DatabaseSync(':memory:');
 db.function('JSON_LENGTH',(text)=>JSON.parse(String(text)).length);
 db.exec(`CREATE TABLE orders(id INTEGER PRIMARY KEY,order_no TEXT,order_date TEXT,template_type TEXT,total_amount REAL,deposit REAL,receiving_unit TEXT,settled INTEGER,created_by_user_id TEXT);
 CREATE TABLE order_items(id INTEGER PRIMARY KEY,order_id INTEGER,product_no TEXT,color_no TEXT,product_name TEXT,meters REAL,deduction_meters REAL,unit_price REAL,amount REAL,piece_meters TEXT,v2_product_id INTEGER);
 CREATE TABLE v2_products(id INTEGER,pattern_colorway_id INTEGER);
 CREATE TABLE pattern_colorways(id INTEGER,pattern_image_asset_id TEXT);
 CREATE TABLE customer_order_links(order_id INTEGER,customer_id INTEGER);
 CREATE TABLE customers(id INTEGER,display_name TEXT,archived_at TEXT,profile_json TEXT);
 INSERT INTO customers VALUES (1,'客户甲',NULL,'{}'),(2,'客户甲乙',NULL,'{}');
 INSERT INTO v2_products VALUES(1,2);
 INSERT INTO pattern_colorways VALUES(2,'pattern-01');`);
 for(let id=1;id<=30;id++){
  const type=id===1?'sample':id===26?'deposit':'bulk';
  db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?)').run(id,'N'+id,id===30?'2026-12-01':'2027-01-01',type,id===2?30.03:20.02,10,'原名',id===27?1:0,id===28?'2':'1');
  db.prepare('INSERT INTO customer_order_links VALUES(?,?)').run(id,id===29?2:1);
  db.prepare("INSERT INTO order_items VALUES(?,?,'G01','01','乔其',3,1,10.01,20.02,'[1,2]',1)").run(id,id);
 }
 db.exec("INSERT INTO order_items VALUES(40,2,'G02','02','雪纺',1,0,10.01,10.01,'[1]',NULL)");
 const pool={customerProfilesEnabled:true,async query(sql:string,params:unknown[]=[]){
  if(sql.includes('JOIN v2_access_users u'))return [[{user_id:1,username:'s',display_name:'s',role:'sales',can_manage_products:0,can_manage_own_orders:0,session_id:3}],[]];
  return [db.prepare(sql.replaceAll("ESCAPE '\\\\'","ESCAPE '\\'")).all(...params as string[]),[]];
 }};
 const app=express();app.use(createV2DocumentRouter(pool as never));
 const server=app.listen(0,'127.0.0.1');
 await new Promise<void>(resolve=>server.once('listening',resolve));
 try{
  const addr=server.address();assert(addr&&typeof addr!=='string');
  const url='http://127.0.0.1:'+addr.port+'/documents/statement?customer=客户甲&from=2027-01-01&to=2027-01-31&settled=false';
  const auth={headers:{authorization:'Bearer '+'a'.repeat(64)}};
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url,auth)).status,422);
  assert.equal((await fetch(url+'&type=deposit',auth)).status,400);
  assert.equal((await fetch(url.replace('false','true'),auth)).status,400);
  db.exec('DELETE FROM orders WHERE id=29');
  const response=await fetch(url+'&limit=1&offset=3',auth);
  assert.equal(response.status,200);
  const s:Statement=await response.json();
  assert.equal(s.from,'2027-01-01');assert.equal(s.to,'2027-01-31');
  const auto=await (await fetch(url.replace('&from=2027-01-01&to=2027-01-31','')+'&limit=1&offset=3',auth)).json() as Statement;
  assert.equal(auto.orders.length,26);assert.equal(auto.from,'2026-12-01');assert.equal(auto.to,'2027-01-01');
  assert.equal(auto.orders[0].number,'N30');assert(!auto.orders.some(o=>['N26','N27','N28'].includes(o.number)));
  const lower=await (await fetch(url.replace('&to=2027-01-31',''),auth)).json() as Statement;
  assert.equal(lower.from,'2027-01-01');assert.equal(lower.to,'2027-01-01');
  assert.equal(s.orders.length,25);assert.equal(s.orders[0].deposit,0);
  assert.equal(s.orders[1].lines[0].asset,'pattern-01');
  assert.equal(s.orders[1].lines[1].asset,'');
  assert.equal(s.orders[1].lines[0].pieces,2);
  assert.equal(summarize(s).due,270.51);
  const byProduct:Statement=await (await fetch(url+'&productNo=G02',auth)).json();
  assert.equal(byProduct.orders.length,1);
  assert.equal(byProduct.orders[0].lines.length,2);
  assert.equal(summarize(byProduct).due,20.03);
 }finally{server.close();db.close();}
});

const line={asset:'p',name:'乔其',color:'01',product:'G1',meters:10,pieces:1,loss:0,price:10,amount:100};
const order={type:'bulk' as const,date:'2027-01-01',number:'XS01',amount:200,deposit:20,lines:[line,line]};
const example={orders:[order],customer:'甲',from:order.date,to:order.date};
test('continued rows account for each header once and leave room for totals',()=>{
 for(const count of [1,8,9,11,12,20,22,42]){
  const pages=paginate({...example,orders:[{...order,lines:Array(count).fill(line)},order]});
  assert.equal(pages.flat().filter(f=>f.last).length,2);
  assert.equal(pages.flat().flatMap(f=>f.lines).length,count+2);
  pages.forEach((p,i)=>{assert(p.length);assert(p.flatMap(f=>f.lines).length<=(i===pages.length-1?8:11));});
 }
});
test('Excel merges dates and amounts, embeds thumbnails and switches deduction columns',async()=>{
 for(const loss of [0,1]){
  const config={company_name:'公司',statement_settings:{account:'0001234567890123456789',contact:'联系人'}};
  const data=statementData({...example,orders:[{...order,lines:[line,{...line,loss}]}]},mapV2Company(config),new Map([['p','data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=']]));
  const book=await workbook(data),sheet=book.worksheets[0];
  const n=loss?15:14;
  assert.equal(sheet.columnCount,n);assert.equal(sheet.getImages().length,2);
  assert.equal(sheet.getCell(6,n).master.address,sheet.getCell(5,n).address);
  assert.equal(sheet.getCell(5,n).value,180);
  assert.equal(sheet.getCell(4,n-4).value,'单价');
  assert.equal(sheet.getCell(4,n-3).value,'金额');
  assert.match(String(sheet.getCell('A9').value),/0001234567890123456789/);
  assert((await book.xlsx.writeBuffer()).byteLength>1000);
 }
});
test('Excel statement uses white records and continuous bordered quantity and amount rows',async()=>{
 for(const loss of [0,1]){
  const data=statementData({...example,orders:[{...order,lines:[{...line,loss}]},{...order,number:'XS02',lines:[line]}]},mapV2Company({company_name:'测试公司'}),new Map());
  const sheet=(await workbook(data)).worksheets[0],n=loss?15:14;
  for(const r of [5,6,7,8])for(let c=1;c<=n;c++){
   const cell=sheet.getCell(r,c),fill=cell.fill;
   assert.equal(fill.type,'pattern');
   if(fill.type==='pattern')assert.equal(fill.fgColor?.argb,'FFFFFFFF');
   assert.equal(cell.border?.top?.style,'thin');
   assert.equal(cell.border?.bottom?.style,'thin');
  }
  assert.match(String(sheet.getCell(7,1).value),/本期合计 2 单/);
  assert.equal(sheet.getCell(8,n).master.value,360);
 }
});
test('settings migration accepts only the intended nullable column and can be replayed',async()=>{
 let ddl=0;
 const db={async query(sql:string):Promise<[unknown,unknown]>{
  if(sql.startsWith('ALTER')){ddl++;return [[],[]];}
  return [ddl?[{COLUMN_TYPE:'json',IS_NULLABLE:'YES'}]:[],[]];
 }};
 await initializeStatementSettingsSchema(db);await initializeStatementSettingsSchema(db);assert.equal(ddl,1);
 await assert.rejects(initializeStatementSettingsSchema({async query(){return [[{COLUMN_TYPE:'text'}],[]];}}));
});
