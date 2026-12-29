'use strict'
const assert=require('node:assert/strict')
const PSD=require('./cocos-ui-workbench/psd')
const group=(name,children=[],props={})=>({name,children,kind:'group',x:0,y:0,w:240,h:40,...props})
function gauge(y,w,inset=6,png='same'){
 const image=(name,props)=>group(name,[],{kind:'image',y,png,...props})
 return group('Energy_bar',[image('frame_track_img',{}),image('glow_fill_img',{x:inset,y:y+4,h:32,w}),image('cap_img',{w:12})],{y})
}
function list(...bars){
 return group('History_scroll',bars.map((b,i)=>group('row'+i+'_item',[b],{y:b.y})),{psdAxis:'y',h:100})
}
function values(node){
 const plan=PSD.compile(group('Dialog',[node],{psdRoot:true}))
 const objects=[]
 const push=o=>({__id__:objects.push(o)-1})
 function mount(n){
  const components=n.kind==='image'?[push({__type__:'cc.Sprite'})]:[]
  plan.refs.set(n,push({_components:components}))
  n.children.forEach(mount)
 }
 mount(plan.root)
 plan.bind(objects,push)
 return objects.filter(o=>o.__type__==='cc.ProgressBar').map(o=>[o['_N$totalLength'],o['_N$progress']])
}
assert.deepEqual(values(list(gauge(0,75),gauge(60,228))),[[228,75/228],[228,1]])
const old=gauge(0,80,0);old.children.pop()
assert.deepEqual(values(old),[[240,1/3]])
assert.deepEqual(values(gauge(0,220,10)),[[220,1]])
assert.throws(()=>values(gauge(0,75)),/无法确认/)
assert.throws(()=>values(list(gauge(0,75),gauge(60,228,6,'different'))),/无法确认/)
assert.throws(()=>values(list(gauge(0,231),gauge(60,228))),/无法确认/)
const off=gauge(0,228);off.children[1].y++
assert.throws(()=>values(off),/无法确认/)
console.log('PASS progress geometry and ambiguous inputs')
function pair(width,left=104,name='rail'){
 const node=gauge(420,width)
 node.children.pop()
 Object.assign(node.children[0],{name,x:100,w:200,h:20})
 Object.assign(node.children[1],{x:left,y:422,h:16})
 return node
}
assert.deepEqual(values(pair(88)),[[192,88/192]])
assert.deepEqual(values(pair(88,104,'track_img')),[[192,88/192]])
assert.deepEqual(values(pair(195)),[[195,1]])
assert.deepEqual(values(pair(196)),[[196,1]])
assert.deepEqual(values(pair(88,100)),[[200,.44]])
assert.throws(()=>values(pair(197)),/超出/)
assert.throws(()=>values(pair(88,99)),/超出/)
const high=pair(88);high.children[1].y=425
assert.throws(()=>values(high),/超出/)
const multi=pair(88);multi.children.push({...multi.children[0],name:'other'})
assert.throws(()=>values(multi),/底槽/)
assert.throws(()=>values(pair(88,104,'fill2')),/唯一填充/)
console.log('PASS two-sprite inset, partial, asymmetric, bounds and ambiguity')
