'use strict'
const templates={
 LargePopup:{height:884,width:710,body:'list',bodySize:[690,736],tabs:0},
 LargeTabsPopup:{height:884,width:710,body:'list',bodySize:[690,654],tabs:2},
 SmallPopup:{height:532,width:710,body:'short',bodySize:[670,222],tabs:0},
 SmallTabsPopup:{height:532,width:710,body:'short',bodySize:[670,132],tabs:2},
 ResultPopup:{body:'result',tabs:0,root:'Dialog_Crafted'},
 Preserve:{body:'source'}
}
const aliases={
 splash:['Dim','splash'],popup:['popup'],effect:['ResultLight'],reward:['SelectedBouquet'],
 title:['Title','lb_title'],summary:['Summary','lb_summary'],confirmation:['Confirmation','lb_confirmation'],
 actions:['FooterActions','btns'],continue:['Secondary_Again','Continue','btnContinue'],warehouse:['Action_Store','Warehouse','btnWarehouse'],
 buttonImage:['Underlay','Surface','Fillet','Inset','Inlay','Underlay_merged','Merged','btn_img'],
 caption:['Caption','lb_continue','lb_warehouse'],hint:['Hint','lb_hint'],close:['Close','btnClose']
}
const names={splash:'splash',popup:'popup',effect:'resultLight',reward:'selectedBouquet',title:'lb_title',summary:'lb_summary',confirmation:'lb_confirmation',actions:'btns',continue:'btnContinue',warehouse:'btnWarehouse',buttonImage:'btn_img',hint:'lb_hint',close:'btnClose'}
function validate(input){
 if(input?.version!==1||!Array.isArray(input.nodes))throw Error('invalid v1 tree')
 const map=new Map()
 for(const n of input.nodes){
  if(!n||typeof n.id!=='string'||!n.id.trim()||map.has(n.id)||!Array.isArray(n.children)||typeof n.name!=='string')throw Error('invalid node or duplicate id')
  map.set(n.id,n)
 }
 const order=[],stack=[[input.root,null]],seen=new Set()
 while(stack.length){
  const [id,parent]=stack.pop(),n=map.get(id)
  if(!n||seen.has(id)||(n.parent??null)!==parent)throw Error('broken child link')
  seen.add(id);order.push(n)
  for(let i=n.children.length-1;i>=0;i--)stack.push([n.children[i],id])
 }
 if(order.length!==map.size)throw Error('unreachable node')
 return {map,order}
}
function plan(input){
 const {order}=validate(input),config=input.config||{},warnings=[]
 const registry={...templates,...config.templates}
 const key=s=>String(s).toLowerCase()
 const index=new Map()
 for(const [role,list] of Object.entries({...aliases,...config.aliases}))for(const a of [].concat(list))index.set(key(a),role)
 const entries=order.map(n=>{
  const group=['group','frame','instance','component'].includes(key(n.kind||n.type))
  const role=n.id===input.root?'root':Object.hasOwn(config.roles||{},n.id)?config.roles[n.id]:n.role||index.get(key(n.name))||(group?'group':'decoration')
  return {id:n.id,role}
 })
 const has=r=>entries.some(e=>e.role===r)
 const auto=has('reward')&&has('actions')&&(has('summary')||has('title'))?'ResultPopup':
  ['list','short'].includes(config.body)?(config.body==='list'?'Large':'Small')+(config.tabs===2?'Tabs':'')+'Popup':'Preserve'
 let template=config.template&&config.template!=='auto'?config.template:auto
 if(!Object.hasOwn(registry,template)){warnings.push({code:'UNKNOWN_TEMPLATE',template});template='Preserve'}
 const def=registry[template],byId=new Map(),naming={...names,...def.names,...config.names}
 const roles=order.map((n,i)=>{
  let {id,role}=entries[i],parent=byId.get(n.parent)
  const owner=['continue','warehouse'].includes(role)?role:parent?.owner
  let name=role==='root'?config.rootName||def.root||n.name:role==='caption'?'lb_'+(owner||'caption'):naming[role]
  if(!name)name=role==='group'?(n.name==='ResultTitle'?'titleDecor':'group'):role==='decoration'?(n.name==='SideRule'?'img_rule':'img_decoration'):'node'
  if(template==='Preserve')name=n.name
  if(Object.hasOwn(config.rename||{},id))name=config.rename[id]
  if(template!=='Preserve'&&(typeof name!=='string'||!name.trim()||name.includes('/')))throw Error('invalid target name')
  const group=owner&&role!==owner?naming[owner]:['continue','warehouse'].includes(role)?naming.actions:
    ['summary','reward','confirmation','title'].includes(role)?'content':role==='hint'?naming.close:role==='root'||role==='splash'?'':'popup'
  byId.set(id,{owner})
  return {id,role,name,group}
 })
 const tabs=template==='ResultPopup'?require('./tabs').select(input,roles,warnings):null
 if(tabs){
  for(const r of roles){
   if(r.id===tabs.groupId)r.name='tabs'
   const i=tabs.items.indexOf(r.id)
   if(i>=0){r.name='tab'+(i+1);r.group='tabs'}
  }
 }
 return {template,roles,warnings,...(tabs?{tabs}:{})}
}
module.exports={plan,validate,templates,aliases}
