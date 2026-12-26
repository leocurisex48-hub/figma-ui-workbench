'use strict'
// Operate on freshly packed nodes only. Preserve source, sync rows and texture UUIDs.
const plain=new Set(['fid','name','x','y','w','h','kind','children','button','rgba','png','ax','ay','active','alpha','visible'])
const safe=n=>Object.keys(n).every(k=>plain.has(k))&&!n.button&&n.visible!==false&&n.active!==false&&(n.alpha==null||n.alpha===255)
module.exports=function compact(tree,root,key,mapping,enabled=true){
 const drop=new Set()
 function walk(n,i,path){
  const node=tree[i],next=path.concat(node._name)
  const record=(src,action)=>mapping.push({id:src.fid,targetId:n.fid,prefab:key,path:next,fileId:tree[node._prefab.__id__].fileId,action})
  record(n,'keep')
  const c=n.children[0]
  if(enabled&&n.kind==='group'&&/^(bg|底色|背景)$/i.test(n.name)&&safe(n)&&!node._components.length&&
     n.children.length===1&&c.kind==='image'&&c.name==='Background'&&c.fid===n.fid+'#fill'&&safe(c)&&!c.children.length&&
     ['x','y','w','h','ax','ay'].every(k=>n[k]===c[k])){
   const j=node._children[0].__id__,child=tree[j],sprite=tree[child._components[0]?.__id__]
   if(child._components.length===1&&sprite?.__type__==='cc.Sprite'&&sprite._spriteFrame?.__uuid__){
    node._components=child._components
    sprite.node={__id__:i}
    node._children=[]
    drop.add(j);drop.add(child._prefab.__id__)
    record(c,'attachSprite')
    return
   }
  }
  n.children.forEach((x,j)=>walk(x,node._children[j].__id__,next))
 }
 walk(root,1,[])
 if(!drop.size)return tree
 const remap=new Map()
 const result=tree.filter((x,i)=>{if(drop.has(i))return false;remap.set(i,remap.size);return true})
 return JSON.parse(JSON.stringify(result,(k,v)=>{
  if(k!=='__id__')return v
  if(!remap.has(v))throw Error('静态底图仍被引用，取消生成')
  return remap.get(v)
 }))
}
