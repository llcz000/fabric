import {lockCustomerSessionAccess,sampleSessionScope} from '../customers/sessionBridge';
import {CustomerError} from '../customers/model';
import type {AppPrincipal} from '../access/types';
import type {SamplePool} from './scanRepository';
import {lockSelectionAccess,SampleSessionManualError} from './sessionManual';

export class SampleSessionRemoveError extends Error{
 constructor(readonly status:400|403|404|409){super('Sample selection unavailable');this.name='SampleSessionRemoveError';}
}
export interface SampleSessionRemoval{
 sessionId:string;itemId:string;productId:string;removed:true;
}
/** Card selection is global to the session, not the current product page. */
export async function removeSampleSessionCards(pool:SamplePool,actor:AppPrincipal,sessionId:string,cardIds:unknown):Promise<{sessionId:string;removedCount:number}>{
 if(!validId(sessionId)||!Array.isArray(cardIds)||!cardIds.length||cardIds.length>1000||!cardIds.every(validId)||new Set(cardIds).size!==cardIds.length)throw new SampleSessionRemoveError(400);
 const tx=await pool.getConnection();let began=false;
 try{
  await tx.beginTransaction();began=true;await lockSelectionAccess(tx,actor,sessionId,true);
  const slots=cardIds.map(()=>'?').join(',');
  const [cards]=await tx.query('SELECT card_id FROM customer_sample_selected_cards WHERE session_id=? AND card_id IN ('+slots+') ORDER BY card_id FOR SHARE',[sessionId,...cardIds]);
  const known=new Set(rows(cards).map(card=>dbId(card.card_id)));if(known.size!==cardIds.length||cardIds.some(id=>!known.has(id)))throw new SampleSessionRemoveError(404);
  const [raw]=await tx.query('SELECT i.id,i.product_id FROM customer_sample_items i WHERE i.session_id=? AND i.removed_at IS NULL AND ('+
   'EXISTS (SELECT 1 FROM customer_sample_item_sources src WHERE src.session_id=i.session_id AND src.product_id=i.product_id AND src.card_id IN ('+slots+')) OR '+
   'EXISTS (SELECT 1 FROM customer_sample_manual_events e WHERE e.session_id=i.session_id AND e.product_id=i.product_id AND e.card_id IN ('+slots+'))) ORDER BY i.id FOR UPDATE',[sessionId,...cardIds,...cardIds]);
  const found=rows(raw);if(new Set(found.map(i=>dbId(i.id))).size!==found.length)throw new SampleSessionRemoveError(409);
  for(const item of found){
   const itemId=dbId(item.id);dbId(item.product_id);
   const [updated]=await tx.query('UPDATE customer_sample_items SET removed_at=UTC_TIMESTAMP(),removed_by_user_id=? WHERE session_id=? AND id=? AND removed_at IS NULL',[actor.userId,sessionId,itemId]);requireOneWrite(updated);
   const [event]=await tx.query('INSERT INTO customer_sample_item_removal_events (session_id,product_id,actor_user_id,removed_at) SELECT session_id,product_id,removed_by_user_id,removed_at FROM customer_sample_items WHERE session_id=? AND id=?',[sessionId,itemId]);requireOneWrite(event);
  }
  await tx.commit();began=false;return {sessionId,removedCount:found.length};
 }catch(error){if(began)await tx.rollback();
  if(error instanceof CustomerError)throw new SampleSessionRemoveError(error.status===503?409:error.status);if(error instanceof SampleSessionManualError)throw new SampleSessionRemoveError(error.status);throw error;}finally{tx.release();}
}
/** Explicit item identities only: selecting one product must not remove its card siblings. */
export async function removeSampleSessionItems(pool:SamplePool,actor:AppPrincipal,sessionId:string,itemIds:unknown,withUndo=false):Promise<{sessionId:string;removedCount:number;eventIds?:string[]}>{
 if(!validId(sessionId)||!Array.isArray(itemIds)||!itemIds.length||itemIds.length>1000||!itemIds.every(validId)||new Set(itemIds).size!==itemIds.length)throw new SampleSessionRemoveError(400);
 const tx=await pool.getConnection();let began=false;
 try{
  await tx.beginTransaction();began=true;await lockSelectionAccess(tx,actor,sessionId,true);
  const [raw]=await tx.query('SELECT i.id,i.product_id FROM customer_sample_items i WHERE i.session_id=? AND i.removed_at IS NULL AND i.id IN ('+itemIds.map(()=>'?').join(',')+') ORDER BY i.id FOR UPDATE',[sessionId,...itemIds]);
  const found=rows(raw),known=new Set(found.map(item=>dbId(item.id)));
  if(found.length!==itemIds.length||known.size!==itemIds.length||itemIds.some(id=>!known.has(id)))throw new SampleSessionRemoveError(404);
  const eventIds:string[]=[];
  for(const item of found){
   const itemId=dbId(item.id);dbId(item.product_id);
   const [updated]=await tx.query('UPDATE customer_sample_items SET removed_at=UTC_TIMESTAMP(),removed_by_user_id=? WHERE session_id=? AND id=? AND removed_at IS NULL',[actor.userId,sessionId,itemId]);requireOneWrite(updated);
   const [event]=await tx.query('INSERT INTO customer_sample_item_removal_events (session_id,product_id,actor_user_id,removed_at) SELECT session_id,product_id,removed_by_user_id,removed_at FROM customer_sample_items WHERE session_id=? AND id=?',[sessionId,itemId]);requireOneWrite(event);
   if(withUndo)eventIds.push(dbId((event as {insertId:unknown}).insertId));
  }
  await tx.commit();began=false;return {sessionId,removedCount:found.length,...(withUndo?{eventIds}:{})};
 }catch(error){if(began)await tx.rollback();
  if(error instanceof CustomerError)throw new SampleSessionRemoveError(error.status===503?409:error.status);if(error instanceof SampleSessionManualError)throw new SampleSessionRemoveError(error.status);throw error;}finally{tx.release();}
}
/** Undo only this actor's latest removal of each product, preserving its original sources. */
export async function undoSampleSessionRemoval(pool:SamplePool,actor:AppPrincipal,sessionId:string,eventIds:unknown){
 if(!validId(sessionId)||!Array.isArray(eventIds)||!eventIds.length||eventIds.length>1000||!eventIds.every(validId)||new Set(eventIds).size!==eventIds.length)throw new SampleSessionRemoveError(400);
 const tx=await pool.getConnection();let began=false;
 try{
  await tx.beginTransaction();began=true;await lockSelectionAccess(tx,actor,sessionId,true);
  const [raw]=await tx.query(`SELECT i.id FROM customer_sample_item_removal_events e
   JOIN customer_sample_items i ON i.session_id=e.session_id AND i.product_id=e.product_id
   WHERE e.session_id=? AND e.actor_user_id=? AND e.id IN (${eventIds.map(()=>'?').join(',')})
   AND i.removed_at=e.removed_at AND i.removed_by_user_id=e.actor_user_id
   AND NOT EXISTS (SELECT 1 FROM customer_sample_item_removal_events newer
    WHERE newer.session_id=e.session_id AND newer.product_id=e.product_id AND newer.id>e.id)
   ORDER BY i.id FOR UPDATE`,[sessionId,actor.userId,...eventIds]);
  const ids=rows(raw).map(item=>dbId(item.id));
  if(ids.length!==eventIds.length||new Set(ids).size!==ids.length)throw new SampleSessionRemoveError(409);
  for(const id of ids){
   const [restored]=await tx.query('UPDATE customer_sample_items SET removed_at=NULL,removed_by_user_id=NULL WHERE session_id=? AND id=? AND removed_at IS NOT NULL',[sessionId,id]);
   requireOneWrite(restored);
  }
  await tx.commit();began=false;return {sessionId,restoredCount:ids.length};
 }catch(error){if(began)await tx.rollback();
  if(error instanceof SampleSessionManualError)throw new SampleSessionRemoveError(error.status);throw error;}finally{tx.release();}
}
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[1-9]\d{0,19}$/.test(value)&&BigInt(value)<=18446744073709551615n;
type Row=Record<string,unknown>;
function rows(raw:unknown):Row[]{
 if(!Array.isArray(raw)||raw.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw new SampleSessionRemoveError(409);
 return raw as Row[];
}
function dbId(raw:unknown):string{
 if(typeof raw==='number'&&!Number.isSafeInteger(raw))throw new SampleSessionRemoveError(409);
 const value=String(raw);if(!validId(value))throw new SampleSessionRemoveError(409);return value;
}
function requireOneWrite(raw:unknown):void{
 if(!raw||typeof raw!=='object'||(raw as {affectedRows?:unknown}).affectedRows!==1)throw new SampleSessionRemoveError(409);
}
/** Soft removal only. Lock order matches scan: current user/login -> session -> grant -> item.
 * The session lock serializes remove/rescan; source rows and first selection stay intact.
 * Removal events are append-only: restoration never updates or deletes their history.
 */
export async function removeSampleSessionItem(
 pool:SamplePool,actor:AppPrincipal,sessionId:string,itemId:string
):Promise<SampleSessionRemoval>{
 if(!actor||(actor.role!=='sales'&&actor.role!=='admin')||!validId(actor.userId)||!validId(actor.sessionId))throw new SampleSessionRemoveError(403);
 if(!validId(sessionId)||!validId(itemId))throw new SampleSessionRemoveError(400);
 const tx=await pool.getConnection();let began=false;
 try{
  await tx.beginTransaction();began=true;
  const [userRaw]=await tx.query('SELECT id,role,is_active FROM v2_access_users WHERE id=? FOR SHARE',[actor.userId]);
  const user=rows(userRaw)[0];
  if(!user||user.role!==actor.role||Number(user.is_active)!==1)throw new SampleSessionRemoveError(403);
  const [loginRaw]=await tx.query('SELECT id FROM v2_access_sessions WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR SHARE',[actor.sessionId,actor.userId]);
  if(rows(loginRaw).length!==1)throw new SampleSessionRemoveError(403);
  const customer=await lockCustomerSessionAccess(tx,actor,sessionId,true);
  const [sessionRaw]=await tx.query('SELECT id FROM customer_sample_sessions WHERE id=? AND deleted_at IS NULL FOR UPDATE',[sessionId]);
  const session=rows(sessionRaw)[0];if(!session)throw new SampleSessionRemoveError(404);
  if(!customer){const [grantRaw]=await tx.query('SELECT can_manage FROM customer_sample_session_access WHERE session_id=? AND user_id=? AND can_manage=1 FOR UPDATE',[sessionId,actor.userId]);
  const grant=rows(grantRaw);if(grant.length!==1||Number(grant[0].can_manage)!==1)throw new SampleSessionRemoveError(404);}
  const [itemRaw]=await tx.query('SELECT id,product_id,removed_at,removed_by_user_id FROM customer_sample_items WHERE session_id=? AND id=? FOR UPDATE',[sessionId,itemId]);
  const selected=rows(itemRaw);if(selected.length===0)throw new SampleSessionRemoveError(404);
  const item=selected[0];if(selected.length!==1||dbId(item.id)!==itemId)throw new SampleSessionRemoveError(409);
  // Missing targets remain 404; only a granted caller with an existing item
  // can learn that this session is read-only.
  
  const productId=dbId(item.product_id);
  if(!Object.hasOwn(item,'removed_at')||!Object.hasOwn(item,'removed_by_user_id')||
   (item.removed_at===null)!==(item.removed_by_user_id===null))throw new SampleSessionRemoveError(409);
  if(item.removed_at===null){
   const [updated]=await tx.query('UPDATE customer_sample_items SET removed_at=UTC_TIMESTAMP(),removed_by_user_id=? WHERE session_id=? AND id=? AND removed_at IS NULL',[actor.userId,sessionId,itemId]);
   requireOneWrite(updated);
   // Copy the exact removal timestamp/actor; no attribute snapshots or source rewrites.
   const [inserted]=await tx.query('INSERT INTO customer_sample_item_removal_events (session_id,product_id,actor_user_id,removed_at) '+
    'SELECT session_id,product_id,removed_by_user_id,removed_at FROM customer_sample_items WHERE session_id=? AND id=?',[sessionId,itemId]);
   requireOneWrite(inserted);
  }else dbId(item.removed_by_user_id);
  await tx.commit();began=false;
  return {sessionId,itemId,productId,removed:true};
 }catch(error){if(began)await tx.rollback();
  if(error instanceof CustomerError)throw new SampleSessionRemoveError(error.status===503?409:error.status);throw error;}finally{tx.release();}
}
