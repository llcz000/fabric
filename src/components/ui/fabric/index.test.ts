import {RankingTile} from '../../product-master-v2/RankingTile';
import {GalleryTabs} from '../../product-master-v2/GalleryTabs';
import {ProductImageTabs} from '../../product-master-v2/ProductImageTabs';
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup as html} from 'react-dom/server';
import * as ui from './index';

const h=React.createElement;
test('button defaults to a non-submit action and locks during submission',()=>{
  assert.match(html(h(ui.Button,{loading:true},'保存')),/type="button".*disabled="".*aria-busy="true"/);
  assert.match(html(h(ui.IconButton,{label:'编辑'})),/aria-label="编辑"/);
  assert.match(html(h(ui.Button,{type:'submit',variant:'secondary'})),/type="submit".*data-variant="secondary"/);
});
test('field associates error and label with the same input',()=>{
  const output=html(h(ui.FormField,{label:'客户',required:true,error:'请填写',children:props=>h(ui.Input,props)}));
  const id=output.match(/for="([^"]+)"/)?.[1];assert.ok(id);
  assert.ok(output.includes('id="'+id+'"')&&output.includes('aria-describedby="'+id+'-note"'));
  assert.match(output,/aria-invalid="true"/);assert.ok(output.includes('role="alert"'));
});
test('read-only searches cannot clear values and the range has a single trigger',()=>{
  const output=html(h(ui.SearchInput,{value:'丝',readOnly:true,'aria-label':'搜索',onChange:()=>{}}));
  assert.ok(!output.includes('清空搜索'));
  const dates=html(h(ui.DateRangePicker,{value:['2026-01-01','2026-01-03'],onChange:()=>{}}));
  assert.equal(dates.match(/<button/g)?.length,1);
  assert.ok(dates.includes('2026-01-01 至 2026-01-03')&&!dates.includes('type="date"'));
});
test('a wrapped list has matching top and bottom page controls',()=>{
  const output=html(h(ui.Pagination,{page:{total:149,offset:145,limit:5},label:'列表',onPage:()=>{},summary:'149'},'末页内容'));
  assert.ok(output.indexOf('列表顶部')<output.indexOf('末页内容')&&output.indexOf('末页内容')<output.indexOf('列表底部'));
  assert.equal(output.match(/目标页码/g)?.length,2);
});
test('the catalog covers each public component exactly once and separates examples',async()=>{
  const {catalog}=await import('../../../../tools/ui-preview/fabric-ui-catalog.mjs');
  const ids=catalog.flatMap(group=>group.items.map(([id])=>id));
  assert.equal(new Set(ids).size,ids.length);
  const components=catalog.filter(group=>group.kind==='component').flatMap(group=>group.items.map(([id])=>id));
  assert.deepEqual(components.sort(),Object.keys(ui).sort());
});

test('ranking cards retain code, name, zero and large counts without changing selection state',()=>{
 for(const variant of ['standard','dashboard'] as const){
  for(const selectionCount of [0,12345]){
   const output=html(h(RankingTile,{code:'G1206',image:'thumbnail',fabricName:'人丝人棉富力绉',selectionCount,variant}));
   assert.match(output,/thumbnail.*G1206.*人丝人棉富力绉/);
   assert.equal(output.replace(/<[^>]+>/g,'').split('富力绉')[1],(variant==='dashboard'?'选样次数':'')+selectionCount+' 次');
   assert.doesNotMatch(output,/data-selected|<button/);
  }
 }
});
test('standard tabs omit hidden contents while the viewer retains original figures',()=>{
 const props={label:'图片类型',value:'detail',onChange:()=>{},items:[
  {id:'fabric',label:'面料',panel:'first-image'},{id:'detail',label:'细节',panel:'second-image'}]};
 const standard=html(h(GalleryTabs,props));
 assert.doesNotMatch(standard,/first-image/);
 assert.match(standard,/second-image/);
 const viewer=html(h(GalleryTabs,{...props,variant:'originals'}));
 assert.match(viewer,/hidden=""[^>]*>first-image/);
 assert.match(viewer,/data-image-role="detail" aria-selected="true"/);
 for(const [,id] of viewer.matchAll(/aria-controls="([^"]+)"/g))assert.ok(viewer.includes('id="'+id+'"'));
});
test('product viewer exposes counts and empty panels without resolving during render',()=>{
 const output=html(h(ProductImageTabs,{images:{fabricDisplay:[],detail:['one','two'],aiEffect:[]},
  resolveImages:async()=>{throw Error('unexpected request')}}));
 assert.match(output,/面料大图（0）.*面料细节图（2）.*效果图（0）/);
 assert.match(output,/暂无面料大图/);
 assert.equal(output.match(/role="tabpanel"/g)?.length,3);
});
