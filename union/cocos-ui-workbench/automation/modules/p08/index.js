'use strict'
require('../../preflight')()
const {flatten}=require('./sample'),fs=require('fs'),assert=require('assert/strict')
const {materialize,serialize,commit}=require('./pack')
const sha=v=>require('crypto').createHash('sha256').update(JSON.stringify(v)).digest('hex')
const version='2.1.0-dev.1'
function plan(input){
 const tree=structuredClone(input)
 tree.nodes.forEach(n=>n.type=n.type||n.kind)
 const layout=require('../p05').plan(tree)
 const optimization=layout.template==='Preserve'?{merge:[],keep:tree.nodes.map(n=>({id:n.id,reason:'Preserve'})),warnings:[]}:require('../p07').plan({...tree,layout})
 const result=require('../p06').plan({...tree,layout,optimization})
 const ids=new Set(result.nodes.map(n=>n.id))
 const map=new Map(result.mapping.map(m=>[m.id,m]))
 assert.equal(ids.size,result.nodes.length)
 assert.equal(map.size,tree.nodes.length)
 const grouped=new Set()
 for(const g of optimization.merge){
  assert(ids.has(g.outputId),'missing group '+g.outputId)
  for(const id of g.ids){
   assert(!grouped.has(id));grouped.add(id)
   assert.equal(map.get(id)?.targetId,g.outputId)
  }
 }
 for(const n of tree.nodes)assert(map.has(n.id))
 const warnings=[...layout.warnings,...optimization.warnings,...result.warnings]
 for(const n of tree.nodes)if(n.liveText)warnings.push({id:n.id,code:'TEXT_APPROXIMATION',effects:n.liveText.effects,fill:n.liveText.fills?.[0]?.type,tracking:n.liveText.letterSpacing?.value})
 return {...result,layout,optimization,warnings,before:tree.nodes,config:tree.config}
}
function create({project,snapshot}){
 const source=structuredClone(snapshot),jobs=new Map()
 let memo
 function prepare({config={},keepSubtrees=[]}){
  if(config.mode==='legacy'){
   const old=require('../p01').compose(source,{textMode:config.textMode,keepSubtrees})
   return {root:old.data.root,view:{...old.tree,legacy:old.plan}}
  }
  const view=plan(flatten(source,config,keepSubtrees))
  return {view,root:materialize(source,view)}
 }
 return function call(q){
  const start=performance.now()
  try{
   assert(['preview','generate'].includes(q.op),'UNKNOWN_OP')
   const signature=JSON.stringify([q.config||{},q.keepSubtrees||[],q.name])
  const hit=memo&&memo.signature===signature
  if(!hit)memo={signature,...prepare(q)}
  const {view,root}=structuredClone(memo)
   const token=sha([version,source,q.config||{},q.keepSubtrees||[],view])
   if(q.op==='preview')return {ok:true,version,token,reused:!!hit,ms:performance.now()-start,...view}
   assert(q.token===token,'STALE')
   assert(typeof q.key==='string'&&q.key.length>0,'KEY')
   const digest=sha([q.name,token])
   const prev=jobs.get(q.key)
   if(prev){assert(prev.digest===digest,'CONFLICT');return structuredClone(prev.response)}
   assert(/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(q.name),'NAME')
   const files=view.legacy?require('../../src/creator/figma-ui-workbench/core').pack(root,q.name):serialize(root,view,q.name)
   const url=commit(project,q.name,files)
   const response={ok:true,version,token,url,reused:!!hit,ms:performance.now()-start,images:Object.keys(files).filter(f=>f.endsWith('.png')).length}
   jobs.set(q.key,{digest,response:structuredClone(response)})
   return response
  }catch(e){return {ok:false,error:e.message.slice(0,180),ms:performance.now()-start}}
 }
}
module.exports={create,plan,version}
