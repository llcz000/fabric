import test from 'node:test';
import assert from 'node:assert/strict';
import {groupSelectedCards,loadCompleteSelection,resolveSelectionThumbnails} from './selectedCardModel';
import type {SampleSessionPage} from '../../../server/customer-samples/sessionRead';
const item=(n:number,cardId='12',fabricNo='F018'):SampleSessionPage['items'][number]=>({id:String(n),productId:String(n),current:{productNo:`G0886-${n}-${fabricNo}`,patternNo:'G0886',colorwayNo:n,fabricNo,fabricName:'雪纺',composition:null,weightValue:'80',weightUnit:'gsm',widthCm:'145'},sources:[{cardId,cardNo:'G0886-'+fabricNo,retired:false,firstScanEventId:'1'}]});

test('thumbnail batches isolate missing assets and retain healthy results with bounded concurrency',async()=>{
 let concurrent=0,max=0;const batches:string[][]=[];
 const result=await resolveSelectionThumbnails(['bad',...Array.from({length:24},(_,i)=>String(i)),'1'],async ids=>{
  batches.push(ids);max=Math.max(max,++concurrent);await Promise.resolve();concurrent--;
  if(ids.includes('bad'))throw Object.assign(Error('missing'),{status:404});
  return new Map(ids.map(id=>[id,'https://images.test/'+id]));
 },new AbortController().signal);
 assert.equal(result.urls.size,24);assert.deepEqual([...result.failed],['bad']);assert.equal(max,1);assert.ok(batches.every(ids=>ids.length<=20));
});
test('thumbnail requests retry transient errors once but never retry authorization loss or aborted work',async()=>{
 let calls=0;const signal=new AbortController().signal;
 const result=await resolveSelectionThumbnails(['one'],async ids=>{if(++calls===1)throw Object.assign(Error(),{status:503});return new Map([[ids[0],'fresh']]);},signal);
 assert.equal(calls,2);assert.equal(result.urls.get('one'),'fresh');
 calls=0;await assert.rejects(resolveSelectionThumbnails(['one','two'],async()=>{calls++;throw Object.assign(Error(),{status:401});},signal));assert.equal(calls,1);
 const controller=new AbortController();controller.abort();calls=0;
 await assert.rejects(resolveSelectionThumbnails(['one'],async()=>{calls++;return new Map();},controller.signal));assert.equal(calls,0);
});
test('same card shares one row; same pattern on another fabric and a recreated card remain separate',()=>{
 const groups=groupSelectedCards([item(2),item(1),item(3,'13','F025'),{...item(4,'14'),sources:[{...item(4,'14').sources[0],retired:true}]}]);
 assert.deepEqual(groups.map(g=>[g.id,g.items.map(i=>i.id)]),[['12',['1','2']],['13',['3']],['14',['4']]]);assert.equal(groups[2].retired,true);
});
test('default detail ordering compares numeric masters before slicing without splitting a card',()=>{
 const large=item(3,'13','F025'),small=item(4,'14');
 large.current.patternNo='G100';
 small.current.patternNo='0008';
 const rows=[large,item(2),small,item(1)];
 assert.deepEqual(groupSelectedCards(rows,'numberDesc').map(group=>group.items.map(i=>i.id)),[['1','2'],['3'],['4']]);
 assert.deepEqual(groupSelectedCards(rows,'numberAsc').map(group=>group.id),['14','13','12']);
});
test('multiple historical sources do not duplicate a product removal checkbox',()=>{
 const row=item(1);row.sources.push({cardId:'15',cardNo:'old-card',retired:true,firstScanEventId:'2'});
 const groups=groupSelectedCards([row]);assert.equal(groups.flatMap(g=>g.items).length,1);assert.equal(groups[0].id,'12');assert.equal(groups[0].items[0].sources.length,2);
});
test('complete loading keeps a 101-colorway card together and rejects cross-session or changing pages',async()=>{
 const calls:number[]=[];const load=async(_id:string,limit:number,offset:number):Promise<SampleSessionPage>=>{calls.push(offset);return {session:{id:'11',customerReference:'客户'},total:101,selectedCardCount:1,limit,offset,items:Array.from({length:offset?1:100},(_,i)=>item(offset+i+1))};};
 const result=await loadCompleteSelection(load,'11');assert.equal(groupSelectedCards(result.items)[0].items.length,101);assert.deepEqual(calls,[0,100]);
 await assert.rejects(loadCompleteSelection(async(id,l,o)=>({...await load(id,l,o),session:{id:o?'99':'11',customerReference:'客户'}}),'11'),/变更/);
 await assert.rejects(loadCompleteSelection(async(id,l,o)=>({...await load(id,l,o),total:o?100:101}),'11'),/变更/);
});

test('current card identity takes precedence over an older still-active source',()=>{const selected=item(1);selected.sources.unshift({cardId:'2',cardNo:'G0886-F001',retired:false,firstScanEventId:'2'});Object.assign(selected.current,{currentCardId:'12',currentCardNo:'G0886-F018'});assert.equal(groupSelectedCards([selected])[0].id,'12');});

test('PERF-03 publishes each selection batch before requesting the next one',async()=>{
 const progress:number[]=[];
 const result=await resolveSelectionThumbnails(Array.from({length:60},(_,i)=>String(i)),async ids=>{
  assert.equal(progress.at(-1)??0,Number(ids[0]));
  return new Map(ids.map(id=>[id,id]));
 },new AbortController().signal,urls=>progress.push(urls.size));
 assert.deepEqual(progress,[20,40]);
 assert.equal(result.urls.size,60);
});

test('PERF-03 bounds continuation reads to two and preserves order even when pages finish in reverse',async()=>{
 let active=0,peak=0;
 const load=async(id:string,limit:number,offset:number)=>{
  peak=Math.max(peak,++active);
  if(offset===100)await new Promise(resolve=>setTimeout(resolve,5));
  active--;
  return {session:{id,customerReference:'客户'},total:301,selectedCardCount:1,limit,offset,
   items:Array.from({length:Math.min(limit,301-offset)},(_,i)=>item(offset+i+1))};
 };
 const page=await loadCompleteSelection(load,'11');
 assert.equal(peak,2);
 assert.deepEqual(page.items.map(i=>i.id),Array.from({length:301},(_,i)=>String(i+1)));
 await assert.rejects(loadCompleteSelection(async(id,l,o)=>({...await load(id,l,o),offset:o===200?100:o}),'11'),/变更/);
});
