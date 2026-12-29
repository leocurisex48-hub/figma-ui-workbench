'use strict'
const fs=require('fs'),crypto=require('crypto'),{classId}=require('./modules/p08/pack')
const {all,find,plan}=require('./scope-plan')
function diagnose(root){
 const issues=[]
 function report(node,reason){
  if(issues.length>=60){issues[0].limited=true;return}
  const path=[],indices=[]
  function visit(n,parent){
   const same=parent?parent.children.filter(c=>c.name===n.name):[n]
   path.push((/[\/\r\n\\]/.test(n.name)?JSON.stringify(n.name):n.name)+(same.length>1?'（同名第'+(same.indexOf(n)+1)+'项）':''))
   if(n===node)return true
   for(const [i,c] of n.children.entries()){
    indices.push(i)
    if(visit(c,n))return true
    indices.pop()
   }
   path.pop()
  }
  if(visit(root))issues.push({path:path.join(' / '),indices,fid:node.fid||'',reason,total:node.children.length,children:node.children.slice(0,12).map(c=>c.name)})
 }
 try{plan(root,report)}catch(e){if(!issues.length)throw e}
 return issues
}
module.exports=function(project,q,raw,config,fill){
 if(!q.quick||q.aiCreate||q.keepSubtrees?.length||raw.keepSubtrees?.length||config.tabs!=null||config.nativeOnly||config.mode||config.template&&config.template!=='auto'||config.roles||config.rename||config.manualMerge||config.names||raw.root.designSource?.startsWith('psd:'))return
 if(raw.root.children.some(n=>/(主界面|首页|^main)$/i.test(n.name))&&raw.root.children.some(n=>/(详情|详情页|^detail)$/i.test(n.name))&&/(系统|System)$/i.test(raw.root.name))return
 let groups
 try{groups=plan(raw.root)}catch(e){e.issues=diagnose(raw.root);throw e}
 if(!groups.length||!groups.some(g=>g.tabs.length||g.rows.length)&&require('./style').inspect(raw.root).length)return
 const nodes=all(raw.root)
 if(nodes.some(n=>!n.fid||['protected','bindings','manual','manualRect','handBinding','handBindings','clickEvents','animations','widget','reuse','parts','projectPath','disabled','clipping','animation','locked','keep','emptySprite','transparent'].some(k=>n[k])||n.skip||n.mask||n.components||n.binding||n.script||n.events||n.projectFrame||n.localId||n.layout||n.copyOf||n.blockInput||n.rotation||n.transform||n.active===false&&!groups.some(g=>[...g.pairs.flat(),...g.tabs.flatMap(t=>find(t,/^(dot|redDot|红点|提示点|badge|hintDot)$/i)),...g.pages,...g.detail].includes(n)))||new Set(nodes.map(n=>n.fid)).size!==nodes.length)throw Error('交互层有保护或编辑，请用原生导出')
 const token=crypto.createHash('sha256').update(JSON.stringify([raw,q.name,config])).digest('hex')
 if(q.op==='preview')return {ok:true,personal:true,token,warnings:[],components:groups.map(g=>g.pages.length?'Pages':g.rows.length?'Filter':'Events')}
 if(q.token!==token||q.key!==q.name||q.folder&&q.folder!=='assets'||q.images)throw Error('STALE')
 const mapping=[]
 const decorate=(root,files,name)=>{
  const path=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[path])),ids=new Map(),ref=__id__=>({__id__})
  function visit(n,i){if(a[i]._name!==n.name||a[i]._children.length!==n.children.length)throw Error('节点不一致');ids.set(n,i);n.children.forEach((x,j)=>visit(x,a[i]._children[j].__id__))}
  visit(root,1)
  const uuid=crypto.randomUUID(),js=name+'/'+name+'Interactions.js'
  files[js]=fs.readFileSync(__dirname+'/scopes.txt')
  files[js+'.meta']=Buffer.from(JSON.stringify({ver:'1.0.5',uuid,importer:'javascript',isPlugin:false,loadPluginInEditor:false,subMetas:{}}))
  const link=n=>ref(ids.get(n))
  function attach(n,type,p){const v=a[ids.get(n)];if(!v._components.some(r=>a[r.__id__].__type__===type))v._components.push(ref(a.push({__type__:type,node:link(n),_enabled:true,...p})-1))}
  for(const g of plan(root)){
   const data={keys:g.keys,initial:g.initial}
   for(const k of ['tabs','pages','buttons','rows','detail','titles','closes'])data[k]=g[k].map(link)
   data.dots=g.tabs.map(t=>find(t,/^(dot|redDot|红点|提示点|badge|hintDot)$/i)[0]).map(n=>n?link(n):null);data.normal=g.pairs.map(p=>link(p[0]));data.checked=g.pairs.map(p=>link(p[1]))
   for(const n of [...g.tabs,...g.rows,...g.buttons,...g.closes])attach(n,'cc.Button',{'_N$target':link(n),clickEvents:[],_N$transition:0,'_N$interactable':true})
   attach(g.scope,classId(uuid),data)
  }
  files[path]=Buffer.from(JSON.stringify(require('./compact')(a,root,name,mapping,!raw.recipe)))
 }
 return {ok:true,components:groups.map(g=>g.pages.length?'Pages':g.rows.length?'Filter':'Events'),mapping,...require('../importer').writeNew(project,'assets',q.name,{...structuredClone(raw),bridgeRevision:0},0,fill,'new',null,'',null,decorate,true)}
}
module.exports.plan=plan
