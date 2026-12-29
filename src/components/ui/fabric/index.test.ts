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
