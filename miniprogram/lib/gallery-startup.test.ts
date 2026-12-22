import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

test('WeChat gallery entry declares recent browsing before composing page methods',()=>{
 const source=readFileSync('miniprogram/pages/gallery/page.js','utf8');
 // WeChat skipped this module when it was required directly inside an object spread.
 assert.doesNotMatch(source,/\.\.\.\s*require\s*\(/);
 assert.match(source,/^const\s+recent\s*=\s*require\(['"]\.\/recent['"]\)/m);
});
