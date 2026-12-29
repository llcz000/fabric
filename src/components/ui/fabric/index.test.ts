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
test('read-only searches cannot clear values and the date controls constrain each other',()=>{
  const output=html(h(ui.SearchInput,{value:'丝',readOnly:true,'aria-label':'搜索',onChange:()=>{}}));
  assert.ok(!output.includes('清空搜索'));
  const dates=html(h(ui.DateRangePicker,{value:['2026-01-01','2026-01-03'],onChange:()=>{}}));
  assert.ok(dates.includes('max="2026-01-03"')&&dates.includes('min="2026-01-01"'));
});
test('all public components have an entry in the desktop gallery',async()=>{
  const {readFileSync}=await import('node:fs');
  const gallery=readFileSync('tools/ui-preview/fabric-ui.tsx','utf8');
  for(const key of Object.keys(ui))assert.ok(gallery.includes("['"+key+"',"),key);
});
