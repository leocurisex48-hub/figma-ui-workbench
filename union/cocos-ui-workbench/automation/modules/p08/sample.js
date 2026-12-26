'use strict'
function flatten(snapshot,config={},keepSubtrees=[]){
 const nodes=[]
 function visit(n,parent){
  const {fid:id,kind:type,children,png,sourceId,...meta}=n
  if(meta.skip===false)delete meta.skip
  nodes.push({...meta,id,type,parent,children:children.map(c=>c.fid)})
  children.forEach(c=>visit(c,id))
 }
 visit(snapshot.root,null)
 return structuredClone({version:1,root:snapshot.root.fid,nodes,keepSubtrees,config})
}
module.exports={flatten}
