'use strict'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict')
const {validate,pack}=require('./cocos-ui-workbench/core')
async function run(){
 for(const file of ['figma/code.js','cocos-ui-workbench/figma/code.js']){
  const context={figma:{ui:{},showUI(){},on(){},currentPage:{selection:[]}},__html__:'',setTimeout,clearTimeout}
  vm.runInNewContext(fs.readFileSync(file,'utf8'),context)
  let serial=0
  const frame=(name,x,y,children=[])=>{
   const b={x,y,width:120,height:100}
   return {name,id:String(serial++),type:'FRAME',visible:true,opacity:1,absoluteBoundingBox:b,absoluteRenderBounds:b,children,fills:[],strokes:[],clipsContent:/_scroll$/.test(name)}
  }
  const list=frame('task_h_scroll',100,200,[frame('task_h_scroll_item',100,200,[frame('buy [button]',100,200)]),frame('example_item',235,200)])
  const jobs=[]
  const root=await context.collect(frame('Page',100,200,[list]),[],{remaining:100,hidden:new Set(),jobs})
  assert.equal(jobs.length,0)
  const files=pack(validate({version:1,root}),'Page')
  const item=JSON.parse(files['Page/task_h_scroll_item.prefab'])
  assert(item.some(o=>o.__type__==='cc.Button'))
  assert.equal(JSON.parse(files['Page/Page.prefab']).find(o=>o.__type__==='cc.Layout')['_N$spacingX'],15)
  console.log(file,'PASS Figma clipped frame + button')
 }
}
run()
