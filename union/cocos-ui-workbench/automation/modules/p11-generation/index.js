'use strict'
const {isDeepStrictEqual:equal}=require('util')
const valid=id=>typeof id==='string' && !!id.trim()
const prefix='p11-local:'
const protectedKeys=['manual','manualRect','locked','binding','bindings','manualBindings','events','clickEvents','components','animations','animation','layout','transform','rotation','scaleX','scaleY','mask','blockInput','emptySprite','projectFrame','projectPath','renderOverride','parts','copyOf','localId','keep','skip','protected','selected','isChecked']
const identityKeys=['uuid','texture','frame','textureUuid','frameUuid','spriteFrameUuid','rawTextureUuid','prefabUuid','fileId','subMetas','mapping','recipe','rows','baseline','handBindings','manualBinding','assetUuid','spriteFrame','bindings','keepSubtrees']
const present=x=>x!=null && x!==false && (!Array.isArray(x)||x.length)
function rows(snapshot){
 if(snapshot?.version!==1)throw Error('P11_VERSION')
 const list=[],seen=new Set()
 function visit(n,parent,index,depth){
  if(!n||seen.has(n)||depth>80||list.length>=10000||!Array.isArray(n.children))throw Error('P11_TREE')
  if(![n.x,n.y,n.w,n.h].every(v=>Number.isFinite(v)&&Math.abs(v)<1e7)||n.w<=0||n.h<=0||
    ['ax','ay'].some(k=>n[k]!=null&&(!Number.isFinite(n[k])||n[k]<0||n[k]>1)))throw Error('P11_GEOMETRY')
  seen.add(n)
  list.push({n,parent,index})
  n.children.forEach((c,i)=>visit(c,n,i,depth+1))
 }
 visit(snapshot.root,null,0,0)
 return list
}
function block(id,reason){return {id,code:'INCREMENTAL_BLOCKED',reason}}
function pixelRisk(n,decode){
 if(n.transparent===true||n.alphaMax===0||n.sourceSize&&!n.png)return 'transparent'
 if(n.kind!=='image')return
 if(!valid(n.png))return 'alphaUnknown'
 if(!decode)return
 try{
  if(n.png.length>33554432)return 'alphaUnknown'
  const bytes=Buffer.from(n.png,'base64')
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
  if(!w||!h||w>8192||h>8192||w*h>16777216)return 'alphaUnknown'
  const {PNG}=require('../p01/node_modules/pngjs/lib/png.js')
  const {data}=PNG.sync.read(bytes)
  for(let i=3;i<data.length;i+=4)if(data[i])return
  return 'transparent'
 }catch{return 'alphaUnknown'}
}
function normalize(input){
 const snapshot=typeof structuredClone==='function'?structuredClone(input):require('v8').deserialize(require('v8').serialize(input))
 const list=rows(snapshot),counts=new Map(),warnings=[],keep=new Set()
 for(const {n} of list)counts.set(n.fid,(counts.get(n.fid)||0)+1)
 let serial=0
 for(const {n} of list){
  const id=n.fid
  if(!valid(id)||counts.get(id)>1){
   n.p11OriginalFid=id??null
   do{n.fid=prefix+(++serial)}while(counts.has(n.fid))
   n.p11Issue=valid(id)?'DUPLICATE_ID':'MISSING_ID'
  }
  if(n.fid.startsWith(prefix)||n.p11Issue){
   warnings.push(block(n.fid,n.p11Issue==='MISSING_ID'?'missingId':n.p11Issue==='DUPLICATE_ID'?'duplicateId':'temporaryId'))
   keep.add(n.fid)
  }
  const risk=pixelRisk(n,false)
  if(risk){warnings.push(block(n.fid,risk));keep.add(n.fid)}
  if(n.kind==='text'||n.active===false||protectedKeys.some(k=>present(n[k]))||
     identityKeys.some(k=>present(n[k]))||n.button===true||n.alpha!=null&&n.alpha!==255||
     !['image','fill','group'].includes(n.kind))keep.add(n.fid)
 }
 for(const id of snapshot.keepSubtrees||[]){
  if(counts.get(id)===1)keep.add(id)
  else warnings.push({id,code:'UNKNOWN_KEEP'})
 }
 if(!valid(snapshot.root.designSource))warnings.push({id:snapshot.root.fid,code:'NO_SOURCE'})
 return {snapshot,keepSubtrees:[...keep],warnings}
}
function guard(before,after){
 const warnings=[]
 const issue=(id,code,field)=>warnings.push({id,code,field})
 let a,b
 try{a=normalize(before);b=normalize(after)}catch(e){return {ok:false,warnings:[{code:'INVALID_SNAPSHOT',reason:e.message}]}}
 warnings.push(...a.warnings,...b.warnings)
 for(const s of [a,b])for(const {n} of rows(s.snapshot)){
  if(n.kind==='image'&&!pixelRisk(n,false)){
   const risk=pixelRisk(n,true)
   if(risk)warnings.push(block(n.fid,risk))
  }
 }
 const root=before.root.fid
 function compare(x,y,id,keys){
  for(const key of new Set([...keys,...Object.keys(x),...Object.keys(y)].filter(k=>keys.includes(k)||/uuid|bind|manual|event|mapping|fileId/i.test(k))))if(!equal(x[key],y[key]))issue(id,'PROTECTED_CHANGE',key)
 }
 compare(before,after,root,[...identityKeys,...protectedKeys,'source','sourceType','designSource','documentId','sync','map'])
 const old=rows(a.snapshot),incoming=new Map(rows(b.snapshot).map(r=>[r.n.fid,r]))
 // Keep nodes intact in automatic plans. An unchanged asset identity alone
 // must not prohibit native, same-size pixel refresh.
 const frozen=new Set(before.keepSubtrees||[])
 for(const {n} of old){
  if(protectedKeys.some(k=>present(n[k]))||Object.keys(n).some(k=>/bind|manual|event/i.test(k)&&present(n[k]))||
     n.active===false||n.button||n.kind==='text')frozen.add(n.fid)
 }
 const shared=new Map()
 for(const {n,parent,index} of old){
  const id=n.fid,r=incoming.get(id)
  if(!r){issue(id,'REMOVED');continue}
  incoming.delete(id)
  const m=r.n
  if(parent?.fid!==r.parent?.fid||index!==r.index)issue(id,'ORDER_OR_PARENT')
  compare(n,m,id,[...identityKeys,...protectedKeys,'kind','designSource','sourceSize','trimEdges','pixelRatio','scale','ax','ay','active','button'])
  if(frozen.has(parent?.fid))frozen.add(id)
  if(frozen.has(id)&&!equal(n,m))issue(id,'KEEP_CHANGED')
  if(n.kind==='image'){
   if(!valid(n.png)||!valid(m.png))issue(id,'MISSING_PNG')
   compare(n,m,id,['w','h'])
   if(n.png!==m.png){
    const dims=s=>typeof s==='string'?Buffer.from(s.slice(0,32),'base64'):Buffer.alloc(0)
    const x=dims(n.png),y=dims(m.png)
    if(x.length!==24||y.length!==24||!x.equals(y))issue(id,'FRAME_CHANGED')
   }
   const key=n.textureUuid||n.texture||n.frameUuid||n.png
   if(shared.has(key)&&shared.get(key)!==m.png)issue(id,'SHARED_SPLIT')
   shared.set(key,m.png)
  }
 }
 for(const id of incoming.keys())issue(id,'ADDED')
 return {ok:!warnings.length,warnings}
}
module.exports={normalize,guard}
