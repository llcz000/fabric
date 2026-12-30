import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {TagMultiSelect,SegmentedControl,ImageManager,DataTable,FilterBar,BatchActions,TileGrid,StatCard,ChoiceDialog,DetailDrawer,EditForm} from './Workspace';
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
