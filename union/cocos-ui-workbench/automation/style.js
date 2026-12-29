'use strict'
// Only a complete, already structured subtree can opt into functional bindings.
function inspect(root){
 const jobs=[],one=(n,re)=>{const a=n?.children.filter(x=>re.test(x.name));return a?.length===1?a[0]:null}
 const add=(n,k,target)=>jobs.push({n,k,target})
 const group=one(root,/^(popup|tipPopup)$/i),tabs=one(group,/^tabs$/i)||(root.name==='tabs'?root:null)
 if(group&&one(root,/^splash$/)&&one(group,/^popupBase$/)){
  const close=one(group,/^btnClose$/),buttons=one(group,/^btns$/),tips=one(group,/^(tipContent|content)$/)
  const sc=one(group,/^(content|scrollView|scroll)$/),view=one(sc,/^view$/),body=one(view,/^content$/)
  if(body&&view.kind==='group'&&sc.kind==='group'&&sc.children.length===1&&view.children.length===1){
   add(sc,'ScrollView',body);add(view,'Mask');if(!body.children.length)add(body,'Layout')
  }
  if(one(tips,/^lb_content$/)&&one(buttons,/^btnCancel$/)&&one(buttons,/^btnConfirm$/)){
   for(const b of buttons.children.filter(x=>/^btn(Cancel|Confirm)$/.test(x.name)))add(b,'Button')
  }
  if(close&&jobs.length)add(close,'Button')
  if(jobs.length){add(group,'BlockInputEvents');add(one(root,/^splash$/),'BlockInputEvents')}
 }
 if(tabs&&tabs.children.length>=2&&tabs.children.every(t=>/^tab.+/i.test(t.name)&&one(t,/^normal$/)&&one(t,/^checkMark$/)&&t.children.length===2)){
  const pairs=tabs.children.map(t=>[t,one(t,/^normal$/),one(t,/^checkMark$/)])
  if(pairs.filter(p=>p[2].active!==false).length===1&&pairs.every(([,n,c])=>n.active!==false&&(c.kind==='image'||c.kind==='group'&&c.children.length>0&&n.children.length>0))){
   add(tabs,'ToggleContainer')
   for(const [t,,c] of pairs){if(c.kind==='group')add(c,'Sprite');add(t,'Toggle',c)}
  }
 }
 return jobs
}
function apply(root,files,name,jobs){
 const key=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[key])),ids=new Map(),ref=__id__=>({__id__})
 function visit(n,i){
  const v=a[i]
  if(v.__type__!=='cc.Node'||v._name!==n.name||v._children.length!==n.children.length)throw Error('层级发生变化')
  ids.set(n,i);n.children.forEach((c,j)=>visit(c,v._children[j].__id__))
 }
 visit(root,1)
 bind(a,ids,jobs)
 files[key]=Buffer.from(JSON.stringify(a))
}
// Compiled lists insert view/content nodes. Use the original object map so
// legacy popup and tab bindings still address their actual node indices.
function bind(a,ids,jobs){
 const ref=__id__=>({__id__})
 for(const {n,k,target} of jobs){
  if(!ids.has(n)||target&&!ids.has(target))throw Error(n.name+' · 请保留完整页签和弹窗结构')
  if(a[ids.get(n)]._components.some(r=>a[r.__id__].__type__==='cc.'+k))continue
  const i=ids.get(n),v=a[i],props={node:ref(i),_enabled:true,__type__:'cc.'+k}
  if(k==='ScrollView')Object.assign(props,{content:ref(ids.get(target)),horizontal:false,vertical:true})
  if(k==='Layout')props['_N$layoutType']=2
  if(k==='Button'||k==='Toggle')Object.assign(props,{'_N$target':ref(i),clickEvents:[],_N$transition:0})
  if(k==='ToggleContainer')Object.assign(props,{allowSwitchOff:false,checkEvents:[]})
  if(k==='Toggle')Object.assign(props,{'_N$isChecked':target.active!==false,checkEvents:[],checkMark:a[ids.get(target)]._components.find(r=>a[r.__id__].__type__==='cc.Sprite')})
  v._components.push(ref(a.push(props)-1))
 }
}
// Map the source nodes by identity, not by child index. The compiled
// hierarchy may already include masks, views and generated content nodes.
function bindLists(compiled,objects,source,folder,write,uuid,encoder,classId,scopePlan,script){
 const {plan,find}=scopePlan
 const ids=new Map()
 for(const [copy,ref] of compiled.refs)ids.set(compiled.originals?.get(copy)||copy,ref.__id__)
 const path=new Map(),owner=new Map(),templates=new Set(compiled.templates?.map(c=>compiled.originals.get(c)))
 function index(n,parent,asset){
  if(templates.has(n))asset=n
  path.set(n,parent?parent+'/'+n.name:n.name)
  owner.set(n,asset)
  for(const c of n.children)index(c,path.get(n),asset)
 }
 index(source,'',source)
 const jobs=inspect(source)
 const nativeTabs=new Set(jobs.filter(j=>j.k==='Toggle').map(j=>j.n))
 let groups
 try{groups=plan(source,()=>{},nativeTabs)}
 catch(e){throw Error(source.name+' / '+e.message.split('。请修正命名')[0]+'。请修正交互层级或分开发送列表与交互组')}
 const scripted=new Set()
 const handlers=[]
 for(const g of groups){
  if(!ids.has(g.scope))continue
  for(const t of g.tabs)scripted.add(t)
  handlers.push(g)
 }
 const skip=new Set()
 for(const j of jobs)if(j.k==='ToggleContainer'&&j.n.children.some(t=>scripted.has(t))){
  skip.add(j.n)
  for(const t of j.n.children){skip.add(t);for(const child of t.children)skip.add(child)}
 }
 bind(objects,ids,jobs.filter(j=>!skip.has(j.n)))
 if(!handlers.length)return
 const key=uuid(),file=folder+'Interactions.js',type=classId(key)
 write(file,encoder.encode(script))
 write(file+'.meta',{ver:'1.0.5',uuid:key,importer:'javascript',isPlugin:false,loadPluginInEditor:false,subMetas:{}})
 for(const g of handlers){
  function link(n){
   if(!ids.has(n)||owner.get(n)!==owner.get(g.scope))throw Error(path.get(n)+' · 交互引用跨越独立条目或指向已排除节点，请把交互组与目标保留在同一预制体')
   if(n.script||n.bindings||n.clickEvents||n.events||n.protected||n.handBinding||n.components)
    throw Error(path.get(n)+' · 已有交互或手动绑定，请拆分后生成')
   return {__id__:ids.get(n)}
  }
  function attach(n,k,props){
   const node=link(n),refs=objects[node.__id__]._components
   if(!refs.some(r=>objects[r.__id__].__type__===k))refs.push({__id__:objects.push({__type__:k,node,_enabled:true,...props})-1})
  }
  const data={keys:g.keys,initial:g.initial}
  for(const k of ['tabs','pages','buttons','rows','detail','titles','closes'])data[k]=g[k].map(link)
  data.normal=g.pairs.map(p=>link(p[0]))
  data.checked=g.pairs.map(p=>link(p[1]))
  data.dots=g.tabs.map(t=>find(t,/^(dot|redDot|红点|提示点|badge|hintDot)$/i)[0]).map(n=>n?link(n):null)
  for(const n of [...g.tabs,...g.rows,...g.buttons,...g.closes])
   attach(n,'cc.Button',{'_N$target':link(n),clickEvents:[],_N$transition:0,'_N$interactable':true})
  attach(g.scope,type,data)
 }
}
module.exports={inspect,apply,bindLists}
