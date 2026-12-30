import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SampleSelectionPanel,sortSelectionByFabric,type SampleSelectionPanelProps} from './SampleSelectionPanel';
import {SampleSelectionWorkspaceV2} from './SampleSelectionWorkspaceV2';
import type {SampleSessionPage} from '../../../server/customer-samples/sessionRead';

const page:SampleSessionPage={
 session:{id:'51',customerReference:'客户A'},
 total:1,selectedCardCount:1,limit:20,offset:0,
 items:[{id:'61',productId:'81',
  current:{productNo:'0012-1-F018',patternNo:'0012',colorwayNo:1,fabricNo:'F018',
   fabricName:'最新丝绸',composition:'真丝100%',weightValue:'18',weightUnit:'gsm',widthCm:'145'},
  sources:[{cardId:'12',cardNo:'0012-F018',retired:false,firstScanEventId:'42'},
   {cardId:'13',cardNo:'0012-F019',retired:true,firstScanEventId:'43'}]}]
};
const props:SampleSelectionPanelProps={sessionId:'51',initialPage:page,
 load:async()=>page,remove:async()=>{},removeItems:async()=>({removedCount:1}),onRescan:()=>{}};

test('grid orders the whole selection by fabric before slicing, preserving ties and original rows',()=>{
 const groups=['真丝',' ','棉10',' 真丝 ','棉2','棉2'].map((fabricName,index)=>({
  id:String(index),cardNo:String(index),retired:false,
  items:[{...page.items[0],current:{...page.items[0].current,fabricName}}]
 }));
 const sorted=sortSelectionByFabric(groups);
 assert.deepEqual(sorted.map(row=>row.id),['4','5','2','0','3','1']);
 assert.equal(sorted[0],groups[4]);
 assert.deepEqual(groups.map(row=>row.id),['0','1','2','3','4','5']);
 const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,readOnly:true}));
 assert.match(html,/aria-label="平铺排序".*selected="">默认排序.*按品名排序/);
});

test('each selected product has one independently keyed checkbox and only one removal entry',()=>{
 const rows={...page,total:2,items:[page.items[0],{...page.items[0],id:'62',productId:'82',current:{...page.items[0].current,productNo:'0012-2-F018',colorwayNo:2}}]};
 const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,initialPage:rows,removeItems:async()=>({removedCount:1})}));
 assert(html.includes('勾选配色'));assert(html.includes('data-removing="false"'));
 assert.equal((html.match(/data-selection-item=/g)??[]).length,2);
 assert(!html.includes('移除该款'));assert(!html.includes('移除所选色卡'));assert(!html.includes('批量移除'));assert(!html.includes('>操作<'));
 const view=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,readOnly:true,removeItems:async()=>({removedCount:1})}));assert(!view.includes('批量移除'));assert(!view.includes('type="checkbox"'));
});
test('B3 selected items display the label and associated card without valid badge',()=>{
 const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,props));
 assert(html.includes('0012-1'));assert(html.includes('已选配色平铺'));
 assert(html.includes('0012-F018'));assert(html.includes('已失效'));
 assert(html.includes('平铺'));assert(html.includes('列表'));
 assert(html.includes('0012-1-F018'));assert(html.includes('最新丝绸'));
 assert(!html.includes('>有效<'));
 assert(html.includes('移除'));
});
test('legacy closed session remains editable when the caller has write permission',()=>{
 const legacyPage={...page,session:{...page.session,status:'closed'}};
 const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,initialPage:legacyPage}));
 assert(!html.includes('已结束'));assert(!html.includes('批量移除'));assert(html.includes('勾选配色'));
});
test('B3 empty response does not fabricate selection records or reveal customer name from another page',()=>{
 const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,initialPage:{...page,items:[],total:0,selectedCardCount:0}}));
 assert(html.includes('暂无已选配色'));assert(!html.includes('最新丝绸'));
});
test('B3 authenticated workspace composes the real client adapter and current selection data',()=>{
 const html=renderToStaticMarkup(React.createElement(SampleSelectionWorkspaceV2,{sessionId:'51',apiFetch:async()=>new Response('{}'),initialPage:page}));
 assert(html.includes('已选配色平铺'));assert(html.includes('0012-F018'));
});

test('selected details display direct colorway tiles by default and preserve source history',()=>{const rows={...page,total:2,items:[page.items[0],{...page.items[0],id:'62',productId:'82',current:{...page.items[0].current,productNo:'0012-2-F018',colorwayNo:2}}]};const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,initialPage:rows}));assert(html.includes('已选配色平铺'));assert(html.includes('暂无图片'));assert.equal((html.match(/data-selection-item=/g)??[]).length,2);assert(html.includes('0012-F019'));assert(html.includes('已失效'));});

test('details expose a read-only compatible whole-session Excel export',()=>{
 const html=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,onExport:async()=>{}}));
 assert(html.includes('导出 Excel'));
 const read=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,readOnly:true,onExport:async()=>{}}));assert(read.includes('导出 Excel'));assert(!read.includes('批量移除'));
 const empty=renderToStaticMarkup(React.createElement(SampleSelectionPanel,{...props,onExport:async()=>{},initialPage:{...page,total:0,selectedCardCount:0,items:[]}}));assert.match(empty,/<button[^>]*aria-label="导出 Excel"[^>]*disabled/);
});
