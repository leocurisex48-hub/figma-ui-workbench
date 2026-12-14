const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const {validate,pack}=require('../src/core');
const common={opacity:1,absoluteTransform:[[1,0,0],[0,1,0]],visible:true,effects:[],fills:[],strokes:[],absoluteBoundingBox:{x:10,y:-30,width:130,height:60}};
const text={...common,name:'Caption',type:'TEXT',characters:'领取奖励',fontSize:16,lineHeight:{unit:'AUTO'},fills:[{type:'SOLID',color:{r:1,g:1,b:1}}]};
const frame={...common,type:'FRAME',name:'[button] buy',children:[text,{...text,visible:false}]};
let result;
const figma={showUI(){},currentPage:{selection:[frame]},ui:{postMessage(d){result=d}},mixed:Symbol()};
vm.runInNewContext(fs.readFileSync('figma/code.js','utf8'),{figma,__html__:''});
(async()=>{
  await figma.ui.onmessage();
  const root=validate(result);assert.equal(root.children.length,1);
  const objects=JSON.parse(new TextDecoder().decode(pack(root,'Demo')['Demo/Demo.prefab']));
  assert(objects.some(v=>v.__type__==='cc.Button'));
  assert(objects.some(v=>v.__type__==='cc.Label'&&v._string==='领取奖励'));
  figma.currentPage.selection=[];await figma.ui.onmessage();assert(result.error);
  console.log('Figma mock selection, hidden layers, Label and Button passed');
})();