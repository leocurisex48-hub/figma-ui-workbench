'use strict'
const fs=require('fs'),crypto=require('crypto'),{classId}=require('./modules/p08/pack')
module.exports=function split(a,files,name,desc,links,states,ref){
 const key=name+'/'+name+'.prefab',base=JSON.parse(files[key+'.meta']),scripts={}
 const id=n=>ref(n).__id__,r=i=>({__id__:i}),put=(k,v)=>files[k]=Buffer.from(JSON.stringify(v))
 const mapping=new Map()
 function script(role){
  if(role!=='Controller')role='Part'
  if(!scripts[role]){
   const uuid=crypto.randomUUID(),path=name+'/'+name+role+'.js'
   files[path]=fs.readFileSync(__dirname+'/'+(role==='Controller'?'tasks':'part')+'.txt')
   put(path+'.meta',{ver:'1.0.5',uuid,importer:'javascript',isPlugin:false,loadPluginInWeb:true,loadPluginInNative:true,loadPluginInEditor:false,subMetas:{}})
   scripts[role]=classId(uuid)
  }
  return scripts[role]
 }

 const variants=new Map(),templates={},count=n=>1+n.children.reduce((v,c)=>v+count(c),0)
 const score=n=>count(n)*100+n.children.reduce((v,c)=>v+(c.outline?1:0)+c.children.filter(t=>t.outline).length,0)
 const richest=ns=>ns.sort((a,b)=>score(b)-score(a))[0]
 const first=states[0],rows=states.flatMap(s=>s.list.children)
 const cuts=s=>[s.tabs,...s.list.children]
 function extract(top,role,cuts=[],model){
  const set=new Set([0]),nodes=[]
  function visit(i){
   const n=a[i];set.add(i);nodes.push(i);set.add(n._prefab.__id__)
   for(const c of n._components)set.add(c.__id__)
   for(const c of n._children)if(role!=='Controller'&&!cuts.some(t=>t.top===c.__id__))visit(c.__id__)
  }
  visit(top)
  const ids=[...set],map=new Map(ids.map((i,j)=>[i,j]))
  const part=ids.map(i=>structuredClone(a[i]))
  part[0].data=r(top);part[1]._parent=null;part[1]._active=true
  for(const x of part){
   if(x.__type__==='cc.Node')x._children=x._children.filter(c=>set.has(c.__id__))
   if(x.__type__==='cc.PrefabInfo')x.root=r(top)
  }
  const local=JSON.parse(JSON.stringify(part,(k,v)=>{
   if(v&&Number.isInteger(v.__id__)){if(!map.has(v.__id__))throw Error('跨件引用未绑定');return r(map.get(v.__id__))}
   return v
  }))
  const pieces=cuts.map(c=>({__uuid__:c.uuid})),mounts=cuts.map(c=>require('./mount')(local,r(map.get(a[c.top]._parent.__id__)),c.order||0,role==='Controller'?'TaskPage':a[c.top]._name,a[c.top]._trs.array.slice(0,2)))
  local[1]._trs.array.splice(0,2,0,0)
  const component={__type__:script(role),node:r(1),_enabled:true,pieces,mounts}
  if(role==='Row'){
   for(const [field,re] of Object.entries({track:/进度底槽$/,fill:/进度填充$/,title:/任务名称$/,progress:/进度文字$/,reward:/奖励文字$/})){
    const matches=nodes.filter(i=>re.test(a[i]._name))
    if(matches.length===1)component[field]=r(map.get(matches[0]))
   }
  }
  if(role==='Controller'){
   const source=desc.reduce((x,y)=>x.dots.length>y.dots.length?x:y)
   const schema={...source,models:source.models.map(m=>m.places),rows:source.rows.map(({labels,button})=>({labels,button}))}
   component.bindings=JSON.stringify(schema)
   component.states=desc.map(s=>JSON.stringify({id:s.id,title:s.models[0].caption,note:s.models[0].parts.filter(x=>x[1]?.text!=null),dots:!!s.dots.length,rows:s.rows.map((row,i)=>{
    const m=s.models[i+2]
    return {id:row.id,action:row.action,style:m.style,title:m.texts[0],progress:m.texts[1],reward:m.texts[2]}
   })}))
  }
  else Object.assign(component,{role,parts:nodes.map(i=>r(map.get(i))),actions:nodes.filter(i=>a[i]._components.some(c=>['cc.Button','cc.Toggle'].includes(a[c.__id__].__type__))).map(i=>r(map.get(i)))})
  local[1]._components.push(r(local.push(component)-1))
  const stem=role==='Controller'?name:name+role,path=name+'/'+stem+'.prefab'
  const uuid=role==='Controller'?base.uuid:crypto.randomUUID()
  local[0]._name=stem;local[1]._name=stem
  put(path,local);put(path+'.meta',{...base,uuid})
  templates[role]=nodes;templates[role+"Path"]=path
  return {uuid,top}
 }
 const part=(n,role)=>extract(id(n),role)
 const tabs=part(richest(states.map(s=>s.tabs)),'Tabs'),row=part(richest(rows.filter(n=>n.children.some(c=>c.button))),'Row')
 function describe(n,role,s){
  const template=templates[role],parts=[],places=[],used=new Set()
  const key=x=>x.replace(/^(领取|前往|已完成)(\s*\[button\])?$/,'@action')
  function walk(i,current){
   const at=template.indexOf(i),src=current&&a[id(current)],base=a[i]
   if(!src){parts[at]=null;return}
   used.add(current)
   mapping.set(current.fid,{id:current.fid,prefab:name+role,fileId:a[base._prefab.__id__].fileId,action:'template'})
   const comp=(n,t)=>n._components.map(c=>a[c.__id__]).find(c=>c.__type__==='cc.'+t)
   const l=comp(src,'Label'),f=comp(src,'Sprite')?._spriteFrame,o=comp(src,'LabelOutline')
   if(!!l!==!!comp(base,'Label'))throw Error('文字结构变化 '+current.name)
   let skin
   if(f){
    if(!variants.has(i))variants.set(i,[comp(base,'Sprite')._spriteFrame.__uuid__])
    const options=variants.get(i)
    if(!options.includes(f.__uuid__))options.push(f.__uuid__)
    if(options.length>1||role==='Row')skin='skin_'+options.indexOf(f.__uuid__)
   }

   parts[at]={active:at===0||src._active,x:src._trs.array[0],y:src._trs.array[1],w:src._contentSize.width,h:src._contentSize.height,color:src._color,opacity:src._opacity,text:l?l._string:null,size:l?l._fontSize:null,skin,outline:o&&[o._color,o._width],button:!!comp(src,'Button')}
   links.forEach((x,j)=>{if(x.__id__===id(current))places.push([j,at])})
   const candidates=current.children.filter(x=>role!=='Page'||!cuts(s).includes(x))
   for(const child of base._children){
    if(!template.includes(child.__id__))continue
    const v=candidates.find(x=>!used.has(x)&&key(a[id(x)]._name)===key(a[child.__id__]._name))
    walk(child.__id__,v)
   }
   if(candidates.some(x=>!used.has(x)))throw Error('任务子层不一致 '+current.name)
  }
  walk(template[0],n)
  delete parts[0].x;delete parts[0].y;return {parts,places,caption:n.name}
 }
 function slot(n,t,role){
  const top=id(n)
  return {...t,top,order:a[a[top]._parent.__id__]._children.findIndex(x=>x.__id__===top),model:describe(n,role,first)}
 }
 const page=extract(id(first.p),'Page',[slot(first.tabs,tabs,'Tabs'),...first.list.children.map(n=>slot(n,row,'Row'))])
 states.forEach((s,i)=>{
  if(s.list.children.length!==first.list.children.length)throw Error('任务行数量不一致')
  desc[i].models=[describe(s.p,'Page',s),describe(s.tabs,'Tabs',s),...s.list.children.map(n=>describe(n,'Row',s))]
 })
 // Only state-dependent fields override designer edits on common templates.
 for(let j=0;j<desc[0].models.length;j++){
  const group=desc.flatMap(s=>j<2?[s.models[j]]:s.models.slice(2))
  if(j>2)break
  for(let i=0;i<group[0].parts.length;i++){
   const entries=group.map(m=>m.parts[i]).filter(Boolean)
   if(!entries.length)continue
   for(const k of ['x','y','w','h','color','size','skin','outline','text','active','button','opacity']){
    const original=a[templates[j===0?'Page':j===1?'Tabs':'Row'][i]]
    if((k==='active'&&entries.length<group.length)||(k==='opacity'&&original._components.some(c=>a[c.__id__].__type__==='cc.Button'))||(k==='text'&&/任务名称|奖励文字|进度文字/.test(original._name))||(/进度填充/.test(original._name)&&['x','w'].includes(k)))continue
    if(entries.every(v=>JSON.stringify(v[k])===JSON.stringify(entries[0][k])))entries.forEach(v=>delete v[k])
   }
  }
 }

 const rowPath=templates.RowPath,tree=JSON.parse(files[rowPath]),ctrl=tree.at(-1)
 const list=desc.flatMap(s=>s.models.slice(2))
 const styles=new Map()
 for(const state of desc)for(const [j,m] of state.models.slice(2).entries()){
  const row=state.rows[j]
  const signature=JSON.stringify(m.parts.map((v,i)=>v&&{...v,text:/任务名称|奖励文字|进度文字/.test(a[templates.Row[i]]._name)?null:v.text}),(_,x)=>typeof x==='number'?Math.round(x*100)/100:x)
  if(!styles.has(signature))styles.set(signature,row.action+'_'+styles.size)
  m.style=styles.get(signature)
  m.texts=row.labels.map(k=>m.parts[m.places.find(x=>x[0]===k)[1]].text)
 }
 for(const [i,ix] of templates.Row.entries()){
  const n=tree[ctrl.parts[i].__id__]
  const original=n._components.map(c=>tree[c.__id__])
  const visual=original.find(c=>['cc.Sprite','cc.Label'].includes(c.__type__))
  if(!visual)continue
  const dynamic=/任务名称|进度文字|奖励文字/.test(n._name)
  const groups=new Map()
  for(const m of list){
   const v=m.parts[i]
   if(!v)continue
   const key=JSON.stringify({...v,text:dynamic?undefined:v.text},(_,x)=>typeof x==='number'?Math.round(x*100)/100:x)
   if(!groups.has(key))groups.set(key,{v,styles:new Set()})
   groups.get(key).styles.add(m.style)
  }
  if(/进度填充$/.test(n._name)){
   for(const state of desc)for(const [j,m] of state.models.slice(2).entries()){
    if(m.parts[i])continue
    const peer=desc.map(d=>d.models[j+2]).find(x=>x.parts[i]&&x.style.split('_')[0]===m.style.split('_')[0])
    if(peer)for(const g of groups.values())if(g.styles.has(peer.style))g.styles.add('progress_'+m.style)
   }
  }
  if(groups.size===1&&list.every(m=>m.parts[i]))continue
  const old=n._components;n._components=[]
  let first=true
  for(const {v,styles:keys} of groups.values()){
   const child=structuredClone(n),info=structuredClone(tree[n._prefab.__id__])
   const j=tree.push(child)-1
   info.fileId=crypto.randomUUID().replace(/-/g,'').slice(0,22)
   child._prefab=r(tree.push(info)-1);child._parent=ctrl.parts[i];child._children=[]
   child._name='state:'+Array.from(keys).join('|');child._active=keys.has(list[0].style)
   child._trs.array=[(v.x??n._trs.array[0])-n._trs.array[0],(v.y??n._trs.array[1])-n._trs.array[1],0,0,0,0,1,1,1,1]
   child._contentSize.width=v.w??n._contentSize.width;child._contentSize.height=v.h??n._contentSize.height
   child._color=v.color||n._color;child._opacity=255
   child._components=original.map((o,k)=>{
    const c=structuredClone(o);c.node=r(j)
    if(c.__type__==='cc.Sprite'&&v.skin)c._spriteFrame={__uuid__:variants.get(ix)[Number(v.skin.slice(5))]}
    if(c.__type__==='cc.Label'){
     if(v.text!=null)c._string=c['_N$string']=v.text
     if(v.size)c._fontSize=v.size
    }
    if(c.__type__==='cc.LabelOutline'){c._enabled=!!v.outline;if(v.outline)[c._color,c._width]=v.outline}
    if(!first)return r(tree.push(c)-1)
    tree[old[k].__id__]=c;return old[k]
   })
   first=false;n._children.push(r(j))
  }
  n._color={__type__:'cc.Color',r:255,g:255,b:255,a:255}
 }
 put(rowPath,tree)
 for(const state of desc){
  state.models.forEach((m,j)=>{
   if(j>=2)delete m.parts
   else m.parts=m.parts.flatMap((v,i)=>!v?[[i,null]]:Object.values(v).some(x=>x!==undefined)?[[i,v]]:[])
  })
 }
 const pageData=JSON.parse(files[templates.PagePath])
 pageData.at(-1).initial=JSON.stringify(desc[0].models.slice(1).map(m=>({...m,places:[]})))
 put(templates.PagePath,pageData)
 extract(1,'Controller',[{...page,top:id(first.p)}])
 return Array.from(mapping.values())
}
