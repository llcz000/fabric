import assert from 'node:assert/strict';
import test from 'node:test';
import {resolveColorSwatch,swatches} from './ColorFilter';
test('all current and historical production color names render a swatch even when color_hex is null',()=>{
 const names=['红色','橙色','黄色','绿色','蓝色','藏蓝','紫色','粉色','棕色','黑色','白色','灰色','米色','米白','多色','多彩'];
 for(const name of names)assert(resolveColorSwatch(name),name);
 assert.equal(resolveColorSwatch('藏蓝','#123456'),'#123456');
 assert.equal(resolveColorSwatch('多色'),resolveColorSwatch('多彩'));
 assert.equal(swatches.has('米色'),false,'display aliases stay manageable');
 assert.equal(resolveColorSwatch('自定义','#abcdef'),'#abcdef');
 assert.equal(resolveColorSwatch('无效色值','bad'),undefined);
});
