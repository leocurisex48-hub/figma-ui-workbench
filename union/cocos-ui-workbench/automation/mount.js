'use strict'
const crypto=require('crypto')
module.exports=(data,parent,order,name,xy)=>{
 const slot=structuredClone(data[1]),info=structuredClone(data[slot._prefab.__id__])
 info.fileId=crypto.randomUUID().replace(/-/g,'').slice(0,22)
 slot._name=name;slot._children=[];slot._components=[];slot._parent=parent
 slot._contentSize.width=slot._contentSize.height=0
 slot._trs.array=[...xy,0,0,0,0,1,1,1,1]
 slot._prefab={__id__:data.push(info)-1}
 const ref={__id__:data.push(slot)-1}
 data[parent.__id__]._children.splice(order,0,ref)
 return ref
}
