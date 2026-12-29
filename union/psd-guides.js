'use strict'
// Generate test fixtures only from the layered Growth sample created by psd-samples.js.
const fs=require('fs'),path=require('path')
const {createCanvas,ImageData}=require('./cocos-ui-workbench/automation/modules/p01/node_modules/@napi-rs/canvas')
const parser=Function('exports',fs.readFileSync(__dirname+'/cocos-ui-workbench/vendor/psd-parser.js','utf8')+'\nreturn require_dist()')({})
parser.initializeCanvas(createCanvas,(w,h)=>new ImageData(w,h))
function fixture(dir,mode='unique'){
 const source=parser.readPsd(fs.readFileSync(path.join(dir,'成长任务.psd')),{useImageData:true})
 const width=960,height=1220
 const canvas=createCanvas(width,height),ctx=canvas.getContext('2d')
 const xs=[44.25,794.25,96.5,742.75,-1,932,96.5]
 const ys=[70.5,1070.5,328.25,458.5,490.375,1020.5,1100]
 if(mode==='ambiguous'||mode==='explicit'){
  xs.push(45.25,795.25,97.5,710)
  ys.push(498)
 }
 if(mode==='unrelated'){xs.splice(0,4,12,800);ys.splice(0,6,8,1200)}
 function visit(n){
  if(n.children){
   if(mode!=='explicit')n.children=n.children.filter(c=>c.name!=='视口_img')
   ctx.save()
   if(n.name.endsWith('_scroll')){
    const reward=n.name==='奖励_scroll'
    ctx.beginPath();ctx.rect(96.5,reward?328.25:490.375,646.25,reward?130.25:530.125);ctx.clip()
   }
   n.children.forEach(visit);ctx.restore()
   return
  }
  n.left+=44;n.top+=70
  if(n.text){n.text.transform[4]+=44;n.text.transform[5]+=70}
  const image=n.imageData
  const layer=createCanvas(image.width,image.height),g=layer.getContext('2d')
  g.putImageData(image,0,0)
  if(n.name==='底板_img'&&mode!=='explicit'){
   n.imageData=g.getImageData(10,10,730,980);n.left+=10;n.top+=10
  }
  n.right=n.left+n.imageData.width;n.bottom=n.top+n.imageData.height
  if(!n.hidden)ctx.drawImage(layer,0,0,n.imageData.width,n.imageData.height,n.left,n.top,n.imageData.width,n.imageData.height)
 }
 source.children.forEach(visit)
 const guides=[...xs.map(location=>({direction:'vertical',location})),...ys.map(location=>({direction:'horizontal',location}))]
 const bytes=parser.writePsdUint8Array({width,height,children:source.children,imageData:ctx.getImageData(0,0,width,height),imageResources:{gridAndGuidesInformation:{guides}}})
 const back=parser.readPsd(bytes,{skipLayerImageData:true,skipCompositeImageData:true}).imageResources.gridAndGuidesInformation.guides
 require('assert/strict').deepEqual(back.map(({direction,location})=>({direction,location})),guides)
 return Buffer.from(bytes)
}
module.exports=fixture
if(require.main===module){
 const dir=process.argv[2]||'samples'
 fs.writeFileSync(path.join(dir,'成长任务-参考线.psd'),fixture(dir))
}
