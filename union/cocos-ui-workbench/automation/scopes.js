'use strict'
const fs=require('fs'),crypto=require('crypto'),{classId}=require('./modules/p08/pack')
const all=n=>[n,...n.children.flatMap(all)]
const clean=n=>n.name.trim().replace(/\s*\[(?:selected|初选)\]$/i,'')
const key=n=>clean(n).replace(/^(?:tab|toggle|页签|page|页面)[_ :：-]+|^(?:tab|toggle|页签|page|页面)(?=.)/i,'').replace(/Tab$/i,'').trim().toLowerCase()
const find=(n,re)=>n.children.filter(c=>re.test(c.name))
function plan(root,report=()=>{}){
 const groups=[],shown=n=>n.active!==false&&n.visible!==false
 for(const scope of all(root)){
  const g=find(scope,/^(tabs|benefitTabs|页签组|页签)$/i)
  const buttons=[scope,...find(scope,/^btns$/i)].flatMap(parent=>find(parent,/^(btnClose|btnCancel|btnConfirm|关闭按钮|\[close\]|\[action:[^\]]+\])(?:\s+\[button\])?$/i))
  const plain=!g.length&&find(scope,/^(list|列表)$/i).some(l=>l.children.some(r=>/^item[:：]all[:：]/i.test(r.name)))
  if(!plain&&!g.length&&!(buttons.length&&/^(popup|dialog|弹窗)$/i.test(scope.name)))continue
  let problems=0,first=''
  const note=(n,msg)=>{problems++;if(!first)first=scope.name+' / '+n.name+' · '+msg;report(n,msg)}
  const fail=(s,n=scope)=>{report(n,s);throw Error(scope.name+' / '+s+'。请修正命名或用原生导出保留原稿')}
  if(g.length&&!shown(g[0]))fail('页签组被隐藏');if(g.length>1)fail('多个 tabs 请分父层')
  if(new Set(buttons.map(n=>n.name.replace(/\s+\[button\]$/i,'').toLowerCase())).size!==buttons.length)fail('按钮重名')
  const tabs=g.length?g[0].children:[],keys=tabs.map(key),pages=find(scope,/^(page|页面).+/i).filter(n=>!/^pages$/i.test(n.name)).concat(find(scope,/^pages$/i).flatMap(n=>n.children)),lists=find(scope,/^(list|列表)$/i)
  const pairs=tabs.map(t=>[find(t,/^normal$/i)[0],find(t,/^(checkMark)$/i)[0]])
  let initial=tabs.map((t,i)=>/\[(?:selected|初选)\]$/i.test(t.name)?i:-1).filter(i=>i>=0)
  if(g.length){
   for(const t of tabs)if(find(t,/^pressed$/i).length)fail(t.name+" 的 pressed 是按下反馈，只有持续选中图才能标 checkMark",t)
   const start=problems
   tabs.forEach((t,i)=>{
    if(!shown(t))note(t,'整项隐藏，请确认是否参与并显示该项')
    if(!(/^(tab|toggle|页签).+/i.test(t.name)||/Tab$/i.test(clean(t))))note(t,'页签请改为 tab'+clean(t)+'。切换独立页面时，正文用 page'+clean(t)+'。普通按钮请移出页签组')
    for(const n of all(t))if(n.button||/\[(button|checkbox|radio|action|操作|按钮|单选|复选|switch|click)(?:[:：][^\]]*)?\]/i.test(n.name))note(n,'动作与互斥页签冲突，请移出独立按钮或去除动作标记')
    for(const label of ['normal','checkMark']){
     const found=t.children.filter(c=>c.name.toLowerCase()===label.toLowerCase())
     if(!found.length)note(t,'未收到直接子层 '+label+'，请补齐或检查隐藏、合图和父层嵌套')
     for(const c of found.slice(1))note(c,'重复 '+label+'，请仅保留一个')
    }
    for(const c of t.children)if(!/^(normal|checkMark|dot|redDot|红点|提示点|badge|hintDot|icon|tips)$/i.test(c.name))note(c,'多余直接子层，请放入对应状态内，检查父框填充')
    if(keys.indexOf(keys[i])!==i)note(t,'页签键重复，请与对应页面一起改名')
    if(initial.length>1&&initial.includes(i))note(t,'初选重复，只保留一个 [初选]')
   })
   if(problems>start)throw Error(first)
   if(tabs.length<2||new Set(keys).size!==keys.length||keys.includes(''))fail('页签至少两项且键唯一')
   tabs.forEach((t,i)=>{if(!shown(t)||!(/^(tab|toggle|页签).+/i.test(t.name)||/Tab$/i.test(clean(t)))||t.button||/\[(button|checkbox|radio)\]/i.test(t.name)||t.children.filter(x=>!/^(dot|redDot|红点|提示点|badge|hintDot|icon|tips)$/i.test(x.name)).length!==2||pairs[i].some(x=>!x)||all(t).some(x=>x.button))fail(t.name+' 需只有 normal 和 checkMark，不能兼作按钮')})
   for(const [i,t] of tabs.entries()){
    if(find(t,/^(dot|redDot|红点|提示点|badge|hintDot)$/i).length>1)fail(t.name+' 提示点重复',t)
    for(const u of tabs.slice(i+1)){
     const overlap=(p,l)=>Math.max(0,Math.min(t[p]+t[l],u[p]+u[l])-Math.max(t[p],u[p]))
     if(overlap('x','w')*overlap('y','h')>=0.9*Math.min(t.w*t.h,u.w*u.h))fail(t.name+' 与 '+u.name+' 热区重合，请分开点击区域',t)
    }
   }
   const visibleChecks=[]
   pairs.forEach(([n,c],i)=>{
    const t=tabs[i]
    if(/[[【]/.test(clean(t))||all(t).some(x=>x.button||/\[(?:button|action|checkbox|radio|switch|click|按钮|操作|单选|复选)(?:[:：][^\]]*)?\]/i.test(x.name))||t.checked!=null||t.action!=null)fail(t.name+' 操作与页签冲突',t)
    if(!shown(n)&&!shown(c))fail(t.name+' 双态同时隐藏',t)
    if(shown(c))visibleChecks.push(i)
    for(const [pos,size] of [['x','w'],['y','h']]){
     if(![n[pos],c[pos],n[size],c[size]].every(Number.isFinite)||Math.min(n[size],c[size])<=0||Math.min(n[pos]+n[size],c[pos]+c[size])-Math.max(n[pos],c[pos])<0.85*Math.max(n[size],c[size]))fail(t.name+' 两态需同位同尺寸',t)
    }
   })
   if(visibleChecks.length>1||initial.length&&visibleChecks.length&&visibleChecks[0]!==initial[0])fail('初选与可见状态冲突',tabs[visibleChecks[0]])
   if(!initial.length)initial=visibleChecks
   const wrappers=find(scope,/^pages$/i)
   if(wrappers.some(n=>!shown(n))||wrappers.length&&pages.length!==wrappers[0].children.length||[g[0],...pages,...lists].some(n=>n.button||n.action||/\[(button|action|checkbox|radio)/i.test(n.name)))fail('目标隐藏、混用或冲突')
   if(find(scope,/^pages$/i).length>1||find(scope,/^pages$/i).some(n=>!n.children.length||n.children.some(c=>!/^page.+/i.test(c.name))))fail('pages 内需 page键')
   if(initial.length!==1)fail('请只给一项加 [初选]',g[0])
   if(pages.length&&lists.length||lists.length>1)fail('页面与筛选列表需分父层')
   if(pages.length&&(pages.length!==keys.length||keys.some(k=>pages.filter(p=>key(p)===k).length!==1)))fail('page 键须一一对应 '+keys.join(','))
  }
  if(plain&&lists.length!==1)fail('同一父层只能有一个独立列表')
  if(plain)keys.push('all')
  const rows=(g.length||plain)?lists[0]?.children||[]:[],detail=find(scope,/^(detail|详情)$/i)
  if(lists.some(l=>!shown(l))||rows.some(n=>!shown(n)))fail('列表或卡片隐藏，请确认参与范围')
  if(rows.length&&(!rows.every(r=>/^item[:：][^:：]+[:：][^:：]+$/i.test(r.name)&&keys.includes(r.name.split(/[:：]/)[1].toLowerCase()))||new Set(rows.map(r=>r.name.split(/[:：]/)[2])).size!==rows.length))fail('列表项请用 item:页签键:唯一名称',lists[0])
  if(detail.length>1)fail('详情重复')
  const title=n=>find(n,/^(title|标题)$/i).filter(c=>c.kind==='text')
  if(rows.length&&[...rows,...detail].some(n=>title(n).length!==1))fail('详情和每项各需一个 title 文本',[...rows,...detail].find(n=>title(n).length!==1))
  const closes=detail.length?find(detail[0],/^btnClose(?:\s+\[button\])?$/i):[]
  if(rows.length&&detail.length&&closes.length!==1)fail('详情需一个 btnClose',detail[0])
  groups.push({scope,tabs,keys,pairs,initial:initial[0]||0,pages:tabs.length&&pages.length?keys.map(k=>pages.find(p=>key(p)===k)):[],buttons,rows,detail:rows.length?detail:[],titles:rows.length?[...rows,...detail].map(n=>title(n)[0]):[],closes:rows.length?closes:[]})
 }
 return groups
}
function diagnose(root){
 const issues=[]
 function report(node,reason){
  if(issues.length>=60){issues[0].limited=true;return}
  const path=[],indices=[]
  function visit(n,parent){
   const same=parent?parent.children.filter(c=>c.name===n.name):[n]
   path.push((/[\/\r\n\\]/.test(n.name)?JSON.stringify(n.name):n.name)+(same.length>1?'（同名第'+(same.indexOf(n)+1)+'项）':''))
   if(n===node)return true
   for(const [i,c] of n.children.entries()){
    indices.push(i)
    if(visit(c,n))return true
    indices.pop()
   }
   path.pop()
  }
  if(visit(root))issues.push({path:path.join(' / '),indices,fid:node.fid||'',reason,total:node.children.length,children:node.children.slice(0,12).map(c=>c.name)})
 }
 try{plan(root,report)}catch(e){if(!issues.length)throw e}
 return issues
}
module.exports=function(project,q,raw,config,fill){
 if(!q.quick||q.aiCreate||q.keepSubtrees?.length||raw.keepSubtrees?.length||config.tabs!=null||config.nativeOnly||config.mode||config.template&&config.template!=='auto'||config.roles||config.rename||config.manualMerge||config.names||raw.root.designSource?.startsWith('psd:'))return
 if(raw.root.children.some(n=>/(主界面|首页|^main)$/i.test(n.name))&&raw.root.children.some(n=>/(详情|详情页|^detail)$/i.test(n.name))&&/(系统|System)$/i.test(raw.root.name))return
 let groups
 try{groups=plan(raw.root)}catch(e){e.issues=diagnose(raw.root);throw e}
 if(!groups.length||!groups.some(g=>g.tabs.length||g.rows.length)&&require('./style').inspect(raw.root).length)return
 const nodes=all(raw.root)
 if(nodes.some(n=>!n.fid||['protected','bindings','manual','manualRect','handBinding','handBindings','clickEvents','animations','widget','reuse','parts','projectPath','disabled','clipping','animation','locked','keep','emptySprite','transparent'].some(k=>n[k])||n.skip||n.mask||n.components||n.binding||n.script||n.events||n.projectFrame||n.localId||n.layout||n.copyOf||n.blockInput||n.rotation||n.transform||n.active===false&&!groups.some(g=>[...g.pairs.flat(),...g.tabs.flatMap(t=>find(t,/^(dot|redDot|红点|提示点|badge|hintDot)$/i)),...g.pages,...g.detail].includes(n)))||new Set(nodes.map(n=>n.fid)).size!==nodes.length)throw Error('交互层有保护或编辑，请用原生导出')
 const token=crypto.createHash('sha256').update(JSON.stringify([raw,q.name,config])).digest('hex')
 if(q.op==='preview')return {ok:true,personal:true,token,warnings:[],components:groups.map(g=>g.pages.length?'Pages':g.rows.length?'Filter':'Events')}
 if(q.token!==token||q.key!==q.name||q.folder&&q.folder!=='assets'||q.images)throw Error('STALE')
 const mapping=[]
 const decorate=(root,files,name)=>{
  const path=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[path])),ids=new Map(),ref=__id__=>({__id__})
  function visit(n,i){if(a[i]._name!==n.name||a[i]._children.length!==n.children.length)throw Error('节点不一致');ids.set(n,i);n.children.forEach((x,j)=>visit(x,a[i]._children[j].__id__))}
  visit(root,1)
  const uuid=crypto.randomUUID(),js=name+'/'+name+'Interactions.js'
  files[js]=fs.readFileSync(__dirname+'/scopes.txt')
  files[js+'.meta']=Buffer.from(JSON.stringify({ver:'1.0.5',uuid,importer:'javascript',isPlugin:false,loadPluginInEditor:false,subMetas:{}}))
  const link=n=>ref(ids.get(n))
  function attach(n,type,p){const v=a[ids.get(n)];if(!v._components.some(r=>a[r.__id__].__type__===type))v._components.push(ref(a.push({__type__:type,node:link(n),_enabled:true,...p})-1))}
  for(const g of plan(root)){
   const data={keys:g.keys,initial:g.initial}
   for(const k of ['tabs','pages','buttons','rows','detail','titles','closes'])data[k]=g[k].map(link)
   data.dots=g.tabs.map(t=>find(t,/^(dot|redDot|红点|提示点|badge|hintDot)$/i)[0]).map(n=>n?link(n):null);data.normal=g.pairs.map(p=>link(p[0]));data.checked=g.pairs.map(p=>link(p[1]))
   for(const n of [...g.tabs,...g.rows,...g.buttons,...g.closes])attach(n,'cc.Button',{'_N$target':link(n),clickEvents:[],_N$transition:0,'_N$interactable':true})
   attach(g.scope,classId(uuid),data)
  }
  files[path]=Buffer.from(JSON.stringify(require('./compact')(a,root,name,mapping,!raw.recipe)))
 }
 return {ok:true,components:groups.map(g=>g.pages.length?'Pages':g.rows.length?'Filter':'Events'),mapping,...require('../importer').writeNew(project,'assets',q.name,{...structuredClone(raw),bridgeRevision:0},0,fill,'new',null,'',null,decorate,true)}
}
module.exports.plan=plan
