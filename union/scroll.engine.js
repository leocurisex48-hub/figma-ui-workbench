'use strict'
const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict')
const file='/Applications/Cocos/Creator/2.4.10/CocosCreator.app/Contents/Resources/engine/bin/cocos2d-js-for-preview.js'
const noop=()=>{},el=()=>({style:{},toDataURL:()=>"",getContext:()=>null,addEventListener:noop,appendChild:noop,removeChild:noop,canPlayType:()=>'',getBoundingClientRect:()=>({})})
const sandbox={performance,console,setTimeout,clearTimeout,document:{...el(),documentElement:el(),createElement:el,head:el(),body:el(),getElementsByTagName:()=>[],getElementById:()=>null},navigator:{userAgent:'Mozilla/5.0',language:'en',appVersion:''},location:{protocol:'file:',href:'file:///'},screen:{},addEventListener:noop,removeEventListener:noop,Image:el,HTMLElement:function(){}}
sandbox.window=sandbox
vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox,{filename:file})
const {cc}=sandbox
console.log(cc.ENGINE_VERSION)
const {main,item,read}=require('./scroll.test')
const uuid=read('task_scroll_item.prefab.meta').uuid
function load(a){
 const d=new cc.deserialize.Details()
 const p=cc.deserialize(JSON.stringify(a),d)
 console.log("deps",d.uuidList,d.uuidPropList)
 d.uuidList.forEach((id,i)=>{
  assert.equal(id,uuid)
  d.uuidObjList[i][d.uuidPropList[i]]=asset
 })
 return p
}
const asset=load(item),page=load(main)
cc.director._actionManager=new cc.ActionManager()
asset.data.children[0].name='FromStandalone'
const top=cc.instantiate(page),scroll=top.children[0].getComponent(cc.ScrollView),content=scroll.content
assert(content.getComponent(cc.Layout))
const row=content.children[0]
assert.equal(row.children[0].name,'FromStandalone')
assert.equal(row._prefab.asset,asset)
assert.equal(row._prefab.root,row)
const clone=cc.instantiate(row._prefab.asset)
assert.equal(clone.x,0)
assert.equal(clone.y,0)
assert.equal(clone.children[0].getComponent(cc.Button).target,clone.children[0])
console.log('Web prefab OK',row.x,row.y,clone.x,clone.y)
assert(asset instanceof cc.Prefab)
assert.equal(row.x,-38)
assert(Math.abs(row.y+12)<1e-6)
assert.equal(row.children[0].getComponent(cc.Button).target,row.children[0])
assert.equal(clone.anchorX,.2)
assert.equal(clone.anchorY,.7)
if(process.argv[2])for(const key of ['Vertical','Horizontal','Single']){
 const base=process.argv[2]+'/assets/'+key+'/'
 const resources=new Map()
 const json=p=>JSON.parse(fs.readFileSync(base+p))
 for(const f of fs.readdirSync(base+'images').filter(x=>x.endsWith('.meta'))){
  const meta=json('images/'+f),frame=new cc.SpriteFrame()
  frame._uuid=Object.values(meta.subMetas)[0].uuid
  resources.set(frame._uuid,frame)
 }
 function decode(path){
  const d=new cc.deserialize.Details()
  const p=cc.deserialize(fs.readFileSync(base+path,'utf8'),d)
  assert(p instanceof cc.Prefab)
  d.uuidList.forEach((id,i)=>{
   if(['eca5d2f2-8ef6-41c2-bbe6-f9c79d09c432','e02d87d4-e599-4d16-8001-e14891ac6506'].includes(id))return
   assert(resources.has(id),id)
   d.uuidObjList[i][d.uuidPropList[i]]=resources.get(id)
  })
  return p
 }
 const f='prefab/render/'+fs.readdirSync(base+'prefab/render').find(x=>x.endsWith('.prefab'))
 const template=decode(f)
 template._uuid=json(f+'.meta').uuid
 resources.set(template._uuid,template)
 const page=decode('prefab/dialog/'+key+'.prefab')
 const scroll=cc.instantiate(page).getComponentInChildren(cc.ScrollView)
 const root=scroll.content.children[0],copy=cc.instantiate(root._prefab.asset)
 assert.equal(root._prefab.asset,template)
 assert.equal(copy.x,0);assert.equal(copy.y,0)
 assert.equal(scroll.vertical,key!=='Horizontal')
 assert.equal(scroll.horizontal,key==='Horizontal')
 assert.equal(scroll.content.getComponent(cc.Layout).type,key==='Horizontal'?1:2)
 assert.equal(root.x,key==='Horizontal'?102:0)
 assert.equal(root.y,key==='Horizontal'?0:-83)
 for(const n of [copy,root]){
  const sprites=n.getComponentsInChildren(cc.Sprite)
  assert.equal(sprites.length,2)
  for(const s of sprites)assert.equal(resources.get(s.spriteFrame._uuid),s.spriteFrame)
  assert.equal(n.getComponentsInChildren(cc.Label).length,2)
 }
 const v2=process.argv[3]==='v2'
 const view=scroll.content.parent
 assert(view.getComponent(cc.Mask))
 const layout=scroll.content.getComponent(cc.Layout)
 const h=key==='Horizontal'
 assert.equal(h?layout.spacingX:layout.spacingY,key==='Single'?0:18)
 if(v2){
  const bg=scroll.node.getChildByName('viewport')
  assert(bg&&bg.getComponent(cc.Sprite).spriteFrame)
  assert.equal(bg.parent,scroll.node)
  assert.equal(bg.width,view.width);assert.equal(bg.height,view.height)
  assert(scroll.node.children.indexOf(bg)<scroll.node.children.indexOf(view))
 }
 scroll._calculateBoundary()
 const max=scroll.getMaxScrollOffset()
 const x=scroll.content.x,y=scroll.content.y
 if(h)scroll.scrollToRight(0)
 else scroll.scrollToBottom(0)
 const delta=[scroll.content.x-x,scroll.content.y-y]
 console.log(key,'view',view.width,view.height,'max',max.x,max.y,'delta',delta)
 assert.equal(max.x,v2&&h?222:0)
 assert.equal(max.y,v2&&key==='Vertical'?184:0)
 assert.deepEqual(delta,[max.x?-max.x:0,max.y])
 console.log(key,template._uuid,root.x,root.y,copy.x,copy.y,root.children.map(n=>n.name))
}
