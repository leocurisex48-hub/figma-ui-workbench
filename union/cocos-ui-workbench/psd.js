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
 // A legacy Figma layer named *_scroll alone does not declare a list.
 const list=n=>!!n&&!n.psdRoot&&!n.psdDocument&&role(n)==='scroll'&&
  (n.psdManual||n.psdReview||/_[hv]_scroll$/.test(n.name)||n.children.some(c=>role(c)==='item'))
 const hasLists=n=>!n.skip&&(list(n)||n.children.some(hasLists))
 function axisInfo(n,items=kids(n).filter(c=>role(c)==='item')){
  if(n.psdManual)return {axis:n.psdAxis,reason:'手动确认'}
  if(/_v_scroll$/.test(n.name))return {axis:'y',reason:'命名指定'}
  if(/_h_scroll$/.test(n.name))return {axis:'x',reason:'命名指定'}
  const axis=direction(items)
  if(axis)return {axis,reason:'位置推断'}
  if(items.length===1&&items[0].name===n.name+'_item')return {axis:'y',reason:'单模板默认'}
  return {axis:'',reason:'待确认'}
 }
 const axisOf=(n,items)=>axisInfo(n,items).axis
 // Figma absoluteBoundingBox already supplies the viewport.
 function prepareLists(root){
  if(root.psdRoot)return root
  function visit(n,path){
   if(n.skip)return
   if(list(n)){
    n.psdPath=path
    if(!n.psdManual){
     n.psdAxis=axisOf(n,kids(n).filter(c=>role(c)==='item'))
     n.psdReview=!n.psdAxis
     n.psdReason=n.psdReview?'方向不明确，请确认方向与视口':''
    }
   }
   for(const c of n.children)visit(c,path+'/'+c.name)
  }
  visit(root,root.name)
  return root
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
  return {body,viewport,suggestion:starts.x.length===1&&starts.y.length===1?{x:starts.x[0],y:starts.y[0],w:750,h:1000}:null}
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
     else if(!explicit&&index){
      if(index.suggestion)body.psdSuggestion=index.suggestion
      review(body,'参考线无法唯一框定 750 × 1000，请选中主体确认左、上坐标')
     }
     Object.assign(body,{x:origin.x,y:origin.y,w:750,h:1000})
     Object.assign(n,box(root))
    }
   }
   if(r==='scroll'){
    const items=kids(n).filter(c=>role(c)==='item')
    const frames=n.children.filter(c=>/^(视口|可视范围|viewport|view$)/i.test(c.name))
    if(n.psdManual)return
    n.psdAxis=axisOf(n,items)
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
  if(!root.children.some(tagged)){delete root.psdRoot;root.psdDocument=true}
 }
 function spacingInfo(n,items,axis,resize=true,legacy=false){
   const x=axis==='x',size=x?'w':'h',gap=[]
   const sorted=items.slice().sort((a,b)=>a[axis]-b[axis])
   sorted.slice(1).forEach((c,i)=>gap.push(c[axis]-sorted[i][axis]-sorted[i][size]))
   const spacing=n.psdGap??gap[0]??0
   // Only preserve demonstrable edge overlap in legacy PSD mock rows.
   const cross=x?'y':'x',first=items[0]
   function safe(c,lo,hi){
    if((c.button||c.blockInput||['btn','edit','scroll','tab'].includes(role(c)))&&
       (c[axis]<lo||c[axis]+c[size]>hi))return false
    return kids(c).every(child=>safe(child,lo,hi))
   }
   const edge=legacy&&spacing<0&&n.psdGap==null&&items.length>=3&&
    spacing>=-first[size]*0.1&&gap.every(g=>g===spacing)&&items.every((c,i)=>
     c===sorted[i]&&c.w===first.w&&c.h===first.h&&c[cross]===first[cross]&&
     safe(c,c[axis]-(i?spacing:0),c[axis]+c[size]+(i+1<items.length?spacing:0)))
   const invalid=(!Number.isFinite(spacing)||Math.abs(spacing)>8192||resize&&spacing<0&&!edge||(!Number.isFinite(n.psdGap)&&gap.some(g=>Math.abs(g-spacing)>1)))
   return {sorted,spacing,x,size,invalid}
 }
 const fileKey=s=>s.normalize('NFC').toLowerCase()
 const validFile=(name,safeName)=>name===safeName(name)&&!name.startsWith('.')&&!name.includes('..')
 function listSummary(n,root,output,safeName){
  const items=kids(n).filter(c=>role(c)==='item')
  const matches=items.filter(c=>c.name===n.name+'_item')
  const {axis,reason}=axisInfo(n,items)
  const {spacing,invalid}=spacingInfo(n,items,axis,true,root.psdRoot&&!matches.length&&!/_[hv]_scroll$/.test(n.name))
  const gap=!axis||!items.length||invalid?'间距待核对':n.psdGap!=null?'手动 '+spacing+' px':items.length===1?'单项默认 0 px':'自动 '+spacing+' px'
  const label=axis==='x'?'横向':axis==='y'?'纵向':'方向'
  const lines=[n.psdPath||n.name,label+' · '+reason+' ｜ '+gap]
  const name=n.name+'_item'
  let duplicates=0,nested=false,misplaced=false
  function visit(node,inTemplate=false,under=false){
   for(const c of kids(node)){
    const template=list(node)&&c.name===node.name+'_item'
    if(template&&fileKey(c.name)===fileKey(name))duplicates++
    if(template&&inTemplate&&(under||c.name===name))nested=true
    if(under&&node!==n&&c.name===name)misplaced=true
    visit(c,inTemplate||template,under||node===n)
   }
  }
  visit(root)
  let warning=''
  if(n.skip)warning='已排除，不导出'
  else if(n.kind!=='group')warning='请保留列表分组'
  else if(matches.length>1)warning='重复模板 '+name+'，请只保留一个'
  else if(misplaced||nested)warning='请把 '+name+' 直接放在列表下，模板不可嵌套拆分'
  else if(!items.length)warning='缺少直属 _item 分组'
  else if(!matches.length)lines.push('无直属 '+name+'，仅保留主稿条目')
  else if(matches[0].kind!=='group')warning='请保留模板分组 '+name
  else if(!validFile(name,safeName)||duplicates>1||fileKey(name)===fileKey(safeName(output)))warning='条目文件名非法或冲突 · '+name
  else lines.push('直属模板 '+name+' → 主稿将引用 '+name+'.prefab')
  if(invalid&&axis)lines.push('条目重叠或间距不一致，请核对位置或填写间距')
  if(warning)lines.push(warning)
  if(n.psdReview)lines.push(n.psdReason||'请确认方向和视口')
  return {text:lines.join('\n'),warning:!!(warning||n.psdReview||!axis||invalid)}
 }
 function compile(source,margin){
  // Copy geometry and child arrays only. Image strings and text effects stay immutable.
  const originals=new Map()
  function copy(n){
   const clone={...n,children:n.children.map(copy)}
   originals.set(clone,n)
   return clone
  }
  const refs=new Map(),jobs=[],templates=[],root=copy(source)
  if(!source.psdRoot){
   // Business generators replace entire pages, whereas the list compiler
   // preserves the supplied tree. Detect their structures, not isolated words.
   const groups=n=>kids(n).filter(c=>c.kind==='group')
   const find=(n,re)=>groups(n).find(c=>re.test(c.name.trim()))
   const legacyList=n=>/(列表|^list)$/i.test(n.name.trim())||groups(n).some(legacyList)
   const main=find(root,/(主界面|首页|^main)$/i)
   const system=/(系统|System)$/i.test(root.name.trim())&&main&&find(root,/(详情|详情页|^detail)$/i)&&legacyList(main)
   const task=[root,...groups(root)].find(n=>find(n,/任务列表$/)&&find(n,/^(tabs|页签)$/i)&&kids(n).some(c=>/^(关闭|btnClose)\s*\[button\]$/i.test(c.name)))
   const pages=kids(root)
   const signin=pages.length>=2&&pages.every(n=>groups(n).some(c=>c.name==='Dialog'&&find(c,/^CheckInContent$/)))
   if(system||task||signin)error(root,'旧'+(system?'系统主界面与详情':task?'任务页签与任务列表':'多页签到')+'不能混合生成 _scroll。请分别发送新列表和不含新列表的原业务画框')
   prepareLists(root)
  }
  const one=(n,list,msg)=>list.length===1?list[0]:error(n,msg)
  const id=n=>refs.get(n)
  function layout(n,items,axis,resize,legacy=false){
   const {sorted,spacing,x,size,invalid}=spacingInfo(n,items,axis,resize,legacy)
   if(invalid)
    error(n,'条目重叠或间距不一致，请核对方向、位置或填写非负间距')
   const first=sorted[0],last=sorted[sorted.length-1]
   const start=first[axis]-n[axis],end=Math.max(0,n[axis]+n[size]-last[axis]-last[size])
   if(resize)n[size]=start+end+sorted.reduce((s,c)=>s+c[size],0)+spacing*(sorted.length-1)
   n.children=sorted
   jobs.push(add=>add(n,'cc.Layout',{_resize:resize?1:0,'_N$layoutType':x?1:2,
    _layoutSize:{__type__:'cc.Size',width:n.w,height:n.h},'_N$verticalDirection':1,'_N$horizontalDirection':0,
    '_N$spacingX':x?spacing:0,'_N$spacingY':x?0:spacing,
    '_N$paddingLeft':x?start:0,'_N$paddingRight':x?end:0,'_N$paddingTop':x?0:start,'_N$paddingBottom':x?0:end}))
 }
 const rowLists=new Map(),ranges=new Map(),pending=[]
 function scroll(n,cs){
  const items=cs.filter(c=>role(c)==='item')
  const matches=items.filter(c=>c.name===n.name+'_item')
  for(const item of items)rowLists.set(item,n)
  if(matches.length>1)error(n,'重复模板 '+matches[0].name+'，只保留一个，其他示意条目请分别编号')
  if(matches.length)templates.push(matches[0])
  const auto=matches.length||/_[hv]_scroll$/.test(n.name)
  const axis=auto?axisOf(n,items):n.psdAxis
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
  layout(content,items,axis,true,root.psdRoot&&!auto)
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
  if(!source.psdRoot){
   const cs=kids(n)
   if(list(n)){
    if(n.kind!=='group')error(n,'列表已合并，请保留分组和直属条目')
    for(const c of cs)if(role(c)==='item'&&c.kind!=='group')error(c,'请保留条目分组')
    scroll(n,cs)
   }
   cs.forEach(c=>visit(c,n))
   return
  }
  const r=role(n),cs=kids(n)
  if(['margin','content','panel','scroll','bar','mask','edit','tab','item'].includes(r)&&n.kind!=='group')error(n,'请使用同名分组包住图层')
  if(r==='img'&&!sprite(n))error(n,'请使用有像素的图片层或绑定项目图片')
  if(r==='label'&&n.kind!=='text'&&!((n.psdRaster||n.renderOverride||n.projectFrame)&&sprite(n)))error(n,'请保留文字层或选择栅格化')
  if(r==='margin'){
   const top=kids(root)
   if(parent!==root||top.filter(c=>role(c)==='margin').length!==1||cs.length!==1||role(cs[0])!=='content')
    error(n,'请在根层保留一个弹窗组，直属一个主体_content，独立全屏背景可与弹窗同级')
   const others=top.filter(c=>c!==n)
   if(others.length>1)error(others[1],'背景不唯一，请核对各层归属，只保留一张独立全屏底图')
   const bg=others[0]
   if(bg&&(top[0]!==bg||bg.kind!=='image'||role(bg)&&role(bg)!=='img'||kids(bg).length||
     bg.button||bg.mask||bg.blockInput||bg.emptySprite||!['x','y','w','h'].every(k=>bg[k]===root[k])))
    error(bg,'请核对层序与范围，独立背景须为弹窗下方无交互的全屏图片，其他画面放入主体')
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
   const rest=cs.filter(c=>sprite(c)&&c!==fill)
   const track=one(n,rest.length>1?rest.filter(c=>/(?:^|[_ -])track(?:[_ -]|$)|底槽/i.test(c.name)):rest,'请保留唯一底槽 track_img，其他装饰图不要标为底槽')
   if(fill.transparentSource)error(fill,'填充图透明，请恢复有效像素')
   if(fill.ax==null)fill.ax=0
   if(track.w<fill.w)error(fill,'填充超出完整长度，请核对底槽宽度')
   const inset=fill.x-track.x,top=fill.y-track.y
   if(inset<0||inset+fill.w>track.w||top<0||top+fill.h>track.h)error(fill,'填充超出底槽，请核对填充位置与尺寸')
   let length=track.w
   if(inset>0){
    length-=2*inset
    const centered=top>=0&&top*2+fill.h===track.h
    const list=rowLists.get(parent)
    // A partial row may precede the full example. Only share evidence
    // inside one list and for identical track pixels and local geometry.
    const share=list&&track.png&&!track.projectFrame&&centered
    const key=[track.w,track.h,inset,top,fill.h].join('/')
    if(centered&&fill.w===length){
     if(share){
      if(!ranges.has(list))ranges.set(list,new Map())
      const tracks=ranges.get(list)
      if(!tracks.has(track.png))tracks.set(track.png,new Map())
      tracks.get(track.png).set(key,parent)
     }
    }else if(rest.length===1){
     // Two sprites need no reference row. Keep the drawn width even
     // when the trailing inset is smaller than the leading one.
     length=Math.max(length,fill.w)
    }else pending.push(()=>{
     const example=share&&ranges.get(list)?.get(track.png)?.get(key)
     if(!example||example===parent||fill.w>length)
      error(fill,'无法确认多图进度条的内缩范围，请核对底槽与填充对齐，或在同一列表保留同底槽的对称满进度示例')
    })
   }
   jobs.push((add,get)=>add(n,'cc.ProgressBar',{'_N$barSprite':get(fill,'Sprite'),'_N$mode':0,'_N$totalLength':length,'_N$progress':fill.w/length}))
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
 pending.forEach(check=>check())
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
 return {root,refs,bind,templates,originals}
 }
// Copy only the node/component graph owned by each template. Preserve fileIds
// across the two graphs, and resolve the asset via the emitted .meta.
function splitItems(plan,objects,folder,safeName,write,uuid){
 const key=fileKey
 const names=new Set([key(folder)]),owned=new Set()
 for(const item of plan.templates){
  const name=item.name
  if(!validFile(name,safeName)||names.has(key(name)))
   error(item,'条目文件名非法或冲突，请修改列表和模板名称')
  names.add(key(name))
  const start=plan.refs.get(item).__id__,ids=new Map([[0,0]])
  function collect(i){
   if(ids.has(i))return
   const o=objects[i]
   ids.set(i,ids.size)
   if(o.__type__==='cc.Node'){
    if(owned.has(i))error(item,'不支持在模板中嵌套拆分模板')
    owned.add(i)
    for(const r of [...o._children,...o._components,o._prefab])collect(r.__id__)
   }
  }
  collect(start)
  function events(v){
   if(!v||typeof v!=='object')return
   if(v.__id__!=null){
    if(objects[v.__id__]?.__type__==='cc.ClickEvent')collect(v.__id__)
   }else Object.values(v).forEach(events)
  }
  for(const i of ids.keys())events(objects[i])
  const meta={ver:'1.3.2',uuid:uuid(),importer:'prefab',optimizationPolicy:0,asyncLoadAssets:false,readonly:false,subMetas:{}}
  const out=Array.from(ids.keys(),i=>{
   const o=objects[i]
   if(!i)return {...o,_name:name,data:{__id__:1}}
   if(o.__type__==='cc.PrefabInfo'){
    o.root={__id__:start}
    o.asset={__uuid__:meta.uuid}
    o.sync=i===objects[start]._prefab.__id__
    return {...o,sync:false,root:{__id__:1},asset:{__id__:0}}
   }
   const copy=JSON.parse(JSON.stringify(i===start?{...o,_parent:null}:o,(k,v)=>{
    if(k!=='__id__')return v
    if(!ids.has(v))error(item,'条目引用了外部节点或组件，请将引用移入条目')
    return ids.get(v)
   }))
   if(i===start)copy._trs.array.fill(0,0,3)
   return copy
  })
  write(name+'.prefab',out)
  write(name+'.prefab.meta',meta)
 }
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
 return {list,listSummary,hasLists,axisInfo,direction,prepareLists,splitItems,init,compile,role,selected,scripts,classId}
})()
if(typeof module!=='undefined')module.exports=PSD
