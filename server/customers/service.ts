import type {SampleContactChoice} from '../../src/lib/sampleContactChoices';
import {identifiedContactChoices,saveContactIds,syncSelectionContactNames} from './contactIdentity';
import {recordDeletion} from '../audit/deletionAudit';
import {createHash} from 'node:crypto';import {z} from 'zod';
import type {AppPrincipal} from '../access/types';import type {SamplePool,SampleTx} from '../customer-samples/scanRepository';
import {CustomerError,parseCustomerProfile,newCustomerContactSchema,parseContactFollowup,parse,rows,id,customerId,requestId,version,date,shanghaiToday,type CustomerProfile,type CustomerDTO} from './model';
import {transaction,lockCustomer,customerScope} from './access';import {lockCustomerSessionAccess} from './sessionBridge';
import {applyManualSampleItem,SampleSessionManualError} from '../customer-samples/sessionManual';
import {applySampleCardScan,SampleScanError} from '../customer-samples/scanRepository';
const pageSchema=z.object({limit:z.number().int().min(1).max(50).default(20),offset:z.number().int().min(0).max(1000000).default(0)});
const contactChoice=z.object({index:z.number().int().min(0).max(19),customerVersion:version}).strict();
const initialSelection=z.union([
 z.object({cardToken:z.string().regex(/^[A-Za-z0-9_-]{22,128}$/)}).strict(),
 z.object({cardId:customerId,productIds:z.array(customerId).min(1).max(10000).refine(ids=>new Set(ids).size===ids.length)}).strict()
]);
function chosenContact(choices:ReturnType<typeof identifiedContactChoices>,customerVersion:string,choice:SampleContactChoice){
 const selected=choices.find(item=>item.index===choice.index);
 if(!selected||customerVersion!==choice.customerVersion)throw new CustomerError(409);
 return selected;
}
const record=z.object({requestId,profile:z.unknown()}).strict();
const json=(v:any)=>typeof v==='string'?JSON.parse(v):v;
const one=(raw:unknown)=>{if((raw as any)?.affectedRows!==1)throw new CustomerError(409);return raw as {insertId:unknown};};
const expected=(row:Record<string,any>,v:string)=>{if(String(row.row_version)!==v)throw new CustomerError(409);};
async function event(tx:SampleTx,actor:AppPrincipal,cid:string,kind:string,detail:unknown={}){await tx.query('INSERT INTO customer_profile_events(customer_id,actor_user_id,event_type,detail_json) VALUES (?,?,?,?)',[cid,actor.userId,kind,JSON.stringify(detail)]);}
export async function idempotent<T>(tx:SampleTx,actor:AppPrincipal,key:string,payload:unknown,run:()=>Promise<T>):Promise<T>{
 const digest=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 await tx.query('INSERT INTO customer_requests(actor_user_id,request_id,payload_hash,result_json) VALUES (?,?,?,NULL) ON DUPLICATE KEY UPDATE request_id=request_id',[actor.userId,key,digest]);
 const [raw]=await tx.query('SELECT payload_hash,result_json FROM customer_requests WHERE actor_user_id=? AND request_id=? FOR UPDATE',[actor.userId,key]);const row=rows(raw)[0];if(!row||row.payload_hash!==digest)throw new CustomerError(409);if(row.result_json!==null)return json(row.result_json) as T;
 const result=await run();one((await tx.query('UPDATE customer_requests SET result_json=? WHERE actor_user_id=? AND request_id=?',[JSON.stringify(result),actor.userId,key]))[0]);return result;
}
const customerSearchText=(p:CustomerProfile)=>[p.displayName,p.invoiceTitle??'',...p.brands,...p.contacts.flatMap(c=>[c.name,c.phone??'',c.wechat??''])].join(' ');
async function requireAvailableCustomerName(tx:SampleTx,name:string,exceptId?:string){
 const [matches]=await tx.query("SELECT id FROM customers WHERE display_name=? AND archived_at IS NULL AND JSON_EXTRACT(profile_json,'$.deletedAt') IS NULL"+(exceptId?' AND id<>?':'')+' LIMIT 1 FOR UPDATE',exceptId?[name,exceptId]:[name]);
 if(rows(matches).length)throw new CustomerError(409,'customer_name_taken');
}
export async function writeCustomerProfile(tx:SampleTx,actor:AppPrincipal,c:CustomerDTO,p:CustomerProfile){
 one((await tx.query('UPDATE customers SET display_name=?,profile_json=?,search_text=?,sales_channel=?,tier=?,relationship_stage=?,row_version=row_version+1 WHERE id=? AND row_version=?',[p.displayName,JSON.stringify(p),customerSearchText(p),p.salesChannel,p.tier,p.relationshipStage,c.id,c.rowVersion]))[0]);
 await syncSelectionContactNames(tx,c.id,c.profile,p);
 await event(tx,actor,c.id,'profile_updated');
}
export async function insertCustomer(tx:SampleTx,actor:AppPrincipal,profile:CustomerProfile,ownerUserId=actor.userId){
 const p=saveContactIds(profile);
 await validatePreferences(tx,p);
 await requireAvailableCustomerName(tx,p.displayName);
 const [raw]=await tx.query('INSERT INTO customers(display_name,profile_json,search_text,owner_user_id,created_by_user_id,sales_channel,tier,relationship_stage) VALUES (?,?,?,?,?,?,?,?)',[p.displayName,JSON.stringify(p),customerSearchText(p),ownerUserId,actor.userId,p.salesChannel,p.tier,p.relationshipStage]);const cid=id(one(raw).insertId);await event(tx,actor,cid,'created');return cid;
}
export class CustomerService{
 constructor(readonly pool:SamplePool,readonly now=()=>new Date()){}
 async create(actor:AppPrincipal,input:unknown){const body=parse(record,input),p=parseCustomerProfile(body.profile);return transaction(this.pool,actor,async tx=>{const cid=await idempotent(tx,actor,body.requestId,{operation:'create',profile:p},()=>insertCustomer(tx,actor,p));return (await lockCustomer(tx,actor,cid)).dto;});}
 async get(actor:AppPrincipal,cid:string){return transaction(this.pool,actor,async tx=>(await lockCustomer(tx,actor,cid)).dto);}
 async list(actor:AppPrincipal,input:unknown){
  const q=parse(pageSchema.extend({query:z.string().trim().max(160).default(''),due:z.enum(['all','today','overdue']).default('all'),preferExactName:z.literal('true').optional(),editableOnly:z.literal('true').optional()}).strict(),input);
  return transaction(this.pool,actor,async tx=>{
   const scope=customerScope(actor,'c',q.editableOnly==='true');
   const prioritize=Boolean(q.preferExactName&&q.query);
   let where=" FROM customers c WHERE "+scope.sql+" AND c.archived_at IS NULL AND JSON_EXTRACT(c.profile_json,'$.deletedAt') IS NULL";
   const args:unknown[]=[...scope.args];
   if(q.due!=='all'){where+=" AND JSON_UNQUOTE(JSON_EXTRACT(c.profile_json,'$.nextFollowupOn'))"+(q.due==='today'?'=':'<')+'?';args.push(shanghaiToday(this.now()));}
   if(q.query){
    const needle='%'+q.query.replace(/[!%_]/g,'!$&')+'%';
    const nameFilter=q.editableOnly?"c.display_name LIKE ? ESCAPE '!' OR ":prioritize?'c.display_name=? OR ':'';
    where+=" AND ("+nameFilter+"c.search_text LIKE ? ESCAPE '!')";
    if(q.editableOnly)args.push(needle);
    else if(prioritize)args.push(q.query);
    args.push(needle);
   }
   const summary=rows((await tx.query('SELECT COUNT(*) AS total'+(prioritize?', MAX(c.display_name=?) AS exactNameMatch':'')+where,prioritize?[q.query,...args]:args))[0])[0];
   const total=Number(summary?.total);if(!Number.isSafeInteger(total)||total<0)throw new CustomerError(503);
   const data=rows((await tx.query('SELECT c.id'+where+' ORDER BY '+(prioritize?'CASE WHEN c.display_name=? THEN 0 ELSE 1 END, ':'')+'c.id DESC LIMIT ? OFFSET ?',[...args,...(prioritize?[q.query]:[]),q.limit,q.offset]))[0]);
   const locked=new Map<string,CustomerDTO>();for(const cid of data.map(r=>id(r.id)).sort(orderIds))locked.set(cid,(await lockCustomer(tx,actor,cid)).dto);
   const items=data.map(r=>locked.get(id(r.id))!);
   return {items,total,limit:q.limit,offset:q.offset,...(q.preferExactName?{exactNameMatch:Number(summary?.exactNameMatch)===1}:{})};
  });
 }
 async update(actor:AppPrincipal,cid:string,input:unknown){
  const b=parse(z.object({expectedRowVersion:version,profile:z.unknown()}).strict(),input),profile=parseCustomerProfile(b.profile);
  return transaction(this.pool,actor,async tx=>{
   const {row,dto}=await lockCustomer(tx,actor,cid,true);
   expected(row,b.expectedRowVersion);
   const p=saveContactIds(profile,dto.profile);
   if(p.displayName!==dto.profile.displayName)await requireAvailableCustomerName(tx,p.displayName,cid);
   await validatePreferences(tx,p,dto.profile);
   await writeCustomerProfile(tx,actor,dto,p);
   return (await lockCustomer(tx,actor,cid)).dto;
  });
 }
 async archive(actor:AppPrincipal,cid:string,input:unknown){const b=parse(z.object({expectedRowVersion:version,archived:z.boolean()}).strict(),input);return transaction(this.pool,actor,async tx=>{const c=await lockCustomer(tx,actor,cid,true);expected(c.row,b.expectedRowVersion);if(!b.archived)await requireAvailableCustomerName(tx,c.dto.profile.displayName,cid);one((await tx.query('UPDATE customers SET archived_at='+ (b.archived?'UTC_TIMESTAMP()':'NULL')+',row_version=row_version+1 WHERE id=? AND row_version=?',[cid,b.expectedRowVersion]))[0]);await event(tx,actor,cid,b.archived?'archived':'restored');return (await lockCustomer(tx,actor,cid)).dto;});}
 async setAccess(actor:AppPrincipal,cid:string,userId:string,input:unknown){if(!customerId.safeParse(userId).success)throw new CustomerError(400);const b=parse(z.object({expectedRowVersion:version,permission:z.enum(['view','edit']).nullable()}).strict(),input);return transaction(this.pool,actor,async tx=>{const c=await lockCustomer(tx,actor,cid,true);if(!c.dto.canManageAccess)throw new CustomerError(404);expected(c.row,b.expectedRowVersion);if(userId===c.dto.ownerUserId)throw new CustomerError(409);
  const [users]=await tx.query('SELECT id,is_active FROM v2_access_users WHERE id=? FOR SHARE',[userId]);if(rows(users).length!==1||Number(rows(users)[0].is_active)!==1)throw new CustomerError(404);
  await tx.query('DELETE FROM customer_access WHERE customer_id=? AND user_id=?',[cid,userId]);if(b.permission)await tx.query('INSERT INTO customer_access(customer_id,user_id,permission,granted_by) VALUES (?,?,?,?)',[cid,userId,b.permission,actor.userId]);await tx.query('UPDATE customers SET row_version=row_version+1 WHERE id=?',[cid]);await event(tx,actor,cid,'access_changed',{userId,permission:b.permission});return (await lockCustomer(tx,actor,cid)).dto;});}
 async transferOwner(actor:AppPrincipal,cid:string,input:unknown){const b=parse(z.object({expectedRowVersion:version,userId:customerId}).strict(),input);return transaction(this.pool,actor,async tx=>{if(actor.role!=='admin')throw new CustomerError(404);const c=await lockCustomer(tx,actor,cid,true);expected(c.row,b.expectedRowVersion);const [u]=await tx.query('SELECT id,is_active FROM v2_access_users WHERE id=? FOR SHARE',[b.userId]);if(rows(u).length!==1||Number(rows(u)[0].is_active)!==1)throw new CustomerError(404);await tx.query('DELETE FROM customer_access WHERE customer_id=? AND user_id=?',[cid,b.userId]);await tx.query('UPDATE customers SET owner_user_id=?,row_version=row_version+1 WHERE id=?',[b.userId,cid]);await event(tx,actor,cid,'owner_transferred',{from:c.dto.ownerUserId,to:b.userId});return (await lockCustomer(tx,actor,cid)).dto;});}
 async withSampleSession(actor:AppPrincipal,input:unknown){
  const b=parse(z.object({requestId,profile:z.unknown().optional(),customerId:customerId.optional(),contactChoice:contactChoice.optional(),newContact:z.object({customerVersion:version,contact:newCustomerContactSchema}).strict().optional(),initialSelection:initialSelection.optional()}).strict().refine(v=>Boolean(v.customerId)!==(v.profile!==undefined)&&(!(v.contactChoice||v.newContact)||Boolean(v.customerId))&&!(v.contactChoice&&v.newContact)),input);
  const profile=b.profile===undefined?undefined:parseCustomerProfile(b.profile);
  const payload={operation:'withSampleSession',...(profile?{profile}:{customerId:b.customerId}),...(b.contactChoice?{contactChoice:b.contactChoice}:{}),...(b.newContact?{newContact:b.newContact}:{}),...(b.initialSelection?{initialSelection:b.initialSelection}:{})};
  return transaction(this.pool,actor,async tx=>{
   const saved=await idempotent(tx,actor,b.requestId,payload,async()=>{
    const cid=b.customerId??await insertCustomer(tx,actor,profile!);
    const {dto}=await lockCustomer(tx,actor,cid,true,false);
    let choices=identifiedContactChoices(dto.profile),choice=b.contactChoice;
    if(b.newContact){
     if(b.newContact.customerVersion!==dto.rowVersion)throw new CustomerError(409);
     const updated=saveContactIds(parseCustomerProfile({...dto.profile,contacts:[...dto.profile.contacts,b.newContact.contact]}),dto.profile);
     await writeCustomerProfile(tx,actor,dto,updated);
     choices=identifiedContactChoices(updated);
     choice={index:updated.contacts.length-1,customerVersion:dto.rowVersion};
    }
    const contact=choice?chosenContact(choices,dto.rowVersion,choice):choices.length===1?choices[0]:null;
    const [insert]=await tx.query('INSERT INTO customer_sample_sessions (customer_reference,created_by_user_id,contact_name,contact_id) VALUES (?,?,?,?)',[dto.profile.displayName,actor.userId,contact?.name??null,contact?.id??null]);
    const sid=id(one(insert).insertId);
    await tx.query('INSERT INTO customer_sample_session_access (session_id,user_id,can_manage) VALUES (?,?,1)',[sid,actor.userId]);
    await tx.query('INSERT INTO customer_session_links(session_id,customer_id,linked_by_user_id) VALUES (?,?,?)',[sid,cid,actor.userId]);
    if(b.initialSelection){
     try{
      if('cardToken' in b.initialSelection)await applySampleCardScan(tx,actor,{sessionId:sid,...b.initialSelection});
      else await applyManualSampleItem(tx,actor,{sessionId:sid,...b.initialSelection});
     }catch(error){
      if(error instanceof SampleSessionManualError||error instanceof SampleScanError)throw new CustomerError(error.status===403?403:409);
      throw error;
     }
    }
    await event(tx,actor,cid,'selection_created',{sessionId:sid});
    return {customerId:cid,sessionId:sid};
   });
   const c=await lockCustomer(tx,actor,saved.customerId);const link=await lockCustomerSessionAccess(tx,actor,saved.sessionId,false);
   const [raw]=await tx.query('SELECT id,customer_reference,status,contact_name FROM customer_sample_sessions WHERE id=? AND deleted_at IS NULL FOR SHARE',[saved.sessionId]);const s=rows(raw)[0];
   if(!s)throw new CustomerError(404);
   return {customer:c.dto,session:{id:id(s.id),customerReference:s.customer_reference,status:s.status,canManage:c.dto.canEdit&&!c.dto.archived,customerId:c.dto.id,linkVersion:link?.linkVersion,contactName:s.contact_name??null}};
  });
 }
 async sessionContact(actor:AppPrincipal,sid:string){
  if(!customerId.safeParse(sid).success)throw new CustomerError(400);
  return transaction(this.pool,actor,async tx=>{
   const link=await lockCustomerSessionAccess(tx,actor,sid,false);
   if(!link?.canEdit)throw new CustomerError(404);
   const [raw]=await tx.query('SELECT contact_name,contact_id FROM customer_sample_sessions WHERE id=? FOR SHARE',[sid]);
   const row=rows(raw)[0];return {contactName:row?.contact_name??null,linkVersion:link.linkVersion,customerVersion:link.customerVersion,selectedIndex:link.contactChoices.find(choice=>choice.id===row?.contact_id)?.index??null,choices:link.contactChoices.map(({index,name})=>({index,name}))};
  });
 }
 async updateSessionContact(actor:AppPrincipal,sid:string,input:unknown){
  if(!customerId.safeParse(sid).success)throw new CustomerError(400);
  const b=parse(z.object({expectedLinkVersion:version,contactChoice:contactChoice.nullable()}).strict(),input);
  return transaction(this.pool,actor,async tx=>{
   const link=await lockCustomerSessionAccess(tx,actor,sid,true);
   if(!link?.canEdit)throw new CustomerError(404);
   const contact=b.contactChoice?chosenContact(link.contactChoices,link.customerVersion,b.contactChoice):null;
   const name=contact?.name??null,contactId=contact?.id??null;
   const [raw]=await tx.query('SELECT contact_name,contact_id FROM customer_sample_sessions WHERE id=? FOR UPDATE',[sid]);
   if(link.linkVersion!==b.expectedLinkVersion)throw new CustomerError(409);
   const row=rows(raw)[0];
   if((row?.contact_name??null)===name&&(row?.contact_id??null)===contactId)return {contactName:name,linkVersion:link.linkVersion};
   one((await tx.query('UPDATE customer_session_links SET row_version=row_version+1 WHERE session_id=? AND row_version=?',[sid,b.expectedLinkVersion]))[0]);
   one((await tx.query('UPDATE customer_sample_sessions SET contact_name=?,contact_id=? WHERE id=?',[name,contactId,sid]))[0]);
   await event(tx,actor,link.customerId,'selection_contact_changed',{sessionId:sid});
   return {contactName:name,linkVersion:String(BigInt(link.linkVersion)+1n)};
  });
 }
 async sessionLinkInfo(actor:AppPrincipal,sid:string){if(!customerId.safeParse(sid).success)throw new CustomerError(400);return transaction(this.pool,actor,async tx=>{const linked=await lockCustomerSessionAccess(tx,actor,sid,false);if(!linked){const [g]=await tx.query('SELECT can_manage FROM customer_sample_session_access WHERE session_id=? AND user_id=? AND can_manage=1 FOR SHARE',[sid,actor.userId]);if(rows(g).length!==1)throw new CustomerError(404);}const [sr]=await tx.query('SELECT customer_reference FROM customer_sample_sessions WHERE id=? AND deleted_at IS NULL FOR SHARE',[sid]);const [lr]=await tx.query('SELECT customer_id,row_version FROM customer_session_links WHERE session_id=? FOR SHARE',[sid]);const l=rows(lr)[0];return {sessionId:sid,customerReference:rows(sr)[0]?.customer_reference,customerId:l?.customer_id==null?null:id(l.customer_id),linkVersion:String(l?.row_version??0),canEdit:linked?linked.canEdit:true};});}
 async linkSession(actor:AppPrincipal,sid:string,input:unknown){
  if(!customerId.safeParse(sid).success)throw new CustomerError(400);const b=parse(z.object({customerId:customerId.nullable(),expectedCustomerId:customerId.nullable(),expectedLinkVersion:z.string().refine(v=>v==='0'||customerId.safeParse(v).success),expectedCustomerReference:z.string().min(1).max(160)}).strict(),input);
  return transaction(this.pool,actor,async tx=>{for(const cid of [...new Set([b.customerId,b.expectedCustomerId].filter((v):v is string=>v!==null))].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1))await lockCustomer(tx,actor,cid,true,cid!==b.customerId);
   const [sraw]=await tx.query('SELECT id,customer_reference,status FROM customer_sample_sessions WHERE id=? AND deleted_at IS NULL FOR UPDATE',[sid]);const session=rows(sraw)[0];if(!session)throw new CustomerError(404);
   const [lraw]=await tx.query('SELECT customer_id,row_version FROM customer_session_links WHERE session_id=? FOR UPDATE',[sid]);const link=rows(lraw)[0],actual=link?.customer_id===null?null:link?String(link.customer_id):null;
   if(actual!==b.expectedCustomerId||String(link?.row_version??0)!==b.expectedLinkVersion||session.customer_reference!==b.expectedCustomerReference)throw new CustomerError(409);
   if(!actual){const [g]=await tx.query('SELECT can_manage FROM customer_sample_session_access WHERE session_id=? AND user_id=? AND can_manage=1 FOR UPDATE',[sid,actor.userId]);if(rows(g).length!==1)throw new CustomerError(404);}
   if(b.customerId===actual)return {sessionId:sid,customerId:actual,rowVersion:String(link?.row_version??0)};
   await tx.query('UPDATE customer_sample_sessions SET contact_name=NULL,contact_id=NULL WHERE id=?',[sid]);
   if(link)await tx.query('UPDATE customer_session_links SET customer_id=?,linked_by_user_id=?,row_version=row_version+1 WHERE session_id=?',[b.customerId,actor.userId,sid]);else await tx.query('INSERT INTO customer_session_links(session_id,customer_id,linked_by_user_id) VALUES (?,?,?)',[sid,b.customerId,actor.userId]);
   for(const cid of new Set([actual,b.customerId].filter((v):v is string=>Boolean(v))))await event(tx,actor,cid,'selection_link_changed',{sessionId:sid,from:actual,to:b.customerId});return {sessionId:sid,customerId:b.customerId,rowVersion:String(BigInt(link?.row_version??0)+1n)};});
 }
 async followup(actor:AppPrincipal,cid:string,input:unknown){const b=parseContactFollowup(input);return transaction(this.pool,actor,async tx=>{const result=await idempotent(tx,actor,b.requestId,{operation:'followup',customerId:cid,...b},async()=>{const c=await lockCustomer(tx,actor,cid,true,false);
   if(b.sessionId){const link=await lockCustomerSessionAccess(tx,actor,b.sessionId,true);if(link?.customerId!==cid)throw new CustomerError(404);}
   const [raw]=await tx.query('INSERT INTO customer_followups(customer_id,actor_user_id,session_id,contacted_on,feedback,outcome) VALUES (?,?,?,?,?,?)',[cid,actor.userId,b.sessionId??null,b.contactedOn,b.feedback,b.outcome]);const fid=id(one(raw).insertId);
   if(b.nextAction)await tx.query('INSERT INTO customer_followup_tasks(customer_id,assignee_user_id,source_followup_id,due_on,next_action) VALUES (?,?,?,?,?)',[cid,c.dto.ownerUserId,fid,b.nextFollowupOn,b.nextAction]);await event(tx,actor,cid,'contact_recorded',{followupId:fid});return {id:fid};});await lockCustomer(tx,actor,cid);return result;});}
 async tasks(actor:AppPrincipal,input:unknown){const q=parse(pageSchema.extend({customerId:customerId.optional(),due:z.enum(['all','today','overdue','waiting']).default('all'),status:z.enum(['open','done','cancelled']).default('open')}).strict(),input);return transaction(this.pool,actor,async tx=>{const scope=customerScope(actor);let from=' FROM customer_followup_tasks t JOIN customers c ON c.id=t.customer_id WHERE '+scope.sql+' AND t.status=?';const args:unknown[]=[...scope.args,q.status];if(q.customerId){from+=' AND c.id=?';args.push(q.customerId);}if(q.due==='today'||q.due==='overdue'){from+=' AND t.due_on'+(q.due==='today'?'=':'<')+'?';args.push(shanghaiToday(this.now()));}if(q.due==='waiting')from+=waitingSql('c');
  const total=Number(rows((await tx.query('SELECT COUNT(*) AS total'+from,args))[0])[0]?.total);const list=rows((await tx.query("SELECT t.*,c.display_name AS customer_name,DATE_FORMAT(t.due_on,'%Y-%m-%d') AS due_date"+from+' ORDER BY t.due_on,t.id LIMIT ? OFFSET ?',[...args,q.limit,q.offset]))[0]);const editable=new Map<string,boolean>();for(const cid of [...new Set(list.map(t=>id(t.customer_id)))].sort(orderIds)){const current=await lockCustomer(tx,actor,cid);editable.set(cid,current.dto.canEdit&&!current.dto.archived);}return {items:list.map(t=>({canEdit:editable.get(id(t.customer_id))===true,id:id(t.id),customerId:id(t.customer_id),customerName:t.customer_name,dueOn:t.due_date??null,nextAction:t.next_action,status:t.status,rowVersion:String(t.row_version),assigneeUserId:id(t.assignee_user_id)})),total,limit:q.limit,offset:q.offset};});}
 async completeTask(actor:AppPrincipal,tid:string,input:unknown){if(!customerId.safeParse(tid).success)throw new CustomerError(400);const b=parse(z.object({expectedRowVersion:version,status:z.enum(['done','cancelled'])}).strict(),input);return transaction(this.pool,actor,async tx=>{const [where]=await tx.query('SELECT customer_id FROM customer_followup_tasks WHERE id=?',[tid]);const located=rows(where)[0];if(!located)throw new CustomerError(404);const cid=id(located.customer_id);await lockCustomer(tx,actor,cid,true);
  const [raw]=await tx.query('SELECT * FROM customer_followup_tasks WHERE id=? FOR UPDATE',[tid]);const task=rows(raw)[0];if(!task||String(task.customer_id)!==cid)throw new CustomerError(409);expected(task,b.expectedRowVersion);if(task.status!=='open')throw new CustomerError(409);one((await tx.query('UPDATE customer_followup_tasks SET status=?,row_version=row_version+1 WHERE id=? AND row_version=?',[b.status,tid,b.expectedRowVersion]))[0]);await event(tx,actor,cid,'task_'+b.status,{taskId:tid});return {id:tid,status:b.status,rowVersion:String(BigInt(b.expectedRowVersion)+1n)};});}
 async deletionInfo(actor:AppPrincipal,cid:string){return transaction(this.pool,actor,async tx=>{if(actor.role!=='admin')throw new CustomerError(403);await lockCustomer(tx,actor,cid);return deletionCounts(tx,cid);});}
 async delete(actor:AppPrincipal,cid:string,input:unknown){const b=parse(z.object({expectedRowVersion:version,confirm:z.literal(true)}).strict(),input);return transaction(this.pool,actor,async tx=>{if(actor.role!=='admin')throw new CustomerError(403);const c=await lockCustomer(tx,actor,cid,true);expected(c.row,b.expectedRowVersion);const linked=await deletionCounts(tx,cid);if(linked.sessions>0)throw new CustomerError(409,'customer_has_selections',linked.sessions);const documents=linked.sample+linked.bulk+linked.deposit;if(documents>0)throw new CustomerError(409,'customer_has_documents',undefined,documents);await recordDeletion(tx,actor,{type:'customer',id:cid,label:c.dto.profile.displayName});await tx.query("UPDATE customers SET profile_json=JSON_SET(profile_json,'$.deletedAt',?),row_version=row_version+1 WHERE id=? AND row_version=?",[this.now().toISOString(),cid,b.expectedRowVersion]);await event(tx,actor,cid,'deleted',linked);return {deleted:true};});}
 async activity(actor:AppPrincipal,cid:string,input:unknown){
  const q=parse(pageSchema.strict(),input);
  return transaction(this.pool,actor,async tx=>{
   const {dto}=await lockCustomer(tx,actor,cid);
   const currentName=dto.archived||dto.deleted?null:dto.profile.displayName;
   const isAdmin=actor.role==='admin';
   const sql=`SELECT 'session' AS kind,CAST(s.id AS CHAR) AS id,CAST(s.id AS CHAR) AS session_id,NULL AS document_type,s.customer_reference AS summary,NULL AS amount,DATE_FORMAT(TIMESTAMPADD(SECOND,UNIX_TIMESTAMP(s.created_at),'1970-01-01 08:00:00'),'%Y-%m-%d') AS occurred_on,NULL AS document_owner FROM customer_sample_sessions s JOIN customer_session_links l ON l.session_id=s.id WHERE l.customer_id=? AND s.deleted_at IS NULL
 UNION ALL SELECT 'sample-followup',CAST(f.id AS CHAR),CAST(f.session_id AS CHAR),NULL,f.outcome,NULL,DATE_FORMAT(f.contacted_on,'%Y-%m-%d'),NULL FROM sample_followups f JOIN customer_session_links l ON l.session_id=f.session_id JOIN customer_sample_sessions s ON s.id=f.session_id WHERE l.customer_id=? AND s.deleted_at IS NULL
 UNION ALL SELECT 'document',CAST(o.id AS CHAR),NULL,o.template_type,o.order_no,o.total_amount,DATE_FORMAT(o.order_date,'%Y-%m-%d'),CAST(o.created_by_user_id AS CHAR) FROM orders o JOIN customer_order_links l ON l.order_id=o.id WHERE l.customer_id=?`;
   const params=[cid,cid,cid];
   const total=Number(rows((await tx.query('SELECT COUNT(*) AS total FROM ('+sql+') activity',params))[0])[0]?.total);
   const list=rows((await tx.query('SELECT * FROM ('+sql+') activity ORDER BY occurred_on DESC,kind,id DESC LIMIT ? OFFSET ?',[...params,q.limit,q.offset]))[0]);
   const [sum]=await tx.query(
    "SELECT COALESCE(SUM(o.total_amount),0) AS sales_amount FROM orders o JOIN customer_order_links l ON l.order_id=o.id WHERE l.customer_id=? AND o.template_type IN ('sample','bulk')"+(isAdmin?'':' AND o.created_by_user_id=?'),
    isAdmin?[cid]:[cid,actor.userId],
   );
   const items=list.map<{
    kind:'session'|'sample-followup'|'document';id:string;summary:string;
    sessionId?:string;documentType?:'sample'|'bulk'|'deposit';amount?:string;occurredOn?:string;
   }>(row=>{
    const item={kind:row.kind,id:id(row.id),summary:row.kind==='session'?(currentName??row.summary):row.summary};
    if(row.kind==='document'){
     if(!isAdmin&&String(row.document_owner)!==actor.userId)return item;
     return {...item,documentType:row.document_type,amount:String(row.amount),occurredOn:row.occurred_on};
    }
    return {...item,...(row.session_id?{sessionId:id(row.session_id)}:{}),occurredOn:row.occurred_on};
   });
   return {items,salesAmount:String(rows(sum)[0]?.sales_amount??'0'),total,limit:q.limit,offset:q.offset};
  });
 }
}
async function deletionCounts(tx:SampleTx,cid:string){const [s]=await tx.query('SELECT COUNT(*) AS total FROM customer_session_links l JOIN customer_sample_sessions s ON s.id=l.session_id WHERE l.customer_id=? AND s.deleted_at IS NULL',[cid]);const [o]=await tx.query('SELECT o.template_type,COUNT(*) AS total FROM customer_order_links l JOIN orders o ON o.id=l.order_id WHERE l.customer_id=? GROUP BY o.template_type',[cid]);const counts={sessions:Number(rows(s)[0]?.total??0),sample:0,bulk:0,deposit:0};for(const row of rows(o))if(['sample','bulk','deposit'].includes(row.template_type))counts[row.template_type as 'sample'|'bulk'|'deposit']=Number(row.total);return counts;}
function orderIds(a:string,b:string){return BigInt(a)<BigInt(b)?-1:BigInt(a)>BigInt(b)?1:0;}
function waitingSql(alias:string){return " AND 1=0";}

async function validatePreferences(tx:SampleTx,p:CustomerProfile,old?:CustomerProfile){
 for(const [key,table,condition] of [['styleTagIds','shared_tags',"dimension='topic' AND is_archived=0"],['commonFabricIds','v2_fabrics','is_active=1']] as const){const fresh=p[key].filter(id=>!old?.[key].includes(id));if(!fresh.length)continue;const [raw]=await tx.query('SELECT id FROM '+table+' WHERE id IN ('+fresh.map(()=>'?').join(',')+') AND '+condition+' FOR SHARE',fresh);if(rows(raw).length!==fresh.length)throw new CustomerError(400);}
}
