'use strict'
const fs=require('fs'),crypto=require('crypto'),{pack}=require('../core'),{classId,commit}=require('./modules/p08/pack')
const all=n=>[n,...n.children.flatMap(all)]
const one=(n,key)=>{const a=n?.children.filter(x=>x.name===key);if(a?.length===1)return a[0]}
module.exports=function(project,q,input,config,fill){
 const root=structuredClone(input.root),pages=root.children
 if(pages.length<2||!pages.every(p=>one(one(p,'Dialog'),'CheckInContent')))return
 const name=q.name
 if(!/^[a-z][a-z0-9_]{1,40}$/i.test(name)||q.aiCreate||q.keepSubtrees?.length||input.keepSubtrees?.length||config.mode||config.nativeOnly||config.roles||config.rename||config.manualMerge||config.tabs!=null||config.template&&config.template!=='auto')throw Error('请用原始签到层级和自动设置')
 const ids=new Set()
 for(const n of all(root)){
  if(!n.fid||ids.has(n.fid)||n.active===false||/^p11-local:/.test(n.fid)||['locked','manual','skip','projectFrame','projectPath','binding','bindings','handBinding','handBindings','protected','script','components','animations','events','keep','mask','animation','layout','widget','clickEvents','transparent','reuse','parts','copyOf','localId'].some(k=>n[k]))throw Error('保护层 '+n.name)
  ids.add(n.fid)
  if(n.kind==='fill'){n.kind='image';n.png=fill(n.rgba)}
 }
 pages.sort((a,b)=>a.x-b.x||a.y-b.y)
 const roles=new Map([[root,'Controller']])
 for(const p of pages){
  const dialog=one(p,'Dialog'),content=one(dialog,'CheckInContent'),rewards=one(content,'Rewards')
  const days=rewards&&all(rewards).filter(n=>/^Day_\d+$/.test(n.name))
  if(p.w!==pages[0].w||p.h!==pages[0].h||!days||days.length<2||new Set(days.map(n=>n.name)).size!==days.length||!one(content,'SignButton')||!days.every(n=>one(n,'Day')))throw Error('签到状态结构不一致，请用原生导出')
  roles.set(p,'Page');roles.set(dialog,'Dialog');roles.set(content,'Content')
  for(const d of days)roles.set(d,one(d,'GoldCard')?'FinalReward':'Reward')
  for(const key of ['GardenScene','RewardsMenu'])if(one(p,key))roles.set(one(p,key),key)
  const dx=p.x,dy=p.y
  for(const n of all(p)){n.x-=dx;n.y-=dy}
 }
 const token=crypto.createHash('sha256').update(JSON.stringify([input,name,config])).digest('hex')
 if(q.op==='preview')return {ok:true,personal:true,token,warnings:[],components:['CheckInStates']}
 if(q.token!==token||!q.key||q.folder&&q.folder!=='assets'||q.images)throw Error('STALE')
 Object.assign(root,{x:0,y:0,w:pages[0].w,h:pages[0].h,name})
 const files=pack(root,name),key=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[key])),nodes=all(root),refs=a.map((r,i)=>r.__type__==='cc.Node'?i:0).filter(Boolean)
 if(refs.length!==nodes.length)throw Error('层级不匹配')
 const id=n=>refs[nodes.indexOf(n)],r=i=>({__id__:i}),put=(k,v)=>files[k]=Buffer.from(JSON.stringify(v))
 const base=JSON.parse(files[key+'.meta']),scripts={},variants=new Map(),counts={}
 const mapping=[]
 function emit(n){
  const role=roles.get(n),top=id(n),cuts=[],set=new Set([0]),localNodes=[]
  function visit(x){
   const i=id(x),obj=a[i];set.add(i);localNodes.push(i);set.add(obj._prefab.__id__)
   for(const c of obj._components)set.add(c.__id__)
   x.children.forEach((child,order)=>{if(roles.has(child))cuts.push({...emit(child),parent:i,order});else visit(child)})
  }
  visit(n)
  const list=[...set],map=new Map(list.map((v,i)=>[v,i])),part=list.map(i=>structuredClone(a[i]))
  part[0].data=r(top);part[1]._parent=null
  for(const x of part){
   if(x.__type__==='cc.Node')x._children=x._children.filter(c=>set.has(c.__id__))
   if(x.__type__==='cc.PrefabInfo')x.root=r(top)
  }
  const data=JSON.parse(JSON.stringify(part,(k,v)=>{
   if(v&&Number.isInteger(v.__id__)){if(!map.has(v.__id__))throw Error('跨件引用未绑定');return r(map.get(v.__id__))}
   return v
  }))
  const pose=data[1]._trs.array.splice(0,2,0,0),caption=data[1]._name
  data[1]._name=role
  const pieces=cuts.map(c=>({__uuid__:c.uuid})),mounts=cuts.map(c=>require('./mount')(data,r(map.get(c.parent)),c.order,c.caption,c.pose))
  const signature=JSON.stringify([data,pieces,mounts],(k,v)=>k==='fileId'?undefined:v)
  function trace(target,action){
   localNodes.forEach((ix,j)=>mapping.push({id:nodes[refs.indexOf(ix)].fid,prefab:target.stem,fileId:target.ids[j],action}))
  }
  if(variants.has(signature)){
   const target=variants.get(signature)
   trace(target,'reuse')
   return {uuid:target.uuid,pose,caption}
  }
  const uuid=role==='Controller'?base.uuid:crypto.randomUUID()

  const num=counts[role]=(counts[role]||0)+1
  const stem=role==='Controller'?name:name+role+(num>1?num:'')
  data[0]._name=stem;data[1]._name=stem
  const target={uuid,stem,ids:localNodes.map(ix=>data[data[map.get(ix)]._prefab.__id__].fileId)}
  variants.set(signature,target);trace(target,'keep')
  const scriptRole=role==='Controller'?role:'Part'
  if(!scripts[scriptRole]){
   const u=crypto.randomUUID(),js=name+'/'+name+scriptRole+'.js'
   scripts[scriptRole]=classId(u);files[js]=fs.readFileSync(__dirname+'/signin.txt')
   put(js+'.meta',{ver:'1.0.5',uuid:u,importer:'javascript',isPlugin:false,loadPluginInWeb:true,loadPluginInNative:true,loadPluginInEditor:false,subMetas:{}})
  }

  data[1]._components.push(r(data.push({__type__:scripts[scriptRole],node:r(1),_enabled:true,role,pieces,mounts,labels:data.map((x,i)=>x.__type__==='cc.Label'?r(i):null).filter(Boolean)})-1))
  const path=name+'/'+stem+'.prefab';put(path,data);put(path+'.meta',{...base,uuid})
  return {uuid,pose,caption}
 }
 emit(root)
 return {ok:true,components:['CheckInStates'],mapping,url:commit(project,name,files),images:Object.keys(files).filter(k=>k.endsWith('.png')).length,states:pages.length}
}
