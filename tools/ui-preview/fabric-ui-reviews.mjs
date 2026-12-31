import {catalog} from './fabric-ui-catalog.mjs';

// Desktop sign-off 2026-12-30. Freeze the reviewed versions independently of live revisions.
const approved=new Map([
 ['ColorFilter',4],['RowActions',2], // Desktop sign-off 2026-12-31

 ...'Button IconButton Tooltip Input SearchInput Select Checkbox Textarea FormField DateRangePicker Dialog Drawer Tabs Pagination Badge Empty Skeleton CustomerPicker Tokens RankingTile GalleryTabs SamplePatternThumbnail PatternPreview FabricSearchSelect BatchActions Toast StatCard RadioGroup Disclosure'.split(' ').map(id=>[id,1]),
 ...'PatternTile SampleProductTile ProductPatternTile DataTable FilterBar ConfirmDialog ActionMenu SegmentedControl DetailGroup'.split(' ').map(id=>[id,2]),
 ...'ImageUploadField TagMultiSelect ImageManager'.split(' ').map(id=>[id,3]),
]);
export const approvedVersion=id=>approved.get(id);
// Bump only affected entries on a visible or behavioral change, including shared dependencies.
const revisions=new Map([
 ['PatternTile',2],['SampleProductTile',2],['ProductPatternTile',2],['ImageUploadField',3],
 ['TagMultiSelect',3],['ColorFilter',4],['DataTable',2],['FilterBar',2],['ConfirmDialog',2],
 ['DetailGroup',2],['ActionMenu',2],['SegmentedControl',2],['ImageManager',3],['RowActions',2],
]);
export const revision=id=>revisions.get(id)??1;
export const ids=catalog.flatMap(group=>group.items.map(([id])=>id));

export function normalize(raw){
 const book={};
 for(const id of ids){
  const value=raw?.[id];
  if(!value||!['','通过','需调整'].includes(value.state)||typeof value.note!=='string')continue;
  book[id]={state:value.state,note:value.note,version:Number.isSafeInteger(value.version)?value.version:1};
 }
 return book;
}
export function effective(book,id,current=revision(id)){
 const record=book[id]??{state:approved.has(id)?'通过':'',note:'',version:approvedVersion(id)??1};
 if(['DetailGroup','TagMultiSelect','ColorFilter','RowActions'].includes(id)&&record.version<current&&approvedVersion(id)===current)return '通过';
 if(record.version!==current&&record.state)return '修改后待复验';
 return record.state||(approved.has(id)||book[id]?.version>1?'待验收':'新增待验收');
}
