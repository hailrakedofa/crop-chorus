import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formats,frame,shared,pixels,fileBase,crc32,zipStore,makePreset,parsePreset,presetMaxBytes} from '../src/core.mjs';

test('square centers the focus when the photo permits it',()=>assert.deepEqual(frame(1000,600,1,1,.64,.2),{x:340,y:0,w:600,h:600}));
test('portrait clamps right without introducing blank pixels',()=>assert.deepEqual(frame(1600,1200,4,5,.99,.5),{x:640,y:0,w:960,h:1200}));
test('wide crop clamps down near the bottom',()=>assert.deepEqual(frame(160,320,16,9,.1,.99),{x:0,y:230,w:160,h:90}));
test('matching aspect ratio keeps every pixel',()=>assert.deepEqual(frame(400,500,4,5,.75,.24),{x:0,y:0,w:400,h:500}));
test('non-finite or degenerate inputs reject',()=>{for(const s of [0,NaN,Infinity,-1])assert.throws(()=>frame(s,100,1,1,.5,.5),RangeError);assert.throws(()=>frame(100,100,1,1,NaN,.5),RangeError);});
test('preview intersection is the shared area',()=>assert.deepEqual(shared([{x:0,y:3,w:100,h:20},{x:30,y:1,w:50,h:10}]),{x:30,y:3,w:50,h:8}));
test('no selected frames has no intersection',()=>assert.equal(shared([]),null));
test('one selected frame is its own intersection',()=>{const f={x:3,y:4,w:15,h:21};assert.deepEqual(shared([f]),f);});
test('demo intersection rounds to 32%',()=>{const f=shared(formats.slice(0,4).map(({w,h})=>frame(2400,1500,w,h,.728,.648)));assert.equal(Math.round(100*f.w*f.h/(2400*1500)),32);});
test('all 5346 generated frames stay in bounds, exact ratio, keep focal point, and do not upscale',()=>{
  let count=0;
  for(let i=1;i<=9;i++)for(let j=1;j<=11;j++)for(const x of [0,.32,1])for(const y of [0,.58,1])for(const {w,h} of formats){
    const a=i*301+7,b=j*137+11,c=frame(a,b,w,h,x,y),d=pixels(c,w,h,1080),e=1e-8;
    assert.ok(c.x>=0&&c.y>=0&&c.x+c.w<=a+e&&c.y+c.h<=b+e);
    assert.ok(Math.abs(c.w*h-c.h*w)<e);
    assert.ok(a*x>=c.x-e&&a*x<=c.x+c.w+e&&b*y>=c.y-e&&b*y<=c.y+c.h+e);
    assert.ok(d.w<=c.w+e&&d.h<=c.h+e&&Math.max(d.w,d.h)<=1080);
    assert.equal(d.w*h,d.h*w);count++;
  }
  assert.equal(count,5346);
});
test('integer output is exact and under a nondisible edge cap',()=>assert.deepEqual(pixels({w:2600,h:1600},9,16,1001),{w:558,h:992}));
test('output below one unit of the ratio is unavailable',()=>assert.equal(pixels({w:10,h:10},16,9,1600),null));
test('handles safe, nonempty export basename',()=>{assert.equal(fileBase(' Café 東京.svg.JPG'),'Cafe-svg');assert.equal(fileBase('東京.png'),'image');assert.equal(fileBase('a'.repeat(120)+'.png').length,60);});
test('ZIP CRC32 matches the standard test vector',()=>assert.equal(crc32(Buffer.from('123456789')),0xcbf43926));
test('ZIP has valid local and central records, UTF-8 bytes intact',()=>{
  const bytes=Buffer.from('x💚y'), out=Buffer.concat(zipStore([{name:'photo-9x16.png',bytes}]).map(Buffer.from));
  const central=out.readUInt32LE(out.length-6);
  assert.equal(out.readUInt32LE(0),0x04034b50);
  assert.equal(out.readUInt32LE(14),crc32(bytes));
  assert.deepEqual(out.subarray(30+out.readUInt16LE(26),central),bytes);
  assert.equal(out.readUInt32LE(central),0x02014b50);
  assert.equal(out.readUInt32LE(out.length-22),0x06054b50);
  assert.equal(out.readUInt16LE(out.length-12),1);
});
test('ZIP rejects path-like names',()=>assert.throws(()=>zipStore([{name:'../outside.png',bytes:new Uint8Array(1)}])));

test('export preset round trip is canonical and contains only output settings',()=>{
  const preset=makePreset({ratios:['wide','story'],longestEdge:720,encoding:'png',name:'Private photo.png',fx:.237});
  assert.deepEqual(Object.keys(preset),['type','version','ratios','longestEdge','encoding']);
  assert.deepEqual(parsePreset(JSON.stringify(preset)),{ratios:['story','wide'],longestEdge:720,encoding:'png'});
});
test('every nonempty ratio combination is representable at each cap and format',()=>{
  for (let mask=1;mask<64;mask++) for(const longestEdge of [720,1080,1600,2400]) for(const encoding of ['png','jpg']){
    const ratios=formats.filter((_,i)=>mask&(1<<i)).map(f=>f.key);
    assert.deepEqual(parsePreset(JSON.stringify(makePreset({ratios,longestEdge,encoding}))),{ratios,longestEdge,encoding});
  }
});
test('preset rejects wrong versions, unknown or duplicate ratios, malformed fields, and extras',()=>{
  const good=makePreset({ratios:['wide'],longestEdge:720,encoding:'png'});
  for(const bad of [null,[],{}, {...good,type:'other'}, {...good,version:2}, {...good,ratios:[]},
    {...good,ratios:['wide','wide']}, {...good,ratios:['constructor']}, {...good,ratios:[42]},
    {...good,ratios:'wide'}, {...good,longestEdge:'720'}, {...good,longestEdge:123},
    {...good,encoding:'webp'}, {...good,image:'private.png'}]){
    assert.throws(()=>parsePreset(JSON.stringify(bad)),TypeError);
  }
  assert.throws(()=>parsePreset('{not JSON'),SyntaxError);
});
test('preset input is bounded by bytes, not characters',()=>{
  const json=JSON.stringify(makePreset({ratios:['square'],longestEdge:1080,encoding:'jpg'}));
  assert.deepEqual(parsePreset(json.padEnd(presetMaxBytes,' ')),{ratios:['square'],longestEdge:1080,encoding:'jpg'});
  assert.throws(()=>parsePreset(json.padEnd(presetMaxBytes+1,' ')),RangeError);
  assert.throws(()=>parsePreset('é'.repeat(presetMaxBytes/2+1)),RangeError);
});
