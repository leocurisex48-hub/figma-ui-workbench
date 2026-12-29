'use strict'
const assert=require('node:assert/strict'),PSD=require('./cocos-ui-workbench/psd'),{pack,validate}=require('./cocos-ui-workbench/core')
const group=(name,children=[],extra={})=>({kind:'group',name,x:10,y:20,w:100,h:80,children,...extra})
const sample=(name='task_scroll')=>group('Demo',[group(name,[group(name+'_item',[group('buy_btn',[],{button:true,w:10,h:10})],{ax:.2,ay:.7,w:60,h:40})],{psdBoard:true})])
const root=sample()
const files=pack(validate({version:1,root}),'Demo')
const read=k=>JSON.parse(files['Demo/'+k])
const main=read('Demo.prefab'),item=read('task_scroll_item.prefab')
assert(main.find(o=>o.__type__==='cc.ScrollView').vertical)
assert.equal(main[main.find(o=>o._name==='task_scroll_item')._prefab.__id__].asset.__uuid__,read('task_scroll_item.prefab.meta').uuid)
assert.equal(item[item.find(o=>o.__type__==='cc.Button')['_N$target'].__id__]._name,'buy_btn')
console.log('OK',Object.keys(files))
module.exports={main,item,read,sample,group}
if(require.main===module){
 const flat=n=>[n,...n.children.flatMap(flat)]
 const rows=n=>n.children[0].children
 for(const psd of [true,false]){
  const prep=n=>{
   if(psd)PSD.init(n,[],{})
   else PSD.prepareLists(n)
   return n
  }
  for(const [name,axis] of [['task_h_scroll','x'],['task_v_scroll','y'],['task_scroll','y']]){
   const n=prep(sample(name)),l=n.children[0]
   assert.equal(l.psdAxis,axis)
   Object.assign(l,{psdManual:true,psdAxis:axis==='x'?'y':'x'})
   assert.equal(JSON.parse(pack(n,'Demo')['Demo/Demo.prefab']).find(o=>o.__type__==='cc.ScrollView').horizontal,axis==='y')
  }
  const n=sample()
  rows(n).unshift(group('example_item',[],{x:80,w:20,h:40}))
  prep(n)
  assert.equal(n.children[0].psdAxis,'x')
  const a=pack(n,'Demo')
  assert.equal(Object.keys(a).length,4)
  const x=JSON.parse(a['Demo/Demo.prefab'])
  assert.equal(x.find(o=>o.__type__==='cc.Layout')['_N$spacingX'],10)
  assert.equal(x.find(o=>o._name==='content')._children.length,2)
  rows(n)[1].name='other_item'
  assert.equal(Object.keys(pack(prep(n),'Demo')).length,2)
  rows(n)[1].children.push(group('task_scroll_item'))
  if(psd)assert.throws(()=>pack(prep(n),'Demo'),/直接/)
  else assert.equal(Object.keys(pack(prep(n),'Demo')).length,2)
  const both=sample()
  both.children.push(...sample('b_h_scroll').children)
  assert.equal(Object.keys(pack(prep(both),'Demo')).length,6)
  const dup=sample()
  rows(dup).push(structuredClone(rows(dup)[0]))
  assert.throws(()=>pack(prep(dup),'Demo'),/重复模板/)
  const many=group('Demo',[group('A',sample().children),group('B',sample().children)])
  assert.throws(()=>pack(prep(many),'Demo'),/冲突/)
  assert.throws(()=>pack(prep(sample('../task_scroll')),'Demo'),/非法/)
 }
 assert.equal(Object.keys(pack(group('Demo',[group('list',[group('item:all:')]),group('tabs'),group('normal_item')]),'Demo')).length,2)
 const fs=require('fs'),path=require('path'),crypto=require('crypto')
 const {writeNew}=require('./cocos-ui-workbench/importer')
 const {mapping}=require('./cocos-ui-workbench/mapping')
 const {PNG}=require('./cocos-ui-workbench/automation/modules/p01/node_modules/pngjs/lib/png.js')
 const png=r=>PNG.sync.write({width:1,height:1,data:Buffer.from([r,40,50,255])}).toString('base64')
 const dir=fs.mkdtempSync(path.join(__dirname,'scroll-proof-'))
 console.log('proof',dir)
 const tree=()=>fs.readdirSync(dir,{recursive:true}).sort().map(p=>[p,fs.statSync(dir+'/'+p).isDirectory()?'dir':crypto.createHash('sha256').update(fs.readFileSync(dir+'/'+p)).digest('hex')])
 const reject=(fn,why)=>{const before=tree();assert.throws(fn,why);assert.deepEqual(tree(),before)}
 for(const psd of [false,true])for(const quick of [false,true]){
  const project=dir+'/'+[psd,quick].join('-')
  fs.mkdirSync(project+'/assets',{recursive:true})
  const root=sample()
  root.designSource=psd?'psd:Test':'figma:test'
  rows(root)[0].children.push(group('icon_img',[],{kind:'image',png:png(20),h:10,w:10}))
  rows(root).unshift(group('example_item',[],{y:66,w:60,h:20}))
  flat(root).forEach((n,i)=>n.fid='f'+i)
  if(psd)PSD.init(root,[],{})
  else PSD.prepareLists(root)
  const rule=n=>({refs:[n.fid],props:{},kind:n.kind,children:n.children.map(rule)})
  const snapshot={version:1,root,bridgeRevision:0,recipe:{version:1,source:root.designSource,tree:rule(root)}}
  function write(name='Example',mode='new',token){
   if(!quick)return writeNew(project,'assets/ui/sub',name,structuredClone(snapshot),0,null,mode,token,'assets/tex')
   const input=JSON.stringify({op:'generate',quick:true,personal:true,name,key:name,snapshot})
   const r=JSON.parse(require('child_process').execFileSync(process.execPath,[__dirname+'/cocos-ui-workbench/automation/worker.js',project],{input}))
   if(!r.ok)throw Error(r.error)
   return r
  }
  const method=quick?'linkSync':'renameSync',orig=fs[method]
  let calls=0
  fs[method]=(...a)=>{if(++calls===(quick?5:2))throw Error('fault');return orig(...a)}
  try{
   reject(()=>writeNew(project,quick?'assets':'assets/ui/sub','Fault',structuredClone(snapshot),0,null,'new',null,quick?'':'assets/tex',null,null,quick),/fault/)
  }finally{fs[method]=orig}
  const url=write().url.slice(5)
  const state=mapping(project,{url})
  const ids=flat(state.recipe.tree).map(n=>n.fileId)
  assert.deepEqual(ids.map(id=>state.nodes.find(n=>n.fileId===id).path.split('/').pop()),flat(root).map(n=>n.name))
  const next=mapping(project,{url,stamp:state.stamp,recipe:state.recipe})
  assert.equal(next.nodes.length,ids.length+2)
  const child=project+'/'+path.dirname(url)+(quick?'/../render':'')+'/task_scroll_item.prefab'
  fs.writeFileSync(path.dirname(child)+'/Keep.js','// existing')
  reject(()=>write(),/EXISTS|已存在/)
  flat(root).find(n=>n.kind==='image').png=png(120)
  if(!quick){
   const list=root.children[0],axis=list.psdAxis
   list.psdAxis='x'
   reject(()=>write('Example','preview'),/列表结构/)
   list.psdAxis=axis
   const {token}=write('Example','preview')
   assert.equal(write('Example','apply',token).names.length,1)
  }
  reject(()=>write(),/EXISTS|已存在/)
  write('Redo')
  fs.appendFileSync(child,'broken')
  reject(()=>mapping(project,{url}),/条目文件已变化/)
  if(!quick)reject(()=>write('Example','preview'),/条目文件已变化/)
  console.log('OK',psd?'PSD':'Figma',quick?'quick':'manual',url)
 }
}
