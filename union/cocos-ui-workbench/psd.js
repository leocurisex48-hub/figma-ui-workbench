'use strict'
// Shared by the PSD worker, preview, ZIP writer and Creator importer.
const PSD=(()=>{
 const role=n=>n.psdRoot?'':(/_(margin|content|panel|btn|img|bar|mask|edit|label|scroll|item|tab)$/.exec(n.name)||[])[1]
 const kids=n=>n.children.filter(c=>!c.skip)
 const sprite=n=>n.kind==='image'||n.projectFrame
 const selected=n=>/^(选中|高亮|激活|checkmark|selected|on(?:_|$))/i.test(n.name)
 const box=({x,y,w,h})=>({x,y,w,h})
 const error=(n,msg)=>{throw Error((n.psdPath||n.name)+' · '+msg)}
 function bounds(items){
  const x=Math.min(...items.map(c=>c.x)),y=Math.min(...items.map(c=>c.y))
  return {x,y,w:Math.max(...items.map(c=>c.x+c.w))-x,h:Math.max(...items.map(c=>c.y+c.h))-y}
 }
 function direction(items){
  if(items.length<2)return ''
  const {w,h}=bounds(items)
  const dx=w-Math.max(...items.map(i=>i.w)),dy=h-Math.max(...items.map(i=>i.h))
  return dx>2*dy?'x':dy>2*dx?'y':''
 }
 // ag-psd decodes signed 1/32 px to document pixels, independent of DPI.
 // Build once per document. Never enumerate pairs of X/Y spans.
 function guideIndex(guides,root){
  if(!Array.isArray(guides)||!guides.length)return null
  const x=new Set(),y=new Set()
  for(const {direction,location} of guides){
   if(!Number.isFinite(location)||location<0)continue
   if(direction==='vertical'&&location<=root.w)x.add(location)
   if(direction==='horizontal'&&location<=root.h)y.add(location)
  }
  if(!x.size&&!y.size)return null
  const sorted=set=>Array.from(set).sort((a,b)=>a-b)
  const lines={x:sorted(x),y:sorted(y)}
  const starts={x:lines.x.filter(v=>x.has(v+750)),y:lines.y.filter(v=>y.has(v+1000))}
  // One admissible line per edge. More than one requires explicit confirmation.
  function unique(values,lo,hi){
   let l=0,r=values.length
   while(l<r){
    const mid=(l+r)>>>1
    if(values[mid]<lo)l=mid+1
    else r=mid
   }
   if(values[l]<=hi&&!(values[l+1]<=hi))return values[l]
  }
  function body(n){
   const fixed=kids(n).filter(c=>role(c)!=='scroll')
   const b=fixed.length?bounds(fixed):null
   const x=unique(starts.x,b?b.x+b.w-750:0,b?b.x:root.w)
   const y=unique(starts.y,b?b.y+b.h-1000:0,b?b.y:root.h)
   if(x!=null&&y!=null)return {x,y,w:750,h:1000}
  }
  function viewport(items,axis){
   if(!axis||items.length<2)return
   const b=bounds(items),first=items.reduce((a,c)=>c[axis]<a[axis]?c:a)
   function span(key,size){
    const a=b[key],end=a+b[size]
    // An outer edge may include modest padding. The scrolling end can
    // cut through later entries, never the first one. No nearest-line tie break.
    const pad=Math.min(32,first[size]/4)
    const start=unique(lines[key],a-pad,a)
    const stop=unique(lines[key],axis===key?first[key]+first[size]:end,axis===key?end:end+pad)
    if(start!=null&&stop!=null&&stop>start)return [start,stop-start]
   }
   const h=span('x','w'),v=span('y','h')
   if(h&&v)return {x:h[0],w:h[1],y:v[0],h:v[1]}
  }
  return {body,viewport}
 }
 function init(root,warnings,opt,guides){
  const index=guideIndex(guides,root)
  function review(n,reason){
   n.psdReview=true
   n.psdReason=reason
   warnings.push(n.psdPath+' · '+reason)
  }
  root.psdRoot=true
  function visit(n,path,keep=false){
   n.psdPath=path
   const r=role(n)
   if(r==='btn')n.button=true
   if(r==='mask'&&n.kind==='group')n.mask=true
   if(!opt.hidden&&!keep&&n.active===false)n.skip=true
   const seen=new Map(),pages=n.children.flatMap(c=>c.children.filter(t=>role(t)==='tab').map(t=>t.name.slice(0,-4)))
   for(const c of n.children){
    const i=(seen.get(c.name)||0)+1;seen.set(c.name,i)
    visit(c,path+'/'+c.name+(i>1?'['+i+']':''),keep||r==='tab'||(role(c)==='panel'&&pages.includes(c.name.slice(0,-6))))
   }
   if(r==='margin'){
    const body=kids(n).find(c=>role(c)==='content')
    if(body){
     const plate=kids(body).find(c=>c.w===750&&c.h===1000)
     const explicit=body.psdManual||body.psdBoard?body:plate
     const guided=!explicit&&index?.body(body)
     const origin=explicit||guided||{x:root.x+(root.w-750)/2,y:root.y+(root.h-1000)/2}
     if(guided)body.psdGuided=true
     else if(!explicit&&index)review(body,'参考线无法唯一框定 750 × 1000，请选中主体确认左、上坐标')
     Object.assign(body,{x:origin.x,y:origin.y,w:750,h:1000})
     Object.assign(n,box(root))
    }
   }
   if(r==='scroll'){
    const items=kids(n).filter(c=>role(c)==='item')
    const frames=n.children.filter(c=>/^(视口|可视范围|viewport|view$)/i.test(c.name))
    if(n.psdManual)return
    n.psdAxis=direction(items)
    const explicit=n.psdBoard?n:frames[0]
    const guided=!explicit&&index?.viewport(items,n.psdAxis)
    const area=explicit||guided
    if(guided)n.psdGuided=true
    if(area)Object.assign(n,box(area))
    else if(items.length){
     const b=bounds(items),x=Math.max(0,b.x),y=Math.max(0,b.y)
     Object.assign(n,{x,y,w:Math.max(1,Math.min(root.w,b.x+b.w)-x),h:Math.max(1,Math.min(root.h,b.y+b.h)-y)})
    }
    const conflict=frames.some(c=>Object.keys(box(c)).some(k=>c[k]!==n[k]))||
     items.some(c=>n.psdAxis==='x'?c.y<n.y||c.y+c.h>n.y+n.h:c.x<n.x||c.x+c.w>n.x+n.w)
    if(!area||frames.length>1||!n.psdAxis||conflict){
     const why=conflict||frames.length>1?'范围冲突':!n.psdAxis?'方向不明确':index?'参考线缺失或有多个可用边界':'未标视口'
     review(n,why+'，请选中列表确认方向和左、上、宽、高')
    }
   }
  }
  visit(root,root.name)
  const tagged=n=>role(n)||n.children.some(tagged)
  if(!root.children.some(tagged))delete root.psdRoot
 }
 function compile(source,margin){
  // Copy geometry and child arrays only. Image strings and text effects stay immutable.
  const copy=n=>({...n,children:n.children.map(copy)})
  const refs=new Map(),jobs=[],root=copy(source)
  const one=(n,list,msg)=>list.length===1?list[0]:error(n,msg)
  const id=n=>refs.get(n)
  function layout(n,items,axis,resize){
   const x=axis==='x',size=x?'w':'h',gap=[]
   const sorted=items.slice().sort((a,b)=>a[axis]-b[axis])
   sorted.slice(1).forEach((c,i)=>gap.push(c[axis]-sorted[i][axis]-sorted[i][size]))
   const spacing=n.psdGap??gap[0]??0
   if(!Number.isFinite(spacing)||Math.abs(spacing)>8192||resize&&spacing<0||(!Number.isFinite(n.psdGap)&&gap.some(g=>Math.abs(g-spacing)>1)))
    error(n,'条目重叠或间距不一致，请核对方向、位置或填写非负间距')
   const first=sorted[0],last=sorted[sorted.length-1]
   const start=first[axis]-n[axis],end=Math.max(0,n[axis]+n[size]-last[axis]-last[size])
   if(resize)n[size]=start+end+sorted.reduce((s,c)=>s+c[size],0)+spacing*gap.length
   n.children=sorted
   jobs.push(add=>add(n,'cc.Layout',{_resize:resize?1:0,'_N$layoutType':x?1:2,
    _layoutSize:{__type__:'cc.Size',width:n.w,height:n.h},'_N$verticalDirection':1,'_N$horizontalDirection':0,
    '_N$spacingX':x?spacing:0,'_N$spacingY':x?0:spacing,
    '_N$paddingLeft':x?start:0,'_N$paddingRight':x?end:0,'_N$paddingTop':x?0:start,'_N$paddingBottom':x?0:end}))
 }
 function scroll(n,cs){
  const items=cs.filter(c=>role(c)==='item'),axis=n.psdAxis
  const typo=cs.find(c=>/_item\d+$/.test(c.name))
  if(typo)error(typo,'请把编号放在 _item 前，如任务01_item')
  if(!items.length)error(n,'缺少条目，请把任务01_item 等直接放在列表内')
  if(n.psdReview||!['x','y'].includes(axis))error(n,n.psdReason||'请选中列表，指定横向或纵向并确认视口')
  const b=bounds(items),x=axis==='x'
  if(items.some(c=>x?c.y+c.h<=n.y||c.y>=n.y+n.h:c.x+c.w<=n.x||c.x>=n.x+n.w))
   error(n,'条目在非滚动方向完全越界，请校正方向或扩大视口')
  if((x?b.x<n.x||b.x>=n.x+n.w:b.y<n.y||b.y>=n.y+n.h))error(n,'首项不在起始边内，请调整视口位置或方向')
  const content={kind:'group',name:'content',psdPath:n.psdPath,...box(n),ax:x?0:.5,ay:x?.5:1,psdGap:n.psdGap,
   w:x?Math.max(n.w,b.x+b.w-n.x):n.w,h:x?n.h:Math.max(n.h,b.y+b.h-n.y)}
  layout(content,items,axis,true)
  const view={kind:'group',name:'view',...box(n),mask:true,children:[content]}
  n.children=cs.flatMap(c=>c===items[0]?[view]:items.includes(c)?[]:[c])
  jobs.push(add=>add(n,'cc.ScrollView',{content:id(content),'_N$content':id(content),horizontal:x,vertical:!x,scrollEvents:[]}))
 }
 function tabs(n,cs,parent){
  if(cs.some(t=>role(t)!=='tab'))error(n,'请把页签单独放在同一 _panel 中，装饰移到组外')
  const pairs=cs.map(t=>{
   const states=kids(t).filter(c=>sprite(c)||c.kind==='group')
   const on=one(t,states.filter(selected),'请提供唯一选中态图片或选中组，可隐藏')
   const off=one(t,states.filter(c=>c!==on),'请提供唯一常态图片或常态组')
   const mark=sprite(on)?on:one(on,kids(on).filter(sprite),'选中组内需一张底图作为 checkMark')
   if(Math.abs(on.x-off.x)>1||Math.abs(on.y-off.y)>1)error(t,'请将常态和选中态同位对齐')
   return {t,on,off,mark}
  })
  const active=pairs.filter(({on,off})=>on.active!==false&&off.active===false)
  if(active.length>1)error(n,'有多个默认选中项，请只显示一组选中态并隐藏该签常态')
  const chosen=active[0]||pairs.find(p=>p.on.active!==false)||pairs[0]
  const pages=pairs.map(({t})=>kids(parent).filter(c=>c!==n&&role(c)==='panel'&&c.name.slice(0,-6)===t.name.slice(0,-4)))
  if(pages.some(a=>a.length>1)||new Set(pages.flat()).size!==pages.flat().length)error(n,'页签与页面重名，请确保同名 _panel 唯一')
  const match=pages.every(a=>a.length===1)&&new Set(pages.flat()).size===pairs.length
  if(pages.some(a=>a.length)&&!match)error(n,'页面配对不完整，请为每签提供同名 _panel，或使用不同名称共享内容')
  n.name='tabs'
  layout(n,cs,'x',false)
  pairs.forEach((p,i)=>{
   p.t.button=false;p.on.active=p===chosen;p.off.active=!p.on.active
   if(match)pages[i][0].active=p.on.active
  })
  jobs.push((add,get,controller)=>{
   const checkEvents=[]
   add(n,'cc.ToggleContainer',{allowSwitchOff:false,checkEvents})
   const toggles=pairs.map(({t,on,mark})=>add(t,'cc.Toggle',{'_N$isChecked':on.active,'_N$target':id(t),
    '_N$transition':0,checkMark:get(mark,'Sprite'),clickEvents:[],checkEvents:[]}))
   controller(n,checkEvents,{toggles,normal:pairs.map(p=>id(p.off)),checked:pairs.map(p=>id(p.on)),pages:match?pages.flat().map(id):[]})
  })
 }
 function visit(n,parent){
  const r=role(n),cs=kids(n)
  if(['margin','content','panel','scroll','bar','mask','edit','tab','item'].includes(r)&&n.kind!=='group')error(n,'请使用同名分组包住图层')
  if(r==='img'&&!sprite(n))error(n,'请使用有像素的图片层或绑定项目图片')
  if(r==='label'&&n.kind!=='text'&&!((n.psdRaster||n.renderOverride||n.projectFrame)&&sprite(n)))error(n,'请保留文字层或选择栅格化')
  if(r==='margin'){
   if(parent!==root||kids(root).length!==1||cs.length!==1||role(cs[0])!=='content')error(n,'弹窗应为唯一外组，所有画面放在直系主体_content 内')
   if(cs[0].psdReview)error(cs[0],cs[0].psdReason)
   if(cs[0].w!==750||cs[0].h!==1000)error(cs[0],'请将主体尺寸设为 750 × 1000')
   const type=typeof margin==='function'?margin(n):undefined
   if(type!==null){
    if(!type)error(n,'未能检查目标工程，请在 Creator 工作台中生成')
    jobs.push(add=>add(n,type,{}))
   }
  }
  if(r==='content'&&role(parent)!=='margin')error(n,'请移入弹窗_margin，列表内容由工作台生成')
  if(r==='item'&&role(parent)!=='scroll')error(n,'请将条目直接放在 _scroll 下')
  if(r==='mask'&&n.mask==null)n.mask=true
  if(r==='scroll')scroll(n,cs)
  if(r==='bar'){
   const fill=one(n,cs.filter(c=>sprite(c)&&/填充|fill/i.test(c.name)),'请标明唯一填充_img，底槽另放')
   const track=one(n,cs.filter(c=>sprite(c)&&c!==fill),'请保留独立底槽_img')
   if(fill.transparentSource)error(fill,'填充图透明，请恢复有效像素')
   if(fill.ax==null)fill.ax=0
   if(track.w<fill.w)error(fill,'填充超出完整长度，请核对底槽宽度')
   jobs.push((add,get)=>add(n,'cc.ProgressBar',{'_N$barSprite':get(fill,'Sprite'),'_N$mode':0,'_N$totalLength':track.w,'_N$progress':fill.w/track.w}))
  }
  if(r==='edit'){
   const bg=one(n,cs.filter(sprite),'请保留一张输入底图')
   const hint=one(n,cs.filter(c=>c.kind==='text'),'请保留一层可编辑提示字，关闭文字栅格化')
   const value={...hint,name:'text',text:'',children:[],active:true,button:false}
   n.children.push(value)
   jobs.push((add,get)=>add(n,'cc.EditBox',{'_N$background':get(bg,'Sprite'),'_N$placeholderLabel':get(hint,'Label'),'_N$textLabel':get(value,'Label'),'_N$placeholder':hint.text,'_N$inputMode':6}))
  }
  if(cs.some(c=>role(c)==='tab')){
   if(!parent||r!=='panel')error(n,'请将同组页签放在独立的页签_panel 内')
   tabs(n,cs,parent)
  }
  cs.forEach(c=>visit(c,n))
 }
 visit(root,null)
 function bind(objects,push,controller){
  const add=(n,type,fields)=>{
   const ref=push({__type__:type,_name:'',_objFlags:0,node:id(n),_enabled:true,_id:'',...fields})
   objects[id(n).__id__]._components.push(ref)
   return ref
  }
  const get=(n,type)=>objects[id(n).__id__]._components.find(r=>objects[r.__id__].__type__==='cc.'+type)||error(n,'缺少 '+type+'，请检查显示组件')
  jobs.forEach(job=>job(add,get,(n,events,data)=>{
   const type=controller()
   add(n,type,data)
   events.push(push({__type__:'cc.ClickEvent',target:id(n),component:'',_componentId:type,handler:'sync',customEventData:''}))
  }))
 }
 return {root,refs,bind}
 }
function classId(id){
 const h=id.replaceAll('-',''),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
 return h.slice(0,5)+Array.from({length:18},(_,i)=>alphabet[Number((BigInt('0x'+h.slice(5))>>BigInt(102-i*6))&63n)]).join('')
}
 function scripts(write,uuid,encoder){
  let type
  return ()=>{
   if(type)return type
   const key=uuid(),file='PsdTabs'+key.split('-').join('')+'.js'
   type=classId(key)
   write(file,encoder.encode(`cc.Class({
 extends:cc.Component,
 properties:{toggles:[cc.Toggle],normal:[cc.Node],checked:[cc.Node],pages:[cc.Node]},
 onEnable(){this.sync()},
 sync(){
  this.toggles.forEach((t,i)=>{
   this.normal[i].active=!t.isChecked
   this.checked[i].active=t.isChecked
   if(this.pages[i])this.pages[i].active=t.isChecked
  })
 }
})`))
   write(file+'.meta',{ver:'1.0.5',uuid:key,importer:'javascript',isPlugin:false,loadPluginInWeb:true,loadPluginInNative:true,loadPluginInEditor:false,subMetas:{}})
   return type
  }
 }
 return {init,compile,role,selected,scripts,classId}
})()
if(typeof module!=='undefined')module.exports=PSD
