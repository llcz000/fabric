import assert from 'node:assert/strict';
import test from 'node:test';
import {MAX_BAG,bagRoom,draftEntries,planSubmission,sameEntries} from './selection-draft';

test('submission entries follow the current bag order and identity',()=>{
 const bags=[{productId:'11',selectionKey:'a'},{productId:'22'},{productId:'33',selectionKey:'c'}];
 assert.deepEqual(draftEntries(bags),[{productId:'11',key:'a'},{productId:'22',key:'22'},{productId:'33',key:'c'}]);
 assert.equal(sameEntries(draftEntries(bags),draftEntries(bags)),true);
 assert.equal(sameEntries([{productId:'11',key:'a'}],[{productId:'11',key:'b'}]),false);
 assert.equal(sameEntries([{productId:'11'}],[{productId:'12'}]),false);
 assert.equal(sameEntries([{productId:'11'}],[{productId:'11'},{productId:'12'}]),false);
 assert.equal(sameEntries(null,[{productId:'11'}]),false);
});

test('an unconfirmed batch wins over later bag edits, and a fresh bag gets a new request',()=>{
 const draft={requestId:'r1',entries:[{productId:'11',key:'a'}]};
 let calls=0;
 const create=()=>{calls+=1;return 'r'+(calls+1);};
 const reused=planSubmission(draft,[{productId:'11',selectionKey:'a'}],create);
 assert.deepEqual(reused,{entries:[{productId:'11',key:'a'}],requestId:'r1',reused:true});
 assert.equal(calls,0);
 const added=planSubmission(draft,[{productId:'11',selectionKey:'a'},{productId:'12'}],create);
 assert.equal(added?.requestId,'r1');
 assert.deepEqual(added?.entries,[{productId:'11',key:'a'}]);
 assert.equal(calls,0);
 const emptied=planSubmission(draft,[],create);
 assert.equal(emptied?.requestId,'r1');
 assert.deepEqual(emptied?.entries,[{productId:'11',key:'a'}]);
 const fresh=planSubmission(null,[{productId:'9'}],()=>'r9');
 assert.equal(fresh?.requestId,'r9');
 assert.equal(fresh?.reused,false);
 assert.equal(planSubmission(null,[],()=>'r9'),null);
});

test('bag capacity mirrors the hundred colour server limit',()=>{
 assert.equal(MAX_BAG,100);
 const full=Array.from({length:99},(_,index)=>({productId:String(index+1)}));
 assert.equal(bagRoom(full),1);
 assert.equal(bagRoom(Array.from({length:120},(_,index)=>({productId:String(index)}))),0);
 assert.equal(bagRoom(null),100);
});
