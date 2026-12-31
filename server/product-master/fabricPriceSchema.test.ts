import assert from 'node:assert/strict';
import test from 'node:test';
import {initializeFabricPriceSchema,migrateFabricPrice} from './fabricPriceSchema';
import type {V2ProductionTarget} from './v2ProductionTarget';

test('fabric price schema is additive, repeatable and refuses drift or missing backup',async()=>{
 let type='',alters=0;
 const db={async query(sql:string):Promise<[unknown,unknown]>{
  if(sql.includes('INFORMATION_SCHEMA.COLUMNS'))return [type?[{COLUMN_TYPE:type,IS_NULLABLE:'YES'}]:[],[]];
  assert.equal(sql,'ALTER TABLE v2_fabrics ADD COLUMN price DECIMAL(12,2) NULL');
  alters++;type='decimal(12,2)';return [[],[]];
 }};
 await assert.rejects(migrateFabricPrice(db,{} as V2ProductionTarget,''),/backup/);
 await initializeFabricPriceSchema(db);await initializeFabricPriceSchema(db);
 type='varchar(7)';await assert.rejects(initializeFabricPriceSchema(db),/drift/);
 assert.equal(alters,1);
});
