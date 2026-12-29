'use strict'
const all=n=>[n,...n.children.flatMap(all)]
const clean=n=>n.name.trim().replace(/\s*\[(?:selected|初选)\]$/i,'')
const key=n=>clean(n).replace(/^(?:tab|toggle|页签|page|页面)[_ :：-]+|^(?:tab|toggle|页签|page|页面)(?=.)/i,'').replace(/Tab$/i,'').trim().toLowerCase()
const find=(n,re)=>n.children.filter(c=>re.test(c.name))
function plan(root,report=()=>{},mixed=false){
 const groups=[],shown=n=>n.active!==false&&n.visible!==false
 for(const scope of all(root)){
  const g=find(scope,/^(tabs|benefitTabs|页签组|页签)$/i).filter(n=>!mixed||
   n.children.some(t=>find(t,/^(normal|checkMark|pressed)$/i).length||/\[(selected|初选)\]$/i.test(t.name)))
  const buttons=[scope,...find(scope,/^btns$/i)].flatMap(parent=>find(parent,/^(btnClose|btnCancel|btnConfirm|关闭按钮|\[close\]|\[action:[^\]]+\])(?:\s+\[button\])?$/i))
  const plain=!g.length&&find(scope,/^(list|列表)$/i).some(l=>l.children.some(r=>/^item[:：]all[:：]/i.test(r.name)))
  if(!plain&&!g.length&&!(buttons.length&&/^(popup|dialog|弹窗)$/i.test(scope.name)))continue
  let problems=0,first=''
  const note=(n,msg)=>{problems++;if(!first)first=scope.name+' / '+n.name+' · '+msg;report(n,msg)}
  const fail=(s,n=scope)=>{report(n,s);throw Error(scope.name+' / '+s+'。请修正命名或用原生导出保留原稿')}
  if(g.length&&!shown(g[0]))fail('页签组被隐藏');if(g.length>1)fail('多个 tabs 请分父层')
  if(new Set(buttons.map(n=>n.name.replace(/\s+\[button\]$/i,'').toLowerCase())).size!==buttons.length)fail('按钮重名')
  const tabs=g.length?g[0].children:[],keys=tabs.map(key),pages=find(scope,/^(page|页面).+/i).filter(n=>!/^pages$/i.test(n.name)).concat(find(scope,/^pages$/i).flatMap(n=>n.children)),lists=find(scope,/^(list|列表)$/i)
  // A complete toggle-only group needs no page controller.
  if(mixed&&g.length&&tabs.length&&!pages.length&&!lists.length&&tabs.every(t=>mixed.has(t))){
   if(buttons.length)groups.push({scope,tabs:[],keys:[],pairs:[],initial:0,pages:[],buttons,rows:[],detail:[],titles:[],closes:[]})
   continue
  }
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
module.exports={plan,all,find}
