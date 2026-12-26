import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ManualSelectionPane} from './ManualSelectionPane';

test('photo selection renders live search, cancel, draft count and its own save feedback',()=>{
 const html=renderToStaticMarkup(React.createElement(ManualSelectionPane,{
  sessionId:'1',search:async()=>({items:[],total:0,limit:20,offset:0}),add:async()=>false,
  disabled:false,onAccessLost(){},onClose(){},actionError:'加入失败请重试'
 }));
 assert.match(html,/<dialog[^>]*aria-label="看图选样"/);
 assert.match(html,/<input[^>]*type="search"[^>]*aria-label="搜索货号、花型号或品名"/);
 for(const text of ['aria-label="关闭看图选样"','待加入 0 个配色','加入选样','加入失败请重试'])assert(html.includes(text));
 assert.doesNotMatch(html,/只看待加入|返回全部|>取消</);
 assert(!html.includes('展开配色'));
 assert(!html.includes('操作色卡'));
});
