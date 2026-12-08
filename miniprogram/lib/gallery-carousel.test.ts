import assert from 'node:assert/strict';
import test from 'node:test';
import {cardIndex,dragPosition,layout,nextPosition,swipeDirection} from './gallery-carousel';

test('carousel positions wrap and clamp for small sets',()=>{
 assert.equal(cardIndex(-1,5),4);
 assert.equal(cardIndex(7,5),2);
 assert.equal(cardIndex(0,0),0);
 assert.equal(nextPosition(0,1,1),0);
 assert.equal(nextPosition(1,1,2),1);
 assert.equal(nextPosition(3,1,5),4);
});

test('layout centres the focus frame and only mounts five slots',()=>{
 const two=layout([{id:'a'},{id:'b'}],0,0);
 assert.equal(two.length,2);
 assert.equal(two[0].center,true);
 assert.equal(two[0].visible,true);
 assert.ok(two[0].style.includes('translate3d'));
 const wide=layout(Array.from({length:9},(_,index)=>({id:String(index)})),4,4);
 assert.equal(wide.length,5);
 assert.equal(wide[2].center,true);
 assert.equal(wide[2].index,4);
});

test('drag and swipe ignore jitter and respect the distance threshold',()=>{
 assert.equal(swipeDirection(10,200,375),0);
 assert.equal(swipeDirection(-70,200,375),1);
 assert.equal(swipeDirection(70,90,375),-1);
 assert.equal(swipeDirection(-40,200,375),0);
 assert.equal(swipeDirection(-40,60,375),1);
 assert.ok(Math.abs(dragPosition(0,-60,300,5)-0.351)<1e-6);
 assert.equal(dragPosition(0,-4,300,5),0);
});
