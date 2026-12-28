import {createHash} from 'node:crypto';
import type {SamplePool,SampleTx} from '../customer-samples/scanRepository';
import type {V2ProductionTarget} from '../product-master/v2ProductionTarget';
import {verifyMiniappTables} from './schemaContract';
import schema from './schema.sql';
import curationSchema from './curationSchema.sql';

const migrationId='20261129-miniapp-schema';
const curationMigrationId='20261203-miniapp-pattern-curation';
const statements=(sql:string)=>sql.trim().split(/;\s*/).filter(Boolean);
const digest=(sql:string)=>createHash('sha256').update(sql.replaceAll('\r\n','\n')).digest('hex');
const originalSha256=digest(schema);
const clearLegacyCuration=['DELETE FROM miniapp_featured_colors','DELETE FROM miniapp_exhibits'];
const curationSha256=digest(curationSchema+'\n'+clearLegacyCuration.join('\n'));
const colorMigrationId='20261228-miniapp-theme-color';
const colorSchema=`CREATE TABLE IF NOT EXISTS miniapp_theme_colors (
 theme_id BIGINT UNSIGNED PRIMARY KEY,
 background_color CHAR(7) NOT NULL,
 CONSTRAINT miniapp_color_theme FOREIGN KEY (theme_id) REFERENCES miniapp_themes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
const colorSha256=digest(colorSchema);
export const MINIAPP_SCHEMA_PLAN_SHA256=digest(originalSha256+'\n'+curationSha256+'\n'+colorSha256);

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
 async function pending(id:string,sha256:string){
  const [ledger]=await connection.query('SELECT plan_sha256,applied_at FROM fabric_v2_migration_ledger WHERE migration_id=?',[id]);
  if(!Array.isArray(ledger)||ledger.some(row=>row.plan_sha256!==sha256))throw Error('Miniapp schema plan drift');
  if(ledger[0]?.applied_at)return false;
  await connection.query('INSERT IGNORE INTO fabric_v2_migration_ledger (migration_id,plan_sha256,backup_sha256) VALUES (?,?,?)',
   [id,sha256,backupSha256]);
  return true;
 }
 const markApplied=(id:string)=>connection.query('UPDATE fabric_v2_migration_ledger SET applied_at=UTC_TIMESTAMP() WHERE migration_id=?',[id]);
 const installOriginal=await pending(migrationId,originalSha256);
 if(installOriginal){
  for(const statement of statements(schema))await connection.query(statement);
  await markApplied(migrationId);
 }
 const installCuration=await pending(curationMigrationId,curationSha256);
 if(installCuration){
  for(const statement of statements(curationSchema))await connection.query(statement);
 }
 const installColors=await pending(colorMigrationId,colorSha256);
 if(installColors)await connection.query(colorSchema);
 await verifyMiniappTables(connection);
 if(installColors)await markApplied(colorMigrationId);
 if(installCuration){
  await connection.beginTransaction();
  try{
   for(const statement of clearLegacyCuration)await connection.query(statement);
   await markApplied(curationMigrationId);
   await connection.commit();
  }catch(error){await connection.rollback();throw error;}
 }
 return {alreadyApplied:!installOriginal&&!installCuration&&!installColors,planSha256:MINIAPP_SCHEMA_PLAN_SHA256};
}
