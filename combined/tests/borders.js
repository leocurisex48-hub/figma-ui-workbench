const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('src/worker.js','utf8');
const png=vm.runInNewContext('('+src.slice(src.indexOf('async function png('),src.indexOf('async function convert('))+')',{
  OffscreenCanvas:class{getContext(){return {putImageData(){}}}convertToBlob(){}},
  FileReaderSync:class{readAsDataURL(){return 'data:,encoded'}}
});
(async()=>{
  const data=new Uint8ClampedArray(48*32*4);
  for(let y=5;y<26;y++)for(let x=7;x<38;x++)data[4*(y*48+x)+3]=1;
  const layer={imageData:{width:48,height:32,data}};
  const raw={x:10,y:8},crop={...raw};
  await png(layer,raw,false);await png(layer,crop,true);
  assert.deepStrictEqual([raw.x,raw.y,raw.w,raw.h],[10,8,48,32]);
  assert.deepStrictEqual([crop.x,crop.y,crop.w,crop.h],[17,13,31,21]);
  assert.deepStrictEqual([...crop.trimEdges],[7,5,10,6]);
  console.log('PASS transparent padding and alpha=1');
})().catch(e=>{console.error(e);process.exitCode=1});
