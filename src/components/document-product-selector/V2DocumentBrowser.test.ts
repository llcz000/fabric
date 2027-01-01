import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {V2DocumentBrowser,DocumentSearchResults} from './V2DocumentBrowser';
import {documentResourceUrl,type DocumentSearchState} from './documentSearchModel';
import type {CompanyProfile} from '../../types';
test('query workspace renders distinct labeled filters, server paging and role scope',()=>{
 const html=renderToStaticMarkup(React.createElement(V2DocumentBrowser,{apiFetch:fetch,role:'sales',companyProfile:{} as CompanyProfile}));
 for(const label of ['单据查询','生成对账单','客户','货号','品名','单据类型','日期范围','选择日期范围','结清状态','查询','清除筛选','仅查看本人单据'])assert(html.includes(label),label);
 assert(!/更多筛选|搜索色号/.test(html));
 assert(!html.includes('ownerId'));
 assert.equal(html.match(/class="dq-search"/g)?.length,3);
 assert.equal(html.match(/type="search"[^>]+autocomplete="off"/gi)?.length,3);
 assert.equal(html.match(/class="dq-calendar"/g)?.length,1);
 assert(!html.includes('type="date"'));
});
test('STATS-01 ranking hands off product name into query filter without client owner',()=>{
 const html=renderToStaticMarkup(React.createElement(V2DocumentBrowser,{
  apiFetch:fetch,role:'sales',companyProfile:{} as CompanyProfile,initialFilters:{productName:'棉麻布'}
 }));
 assert.match(html,/name="productName"[^>]*value="棉麻布"/);
 assert(!html.includes('ownerId'));
});
const ready:DocumentSearchState={loading:false,error:'',page:{total:1,limit:20,offset:0,items:[{
 id:'47',orderNo:'XS047',date:'2026-10-16',receivingUnit:'测试客户',type:'bulk',totalMeters:30,totalPieces:3,totalAmount:600,settled:false
}]},totals:{matchingLineCount:1,metersTotal:10,piecesTotal:1,amountTotal:200}};
const noop=()=>{};
test('QUERY-03 filtered figures keep whole document values visible',()=>{
 const state=structuredClone(ready);
 state.page!.items[0].matched={meters:10,pieces:1,amount:200};
 const html=renderToStaticMarkup(React.createElement(DocumentSearchResults,{state,filtered:true,expanded:null,onToggle:noop,onEdit:noop,onPreview:noop}));
 for(const text of ['命中金额','200.00','整单 ¥ 600.00','整单 30.00','命中匹数'])assert(html.includes(text),text);
});
test('query results distinguish matching totals from whole-order fields and expose existing edit/preview',()=>{
 const html=renderToStaticMarkup(React.createElement(DocumentSearchResults,{state:ready,expanded:null,onToggle:noop,onEdit:noop,onPreview:noop}));
 for(const label of ['整单金额','600.00','查看单据 XS047','编辑单据','预览 / Excel','XS047'])assert(html.includes(label),label);
 assert(!html.includes('平均单价'));
});
test('query failure/loading clears private results; empty response has explicit no-match feedback',()=>{
 for(const state of [{...ready,loading:true,page:null,totals:null},{...ready,error:'登录已失效',page:null,totals:null},
  {...ready,page:{...ready.page!,total:0,items:[]}}]){
  const html=renderToStaticMarkup(React.createElement(DocumentSearchResults,{state,expanded:null,onToggle:noop,onEdit:noop,onPreview:noop}));
  assert(!html.includes('XS047'));assert(!html.includes('测试客户'));
  if(state.error)assert(html.includes('role="alert"'));
  if(state.page?.total===0)assert(html.includes('没有符合条件的单据'));
 }
});
test('editing and printing share the actual V2 collection route without duplicate documents segments',()=>{
 assert.equal(documentResourceUrl(),'/api/v2/documents');
 assert.equal(documentResourceUrl('47'),'/api/v2/documents/47');
 assert.throws(()=>documentResourceUrl('../47'));
});

test('user layout correction keeps date first, splits type, uses named icon actions and shows saved sales deduction',()=>{
 const state=structuredClone(ready);(state.page!.items[0] as any).deductionMeters=1.25;
 const html=renderToStaticMarkup(React.createElement(DocumentSearchResults,{state,expanded:'47',onToggle:noop,onEdit:noop,onPreview:noop,onCopy:noop,onDelete:noop}));
 const headings=[...html.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map(m=>m[1].replace(/<[^>]*>/g,''));
 assert.deepEqual(headings.slice(0,4),['开单日期','单据编号','类型','客户']);
 assert(html.includes('扣损 1.25'));assert(!html.includes('展开命中明细'));
 for(const name of ['更多操作','编辑单据','预览 / Excel'])assert(html.includes('aria-label="'+name+'"'));
 assert(!html.includes('>编辑单据</button>'));assert(!html.includes('单据编号 / 类型'));
});

test('QUERY-02 order numbers open details without a clipboard action, and each type has a distinct label',()=>{
 for(const [type,label] of [['sample','样布码单'],['bulk','大货码单'],['deposit','定金单']] as const){
  const state=structuredClone(ready);
  state.page!.items[0].type=type;
  const html=renderToStaticMarkup(React.createElement(DocumentSearchResults,{state,expanded:null,onToggle:noop,onEdit:noop,onPreview:noop}));
  assert(html.includes('class="dq-type dq-type-'+type+'">'+label+'</span>'));
  assert(html.includes('查看单据 XS047'));
  assert(!html.includes('复制单号'));
 }
});

test('one permitted secondary row action is offered directly and two remain in more',()=>{
 const props={state:ready,expanded:null,onToggle:noop,onEdit:noop,onPreview:noop};
 for(const [extra,name] of [[{onCopy:noop},'复制为新单'],[{onDelete:noop},'确认删除']] as const){
  const html=renderToStaticMarkup(React.createElement(DocumentSearchResults,{...props,...extra}));
  assert(html.includes('aria-label="'+name+'"'));assert(!html.includes('aria-haspopup="menu"'));
 }
 const both=renderToStaticMarkup(React.createElement(DocumentSearchResults,{...props,onCopy:noop,onDelete:noop}));
 assert(both.includes('aria-haspopup="menu"'));
});
