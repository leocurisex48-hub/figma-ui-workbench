'use strict'
const verify=require('./preflight')
verify()
const {create:advanced}=require('./modules/p08')
const {normalize,guard}=require('./modules/p11-generation')
const interaction=require('./interaction')
const {validate}=require('../core')
const {writeNew}=require('../importer')
const crypto=require('crypto')
const version='2.4.0-dev.27'
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex')
const walk=n=>[n,...n.children.flatMap(walk)]
function fill(rgba){
 const {PNG}=require('./modules/p01/node_modules/pngjs/lib/png.js')
 const png=new PNG({width:2,height:2})
 for(let i=0;i<4;i++)png.data.set(rgba.map(x=>Math.round(x*255)),4*i)
 return PNG.sync.write(png).toString('base64')
}
function create({project,snapshot}){
 const raw=structuredClone(snapshot),jobs=new Map()
 let engine
 return q=>{
  try{
   verify()

   if(!['preview','generate','changes','apply'].includes(q.op))throw Error('UNKNOWN_OP')
   const saved=require('./local')(project),config={...saved,...q.config}
   for(const key of ['aliases','names'])if(saved[key])config[key]={...saved[key],...q.config?.[key]}
   const folder=q.folder||'assets',images=q.images||''
   const write=mode=>writeNew(project,folder,q.name,{...structuredClone(raw),bridgeRevision:0},0,fill,mode,q.token,images,q.before,null,mode==="new"&&folder==="assets"&&!images)
   if(q.incremental||config.incremental||['changes','apply'].includes(q.op)){
    const checked=guard(q.before,raw)
    if(!checked.ok){
     const reason=checked.warnings.find(w=>w.code==='INCREMENTAL_BLOCKED')?.reason||'protectedChange'
     return {ok:false,version,error:'INCREMENTAL_BLOCKED',code:'INCREMENTAL_BLOCKED',reason,message:require('../block').messages[reason],warnings:checked.warnings}
    }
    if(!['changes','apply'].includes(q.op))return {ok:false,version,error:'INCREMENTAL_BLOCKED: use changes then apply'}
    const risk=interaction.plan({snapshot:raw,config:{...config,incremental:true}})
    const blocked=risk.warnings.filter(w=>w.code==='INCREMENTAL_BLOCKED'&&w.reason!=='alphaUnknown')
    if(blocked.length)return {ok:false,version,error:'INCREMENTAL_BLOCKED',warnings:blocked}

    return {ok:true,version,...write(q.op==='changes'?'preview':'apply')}
   }
   validate(raw)
   if(raw.root.psdRoot||require('../psd').hasLists(raw.root)){
    if(!raw.root.psdRoot&&(q.aiCreate||q.keepSubtrees?.length))throw Error('列表请使用本地规则，不能覆盖保护项')
    if(q.aiCreate)throw Error('PSD 仅使用本地规则')
    if(q.op==='preview')require('../psd').compile(raw.root,n=>require('../margin')(project,n.psdPath))
    const token=hash([raw,folder,images,q.name,version])
    if(q.op==='preview')return {ok:true,version,token,personal:true,components:[raw.root.psdRoot?'PSD':'ScrollView'],warnings:[]}
    if(q.token!==token||!q.key)throw Error('STALE')
    const old=jobs.get(q.key)
    if(old&&old.token!==token)throw Error('CONFLICT')
    if(old&&require('../psd').hasLists(raw.root))throw Error('列表已生成，请另取名称新建')
    if(old)return structuredClone(old)
    const result={ok:true,version,token,...write('new')}
    jobs.set(q.key,structuredClone(result))
    return result
   }
   if(q.personal){const result=require("./signin")(project,q,raw,config,fill)||require("./tasks")(project,q,raw,config,fill)||require('./scopes')(project,q,raw,config,fill)||require("./system")(project,q,raw,config,fill);if(result)return result}
   const normalized=normalize(raw),snapshot=normalized.snapshot
   const rules=interaction.plan({snapshot,config,keepSubtrees:[...new Set([...(q.keepSubtrees||[]),...normalized.keepSubtrees])]})
   const warnings=[...normalized.warnings,...rules.warnings]
   const edited=walk(raw.root).some(n=>n.kind==='text'||n.alpha!=null&&n.alpha!==255||n.projectFrame||n.emptySprite||n.mask||n.outline||n.shadow||n.skip||n.active===false||n.localId||n.copyOf||n.ax!=null&&n.ax!==.5||n.ay!=null&&n.ay!==.5)
   if(q.personal&&require('./style').inspect(raw.root).length&&!raw.root.designSource?.startsWith('psd:')&&!config.nativeOnly&&!q.incremental&&raw.root.fid&&!config.mode&&(!config.template||config.template==='auto')&&!config.roles&&!config.rename&&!config.names&&!config.manualMerge){
    const style=require('./style'),copy=structuredClone(raw),jobs=style.inspect(copy.root)
    // Only inspect a pristine checkMark's other protections. Actual visibility is preserved in serialization.
    for(const job of jobs)if(job.k==='Toggle'&&job.target.active===false)delete job.target.active
    const checked=normalize(copy),safe=interaction.plan({snapshot:checked.snapshot,config,keepSubtrees:[...checked.keepSubtrees,...(q.keepSubtrees||[])]})
    const warnings=[...checked.warnings,...safe.warnings]
    if(!safe.config.nativeOnly&&!safe.keepSubtrees.length&&!warnings.length&&(!jobs.some(j=>j.k==='Toggle')||config.tabs===undefined)&&
       jobs.length&&walk(raw.root).every(n=>!n.skip&&!n.components&&!n.mask&&!n.binding&&!n.button&&!n.blockInput&&!n.projectFrame&&!n.events&&!n.script&&!n.layout)){
     const token=hash([raw,config,q.name,version,jobs.map(j=>j.k)])
     if(q.op==='preview')return {ok:true,token,personal:true,warnings,components:jobs.map(j=>j.k)}
     if(q.token!==token||!q.key||folder!=='assets'||images)throw Error('STALE')
     return {ok:true,version,...writeNew(project,folder,q.name,{...structuredClone(raw),bridgeRevision:0},0,fill,'new',null,'',null,(root,files,name)=>style.apply(root,files,name,style.inspect(root)),true)}
    }
   }
   if(q.personal&&q.quick&&raw.root.children.every(c=>!c.children.length)&&!q.aiCreate&&!rules.keepSubtrees.length&&warnings.every(w=>w.code==="LOW_EVIDENCE"||w.code==="NO_SOURCE")&&
    !config.mode&&!config.roles&&!config.rename&&!config.manualMerge&&!config.tabs&&(!config.template||config.template==='auto')&&
    !/系统$|System$/i.test(raw.root.name)&&!raw.root.designSource?.startsWith('psd:')&&raw.root.fid&&
    walk(raw.root).every(n=>n.fid&&!n.skip&&!n.binding&&!n.components&&!n.script&&!n.projectFrame&&!n.mask&&!n.events&&!n.button&&!n.layout&&!n.locked&&!n.bindings&&!n.handBinding&&!n.animation&&!n.protected&&!n.keep&&!n.manual&&!n.projectPath&&!n.clickEvents&&n.active!==false&&['group','text','image','fill'].includes(n.kind))&&
    !config.names&&!config.keepSubtrees){
     const token=hash([raw,config,q.name,version])
     if(q.op==='preview')return {ok:true,token,personal:true,warnings:[],components:['Native']}
     if(q.token!==token||!q.key||folder!=='assets'||images)throw Error('STALE')
     return {ok:true,version,...write('new')}
   }
   const native=rules.config.nativeOnly||config.mode==='native'||edited||!raw.root.fid||raw.root.designSource?.startsWith('psd:')
   if(!native){
    engine??=advanced({project,snapshot})
    const v=engine({...q,config:rules.config,keepSubtrees:rules.keepSubtrees})
    return {...v,engine:v.version,version,warnings:[...warnings,...(v.warnings||[])]}
   }
   const token=hash([raw,config,folder,images,rules.keepSubtrees,version])
   if(q.op==='preview'){
    const {flatten}=require('./modules/p08/sample')
    // Match core.pack: the root is always emitted. A skipped child excludes
    // its entire subtree. Inactive nodes alone are still serialized.
    const before=flatten(snapshot).nodes
    const byId=new Map(before.map(n=>[n.id,n]))
    const nodes=[],mapping=[]
    function visit(n,parentPath,excludedBy){
     const path=parentPath?parentPath+'/'+n.name:n.name
     const skip=excludedBy??(n.parent!==null&&n.skip?n.id:null)
     mapping.push({id:n.id,path,targetId:skip?null:n.id,action:skip?'exclude':'keep',
      reason:skip===n.id?'skip':skip?'ancestorSkip':'serialize',excludedBy:skip})
     if(!skip)nodes.push({...n,children:n.children.filter(id=>!byId.get(id).skip)})
     for(const id of n.children)visit(byId.get(id),path,skip)
    }
    visit(before[0],'',null)
    return {ok:true,version,token,layout:{template:'Native'},nodes,before,mapping,warnings:[...warnings,'原生导出保留编辑属性，未应用模板或合图'],keepSubtrees:rules.keepSubtrees}
   }
   if(q.token!==token||!q.key)throw Error('STALE')
   const prev=jobs.get(q.key)
   if(prev&&(prev.token!==token||prev.name!==q.name))throw Error('CONFLICT')
   if(prev)return structuredClone(prev)
   const result={ok:true,token,version,name:q.name,...write('new')}
   jobs.set(q.key,structuredClone(result))
   return result
  }catch(e){return {ok:false,version,issues:e.issues,error:e.message.slice(0,220),code:e.code,reason:e.reason,warnings:e.warnings}}
 }
}
module.exports={create,version,guard}
