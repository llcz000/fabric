import {createHash} from 'node:crypto';
import type {SamplePool,SampleTx} from '../customer-samples/scanRepository';
import type {V2ProductionTarget} from '../product-master/v2ProductionTarget';
import {verifyMiniappTables} from './schemaContract';
import schema from './schema.sql';

const migrationId='20261129-miniapp-schema';
const statements=schema.trim().split(/;\s*/).filter(Boolean);
export const MINIAPP_SCHEMA_PLAN_SHA256=createHash('sha256').update(schema.replaceAll('\r\n','\n')).digest('hex');

export async function migrateMiniappSchema(pool:SamplePool,target:V2ProductionTarget,backupSha256:string){
 if(!/^[a-f0-9]{64}$/.test(backupSha256))throw Error('Verified backup required');
 const connection=await pool.getConnection();
 try{
  const [identity]=await connection.query('SELECT DATABASE() AS database_name,@@server_uuid AS server_uuid');
  if(!Array.isArray(identity)||identity.length!==1||identity[0].database_name!==target.database||identity[0].server_uuid!==target.serverUuid)
   throw Error('Miniapp schema target mismatch');
  const lock='fabric-v2:'+target.database;
  const [held]=await connection.query('SELECT GET_LOCK(?,0) AS acquired',[lock]);
  if(!Array.isArray(held)||Number(held[0]?.acquired)!==1)throw Error('Miniapp schema migration lock unavailable');
  try{
   return await applySchema(connection,backupSha256);
  }finally{
   await connection.query('SELECT RELEASE_LOCK(?)',[lock]);
  }
 }finally{
  connection.release();
 }
}

async function applySchema(connection:SampleTx,backupSha256:string){
 const [ledger]=await connection.query('SELECT plan_sha256,applied_at FROM fabric_v2_migration_ledger WHERE migration_id=?',[migrationId]);
 if(!Array.isArray(ledger)||ledger.some(row=>row.plan_sha256!==MINIAPP_SCHEMA_PLAN_SHA256))throw Error('Miniapp schema plan drift');
 const alreadyApplied=Boolean(ledger[0]?.applied_at);
 if(!alreadyApplied){
  await connection.query('INSERT IGNORE INTO fabric_v2_migration_ledger (migration_id,plan_sha256,backup_sha256) VALUES (?,?,?)',
   [migrationId,MINIAPP_SCHEMA_PLAN_SHA256,backupSha256]);
  for(const statement of statements)await connection.query(statement);
 }
 await verifyMiniappTables(connection);
 if(!alreadyApplied)await connection.query('UPDATE fabric_v2_migration_ledger SET applied_at=UTC_TIMESTAMP() WHERE migration_id=?',[migrationId]);
 return {alreadyApplied,planSha256:MINIAPP_SCHEMA_PLAN_SHA256};
}
