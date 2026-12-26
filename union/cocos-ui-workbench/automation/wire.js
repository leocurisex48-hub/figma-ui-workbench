'use strict'
// Only the private process channel uses this envelope. Keep PNG key order for token parity.
function transform(request,refs,decode){
 const bad=()=>{throw Error('图片传输索引或大小异常，请重新发送')}
 const seen=new Map(),previous=[],taken=new Set()
 let bytes=0
 function walk(node,depth){
  if(!node||!Array.isArray(node.children)||previous.length>=10000||depth>80)bad()
  const copy={...node},i=previous.length
  if(decode&&Object.prototype.hasOwnProperty.call(refs,i)){
   const j=refs[i]
   if(copy.png!==''||!Number.isInteger(j)||j<0||j>=i||typeof previous[j]!=='string'||!previous[j])bad()
   copy.png=previous[j];taken.add(i)
  }
  const value=copy.png
  if(typeof value==='string'&&value){
   bytes+=/[^\x00-\x7F]/.test(value)?new TextEncoder().encode(value).length:value.length
   if(bytes>100*1024*1024)bad()
   if(!decode){
    if(seen.has(value)){refs[i]=seen.get(value);copy.png=''}
    else seen.set(value,i)
   }
  }
  previous.push(value)
  copy.children=node.children.map(c=>walk(c,depth+1))
  return copy
 }
 const root=walk(request.snapshot.root,0)
 if(decode&&taken.size!==Object.keys(refs).length)bad()
 return {...request,snapshot:{...request.snapshot,root}}
}
exports.encode=q=>{
 if(Array.isArray(q))throw Error('请求格式无效')
 if(q.quick&&Array.isArray(q.snapshot)){
  const [version,snapshot,refs]=q.snapshot
  if(version!=='png-v1'||q.snapshot.length!==3)throw Error('快照格式无效')
  return [version,{...q,snapshot},refs]
 }
 if(!q.quick||!q.snapshot||!q.snapshot.root)return q
 const refs=Object.create(null)
 return ['png-v1',transform(q,refs,false),refs]
}
exports.decode=wire=>{
 if(!Array.isArray(wire))return wire
 if(wire.length!==3||wire[0]!=='png-v1'||!wire[2]||typeof wire[2]!=='object'||Array.isArray(wire[2]))throw Error('请求格式无效')
 return transform(wire[1],wire[2],true)
}
