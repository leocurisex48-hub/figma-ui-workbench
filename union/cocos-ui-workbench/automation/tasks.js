'use strict'
const fs=require('fs'),crypto=require('crypto'),{pack}=require('../core'),{classId,commit}=require('./modules/p08/pack')
const PNG=require('./modules/p01/node_modules/pngjs').PNG
const all=n=>[n,...n.children.flatMap(all)]
function one(p,re){const a=p.children.filter(c=>re.test(c.name));if(a.length!==1)throw Error(p.name+' 请检查 '+re);return a[0]}
module.exports=function tasks(project,q,snapshot,config,fill){
 let root=structuredClone(snapshot.root)
 if(root.children.some(n=>/任务列表$/.test(n.name))&&root.children.some(n=>/^(tabs|页签)$/i.test(n.name)))root={...root,fid:root.fid+'#outer',children:[root]}
 const pages=root.children.filter(n=>n.name!=='Background'||n.fid!==root.fid+'#fill')
 if(!pages.length||!pages.some(n=>n.children.some(x=>/任务列表$/.test(x.name))))return
 if(q.aiCreate||q.keepSubtrees?.length||snapshot.keepSubtrees?.length||config.mode||config.nativeOnly||config.roles||config.rename||config.manualMerge||config.tabs===false||config.template&&config.template!=='auto')throw Error('任务状态稿需原始层级和自动配置')
 const name=q.name
 if(!/^[a-z][a-z0-9_]{1,40}$/i.test(name))throw Error('输出目录无效')
 const ids=new Set()
 for(const n of all(root)){
  if(!n.fid||ids.has(n.fid)||/^p11-local:/.test(n.fid)||n.active===false&&!n.tabAlternate||['locked','manual','skip','projectFrame','projectPath','binding','bindings','handBinding','handBindings','protected','script','components','animations','events','keep','mask','animation','layout','widget','clickEvents','transparent','reuse','parts','copyOf','localId'].some(k=>n[k]))throw Error('请检查保护层 '+n.name)
  ids.add(n.fid)
  if(n.taskStroke)n.outline=n.taskStroke
  if(n.kind==='fill'){n.kind='image';n.png=fill(n.rgba)}
  if(n.kind==='image'&&n.labelHint){
    const {text,size,line,color,align,valign,x,y,w,h}=n.labelHint
    if(typeof text!=='string'||![size,line,x,y,w,h].every(Number.isFinite)||Math.min(size,line,w,h)<=0||!/^#[a-f\d]{6}$/i.test(color))throw Error('文字数据不全')
    Object.assign(n,{kind:'text',text,size,line,color,align,valign,x,y,w,h})
  }
 }
 pages.sort((a,b)=>a.x-b.x||a.y-b.y)
 const first=pages[0],states=[]
 let signature
 for(const [i,p] of pages.entries()){
  if(p.w!==first.w||p.h!==first.h)throw Error('各状态尺寸需一致')
  const tabs=one(p,/^(tabs|页签)$/i),close=one(p,/^(关闭|btnClose)\s*\[button\]$/i),list=one(p,/任务列表$/)
  const keys=tabs.children.map(t=>t.name.replace(/\s*\[初选\]/g,''))
  const selected=tabs.children.findIndex(t=>/\[初选\]/.test(t.name))
  if(keys.length<2||new Set(keys).size!==keys.length||selected<0||tabs.children.filter(t=>/\[初选\]/.test(t.name)).length!==1)throw Error('请核对页签和唯一初选')
  const sig=JSON.stringify([keys,selected])
  if(signature&&signature!==sig)throw Error('状态间页签不一致')
  signature=sig
  const pairs=tabs.children.map((t,j)=>{
   const off=one(t,/^normal$/i),on=one(t,/^checkMark$/i)
   if(t.children.length!==2||t.button)throw Error('页签状态不明确')
   for(const a of [off,on])if(a.tabAlternate){
    const peer=a===off?on:off
    for(const dot of a.children.filter(n=>/红点/.test(n.name)&&n.kind==='image')){
     const other=one(peer,/红点/)
     dot.png=other.png;dot.x=other.x;dot.y=other.y;dot.w=other.w;dot.h=other.h
    }
   }
   on.active=j===selected;off.active=!on.active
   return {t,off,on}
  })
  const actions=[]
  for(const row of list.children){
   const title=one(row,/任务名称$/),progress=one(row,/进度文字$/),reward=one(row,/奖励文字$/)
   const button=one(row,/^(已完成|领取|前往)(\s*\[button\])?$/i)
   const action=button.name.startsWith('已完成')?'done':button.name.startsWith('领取')?'claim':'go'
   if(action==='done'?!row.name.includes('已完成'):!button.button||row.name.includes('已完成')||action==='claim'&&!row.name.includes('可领'))throw Error('按钮与任务状态不符 '+row.name)
   button.button=action!=='done'
   actions.push({button,action,id:row.fid,title,progress,reward})
  }
  if(!actions.length||!close.button)throw Error('缺少列表或关闭按钮')
  states.push({p,tabs,pairs,keys,selected,list,actions,close})
  const dx=p.x,dy=p.y
  for(const n of all(p)){n.x-=dx;n.y-=dy}
  p.active=i===0
 }
 const token=crypto.createHash('sha256').update(JSON.stringify([snapshot,name,config])).digest('hex')
 if(q.op==='preview')return {ok:true,personal:true,token,warnings:[],components:['TaskStates','ToggleContainer']}
 if(q.token!==token||!q.key||q.folder&&q.folder!=='assets'||q.images)throw Error('STALE')
 Object.assign(root,{x:0,y:0,w:first.w,h:first.h,children:pages,name})
 require('../core').validate({version:1,root})
 const files=pack(root,name),key=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[key])),nodes=all(root),refs=a.map((r,i)=>r.__type__==='cc.Node'?i:0).filter(Boolean)
 if(refs.length!==nodes.length)throw Error('层级不匹配')
 const ref=n=>({__id__:refs[nodes.indexOf(n)]})
 function attach(n,type,props){const node=ref(n),r={__id__:a.push({__type__:type,node,_enabled:true,...props})-1};a[node.__id__]._components.push(r);return r}
 for(const n of nodes)if(n.kind==='text'){
  const label=a[ref(n).__id__]._components.map(r=>a[r.__id__]).find(x=>x.__type__==='cc.Label')
  label._styleFlags=n.strong?1:0
  label['_N$overflow']=2
  label._enableWrapText=false
 }
 const links=[],desc=[]
 for(const s of states){
  attach(s.tabs,'cc.ToggleContainer',{allowSwitchOff:false,checkEvents:[]})
  const link=n=>links.push(ref(n))-1
  const entries=s.pairs.map(({t,off,on})=>{
   const checkMark=attach(on,'cc.Sprite',{})
   attach(t,'cc.Toggle',{'_N$isChecked':on.active,'_N$target':ref(t),checkMark,clickEvents:[],checkEvents:[]})
   return [link(t),link(off),link(on)]
  })
  desc.push({notes:s.p.children.filter(n=>/任务说明$/.test(n.name)).map(link),dots:all(s.tabs).filter(n=>/红点/.test(n.name)).map(link),id:s.p.fid,page:link(s.p),list:link(s.list),close:link(s.close),tabs:entries,keys:s.keys,selected:s.selected,rows:s.actions.map(r=>({id:r.id,action:r.action,button:link(r.button),labels:[r.title,r.progress,r.reward].map(link)}))})
 }
 const mapping=require('./split')(a,files,name,desc,links,states,ref)
 if(root.fid===snapshot.root.fid)mapping.unshift({id:root.fid,prefab:name,fileId:a[a[1]._prefab.__id__].fileId,action:'entry'})
 let images=0
 for(const [k,v] of Object.entries(files))if(k.endsWith('.png')){images++;if(!PNG.sync.read(Buffer.from(v)).data.some((x,i)=>i%4===3&&x))throw Error('透明图 '+k)}
 return {ok:true,components:['TaskStates','ToggleContainer'],mapping,url:commit(project,name,files),images,states:states.length}
}
