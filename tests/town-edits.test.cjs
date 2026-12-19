'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const edits = require('../town-edits.js');

const first = edits.spots[0];
const piece = patch=>({kind:'flowerbed',x:first.x,z:first.z,color:'#e943aB',...patch});
const batch = objects=>JSON.stringify({version:1,objects});

test('the four exhibition sites and four prop types can be used together, up to eight items',()=>{
  const specs=edits.spots.flatMap(({x,z},i)=>['arch','flowerbed','lantern','bench']
    .slice(i%2?2:0,i%2?4:2).map(kind=>piece({kind,x,z})));
  const result=edits.parse(batch(specs));
  assert.equal(result.version,1);
  assert.equal(result.objects.length,8);
  assert.equal(result.objects[0].color,'#E943AB');
  assert.deepEqual(result.objects.map(o=>o.kind),specs.map(o=>o.kind));
  assert.match(edits.prompt('港で夕焼け色の花を見たい'),/港で夕焼け色の花を見たい/);
  for(const spot of edits.spots)assert.ok(edits.prompt('青いベンチ').includes(spot.label+'　x='+spot.x+'　z='+spot.z));
});

test('rejects surplus keys, repeated keys, malformed data, and payloads outside both limits',()=>{
  const good=batch([piece()]);
  for(const raw of [undefined,null,{},'[]','null','{','返答 '+good,
    JSON.stringify({version:'1',objects:[piece()]}),
    JSON.stringify({version:1,objects:[piece()],other:false}),
    batch([]),batch(Array.from({length:9},()=>piece())),batch([null]),batch([[]]),
    batch([piece({src:'https://example.com/plants.png'})]),
    batch([piece({onClick:'method()'})]),batch([piece({path:'c:/private/photo.png'})]),
    good.replace('"kind":','"__proto__":{}, "kind":'),
    good.replace('"kind":','"kind":"ignored","kind":'),
    good.replace('"version":','"version":9,"version":'),
    good.replace('"version":','"v\\u0065rsion":9,"version":'),good+' '.repeat(4096)
  ])assert.throws(()=>edits.parse(raw));
});

test('requires explicit finite coordinates from one exact approved pair and a six-digit color',()=>{
  const wrong=[{kind:'custom'}, {kind:'arch()'}, {kind:null}, {color:'red'}, {color:'#abcdef\n'},
    {color:'https://example.com/a'}, {color:'url(icon.svg)'},{color:'#abc'}, {color:['#abcdef']},
    {x:String(first.x)},{x:first.x+.00001},{z:edits.spots[2].z},{z:null},{x:[]},{color:undefined}];
  for(const patch of wrong)assert.throws(()=>edits.parse(batch([piece(patch)])));
  const huge=batch([piece()]).replace('"x":'+first.x,'"x":1e999');
  assert.throws(()=>edits.parse(huge));
});

test('the locally generated brief uses only one short request and fixed edit specifications',()=>{
  const prompt=edits.prompt('  船着き場に小さな花壇を  ');
  assert.ok(prompt.includes('"船着き場に小さな花壇を"'));
  for(const value of [undefined,{wish:'URL'},'   ','花'.repeat(121),'アーチ\n添付','灯\u2028住所',
    '写真 https://example.com/park','写真 C:\\Users\\visitor\\drawing.png','/home/visitor/drawing',
    '../drawing.json','連絡 a@example.jp','名前：個人名','<script>'])assert.throws(()=>edits.prompt(value));
});
