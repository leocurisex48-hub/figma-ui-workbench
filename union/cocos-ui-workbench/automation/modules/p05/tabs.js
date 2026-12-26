'use strict'
// IDs are the interactive sibling roots, never the groups used by the rasterizer.
function select(input,roles,warnings){
 const option=input.config?.tabs
 const auto=option==='auto'||option?.enabled==='auto'
 if(!auto&&option?.enabled!==true&&option!==true)return null
 const map=new Map(input.nodes.map(n=>[n.id,n]))
 const byRole=new Map(roles.map(r=>[r.id,r.role]))
 const fail=reason=>{warnings.push({code:'TABS_NOT_APPLIED',reason});return null}
 const groups=roles.filter(r=>r.role==='actions')
 const groupId=option.groupId??(groups.length===1?groups[0].id:null)
 const parent=map.get(groupId)
 if(!parent||byRole.get(groupId)!=='actions')return fail('ambiguous action container')
 const items=option.items??parent.children
 if(!Array.isArray(items)||items.length!==2||parent.children.length!==2||
    items.some((id,i)=>parent.children[i]!==id))return fail('expected two ordered action roots')
 const [left,right]=items.map(id=>map.get(id))
 if(byRole.get(left.id)!=='continue'||byRole.get(right.id)!=='warehouse')return fail('unknown actions')
 const hidden=n=>n.active===false||n.visible===false||n.skip||n.disabled
 const protectedIds=new Set(input.keepSubtrees||[])
 for(let n=parent;n;n=map.get(n.parent))if(protectedIds.has(n.id)||hidden(n))return fail('protected parent')
 const descendants=items.slice()
 while(descendants.length){
  const n=map.get(descendants.pop())
  if(protectedIds.has(n.id)||hidden(n)||n.mask||n.nineSlice||n.animation||n.binding||n.events?.length||n.components?.length)return fail('protected item')
  descendants.push(...n.children)
 }
 const shape=n=>[n.x,n.y,n.w,n.h].every(Number.isFinite)&&n.w>0&&n.h>0&&!n.rotation&&!n.transform
 if(![parent,left,right].every(shape)||Math.abs(left.y-right.y)>.01||
    Math.abs(left.w-right.w)>.01||Math.abs(left.h-right.h)>.01||
    left.x+left.w>right.x||parent.layout||parent.widget||parent.autoLayout)return fail('incompatible horizontal geometry')
 let selectedId=option.selectedId
 if(auto){
  const semantic=parent.exclusive===true||parent.mutuallyExclusive===true||parent.selectionMode==='single'
  const selected=items.filter(id=>map.get(id).selected===true)
  if(!semantic||selected.length!==1||!items.every(id=>typeof map.get(id).selected==='boolean'))return fail('no exclusive selection evidence')
  selectedId=selected[0]
 }
 selectedId??=right.id
 if(!items.includes(selectedId))return fail('invalid selection')
 return {enabled:true,items:items.slice(),selectedId,groupId,mode:auto?'auto':'explicit'}
}
module.exports={select}
