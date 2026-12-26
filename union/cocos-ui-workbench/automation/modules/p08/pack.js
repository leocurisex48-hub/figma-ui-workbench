'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict')
const {pack,validate}=require('../../src/creator/figma-ui-workbench/core')
const {PNG}=require('../p01/node_modules/pngjs/lib/png.js')
const raster=require('./raster')
const stops=[[0,11,22,24,.86],[.22,21,35,36,.87],[.49,24,36,30,.91],[.72,18,28,28,.90],[1,10,24,24,.86]]
function gradient(config){
 const colors=config?config.map(([t,hex,a])=>{
  assert(/^#[0-9a-f]{6}$/i.test(hex)&&Number.isFinite(t)&&a>=0&&a<=1,'gradient')
  return [t,...Buffer.from(hex.slice(1),'hex'),a]
 }):stops
 assert(colors[0][0]===0&&colors.at(-1)[0]===1&&colors.every((s,i)=>!i||s[0]>colors[i-1][0]),'gradient stops')
 const p=new PNG({width:8,height:512})
 for(let y=0;y<512;y++){
  const t=y/511,i=colors.findIndex((v,k)=>k&&v[0]>=t),a=colors[i-1],b=colors[i]
  for(let x=0;x<8;x++)for(let j=1;j<=4;j++)p.data[4*(8*y+x)+j-1]=Math.round((a[j]+(b[j]-a[j])*(t-a[0])/(b[0]-a[0]))*(j===4?255:1))
 }
 return PNG.sync.write(p).toString('base64')
}
const walk=n=>[n,...n.children.flatMap(walk)]
function materialize(snapshot,p){
 const src=new Map(walk(snapshot.root).map(n=>[n.fid,n]))
 const nodes=new Map(p.nodes.map(n=>[n.id,n]))
 const merges=new Map(p.optimization.merge.map(m=>[m.outputId,m]))
 const sources=new Map(p.components.filter(c=>c.type==='cc.Sprite'&&c.props?.sourceId).map(c=>[c.id,c.props.sourceId]))
 const cache=new Map()
 const seen=new Set()
 function visit(id){
  const n=nodes.get(id);assert(n&&!seen.has(id),'tree');seen.add(id)
  const out={...n,fid:id,kind:(n.kind||n.type).toLowerCase(),children:n.children.map(visit),button:p.components.some(c=>c.id===id&&c.type==='cc.Button')}
  if(id==='gen:splash'){out.kind='image';out.png=gradient(n.gradient)}
  else if(merges.has(sources.get(id)||id)){
   const key=sources.get(id)||id,group=merges.get(key)
   if(!cache.has(key))cache.set(key,raster(group.ids.map(k=>src.get(k))))
   const image=cache.get(key)
   Object.assign(out,sources.has(id)?{png:image.png}:image,{kind:'image'})
  }else if(out.kind==='image')out.png=src.get(id)?.png
  if(out.kind==='text'&&out.liveText){
    const b=out.liveText.bounds
    assert.deepEqual([out.x,out.y,out.w,out.h],[b.x,b.y,b.width,b.height])
    assert.equal(out.text,out.liveText.characters)
    out.fontFamily=out.liveText.font.family;out.fontStyle=out.liveText.font.style
  }
  return out
 }
 const root=visit(p.root)
 assert.equal(seen.size,nodes.size)
 validate({version:1,root})
 return root
}
function classId(id){
 const h=id.replaceAll('-',''),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
 return h.slice(0,5)+Array.from({length:18},(_,i)=>alphabet[Number((BigInt('0x'+h.slice(5))>>BigInt(102-i*6))&63n)]).join('')
}
function serialize(root,p,name){
 const files=pack(root,name),prefab=name+'/'+name+'.prefab'
 const a=JSON.parse(Buffer.from(files[prefab])),ref=i=>({__id__:i})
 const ids=new Map()
 function map(n,i,parent){
  const r=a[i];assert.equal(n.name,r._name);ids.set(n.fid,i)
  const ax=n.anchor?.x??n.anchorPoint?.x??n.anchorX??.5,ay=n.anchor?.y??n.anchorPoint?.y??n.anchorY??.5
  assert(Number.isFinite(ax)&&Number.isFinite(ay),'anchor')
  Object.assign(r._anchorPoint,{x:ax,y:ay})
  if(parent){
   const pr=a[ids.get(parent.fid)]._anchorPoint
   r._trs.array[0]=n.x+ax*n.w-parent.x-pr.x*parent.w
   r._trs.array[1]=parent.y+(1-pr.y)*parent.h-n.y-(1-ay)*n.h
  }
  n.children.forEach((child,j)=>map(child,r._children[j].__id__,n))
 }
 map(root,1)
 const component=(i,type)=>a[i]._components.find(c=>a[c.__id__].__type__===type)
 const controls=[],actions=[],toggles=[],normalStates=[],checkedStates=[]
 const byId=new Map(p.nodes.map(n=>[n.id,n]))
 function add(i,type,props){
  const link=ref(a.push({__type__:type,node:ref(i),_enabled:true,...props})-1)
  a[i]._components.push(link)
  return link
 }
 for(const c of p.components){
  const i=ids.get(c.id);assert(i,'component id')
  if(c.type==='cc.BlockInputEvents'&&!component(i,c.type))a[i]._components.push(ref(a.push({__type__:c.type,node:ref(i),_enabled:true})-1))
  if(c.type==='cc.ToggleContainer')add(i,c.type,{allowSwitchOff:false,checkEvents:[]})
  if(c.type==='cc.Layout'){
   const n=byId.get(c.id),[l,r]=n.children.map(k=>byId.get(k))
   add(i,c.type,{'_N$layoutType':1,'_N$spacingX':r.x-l.x-l.w,'_N$paddingLeft':l.x-n.x,
    _layoutSize:{__type__:'cc.Size',width:n.w,height:n.h}})
  }
  if(c.type==='cc.Toggle'){
   const {normalId,checkMarkId,action,isChecked}=c.props
   const normal=ids.get(normalId),checked=ids.get(checkMarkId)
   assert(normal&&checked&&normal!==checked)
   const marks=a[checked]._children.map(r=>component(r.__id__,'cc.Sprite')).filter(Boolean)
   assert.equal(marks.length,1)
   a[normal]._active=!isChecked;a[checked]._active=!!isChecked
   const link=add(i,c.type,{'_N$isChecked':!!isChecked,'_N$interactable':true,'_N$target':ref(i),checkMark:marks[0],clickEvents:[],checkEvents:[]})
   toggles.push(link);controls.push(link);actions.push(action)
   normalStates.push(ref(normal));checkedStates.push(ref(checked))
  }
  if(c.type==='cc.Button'){controls.push(component(i,c.type));actions.push(c.props.action)}
 }
 if(p.layout.template==='ResultPopup'){
  function role(key){
   const matches=p.layout.roles.filter(r=>r.role===key)
   assert(matches.length<=1,'AMBIGUOUS_ROLE '+key)
   const target=matches.length?p.mapping.find(m=>m.id===matches[0].id)?.targetId:'gen:'+key
   assert(target&&ids.has(target),'MISSING_ROLE '+key)
   return ids.get(target)
  }
  const popup=ref(role('popup')),splash=ref(role('splash')),light=ref(role('effect'))
  assert.deepEqual(actions.slice().sort(),['close','close','continue','warehouse'])
  for(const [key,action] of [['splash','close'],['close','close'],['continue','continue'],['warehouse','warehouse']]){
   const button=component(role(key),'cc.Button')||component(role(key),'cc.Toggle')
   assert(button&&actions[controls.indexOf(button)]===action,'BAD_ACTION '+key)
  }
  const uuid=crypto.randomUUID(),script=name+'/'+name+'Controller.js'
  const bouquet=component(role('reward'),'cc.Sprite')
  const summary=component(role('summary'),'cc.Label')
  assert(bouquet&&summary&&controls.length===4&&controls.every(Boolean))
  files[script]=fs.readFileSync(path.join(__dirname,toggles.length?'runtime09.txt':'runtime.txt'))
  files[script+'.meta']=Buffer.from(JSON.stringify({ver:'1.0.5',uuid,importer:'javascript',isPlugin:false,loadPluginInWeb:true,loadPluginInNative:true,loadPluginInEditor:false,subMetas:{}}))
  a[1]._components.push(ref(a.push({__type__:classId(uuid),node:ref(1),_enabled:true,controls,actions,...(toggles.length?{toggles,normalStates,checkedStates}:{}),summary,bouquet,defaultFrame:a[bouquet.__id__]._spriteFrame,popup,splash,light})-1))
 }
 JSON.stringify(a,(k,v)=>{if(k==='__id__')assert(Number.isInteger(v)&&a[v]);return v})
 files[prefab]=Buffer.from(JSON.stringify(a,null,2))
 return files
}
function commit(project,name,files){
 assert(/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(name),'bad name')
 const base=fs.realpathSync(project),assets=path.join(base,'assets')
 assert.equal(fs.realpathSync(assets),assets)
 const dest=path.join(assets,name)
 const absent=()=>{for(const f of [dest,dest+'.meta'])assert(!fs.lstatSync(f,{throwIfNoEntry:false}),'EXISTS')}
 absent()
 const tmp=fs.mkdtempSync(path.join(base,'.p08-'))
 try{
  for(const [key,bytes] of Object.entries(files)){
   const relative=key.slice(name.length+1)
   assert(key.startsWith(name+'/')&&!relative.includes('..')&&!path.isAbsolute(relative))
   const file=path.join(tmp,relative)
   fs.mkdirSync(path.dirname(file),{recursive:true})
   fs.writeFileSync(file,bytes,{flag:'wx'})
   assert(fs.readFileSync(file).equals(Buffer.from(bytes)))
  }
  absent();fs.renameSync(tmp,dest)
 }catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e}
 return 'db://assets/'+name+'/'+name+'.prefab'
}
module.exports={classId,gradient,materialize,serialize,commit}
