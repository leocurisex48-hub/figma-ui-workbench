'use strict'
require('../../preflight')()
const fs=require('node:fs'), path=require('node:path')
const {PNG}=require('./node_modules/pngjs/lib/png.js')
const {request,writeNew}=require('../../src/creator/figma-ui-workbench/importer')
const {validate}=require('../../src/creator/figma-ui-workbench/core')
const hash=x=>require('node:crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex')
function check(ok,code='INVALID'){if(!ok)throw Object.assign(Error(code),{reason:code})}
function flatten(data){
  const nodes=[], seen=new Set()
  function visit(n,parent){
    const {png,children,...attrs}=n,id=n.fid
    check(typeof id==='string'&&id&&!seen.has(id),'BAD_ID')
    seen.add(id)
    nodes.push({...attrs,id,parent,type:n.type||n.kind.toUpperCase(),children:children.map(c=>c.fid)})
    children.forEach(c=>visit(c,id))
  }
  visit(validate(data),null)
  return {version:1,root:data.root.fid,nodes,keepSubtrees:[]}
}
const defaults={merge:require('../p02'),text:require('../p03'),remove:require('../p04')}
function plan(input,plugins=defaults){
  const out={merge:[],text:[],remove:[],warnings:[]}
  for(const key of ['merge','text','remove']){
    if(!plugins[key])continue
    const copy=structuredClone(input)
    if(key==='remove'){
      const local=new Set(copy.nodes.map(n=>n.id))
      copy.keepSubtrees=(copy.keepSubtrees||[]).filter(id=>local.has(id))
      for(const n of copy.nodes)if(n.fid===n.id){delete n.fid;if(n.id===copy.root)delete n.designSource}
    }
    const r=plugins[key].plan(copy)
    check(Array.isArray(r[key]))
    out[key]=r[key]
    out.warnings.push(...(r.warnings||[]))
  }
  return out
}
const raster=require('./raster')
function transform(data,q,plugins){
  const tree=flatten(data), map=new Map()
  function visit(n){map.set(n.fid,n);n.children.forEach(visit)}
  visit(data.root)
  const keep=new Set()
  function protect(n){check(n);keep.add(n.fid);n.children.forEach(protect)}
  tree.keepSubtrees=q.keepSubtrees||[]
  tree.keepSubtrees.filter(id=>map.has(id)).forEach(id=>protect(map.get(id)))
  const mode=q.textMode===undefined?'default':q.textMode
  check(mode==='default'||mode==='approximate','BAD_TEXT_MODE')
  if(mode==='approximate')plugins={...plugins,text:require('./approximate')}
  const p=plan(tree,plugins)
  if(q.merge!==undefined)p.merge=q.merge
  const used=new Set(keep)
  function take(id){
    const n=map.get(id)
    check(n&&!used.has(id)&&!n.children.length&&!n.button&&!n.skip&&n.active!==false,'PROTECTED')
    used.add(id)
    return n
  }
  for(const entry of p.text){
    const n=take(entry.id)
    Object.assign(n,plugins.text.applyText(structuredClone(n),entry))
    delete n.png
  }
  for(const id of p.remove){
    const n=take(id)
    check(n!==data.root&&n.kind==='group')
    const parent=map.get(tree.nodes.find(t=>t.id===id).parent)
    parent.children=parent.children.filter(c=>c!==n)
  }
  for(const {parent,ids} of p.merge){
    const par=map.get(parent)
    check(par?.kind==='group'&&Array.isArray(ids)&&ids.length>=2,'BAD_GROUP')
    const list=ids.map(take),start=par.children.indexOf(list[0])
    check(list.every((n,i)=>par.children[start+i]===n&&['fill','image'].includes(n.kind)),'ORDER_OR_KIND')
    const fid='merged-'+hash(ids)
    check(!map.has(fid),'BAD_ID')
    par.children.splice(start,list.length,{fid,name:'Merged',kind:'image',children:[],...raster(list)})
  }
  validate(data)
  return {plan:p,tree:{...flatten(data),keepSubtrees:tree.keepSubtrees}}
}
function create({project,pair,port=41739,timeout=30000,plugins=defaults}){
  const base=fs.realpathSync(project),jobs=new Map()
  const get=(route,method)=>request(pair,route,port,method)
  const projectId=require('crypto').createHash('sha256').update(base).digest('hex')
  function verify(name){
    check(typeof name==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(name))
    let dir=base
    for(const part of ['assets','P01',name,name+'.prefab']){
      dir=path.join(dir,part)
      check(fs.realpathSync(dir)===dir,'UNSAFE_PATH')
    }
    return verifyFile(dir)
  }
  function verifyFile(dir){
    const records=JSON.parse(fs.readFileSync(dir,'utf8'))
    check(Array.isArray(records)&&records[0]?.__type__==='cc.Prefab'&&records[records[0].data.__id__]?.__type__==='cc.Node','BAD_PREFAB')
    JSON.stringify(records,(_,v)=>{if(v?.__id__!==undefined)check(Number.isInteger(v.__id__)&&records[v.__id__],'BAD_REFERENCE');return v})
    return {nodes:records.filter(r=>r.__type__==='cc.Node').length}
  }
  async function run(q,deadline){
    const {op,name,key}=q
    if(op==='status'){const s=await get('/status');return {version:'1.2.0',automation:s.automation===1,creator:s.creator===projectId,bridge:s.version,revision:s.revision,selected:!!s.current}}
    if(op==='validate')return verify(name)
    if(op==='result'){check(jobs.has(key),'NOT_FOUND');return jobs.get(key).result}
    if(op==='capture'){
      const receipt=await get('/capture','POST')
      const snapshot=await get('/selection')
      check(receipt.revision===snapshot.bridgeRevision,'STALE')
      return {token:hash(snapshot),revision:receipt.revision,root:snapshot.root.fid}
    }
    if(op==='refresh'){
      const job=jobs.get(key)
      check(job&&job.result.state==='written','NOT_FOUND')
      verify(job.name)
      const r=await get('/refresh/'+projectId+'/'+job.name,'POST')
      job.result.creator=r.ready?'ready':'unconfirmed'
      return job.result
    }
    check(['selection','tree','preview','merge','generate'].includes(op),'UNKNOWN_OP')
    const data=await get('/selection'),token=hash(data)
    check(performance.now()<deadline,'TIMEOUT')
    if(op==='selection')return {token,revision:data.bridgeRevision,root:data.root.fid}
    if(op==='tree')return {token,...flatten(data)}
    check(q.token===token,'STALE')
    if(op==='merge')check(q.merge?.length)
    const result=transform(data,q,plugins)
    if(op!=='generate')return {token,...result}
    check(typeof name==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(name))
    check(typeof key==='string'&&key.length>0&&key.length<=128)
    const {textMode='default',...params}=q
    const digest=hash({...params,textMode})
    check(hash(await get('/selection'))===token,'STALE')
    check(performance.now()<deadline,'TIMEOUT')
    if(jobs.has(key)){
      check(jobs.get(key).digest===digest,'CONFLICT')
      if(jobs.get(key).result.state!=='failed')return jobs.get(key).result
    }
    let verified,written
    try{
      written=writeNew(base,'assets/P01',name,data,data.bridgeRevision,rgba=>raster([{kind:'fill',rgba,x:0,y:0,w:1,h:1}]).png,'new',null,'',file=>{
        try{verified=verifyFile(file)}catch{check(false,'VERIFY_FAILED')}
      })
    }catch(e){
      if(e.reason==='VERIFY_FAILED')jobs.set(key,{digest,name,result:{key,state:'failed',error:e.reason}})
      throw e
    }
    const response={key,...written,state:'unverified',plan:result.plan}
    jobs.set(key,{digest,name,result:response})
    Object.assign(response,verified,{state:'written'})
    response.deadlineExceeded=performance.now()>=deadline
    return response
  }
  return async q=>{
    const start=performance.now(),elapsed=()=>Math.round(performance.now()-start)
    let timer
    try{
      const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject({reason:'TIMEOUT'}),timeout)})
      const result=await Promise.race([run(structuredClone(q),start+timeout),limit])
      return {ok:true,ms:elapsed(),result:structuredClone(result)}
    }catch(e){return {ok:false,ms:elapsed(),...(q?.op==='generate'?{key:q.key,state:jobs.get(q.key)?.result.state||'no_receipt'}:{}),error:e.reason||(/408|超时/.test(e.message)?'TIMEOUT':/配对/.test(e.message)?'AUTH':/已存在/.test(e.message)?'EXISTS':/尚未/.test(e.message)?'EMPTY':/启动/.test(e.message)?'OFFLINE':'INVALID')}}
    finally{clearTimeout(timer)}
  }
}
function compose(snapshot,q={}){
  const data=structuredClone(snapshot)
  return {...transform(data,q,defaults),data}
}
module.exports={create,plan,compose}
