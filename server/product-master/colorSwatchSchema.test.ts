import assert from 'node:assert/strict';
import test from 'node:test';
import {initializeColorSwatchSchema,migrateColorSwatch} from './colorSwatchSchema';
import type {V2ProductionTarget} from './v2ProductionTarget';

test('color swatch schema is additive, repeatable and refuses drift or missing backup',async()=>{
 let type='',alters=0;
 const db={async query(sql:string):Promise<[unknown,unknown]>{
  if(sql.includes('INFORMATION_SCHEMA.COLUMNS'))return [type?[{COLUMN_TYPE:type,IS_NULLABLE:'YES'}]:[],[]];
  assert.equal(sql,'ALTER TABLE shared_tags ADD COLUMN color_hex CHAR(7) NULL');
  alters++;type='char(7)';return [[],[]];
 }};
 await assert.rejects(migrateColorSwatch(db,{} as V2ProductionTarget,''),/backup/);
 await initializeColorSwatchSchema(db);await initializeColorSwatchSchema(db);
 type='varchar(7)';await assert.rejects(initializeColorSwatchSchema(db),/drift/);
 assert.equal(alters,1);
});
