'use strict'
// Branches keep their owner's absolute position. Only the texture and style
// are borrowed from the other branch, never its event target or caption.
function build({layout,optimization,map,gen,insert,role,warnings}){
 const specs=new Map(),sources=new Map(),copies=new Map(),tabs=layout.tabs
 if(!tabs?.enabled)return {specs,sources,copies}
 const {items,groupId,selectedId}=tabs
 const container=map.get(groupId),roots=items.map(id=>map.get(id))
 const assets=optimization?.tabAssets
 const pairs=roots.map(n=>n.children.map(id=>map.get(id)))
 const ids=pairs.map(pair=>pair[0]?.id)
 const fallback=reason=>{
  warnings.push({code:'TABS_KEEP_BUTTONS',reason})
  container.name='btns'
  roots[0].name='btnContinue';roots[1].name='btnWarehouse'
  return {specs,sources,copies}
 }
 if(!assets||assets.normalId!==ids[0]||assets.checkMarkId!==ids[1]||ids[0]===ids[1])return fallback('missing or mismatched state textures')
 if(pairs.some(pair=>pair.length!==2||pair[0].kind!=='image'||pair[1].kind!=='text'||
   role(pair[1].id)!=='caption'||pair.some(n=>n.children.length)))return fallback('expected static plate and editable caption')
 const [a,b]=roots
 const spacingX=b.x-a.x-a.w
 const props={type:'HORIZONTAL',resizeMode:'NONE',spacingX,
  paddingLeft:a.x-container.x,paddingRight:container.x+container.w-b.x-b.w,
  paddingTop:a.y-container.y,paddingBottom:container.y+container.h-a.y-a.h}
 if(!Object.values(props).every(x=>typeof x==='string'||Number.isFinite(x)))return fallback('invalid geometry')
 specs.set(groupId,[['cc.ToggleContainer',{allowSwitchOff:false,selectedId,items:items.slice()}],['cc.Layout',props]])
 container.name='tabs'
 const styles=pairs.map(([,label])=>structuredClone(label))
 for(const [i,item] of roots.entries()){
  const checked=item.id===selectedId
  item.name='tab'+(i+1);item.button=false;item.children=[]
  for(const [j,state] of ['normal','checkMark'].entries()){
   const branch=insert(gen(item.id+':'+state),state,item.id,[],{x:item.x,y:item.y,w:item.w,h:item.h},'group')
   branch.active=checked===(j===1)
   item.children.push(branch.id)
   const [plate,caption]=pairs[i]
   const branchNodes=[plate,caption].map(source=>{
    if(i===j)return source
    const child=structuredClone(source)
    child.id=gen(item.id+':'+state+':'+(source===plate?'image':'label'))
    if(child.fid)child.fid=child.id
    map.set(child.id,child);copies.set(source===plate?ids[j]:source.id,child.id)
    return child
   })
   const [image,label]=branchNodes
   image.name='btn_img';label.name='label'
   image.parent=label.parent=branch.id
   branch.children=[image.id,label.id]
   image.sourceId=ids[j];sources.set(image.id,ids[j])
   image.sourceIds=pairs[j][0].sourceIds.slice()
   label.color=styles[j].color
   label.alpha=styles[j].alpha
   if(label.liveText&&styles[j].liveText)label.liveText.fills=structuredClone(styles[j].liveText.fills)
  }
  specs.set(item.id,[['cc.Toggle',{groupId,isChecked:checked,normalId:item.children[0],checkMarkId:item.children[1],targetId:item.id,action:role(item.id)}]])
 }
 return {specs,sources,copies}
}
// One invocation represents one user activation, not a state-change notification.
function activate(components,id){
 const group=components.find(c=>c.type==='cc.ToggleContainer'&&c.props.items.includes(id))
 if(!group)throw Error('unknown tab')
 const toggles=components.filter(c=>c.type==='cc.Toggle'&&c.props.groupId===group.id)
 const chosen=toggles.find(c=>c.id===id)
 if(!chosen||toggles.length!==2)throw Error('incomplete tabs')
 return {selectedId:id,actions:[chosen.props.action],states:toggles.map(c=>({id:c.id,isChecked:c.id===id,visibleId:c.id===id?c.props.checkMarkId:c.props.normalId}))}
}
module.exports={build,activate}
