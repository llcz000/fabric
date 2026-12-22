import {createHash} from 'node:crypto';
import {z} from 'zod';
import {CustomerError,customerProfileSchema,parseCustomerProfile,shanghaiToday} from '../customers/model';
import {customerScope,lockCustomer} from '../customers/access';
import {insertCustomer,writeCustomerProfile} from '../customers/service';
import {hydrateContactIds,identifiedContactChoices,saveContactIds} from '../customers/contactIdentity';
import {lockSelectionAccess,lockSelectionIdentity,selectionDbId,SampleSessionManualError,validSelectionId} from '../customer-samples/sessionManual';
import type {AppPrincipal} from '../access/types';
import type {SamplePool,SampleTx} from '../customer-samples/scanRepository';
import {fetchRows,publicExhibits,stableId} from './catalog';

export const profileInput=z.object({
 company:z.string().trim().min(1).max(160),
 contact:z.string().trim().min(1).max(50),
 phone:z.string().trim().regex(/^\+?[0-9][0-9 ()-]{5,22}[0-9]$/),
 address:z.string().trim().min(1).max(500),
 brand:z.string().trim().max(80).default(''),
 priceBand:z.string().trim().max(80).default('')
}).strict();
const productIds=z.array(stableId).min(1).max(100).refine(values=>new Set(values).size===values.length);
export const submitInput=z.object({requestId:z.string().regex(/^[A-Za-z0-9_-]{16,80}$/),profile:profileInput,productIds}).strict();
const selectionVersion=z.string().regex(/^[a-f0-9]{64}$/);
export const startInput=z.object({revision:z.number().int().positive(),selectionVersion}).strict();
export const editInput=startInput.extend({
 contact:profileInput.shape.contact.optional(),phone:profileInput.shape.phone.optional(),address:profileInput.shape.address,productIds
}).strict();
export const matchInput=z.object({
 revision:z.number().int().positive(),customerId:stableId.optional(),contactId:z.string().min(1).max(64).optional()
}).strict();
type Profile=z.infer<typeof profileInput>;
type Selected={productId:string;cardId:string;cardNo:string;patternNo:string;fabricName:string;colorNo:number;productNo?:string};
type Row=Record<string,unknown>;
export class MiniappError extends Error {
 constructor(readonly status:number, readonly code:string, readonly products:string[]=[],
  readonly details:{productNos?:string[];orderId?:string}={}){super(code);}
}
function json<T>(value:unknown):T {return typeof value==='string'?JSON.parse(value):value as T;}
function digest(value:unknown){return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function matchKey(profile:Profile){
 return digest([profile.company.normalize('NFKC').trim(),profile.contact.normalize('NFKC').trim(),profile.phone.replace(/\D/g,'')]);
}
function asOrder(row:Row,items:Selected[]) {
 return {id:String(row.id),date:shanghaiToday(new Date(Number(row.created_at_ms))),profile:json<Profile>(row.contact),
  items,selectionVersion:currentVersion(items.map(item=>item.productId)),
  started:row.started_at!=null,prepared:row.started_at!=null,needsMatch:Number(row.needs_match)===1,revision:Number(row.revision)};
}
const currentVersion=(ids:string[])=>digest([...ids].sort());
const orderColumns=`CAST(s.id AS CHAR) AS id,UNIX_TIMESTAMP(s.created_at)*1000 AS created_at_ms,
 o.contact,o.selection,o.started_at,o.needs_match,o.revision`;
const orderFrom=' FROM miniapp_orders o JOIN customer_sample_sessions s ON s.id=o.session_id AND s.deleted_at IS NULL';

function unmatchedTodoScope(actor:AppPrincipal){
 if(actor.role==='admin')return {sql:'1=1',args:[]};
 return {sql:`EXISTS (SELECT 1 FROM customer_sample_session_access a
  WHERE a.session_id=s.id AND a.user_id=? AND a.can_manage=1)`,args:[actor.userId]};
}
async function unmatchedOrder(tx:SampleTx,actor:AppPrincipal,id:string){
 const scope=unmatchedTodoScope(actor);
 const [order]=await fetchRows(tx,'SELECT o.account_id,o.contact,CAST(s.created_by_user_id AS CHAR) AS assignee'+orderFrom+`
  LEFT JOIN customer_session_links l ON l.session_id=s.id
  WHERE o.session_id=? AND o.needs_match=1 AND l.customer_id IS NULL AND ${scope.sql}`,[id,...scope.args]);
 if(!order)throw new MiniappError(404,'not_found');
 return order;
}

async function selectionItems(db:Pick<SampleTx,'query'>,ids:string[],lock=false){
 const entries=await fetchRows(db,`SELECT CAST(i.session_id AS CHAR) AS session_id,CAST(p.id AS CHAR) AS product_id,
  CAST(sc.id AS CHAR) AS card_id,sc.card_no,m.master_no,f.fabric_name,cw.colorway_no,p.product_no
  FROM customer_sample_items i JOIN v2_products p ON p.id=i.product_id
  JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id JOIN pattern_masters m ON m.id=cw.master_id
  JOIN v2_fabrics f ON f.id=p.fabric_id
  LEFT JOIN sample_cards sc ON sc.master_id=m.id AND sc.fabric_id=f.id AND sc.deleted_at IS NULL AND sc.is_active=1
  WHERE i.removed_at IS NULL AND i.session_id IN (${ids.map(()=>'?').join(',')}) ORDER BY i.id${lock?' FOR SHARE':''}`,ids);
 const byOrder=new Map<string,Selected[]>();
 for(const row of entries){
  const id=String(row.session_id),items=byOrder.get(id)??[];
  items.push({productId:String(row.product_id),cardId:String(row.card_id??''),cardNo:String(row.card_no??''),
   patternNo:String(row.master_no),fabricName:String(row.fabric_name),colorNo:Number(row.colorway_no),productNo:String(row.product_no)});
  byOrder.set(id,items);
 }
 return byOrder;
}
async function currentOrders(db:Pick<SampleTx,'query'>,orders:Row[]){
 if(!orders.length)return [];
 const byOrder=await selectionItems(db,orders.map(row=>String(row.id)));
 return orders.map(order=>{
  const previous=new Map(json<Selected[]>(order.selection).map(item=>[item.productId,item]));
  const items=(byOrder.get(String(order.id))??[]).map(item=>item.cardId?item:{...item,...previous.get(item.productId)});
  return asOrder(order,items);
 });
}
async function lockedSelectionIds(tx:SampleTx,id:string){
 const items=await fetchRows(tx,'SELECT product_id FROM customer_sample_items WHERE session_id=? AND removed_at IS NULL ORDER BY product_id FOR UPDATE',[id]);
 return items.map(item=>String(item.product_id));
}

async function inTransaction<T>(pool:SamplePool,run:(tx:SampleTx)=>Promise<T>):Promise<T>{
 const tx=await pool.getConnection();
 try{
  await tx.beginTransaction();
  try{const result=await run(tx); await tx.commit(); return result;}
  catch(error){await tx.rollback(); throw error;}
 } finally {tx.release();}
}
async function currentSelection(tx:SampleTx,ids:string[]){
 const rows=await fetchRows(tx,`SELECT CAST(p.id AS CHAR) AS product_id,CAST(sc.id AS CHAR) AS card_id,
  sc.card_no,m.master_no,f.fabric_name,cw.colorway_no,p.product_no
  ${publicExhibits}
  JOIN pattern_colorways cw ON cw.master_id=m.id AND cw.is_active=1
  JOIN v2_products p ON p.pattern_colorway_id=cw.id AND p.fabric_id=f.id AND p.is_active=1 AND p.is_available_for_sampling=1
  WHERE p.id IN (${ids.map(()=>'?').join(',')}) ORDER BY p.id FOR SHARE`,ids);
 const selected:Selected[]=rows.map(row=>({productId:String(row.product_id),cardId:String(row.card_id),
  cardNo:String(row.card_no),patternNo:String(row.master_no),fabricName:String(row.fabric_name),colorNo:Number(row.colorway_no),productNo:String(row.product_no)}));
 const found=new Set(selected.map(item=>item.productId));
 const missing=ids.filter(id=>!found.has(id));
 if(missing.length)throw new MiniappError(409,'unavailable_colors',missing);
 if(selected.length!==ids.length)throw new MiniappError(409,'selection_conflict');
 return selected;
}
async function requirePreparableProducts(tx:SampleTx,ids:string[],snapshot:Selected[]){
 const rows=await fetchRows(tx,`SELECT CAST(id AS CHAR) AS id,product_no,is_active,is_available_for_sampling
  FROM v2_products WHERE id IN (${ids.map(()=>'?').join(',')}) ORDER BY id FOR SHARE`,ids);
 const products=new Map(rows.map(row=>[String(row.id),row]));
 const saved=new Map(snapshot.map(item=>[item.productId,item]));
 const unavailable=ids.filter(id=>{
  const product=products.get(id);
  return Number(product?.is_active)!==1||Number(product?.is_available_for_sampling)!==1;
 });
 if(unavailable.length)throw new MiniappError(409,'unavailable_for_preparation',unavailable,{
  productNos:unavailable.map(id=>String(products.get(id)?.product_no||saved.get(id)?.productNo||id))
 });
}
/** Formal selection and provenance used by the existing card review, Excel and preparation modules. */
async function replaceSelection(tx:SampleTx,sessionId:string,actorId:string,selected:Selected[]){
 const old=await fetchRows(tx,'SELECT product_id,removed_at FROM customer_sample_items WHERE session_id=? ORDER BY product_id FOR UPDATE',[sessionId]);
 const previous=new Map(old.map(row=>[String(row.product_id),row]));
 const next=new Set(selected.map(item=>item.productId));
 for(const row of old){
  const productId=String(row.product_id);
  if(row.removed_at!=null||next.has(productId))continue;
  await tx.query('UPDATE customer_sample_items SET removed_at=UTC_TIMESTAMP(),removed_by_user_id=? WHERE session_id=? AND product_id=?',[actorId,sessionId,productId]);
  await tx.query('INSERT INTO customer_sample_item_removal_events(session_id,product_id,actor_user_id,removed_at) VALUES (?,?,?,UTC_TIMESTAMP())',[sessionId,productId,actorId]);
 }
 for(const item of selected){
  const prior=previous.get(item.productId);
  if(prior?.removed_at===null)continue;
  if(!prior){
   await tx.query('INSERT INTO customer_sample_items(session_id,product_id,selected_by_user_id) VALUES (?,?,?)',[sessionId,item.productId,actorId]);
  }else if(prior.removed_at!=null){
   await tx.query('UPDATE customer_sample_items SET removed_at=NULL,removed_by_user_id=NULL WHERE session_id=? AND product_id=?',[sessionId,item.productId]);
  }
  await tx.query('INSERT INTO customer_sample_manual_events(session_id,product_id,actor_user_id,action,card_id) VALUES (?,?,?,?,?)',
   [sessionId,item.productId,actorId,prior?'restored':'added',item.cardId]);
  await tx.query('INSERT INTO customer_sample_selected_cards(session_id,card_id) VALUES (?,?) ON DUPLICATE KEY UPDATE id=id',[sessionId,item.cardId]);
 }
}
async function customerOrderLock(tx:SampleTx,accountId:string,sessionId:string){
 const [owner]=await fetchRows(tx,'SELECT session_id FROM miniapp_orders WHERE session_id=? AND account_id=?',[sessionId,accountId]);
 if(!owner)throw new MiniappError(404,'not_found');
 const [session]=await fetchRows(tx,'SELECT created_by_user_id FROM customer_sample_sessions WHERE id=? AND deleted_at IS NULL FOR UPDATE',[sessionId]);
 if(!session)throw new MiniappError(404,'not_found');
 const [order]=await fetchRows(tx,'SELECT * FROM miniapp_orders WHERE session_id=? AND account_id=? FOR UPDATE',[sessionId,accountId]);
 if(!order)throw new MiniappError(404,'not_found');
 return {session,order};
}

export function createMiniappOrders(pool:SamplePool,assignee:string){
 return {
  async profile(db:Pick<SampleTx,'query'>,accountId:string){
   const [row]=await fetchRows(db,'SELECT profile FROM miniapp_accounts WHERE id=?',[accountId]);
   return row?.profile==null?null:json<Profile>(row.profile);
  },
  async saveProfile(accountId:string,profile:Profile){
   return inTransaction(pool,async tx=>{
    const [row]=await fetchRows(tx,'SELECT id FROM miniapp_accounts WHERE id=? FOR UPDATE',[accountId]);
    if(!row)throw new MiniappError(401,'login_required');
    await tx.query('UPDATE miniapp_accounts SET profile=? WHERE id=?',[JSON.stringify(profile),accountId]);
    return profile;
   });
  },
  async history(db:Pick<SampleTx,'query'>,accountId:string,page:number){
   const rows=await fetchRows(db,'SELECT '+orderColumns+orderFrom+' WHERE o.account_id=? ORDER BY s.id DESC LIMIT 21 OFFSET ?',[accountId,(page-1)*20]);
   return {items:await currentOrders(db,rows.slice(0,20)),more:rows.length>20};
  },
  async historySummary(db:Pick<SampleTx,'query'>,accountId:string,page:number){
   const rows=await fetchRows(db,`SELECT CAST(s.id AS CHAR) AS id,UNIX_TIMESTAMP(s.created_at)*1000 AS created_at_ms,
    o.started_at,(SELECT COUNT(*) FROM customer_sample_items i WHERE i.session_id=o.session_id AND i.removed_at IS NULL) AS item_count
    ${orderFrom} WHERE o.account_id=? ORDER BY o.session_id DESC LIMIT 21 OFFSET ?`,[accountId,(page-1)*20]);
   return {items:rows.slice(0,20).map(row=>({id:String(row.id),date:shanghaiToday(new Date(Number(row.created_at_ms))),
    count:Number(row.item_count),prepared:row.started_at!=null})),more:rows.length>20};
  },
  async detail(db:Pick<SampleTx,'query'>,accountId:string,id:string){
   const rows=await fetchRows(db,'SELECT '+orderColumns+orderFrom+' WHERE o.account_id=? AND s.id=?',[accountId,id]);
   const [order]=await currentOrders(db,rows);
   if(!order)throw new MiniappError(404,'not_found');
   return order;
  },
  async submit(accountId:string,input:z.infer<typeof submitInput>){
   return inTransaction(pool,async tx=>{
    const [account]=await fetchRows(tx,'SELECT * FROM miniapp_accounts WHERE id=? FOR UPDATE',[accountId]);
    if(!account)throw new MiniappError(401,'login_required');
    const submissionHash=digest([input.profile,[...input.productIds].sort()]);
    const [prior]=await fetchRows(tx,'SELECT session_id,submission_hash FROM miniapp_orders WHERE account_id=? AND request_id=?',[accountId,input.requestId]);
    if(prior){
     if(prior.submission_hash!==submissionHash)throw new MiniappError(409,'submission_conflict',[],{orderId:String(prior.session_id)});
     return {id:String(prior.session_id)};
    }
    const [staff]=await fetchRows(tx,"SELECT id FROM v2_access_users WHERE id=? AND role IN ('sales','admin') AND is_active=1 FOR SHARE",[assignee]);
    if(!staff)throw new MiniappError(503,'staff_unavailable');
    const customerId=account.confirmed_key===matchKey(input.profile)&&account.customer_id&&account.contact_id?String(account.customer_id):null;
    const [customer]=customerId?await fetchRows(tx,`SELECT c.profile_json FROM customers c JOIN v2_access_users u ON u.id=?
      WHERE c.id=? AND c.archived_at IS NULL AND JSON_EXTRACT(c.profile_json,'$.deletedAt') IS NULL
      AND (u.role='admin' OR c.owner_user_id=u.id OR EXISTS (
       SELECT 1 FROM customer_access a WHERE a.customer_id=c.id AND a.user_id=u.id AND a.permission='edit')) FOR SHARE`,
     [assignee,customerId]):[];
    const {deletedAt,...storedProfile}=customer?json<Row>(customer.profile_json):{};
    const profile=customerProfileSchema.safeParse(storedProfile);
    const contact=customerId&&deletedAt==null&&profile.success
     ?identifiedContactChoices(hydrateContactIds(profile.data,customerId)).find(choice=>choice.id===account.contact_id)
     :undefined;
    const selected=await currentSelection(tx,input.productIds);
    const [insert]=await tx.query('INSERT INTO customer_sample_sessions(customer_reference,created_by_user_id,contact_name,contact_id) VALUES (?,?,?,?)',
     [input.profile.company,assignee,contact?.name??input.profile.contact,contact?.id??null]);
    const id=selectionDbId((insert as {insertId:unknown}).insertId);
    await tx.query('INSERT INTO customer_sample_session_access(session_id,user_id,can_manage) VALUES (?,?,1)',[id,assignee]);
    if(contact)await tx.query('INSERT INTO customer_session_links(session_id,customer_id,linked_by_user_id) VALUES (?,?,?)',[id,customerId,assignee]);
    await replaceSelection(tx,id,assignee,selected);
    await tx.query('INSERT INTO miniapp_orders(session_id,account_id,request_id,submission_hash,contact,selection,needs_match) VALUES (?,?,?,?,?,?,?)',
     [id,accountId,input.requestId,submissionHash,JSON.stringify(input.profile),JSON.stringify(selected),contact?0:1]);
    await tx.query('UPDATE miniapp_accounts SET profile=? WHERE id=?',[JSON.stringify(input.profile),accountId]);
    return {id};
   });
  },
  async edit(accountId:string,id:string,input:z.infer<typeof editInput>){
   return inTransaction(pool,async tx=>{
    const {session,order}=await customerOrderLock(tx,accountId,id);
    if(order.started_at!=null)throw new MiniappError(409,'preparation_started');
    const ids=await lockedSelectionIds(tx,id);
    if(Number(order.revision)!==input.revision||currentVersion(ids)!==input.selectionVersion)
     throw new MiniappError(409,'selection_conflict');
    const previous=json<Profile>(order.contact);
    const profile={...previous,contact:input.contact??previous.contact,phone:input.phone??previous.phone,address:input.address};
    let selection=json<Selected[]>(order.selection);
    if(currentVersion(input.productIds)!==input.selectionVersion){
     const existing=new Set(ids);
     const requested=new Set(input.productIds);
     const addedIds=input.productIds.filter(productId=>!existing.has(productId));
     const retainedIds=ids.filter(productId=>requested.has(productId));
     const snapshots=new Map(selection.map(item=>[item.productId,item]));
     if(retainedIds.some(productId=>!snapshots.has(productId))){
      for(const item of (await selectionItems(tx,[id],true)).get(id)??[]){
       if(!snapshots.has(item.productId))snapshots.set(item.productId,item);
      }
     }
     const retained=retainedIds.map(productId=>snapshots.get(productId));
     if(retained.some(item=>!item))throw new MiniappError(409,'selection_conflict');
     const added=addedIds.length?await currentSelection(tx,addedIds):[];
     selection=retained.filter(item=>item!==undefined).concat(added);
     await replaceSelection(tx,id,String(session.created_by_user_id),selection);
    }
    if(profile.contact!==previous.contact){
     const [linked]=await fetchRows(tx,'SELECT customer_id FROM customer_session_links WHERE session_id=? FOR SHARE',[id]);
     if(linked?.customer_id==null)await tx.query('UPDATE customer_sample_sessions SET contact_name=? WHERE id=?',[profile.contact,id]);
    }
    await tx.query('UPDATE miniapp_orders SET contact=?,selection=?,revision=revision+1 WHERE session_id=?',
     [JSON.stringify(profile),JSON.stringify(selection),id]);
    return {id,revision:input.revision+1};
   });
  },
  async todos(db:Pick<SampleTx,'query'>,actor:AppPrincipal,page:number,query=''){
   const scope=customerScope(actor,'c',true);
   const unmatched=unmatchedTodoScope(actor);
   const number=query.replace(/^#\s*/,'');
   const args=[...unmatched.args,...scope.args];
   let filter='';
   if(validSelectionId(number)){
    filter=' AND s.id=CAST(? AS UNSIGNED)';
    args.push(number);
   }else if(query){
    const pattern='%'+query.replace(/[!%_]/g,'!$&')+'%';
    filter=` AND (o.contact->>'$.company' LIKE ? ESCAPE '!' OR o.contact->>'$.contact' LIKE ? ESCAPE '!'
      OR c.display_name LIKE ? ESCAPE '!' OR s.contact_name LIKE ? ESCAPE '!')`;
    args.push(pattern,pattern,pattern,pattern);
   }
   const rows=await fetchRows(db,'SELECT '+orderColumns+orderFrom+` LEFT JOIN customer_session_links l ON l.session_id=s.id
    LEFT JOIN customers c ON c.id=l.customer_id WHERE o.started_at IS NULL
    AND ((l.customer_id IS NULL AND ${unmatched.sql})
      OR (c.id IS NOT NULL AND c.archived_at IS NULL AND JSON_EXTRACT(c.profile_json,'$.deletedAt') IS NULL AND ${scope.sql}))${filter}
    ORDER BY s.id DESC LIMIT 21 OFFSET ?`,[...args,(page-1)*20]);
   return {items:await currentOrders(db,rows.slice(0,20)),more:rows.length>20};
  },
  async customerMatch(actor:AppPrincipal,id:string){
   return inTransaction(pool,async tx=>{
    await lockSelectionIdentity(tx,actor);
    const order=await unmatchedOrder(tx,actor,id);
    const scope=customerScope(actor,'c',true);
    const [match]=await fetchRows(tx,`SELECT MAX(CASE WHEN ${scope.sql} THEN 1 ELSE 0 END) AS editable
     FROM customers c WHERE c.display_name=? AND c.archived_at IS NULL AND JSON_EXTRACT(c.profile_json,'$.deletedAt') IS NULL`,
    [...scope.args,json<Profile>(order.contact).company]);
    return {nameStatus:match?.editable==null?'available':Number(match.editable)===1?'editable':'restricted'};
   });
  },
  async confirmCustomer(actor:AppPrincipal,id:string,input:z.infer<typeof matchInput>){
   return inTransaction(pool,async tx=>{
    await lockSelectionIdentity(tx,actor);
    const initial=await unmatchedOrder(tx,actor,id);
    await fetchRows(tx,'SELECT id FROM miniapp_accounts WHERE id=? FOR UPDATE',[initial.account_id]);
    const profile=json<Profile>(initial.contact);
    // Order addresses can span lines. Only the customer directory requires a single line.
    const address=profile.address.replace(/\s*[\p{Cc}\p{Cf}]+\s*/gu,' ').trim();
    const newContact={name:profile.contact,phone:profile.phone,wechat:null,address:address.length<=100?address:null};
    const customerId=input.customerId??await insertCustomer(tx,actor,parseCustomerProfile({
     displayName:profile.company,subjectType:'company',brands:profile.brand?[profile.brand]:[],region:newContact.address,contacts:[newContact]
    }),actor.role==='admin'?selectionDbId(initial.assignee):actor.userId);
    const {dto}=await lockCustomer(tx,actor,customerId,true,false);
    if(actor.role==='admin'){
     const [session]=await fetchRows(tx,'SELECT id FROM customer_sample_sessions WHERE id=? AND deleted_at IS NULL FOR UPDATE',[id]);
     if(!session)throw new MiniappError(404,'not_found');
    }else{
     await lockSelectionAccess(tx,actor,id,true);
    }
    const [order]=await fetchRows(tx,'SELECT revision,started_at,needs_match FROM miniapp_orders WHERE session_id=? FOR UPDATE',[id]);
    const [linked]=await fetchRows(tx,'SELECT customer_id FROM customer_session_links WHERE session_id=? FOR SHARE',[id]);
    if(!order||linked?.customer_id!=null||order.started_at!=null||Number(order.needs_match)!==1||Number(order.revision)!==input.revision)
     throw new MiniappError(409,'selection_conflict');
    let known=identifiedContactChoices(dto.profile).find(contact=>contact.id===input.contactId);
    if(input.customerId&&!input.contactId){
     const next=saveContactIds(parseCustomerProfile({...dto.profile,contacts:[...dto.profile.contacts,newContact]}),dto.profile);
     await writeCustomerProfile(tx,actor,dto,next);
     known=identifiedContactChoices(next).at(-1);
    }else if(!input.customerId){
     known=identifiedContactChoices(dto.profile)[0];
    }
    if(!known)throw new MiniappError(409,'contact_unavailable');
    if(linked)await tx.query('UPDATE customer_session_links SET customer_id=?,linked_by_user_id=?,row_version=row_version+1 WHERE session_id=?',[customerId,actor.userId,id]);
    else await tx.query('INSERT INTO customer_session_links(session_id,customer_id,linked_by_user_id) VALUES (?,?,?)',[id,customerId,actor.userId]);
    await tx.query('UPDATE customer_sample_sessions SET contact_id=?,contact_name=? WHERE id=?',[known.id,known.name,id]);
    await tx.query('UPDATE miniapp_accounts SET customer_id=?,contact_id=?,confirmed_key=? WHERE id=?',[customerId,known.id,matchKey(profile),initial.account_id]);
    await tx.query('INSERT INTO customer_profile_events(customer_id,actor_user_id,event_type,detail_json) VALUES (?,?,?,?)',
     [customerId,actor.userId,'selection_created',JSON.stringify({sessionId:id,source:'miniapp'})]);
    await tx.query('UPDATE miniapp_orders SET needs_match=0,revision=revision+1 WHERE session_id=?',[id]);
    return {id,revision:Number(order.revision)+1,association:{company:dto.profile.displayName,contact:known.name}};
   });
  },
  async prepare(actor:AppPrincipal,id:string,input:z.infer<typeof startInput>){
   return inTransaction(pool,async tx=>{
    await lockSelectionAccess(tx,actor,id,true);
    const [order]=await fetchRows(tx,'SELECT * FROM miniapp_orders WHERE session_id=? FOR UPDATE',[id]);
    if(!order)throw new MiniappError(404,'not_found');
    if(order.started_at!=null)return {id};
    const ids=await lockedSelectionIds(tx,id);
    if(Number(order.revision)!==input.revision||currentVersion(ids)!==input.selectionVersion)
     throw new MiniappError(409,'selection_conflict');
    if(Number(order.needs_match)===1)throw new MiniappError(409,'match_customer');
    if(!ids.length)throw new MiniappError(409,'empty_selection');
    await requirePreparableProducts(tx,ids,json<Selected[]>(order.selection));
    await tx.query('UPDATE miniapp_orders SET started_at=UTC_TIMESTAMP(),revision=revision+1 WHERE session_id=?',[id]);
    return {id};
   });
  },
  async shipping(actor:AppPrincipal,id:string,address?:{value:string;revision:number}){
   return inTransaction(pool,async tx=>{
    await lockSelectionAccess(tx,actor,id,Boolean(address));
    const [order]=await fetchRows(tx,'SELECT contact,revision,started_at FROM miniapp_orders WHERE session_id=? '+(address?'FOR UPDATE':'FOR SHARE'),[id]);
    if(!order)return null;
    const profile=json<Profile>(order.contact);
    let revision=Number(order.revision);
    if(address){
     if(address.revision!==revision)throw new MiniappError(409,'selection_conflict');
     profile.address=address.value;
     await tx.query('UPDATE miniapp_orders SET contact=?,revision=revision+1 WHERE session_id=?',[JSON.stringify(profile),id]);
     revision+=1;
    }
    return {profile,revision,started:order.started_at!=null,prepared:order.started_at!=null};
   });
  }
 };
}

export function miniappError(error:unknown){
 if(error instanceof MiniappError)return error;
 if(error instanceof CustomerError||error instanceof SampleSessionManualError)return new MiniappError(error.status,error instanceof CustomerError?error.code??'unavailable':'unavailable');
 return new MiniappError(503,'unavailable');
}
