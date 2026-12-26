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
 splash:['Dim','splash'],popup:['popup'],effect:['ResultLight'],reward:['SelectedBouquet','RewardItem'],
 title:['Title','lb_title'],summary:['Summary','lb_summary'],confirmation:['Confirmation','lb_confirmation'],
 actions:['FooterActions','btns','ActionRow'],continue:['Secondary_Again','Continue','btnContinue'],warehouse:['Action_Store','Warehouse','btnWarehouse'],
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
 const index=new Map(),ambiguous=new Set()
 for(const [role,list] of Object.entries({...aliases,...config.aliases}))for(const a of [].concat(list)){
  if(index.has(key(a))&&index.get(key(a))!==role)ambiguous.add(key(a))
  index.set(key(a),role)
 }
 const entries=order.map(n=>{
  const group=['group','frame','instance','component'].includes(key(n.kind||n.type))
  const role=n.id===input.root?'root':Object.hasOwn(config.roles||{},n.id)?config.roles[n.id]:n.role||index.get(key(n.name))||(group?'group':'decoration')
  return {id:n.id,role}
 })
 if(config.inferQuantity!==false)require('./evidence')(order,entries,config,input.keepSubtrees||[],warnings)
 const has=r=>entries.some(e=>e.role===r)
 const auto=has('reward')&&has('actions')&&(has('summary')||has('title'))?'ResultPopup':
  ['list','short'].includes(config.body)?(config.body==='list'?'Large':'Small')+(config.tabs===2?'Tabs':'')+'Popup':'Preserve'
 let template=config.template&&config.template!=='auto'?config.template:auto
 if(!Object.hasOwn(registry,template)){warnings.push({code:'UNKNOWN_TEMPLATE',template});template='Preserve'}
 if(template==='ResultPopup'){
  const required=['reward','actions','continue','warehouse','summary','confirmation','title','hint','effect']
  const bad=required.filter(r=>entries.filter(e=>e.role===r).length!==1)
  const conflict=order.some(n=>n.scrollView||n.listItem||n.repeater||n.virtualList||/^(scroll(view)?|list(view)?|列表)$/i.test(n.name))||order.some(n=>ambiguous.has(key(n.name))&&!Object.hasOwn(config.roles||{},n.id)&&!n.role)
  const row=order.find((n,i)=>entries[i].role==='actions')
  const buttons=order.filter((n,i)=>['continue','warehouse'].includes(entries[i].role))
  if(conflict||bad.length||buttons.some(n=>n.parent!==row?.id)){
   warnings.push({code:'UNCERTAIN_LAYOUT',reason:'角色冲突、缺失或按钮不在同组，保留原层级',bad})
   template='Preserve'
  }else warnings.push({code:'MATCH',reason:'奖励、文字、特效及同组动作角色一致'})
 }
 if(template==='Preserve'&&!warnings.length)warnings.push({code:'LOW_EVIDENCE',reason:'缺少组合证据，保留原层级'})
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
 let autoTabs=false
 if(template==='ResultPopup'&&config.tabs===undefined){
  const one=r=>order.find((n,i)=>entries[i].role===r)
  const text=n=>n?.liveText?.characters?.trim()
  const caption=r=>{const a=order.filter((n,i)=>n.parent===one(r).id&&entries[i].role==='caption');return a.length===1?text(a[0]):null}
  autoTabs=text(one('title'))==='合成成功'&&caption('continue')==='继续合成'&&caption('warehouse')==='查看仓库'&&
   /已放入仓库/.test(text(one('confirmation'))||'')&&one('actions').children.length===2
  if(autoTabs)input={...input,config:{...config,tabs:{enabled:true}}}
 }
 const tabs=template==='ResultPopup'?require('./tabs').select(input,roles,warnings):null
 if(tabs){
  if(autoTabs)warnings.push({code:'MATCH',reason:'内置合成成功规则匹配标题、入库确认与左右动作，右仓库初选'})
  for(const r of roles){
   if(r.id===tabs.groupId)r.name='tabs'
   const i=tabs.items.indexOf(r.id)
   if(i>=0){r.name='tab'+(i+1);r.group='tabs'}
  }
 }
 return {template,roles,warnings,...(tabs?{tabs}:{})}
}
module.exports={plan,validate,templates,aliases}
