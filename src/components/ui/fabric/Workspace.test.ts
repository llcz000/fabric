import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {RadioGroup,Disclosure,DetailGroup,TagMultiSelect,SegmentedControl,ImageManager,DataTable,FilterBar,BatchActions,TileGrid,StatCard,ChoiceDialog,DetailDrawer,EditForm} from './Workspace';
import {SearchInput} from './index';

const h=React.createElement;
test('controlled tags keep selected archived values removable, and lock new choices at ten',()=>{
 const items=Array.from({length:11},(_,i)=>({name:'标签'+i,selected:i<10,archived:i===0}));
 const html=render(h(TagMultiSelect,{label:'题材',items,onToggle:()=>true}));
 assert.equal(html.match(/aria-pressed="true"/g)?.length,10);
 assert.match(html,/aria-pressed="false"[^>]*disabled=""/);
 assert.doesNotMatch(html,/aria-pressed="true" disabled/);
 assert.match(html,/已选满 10 项/);
});
test('view buttons are explicit and tables, filters and editors retain native form semantics',()=>{
 const html=render(h(SegmentedControl,{items:[{value:'1',label:'列表'},{value:'2',label:'平铺'}],value:'1',label:'切换',onChange:()=>{}}));
 assert.equal(html.match(/aria-pressed="true"/g)?.length,1);
 assert.equal(html.match(/type="button"/g)?.length,2);
 assert.match(render(h(FilterBar,{as:'form',role:'search'})),/^<form /);
 assert.match(render(h(SearchInput,{embedded:true,value:'G02','aria-label':'搜索',onChange:()=>{}})),/type="search"/);
 assert.match(render(h(DataTable,{})),/^<table /);
 assert.match(render(h(TileGrid,{})),/^<ul /);
 assert.match(render(h(EditForm,{})),/^<form /);
 assert.match(render(h(BatchActions,{})),/role="group"/);
 assert.match(render(h(ChoiceDialog,{})),/aria-modal="true"/);
 assert.match(render(h(DetailDrawer,{})),/^<dialog /);
 assert.match(render(h(StatCard,{})),/^<article /);
});
test('image movement respects draft order, bounds and read-only mode',()=>{
 const moves:number[][]=[];
 for(const disabled of [true,false])render(h(ImageManager,{ids:['a','b'],disabled,onMove:(a,b)=>moves.push([a,b]),
  children:(id,i,{moveKey})=>{moveKey({key:'ArrowLeft',preventDefault(){}} as React.KeyboardEvent);return String(id);}}));
 assert.deepEqual(moves,[[1,0]]);
});

test('sampling controls use native groups, collapsible content and aligned values',()=>{
 const group=render(h(RadioGroup,{label:'方式',value:'a',onChange:()=>{},options:[{label:'已有',value:'a'},{label:'新建',value:'b',disabled:true}]}));
 assert.equal(group.match(/type="radio"/g)?.length,2);
 assert.match(group,/checked=""/);assert.match(group,/disabled=""/);
 assert.match(render(h(Disclosure,{summary:'已选作品',open:true},'内容')),/<details[^>]* open=""><summary>已选作品/);
 const details=render(h(DetailGroup,{title:'信息',items:[{label:'数量',value:0},{label:'备注'}]}));
 assert.match(details,/<h3>信息<\/h3>/);assert.match(details,/<dd>0<\/dd>/);assert.match(details,/<dd>—<\/dd>/);
});

test('tag fields share counters and reserve the picker for colors',()=>{
 for(const field of ['topic','color'] as const){
  const html=render(h(TagMultiSelect,{label:'标签',field,items:[{name:'自定义',selected:true,removable:true}],onToggle:()=>true,onRemove:()=>{}}));
  assert.match(html,/1 \/ 10/);
  assert.equal(html.includes('type="color"'),field==='color');
  assert.ok(html.includes('移除自定义'+(field==='color'?'颜色':'题材')));
 }
});
