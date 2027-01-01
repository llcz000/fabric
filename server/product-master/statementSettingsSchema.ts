import {createHash} from 'node:crypto';
import type {V2ProductionTarget} from './v2ProductionTarget';
interface Db{query(sql:string,args?:unknown[]):Promise<[unknown,unknown]>}
const SQL='ALTER TABLE company_config ADD COLUMN statement_settings JSON NULL';
export const STATEMENT_SETTINGS_PLAN_SHA256=createHash('sha256').update(SQL).digest('hex');
async function columns(db:Db){
 const [raw]=await db.query("SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='company_config' AND COLUMN_NAME='statement_settings'");
 if(!Array.isArray(raw))throw Error('Statement settings metadata unavailable');return raw as Record<string,unknown>[];
}
export async function verifyStatementSettingsSchema(db:Db){
 const found=await columns(db);
 if(found.length!==1||found[0].COLUMN_TYPE!=='json'||found[0].IS_NULLABLE!=='YES')throw Error('Statement settings schema drift');
}
/** Test/rehearsal initializer; production goes through pinned migration and a verified backup. */
export async function initializeStatementSettingsSchema(db:Db){
 const found=await columns(db);
 if(!found.length)await db.query(SQL);
 await verifyStatementSettingsSchema(db);
}
export async function migrateStatementSettings(db:Db&{getConnection?():Promise<Db&{release():void}>},target:V2ProductionTarget,backupSha256:string):Promise<{alreadyApplied:boolean;planSha256:string}>{
 if(db.getConnection){const conn=await db.getConnection();try{return await migrateStatementSettings(conn,target,backupSha256);}finally{conn.release();}}
 if(!/^[a-f0-9]{64}$/.test(backupSha256))throw Error('Verified backup required');
 const [raw]=await db.query('SELECT DATABASE() AS database_name,@@server_uuid AS server_uuid');
 const identity=raw as Record<string,unknown>[];
 if(identity.length!==1||identity[0].database_name!==target.database||identity[0].server_uuid!==target.serverUuid)throw Error('Statement settings target mismatch');
 const lock='fabric-v2:'+target.database,[held]=await db.query('SELECT GET_LOCK(?,0) AS acquired',[lock]);
 if(Number((held as any[])[0]?.acquired)!==1)throw Error('Statement settings migration lock unavailable');
 try{
  const migration='20270101-statement-settings',[ledger]=await db.query('SELECT plan_sha256,applied_at FROM fabric_v2_migration_ledger WHERE migration_id=?',[migration]);
  const rows=ledger as Record<string,unknown>[];
  if(rows.length&&rows[0].plan_sha256!==STATEMENT_SETTINGS_PLAN_SHA256)throw Error('Statement settings migration plan drift');
  if(rows[0]?.applied_at){await verifyStatementSettingsSchema(db);return {alreadyApplied:true,planSha256:STATEMENT_SETTINGS_PLAN_SHA256};}
  await db.query('INSERT IGNORE INTO fabric_v2_migration_ledger(migration_id,plan_sha256,backup_sha256) VALUES(?,?,?)',[migration,STATEMENT_SETTINGS_PLAN_SHA256,backupSha256]);
  await initializeStatementSettingsSchema(db);
  await db.query('UPDATE fabric_v2_migration_ledger SET applied_at=UTC_TIMESTAMP() WHERE migration_id=?',[migration]);
  return {alreadyApplied:false,planSha256:STATEMENT_SETTINGS_PLAN_SHA256};
 }finally{await db.query('SELECT RELEASE_LOCK(?)',[lock]);}
}
