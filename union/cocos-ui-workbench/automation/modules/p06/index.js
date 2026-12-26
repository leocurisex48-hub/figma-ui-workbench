'use strict'
const p05=require('../p05')
const basic=new Set('id fid parent children name type kind x y w h width height button static visible opacity active alpha blendMode rotation'.split(' '))
function transparent(n){
 return (n.kind||n.type).toLowerCase()==='group'&&Object.keys(n).every(k=>basic.has(k))&&
 !n.button&&n.static!==false&&n.visible!==false&&n.active!==false&&(n.opacity??1)===1&&(n.alpha??255)===255&&(n.rotation??0)===0&&(n.blendMode??'NORMAL')==='NORMAL'
}
function bounds(nodes){
 const x=Math.min(...nodes.map(n=>n.x)),y=Math.min(...nodes.map(n=>n.y))
 return {x,y,w:Math.max(...nodes.map(n=>n.x+n.w))-x,h:Math.max(...nodes.map(n=>n.y+n.h))-y}
}
function label(n,warnings){
 const t=n.liveText
 if(!t||!Array.isArray(t.fills)||t.fills.length!==1||t.mixedStyle||t.segments?.length>1||t.id!==n.id||typeof t.characters!=='string'||!t.characters||!Number.isFinite(t.size)||t.size<=0||t.mixed||t.runs?.length>1)return false
 const b=t.bounds,f=t.fills?.[0],c=f?.color||f?.gradientStops?.[0]?.color
 if(!b||![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<=0||b.height<=0||!c||![c.r,c.g,c.b].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return false
 Object.assign(n,{x:b.x,y:b.y,w:b.width,h:b.height})
 if(t.effects?.length||f.type!=='SOLID')warnings.push({id:n.id,code:'APPROXIMATE_TEXT_STYLE'})
 Object.assign(n,{type:'text',kind:'text',text:t.characters,size:t.size,line:t.line?.unit==='PIXELS'?t.line.value:t.size*1.2,
  align:Math.max(0,['LEFT','CENTER','RIGHT'].indexOf(t.align)),valign:Math.max(0,['TOP','CENTER','BOTTOM'].indexOf(t.valign)),
  color:'#'+[c.r,c.g,c.b].map(v=>Math.round(255*v).toString(16).padStart(2,'0')).join(''),
  alpha:Math.round(255*(t.opacity??1)*(f.opacity??1)),fontFamily:t.font?.family||'Arial',fontStyle:t.font?.style||'Regular'})
 delete n.png
 return true
}
function plan(input){
 const data=structuredClone(input),{map,order}=p05.validate(data),root=data.root
 const layout=data.layout||p05.plan(data),roles=new Map(layout.roles.map(v=>[v.id,v]))
 const warnings=[],components=[],targets=new Map(),paths=new Map(),locked=new Set(data.keepSubtrees||[])
 const role=id=>roles.get(id)?.role
 const initial=order.map(n=>({id:n.id,name:n.name,parent:n.parent}))
 const preserve=layout.template==='Preserve'
 const leaves=[],oldPaths=new Map(),oldByPath=new Map()
 for(const n of order){
  if(preserve||locked.has(n.parent))locked.add(n.id)
  if(!n.children.length)leaves.push(n.id)
  const path=(oldPaths.has(n.parent)?oldPaths.get(n.parent)+'/':'')+n.name
  oldPaths.set(n.id,path);oldByPath.set(path,oldByPath.has(path)?null:n.id)
 }
 const refs=new Set(),refKeys=/^(target|targetId|nodeId|targetPath|path|binding|animation|events?|references?|components|mapping|bindings|animations|clickEvents|tracks)$/i
 function references(v,update){
  if(typeof v==='string'){
   const id=map.has(v)?v:oldByPath.get(v)
   if(id){refs.add(id);return update&&!map.has(v)?paths.get(resolve(id))||v:v}
  }else if(v&&typeof v==='object')for(const k of Object.keys(v))v[k]=references(v[k],update)
  return v
 }
 function scan(n,update){for(const k of Object.keys(n))if(refKeys.test(k))n[k]=references(n[k],update)}
 for(const n of order)scan(n,false)
 function resolve(id){while(targets.has(id))id=targets.get(id).targetId;return id}
 const used=new Set(map.keys())
 function gen(name){let id='gen:'+name;while(used.has(id))id='gen:'+id;used.add(id);return id}
 function insert(id,name,parent,children,box,kind='group',r='group'){
  const n={id,name,parent,children,type:kind,kind,...box}
  map.set(id,n);roles.set(id,{id,role:r,name});for(const child of children)map.get(child).parent=id
  return n
 }
 const leafIndex=new Map(leaves.map((id,i)=>[id,i]))
 const mergeAt=new Map()
 for(const m of data.optimization?.merge||[]){
  const ids=m.ids,first=ids?.[0],parent=map.get(m.parent)
  if(!parent||!Array.isArray(ids)||ids.length<2||!m.outputId?.startsWith('gen:')||used.has(m.outputId))throw Error('invalid merge')
  const list=ids.map(id=>map.get(id))
  const valid=list.every((n,j)=>{
   if(!n||leafIndex.get(n.id)!==leafIndex.get(first)+j||n.children.length||locked.has(n.id)||refs.has(n.id)||targets.has(n.id)||
    (n.kind||n.type).toLowerCase()!=='image'||n.liveText||n.button||n.animation||n.binding||n.nineSlice||n.mask||n.dynamic||n.state!==list[0].state||
    !['buttonImage','decoration'].includes(role(n.id)))return false
   let p=n.parent
   while(p&&p!==m.parent){if(!transparent(map.get(p))||refs.has(p))return false;p=map.get(p).parent}
   return p===m.parent
  })
  if(!valid){warnings.push({code:'PROTECTED_MERGE',id:first});continue}
  const r=role(m.parent)==='effect'?'effect':role(first),name=r==='effect'?roles.get(m.parent).name:roles.get(first).name
  used.add(m.outputId)
  const n=insert(m.outputId,name,m.parent,[],bounds(list),'image',r)
  n.sourceIds=ids.slice()
  mergeAt.set(first,n.id)
  for(const id of ids)targets.set(id,{targetId:n.id,action:'merge',reason:m.reason||'continuous static artwork'})
 }
 for(const n of order){
  if(!locked.has(n.id))n.name=roles.get(n.id)?.name||n.name
  if(!locked.has(n.id)&&n.liveText&&!label(n,warnings))warnings.push({code:'RETAIN_RASTER',id:n.id})
  if(!n.kind)n.kind=n.type.toLowerCase()
  if(!locked.has(n.id)&&n.kind==='image'&&!n.liveText&&['summary','confirmation','hint','title','caption'].includes(role(n.id)))warnings.push({id:n.id,code:'MISSING_TEXT_METADATA'})
 }
 const originalKids=new Map(order.map(n=>[n.id,n.children.slice()]))
 function clean(id){
  const n=map.get(id)
  if(targets.has(id))return mergeAt.has(id)?[mergeAt.get(id)]:[]
  const old=originalKids.get(id)
  n.children=old.flatMap(clean)
  const owner=map.get(n.parent)
  const can=!owner?.layout&&!owner?.widget&&!owner?.autoLayout&&!owner?.constraints&&id!==root&&!locked.has(id)&&!refs.has(id)&&transparent(n)&&['group','effect','hint'].includes(role(id))
  if(can&&old.length&&n.children.length<=1){
   const targetId=n.children[0]||resolve(old[0])
   if(targetId!==id&&map.has(targetId)){
    const child=map.get(targetId)
    if(role(id)==='effect'){child.name=n.name;roles.set(targetId,{id:targetId,role:'effect',name:n.name})}
    targets.set(id,{targetId,action:'fold',reason:'identity wrapper without layout, animation, events or binding'})
    return n.children
   }
  }
  for(const child of n.children)map.get(child).parent=id
  return [id]
 }
 clean(root)
 const top=map.get(root)
 if(!locked.has(root)&&!preserve){
  const box={x:top.x,y:top.y,w:top.w,h:top.h}
  const generatedNames={...data.config?.templates?.[layout.template]?.names,...data.config?.names}
  let splash=top.children.find(id=>role(id)==='splash')
  if(splash&&top.children[0]!==splash)throw Error('splash order conflicts with source')
  if(!splash){
   splash=gen('splash')
   const s=insert(splash,generatedNames.splash||'splash',root,[],box,'fill','splash')
   s.rgba=[.05,.1,.1,.86];s.gradient=data.config?.gradient||[[0,'#0B1618',.86],[.22,'#152324',.87],[.49,'#18241E',.91],[.72,'#121C1C',.9],[1,'#0A1818',.86]]
  }
  const rest=top.children.filter(id=>id!==splash)
  const popup=rest.length===1&&role(rest[0])==='popup'?map.get(rest[0]):insert(gen('popup'),generatedNames.popup||'popup',root,rest,box,'group','popup')
  top.children=[splash,popup.id]
  const result=[],run=[]
  function flush(){
   const items=run.splice(0)
   if(items.length<2)result.push(...items)
   else result.push(insert(gen('content'),generatedNames.content||'content',popup.id,items,bounds(items.map(id=>map.get(id)))).id)
  }
  for(const id of popup.children){
   if(!popup.layout&&!popup.widget&&!popup.autoLayout&&['reward','summary','confirmation','title'].includes(role(id))&&!locked.has(id)&&!map.get(id).layout&&!map.get(id).widget&&!map.get(id).constraints)run.push(id)
   else{flush();result.push(id)}
  }
  flush();popup.children=result
 }
 const tabPlan=require('./tabs').build({layout,optimization:data.optimization,map,gen,insert,role,warnings})
 const nodes=[]
 function walk(id,parentPath){
  const n=map.get(id);nodes.push(n)
  paths.set(id,parentPath?parentPath+'/'+n.name:n.name)
  const names=new Set(n.children.filter(c=>locked.has(c)).map(c=>map.get(c).name))
  for(const c of n.children){
   const child=map.get(c);let i=2,base=child.name
   if(!locked.has(c))while(names.has(child.name))child.name=base+'_'+i++
   names.add(child.name);walk(c,paths.get(id))
  }
 }
 walk(root,'')
 for(const n of nodes){
  const id=n.id,r=role(id),path=paths.get(id)
  scan(n,true)
  const add=(type,props={})=>components.push({id,type,props:{...props,path}})
  if(n.kind==='text')add('cc.Label',Object.fromEntries(['text','size','line','color','alpha','align','valign','fontFamily','fontStyle'].filter(k=>n[k]!==undefined).map(k=>[k,n[k]])))
  if(n.kind==='image'||n.kind==='fill')add('cc.Sprite',{replaceable:r==='reward',...(tabPlan.sources.has(id)?{sourceId:tabPlan.sources.get(id)}:{})})
  if(locked.has(id))continue
  if(tabPlan.specs.has(id)){
   for(const [type,props] of tabPlan.specs.get(id))add(type,props)
  }else if(['splash','close','continue','warehouse'].includes(r)){
   n.button=true;add('cc.Button',{action:r==='splash'?'close':r,targetId:id})
  }
  if(['splash','reward','summary','confirmation','title'].includes(r))add('cc.BlockInputEvents')
 }
 const mapping=initial.map(({id,name,parent})=>{
  const targetId=resolve(id),node=map.get(targetId),change=targets.get(id)
  if(!paths.has(targetId))throw Error('unreachable mapping '+id)
  return {id,targetId,path:paths.get(targetId),sourceName:name,...(tabPlan.copies.has(targetId)?{alsoUsedBy:[tabPlan.copies.get(targetId)]}:{}),action:change?.action||(node.parent!==parent?'move':node.name!==name?'rename':'keep'),
    reason:change?.reason||(locked.has(id)?'protected subtree':refs.has(id)?'referenced':node.children.length===1?'functional or protected wrapper':'source order and semantic role')}
 })
 return {root,nodes,components,mapping,warnings}
}
module.exports={plan}
