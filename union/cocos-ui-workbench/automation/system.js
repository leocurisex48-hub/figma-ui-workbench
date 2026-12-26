'use strict'
const {pack}=require('../core'),{classId,commit}=require('./modules/p08/pack'),crypto=require('crypto'),fs=require('fs')
const {PNG}=require('./modules/p01/node_modules/pngjs/lib/png.js')
const all=n=>[n,...n.children.flatMap(all)]
function one(nodes,re,role){
 const hit=nodes.filter(n=>re.test(n.name.trim()))
 if(hit.length!==1)throw Error(role+' 需要且仅需一个，当前 '+hit.length+' 个；检查同名层、隐藏、特效或合并')
 return hit[0]
}
function system(project,q,snapshot,config,fill){
 const root=structuredClone(snapshot.root)
 if(!/(系统|System)$/i.test(root.name.trim()))return
 if(q.keepSubtrees?.length||snapshot.keepSubtrees?.length||config.mode||config.nativeOnly||config.roles||config.rename||config.manualMerge||config.template&&config.template!=='auto'||root.designSource?.startsWith('psd:'))throw Error('系统仅支持未编辑的独立 Figma 父画框，请移除冲突配置或保留原稿')
 const ids=new Set()
 for(const n of all(root)){
  if(!n.fid||ids.has(n.fid)||/^p11-local:/.test(n.fid)||n.active===false||n.visible===false||n.alpha!=null&&n.alpha!==255||['skip','copyOf','localId','protected','binding','bindings','manual','manualRect','handBinding','clickEvents','events','animations','widget','layout','reuse','parts','copyOf','projectPath','disabled','clipping','components','animation','mask','projectFrame','manual','locked','layout','widget','handBindings','keep','script','rotation','transform','emptySprite','transparent'].some(k=>n[k])||n.alphaMax===0)throw Error('存在保护、缺失或重复标识，请检查 '+n.name)
  ids.add(n.fid)
  if(n.kind==='fill'){n.kind='image';n.png=fill(n.rgba)}
 }
 const main=one(root.children,/(主界面|首页|^main)$/i,'主界面'),detail=one(root.children,/(详情|详情页|^detail)$/i,'详情')
 const list=one(all(main),/(列表|^list)$/i,'主界面内的列表')
 const legacy=root.children.filter(n=>/^(礼包项|商品项|列表项|item)$/i.test(n.name.trim()))
 const unknown=root.children.find(n=>![main,detail,...legacy].includes(n)&&!(n.name==='Background'&&n.fid===root.fid+'#fill'))
 if(unknown)throw Error('不支持额外页面：'+unknown.name)
 if(legacy.length>1)throw Error('列表项模板重复，请仅保留一个或移入列表')
 const aliasesByCard=[],mapping=[]
 const cards=[],defaults=[],styles=new Map()
 let gap=0,top=0,offset=0
 function fields(page){
  const title=one(all(page),/^(标题|名称|lb_title)$/i,page.name+'的标题'),state=one(all(page),/^(状态|状态文字|lb_status)$/i,page.name+'的状态')
  for(const n of [title,state])if(n.kind!=='text')throw Error(page.name+' / '+n.name+' 请用单样式纯色文本，勿合图')
  return {title,state}
 }
 if(!legacy.length){
  const sorted=list.children.slice().sort((a,b)=>a.y-b.y)
  if(!sorted.length)throw Error('请在列表内放卡片，或提供独立列表项')
  const first=sorted[0]
  gap=sorted.length>1?sorted[1].y-first.y-first.h:0
  top=first.y-list.y;offset=first.x-list.x+(first.w-list.w)/2
  for(const [i,c] of sorted.entries()){
   if(c.kind!=='group'||c.button||all(c).some(x=>x.button)||c.x<list.x||c.x+c.w>list.x+list.w||top<0||gap<0||Math.abs(c.y-first.y-i*(first.h+gap))>.1||c.x!==first.x||c.w!==first.w||c.h!==first.h)throw Error('列表 / '+c.name+'：请用单列等尺寸等间距卡片，不要混入背景、按钮或其他层')
   const {title,state}=fields(c)
   const shape=n=>[n===c?'':n.name,n.x-c.x,n.y-c.y,n.w,n.h,n.kind,n.png,n===title||n===state?'':n.text,n.size,n.line,n.align,n.valign,n.color,n.outline,n.shadow,n.ax,n.ay,n.children.map(shape)]
   const key=crypto.createHash('sha256').update(JSON.stringify(shape(c))).digest('hex')
   if(!styles.has(key)){styles.set(key,cards.length);cards.push(c)}
   if(cards[styles.get(key)]!==c)aliasesByCard.push([c,cards[styles.get(key)]])
   defaults.push({id:c.fid,title:title.text,status:state.text,variant:styles.get(key)})
  }
 }else{
 cards.push(legacy[0])
 defaults.push(...list.children.map(n=>{
  const parts=(n.text||'').split('｜').map(x=>x.trim())
  if(n.kind!=='text'||n.name!=='数据行'||parts.length!==2||!parts.every(Boolean))throw Error('列表内仅支持名为数据行的文字，内容示例 晨曦礼包｜可领取。也可留空')
  return {id:n.fid,title:parts[0],status:parts[1]}
 }))
 }
 const [item,...extra]=cards
 list.children=[]
 if(list.kind!=='group'||list.w<item.w||list.h<item.h+top)throw Error('列表请使用至少容纳一项的 Frame')
 const rows=[item,detail,...extra].map(fields)
 const close=one(all(detail),/^(关闭|btnClose)$/i,'详情关闭'),action=one(all(detail),/^(领取|购买|操作|btnAction)$/i,'详情操作')
 if(all(close).includes(action)||all(action).includes(close))throw Error('关闭和操作必须独立')
 if([close,action].some(n=>rows.some(r=>n===r.state||n===r.title))||all(root).some(n=>n.button&&![item,close,action].includes(n)))throw Error('不要在标题或状态复用动作，额外按钮请单独确认')
 if(q.aiCreate){
  const label=action.name.trim()
  const captions=all(action).filter(n=>n.kind==='text'&&String(n.text||'').trim())
  if(!['领取','购买'].includes(label)||captions.some(n=>n.text.trim()!==label))throw Error('详情操作层需明确命名领取或购买，且与可见文字一致。未写入')
 }
 const groups=all(main).filter(n=>/^(tabs|页签)$/i.test(n.name.trim()))
 const selected=n=>/\[(selected|初选)\]$/i.test(n.name.trim())
 if(groups.length>1)throw Error('主界面仅支持一组页签')
 if(groups.length&&config.tabs!==false){
  const group=groups[0],items=group.children
  if(!main.children.includes(group)||!main.children.includes(list)||items.length<2||items.filter(selected).length!==1)throw Error('礼包 tabs 需与列表同级且唯一初选')
  const keys=new Set()
  for(const t of items){
   const k=t.name.replace(/\s*\[(selected|初选)\]$/i,'').replace(/^(tab|页签)/i,'').trim().toLowerCase()
   const off=one(t.children,/^normal$/i,'normal'),on=one(t.children,/^checkMark$/i,'checkMark')
   if(!k||keys.has(k)||t.children.length!==2||['x','y','w','h'].some(a=>off[a]!==on[a]))throw Error('礼包页签需唯一键和同框双态')
   keys.add(k)
  }
 }
 const legacyName='System_'+Array.from(root.name).map(c=>c.codePointAt(0).toString(16)).join('').slice(0,32)
 const aliases={'节日礼包系统':'FestivalGiftSystem','礼包系统':'GiftSystem','商店系统':'ShopSystem','商城系统':'ShopSystem','活动系统':'ActivitySystem','任务系统':'TaskSystem','背包系统':'BackpackSystem','签到系统':'SignInSystem','成就系统':'AchievementSystem'}
 const name=q.name===legacyName&&aliases[root.name.trim()]||q.name
 if(/^[a-z][a-z0-9_]{1,40}$/i.test(name)){
  for(const k of new Set(name===aliases[root.name.trim()]?[name,legacyName]:[name])){
   const dest=require('path').join(project,'assets',k)
   if([dest,dest+'.meta'].some(f=>fs.lstatSync(f,{throwIfNoEntry:false})))throw Error('EXISTS：已有 assets/'+k+' 或对应 meta，未覆盖。请核对已有结果或在顶部另取英文名')
  }
 }
 const files={},cache=new Map(),pages=[],bindings=[],prefix=name+'/'
 if(/^(item[0-9]*|detail|textures)$/i.test(name)||!/^[a-z][a-z0-9_]{1,40}$/i.test(name))throw Error('输出名请用英文开头的 2–41 位字母数字或下划线')
 const token=crypto.createHash('sha256').update(JSON.stringify([snapshot,name,config])).digest('hex')
 if(q.op==='preview')return {ok:true,personal:true,token,warnings:[],components:['Main','Item','Detail','ScrollView']}
 if(q.token!==token||!q.key||q.folder&&q.folder!=='assets'||q.images)throw Error('STALE')
 for(const c of cards)c.button=true
 close.button=action.button=true;detail.blockInput=true
 for(const [i,page] of [main,item,detail,...extra].entries()){
  const key=[name,'Item','Detail'][i]||'Item'+(i-1),data=pack(page,key),a=JSON.parse(Buffer.from(data[key+'/'+key+'.prefab'])),nodes=all(page),indices=a.map((x,j)=>x.__type__==='cc.Node'?j:0).filter(Boolean)
  const ref=n=>({__id__:indices[nodes.indexOf(n)]})
  if(indices.length!==nodes.length)throw Error('层数不一致')
  for(const [file,buf] of Object.entries(data))if(file.endsWith('.png')){
   const hash=crypto.createHash('sha256').update(buf).digest('hex'),meta=JSON.parse(Buffer.from(data[file+'.meta'])),uuid=Object.values(meta.subMetas)[0].uuid
   if(cache.has(hash)){for(const o of a)if(o._spriteFrame?.__uuid__===uuid)o._spriteFrame.__uuid__=cache.get(hash)}
   else{
    const png=PNG.sync.read(Buffer.from(buf))
    if(!png.data.some((x,j)=>j%4===3&&x))throw Error('透明图片，请检查 '+file)
    cache.set(hash,uuid)
    const dest=prefix+'textures/'+key+'_'+file.split('/').pop()
    const sub=Object.values(meta.subMetas)[0];meta.subMetas={[dest.split('/').pop().slice(0,-4)]:sub}
    files[dest]=buf;files[dest+'.meta']=Buffer.from(JSON.stringify(meta))
   }
  }
  const meta=data[key+'/'+key+'.prefab.meta'];files[prefix+key+'.prefab.meta']=meta
  pages.push({key,a,page,uuid:JSON.parse(Buffer.from(meta)).uuid,ref})
  if(i){const r=rows[i-1]
   const roles=i!==2?[r.title,r.state]:[r.title,r.state,close,action]
   function route(n){if(n===page)return [];const parent=nodes.find(x=>x.children.includes(n));return [...route(parent),parent.children.indexOf(n)]}
   bindings.push(roles.map(route))
  }
 }
 const [{a,ref},it,de]=pages,uuid=crypto.randomUUID(),script=prefix+name+(/system$/i.test(name)?'Controller.js':'System.js')
 const attach=(node,type,props)=>a[node]._components.push({__id__:a.push({__type__:type,node:{__id__:node},_enabled:true,...props})-1})
 const tabs=[],off=[],on=[],tabKeys=[]
 if(groups.length&&config.tabs!==false){
  const group=groups[0],buttons=group.children
  if(buttons.some(selected)){
   if(buttons.length<2||buttons.filter(selected).length!==1||buttons.some(n=>n.kind!=='group'||! /^(tab.+|页签.+)/i.test(n.name)||n.children.length!==2||n.button))throw Error('tabs 需要至少两个独立 tab，每个只含 normal 和 checkMark，仅一个标 [初选]')
   attach(ref(group).__id__,'cc.ToggleContainer',{allowSwitchOff:false,checkEvents:[]})
   for(const n of buttons){
    const a0=one(n.children,/^normal$/i,n.name+' normal'),a1=one(n.children,/^checkMark$/i,n.name+' checkMark')
    const idx=ref(a1).__id__,r=ref(n),checked=selected(n)
    if(a1.kind==='group')attach(idx,'cc.Sprite',{})
    const mark=a[idx]._components.find(c=>a[c.__id__].__type__==='cc.Sprite')
    if(!mark||all(n).some(x=>x.button))throw Error(n.name+' 状态应为图层或 Frame，不能嵌套按钮')
    a[ref(a0).__id__]._active=!checked;a[idx]._active=checked
    attach(r.__id__,'cc.Toggle',{'_N$isChecked':checked,'_N$target':r,checkMark:mark,clickEvents:[],checkEvents:[]})
    tabs.push(a[r.__id__]._components.at(-1));off.push(ref(a0));on.push(ref(a1));tabKeys.push(n.name.replace(/\[(selected|初选)\]/ig,'').trim())
   }
   if(new Set(tabKeys).size!==tabKeys.length)throw Error('页签重名，请用不同的功能名称')
  }
 }
 const slot=ref(list).__id__
 attach(slot,'cc.Mask',{_type:0,_segments:64})
 attach(1,classId(uuid),{tabs,off,on,tabKeys:JSON.stringify(tabKeys),claim:action.name.trim()==='领取',gap,top,offset,variants:pages.slice(3).map(p=>({__uuid__:p.uuid})),slot:ref(list),item:{__uuid__:it.uuid},detail:{__uuid__:de.uuid},defaults:JSON.stringify(defaults.length?defaults:[{id:'preview',title:rows[0].title.text,status:rows[0].state.text}]),links:JSON.stringify(bindings)})
 for(const p of pages)files[prefix+p.key+'.prefab']=Buffer.from(JSON.stringify(require('./compact')(p.a,p.page,p.key,mapping)))
 files[script]=fs.readFileSync(__dirname+'/system.txt')
 files[script+'.meta']=Buffer.from(JSON.stringify({ver:'1.0.5',uuid,importer:'javascript',isPlugin:false,loadPluginInWeb:true,loadPluginInNative:true,loadPluginInEditor:false,subMetas:{}}))
 const targets=new Map(mapping.map(m=>[m.id,m]))
 mapping.push({...targets.get(main.fid),id:root.fid,action:'systemEntry'})
 for(const [source,template] of aliasesByCard){
  const originals=all(template)
  all(source).forEach((c,i)=>mapping.push({...targets.get(originals[i].fid),id:c.fid,action:'reuseCard'}))
 }
 const write=()=>({ok:true,components:['Main','Item','Detail','ScrollView'],mapping,url:commit(project,name,files),images:cache.size,pages:pages.map(p=>p.key)})
 return q.aiCreate?{ok:true,write}:write()
}
module.exports=system
