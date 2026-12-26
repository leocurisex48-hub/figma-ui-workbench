'use strict'
const light = new Set('Bloom Ray Orbit Dust InnerOrbit Medallion Silk HaloEdge PolishedEdge Hairline Glint Pollen'.split(' '))
const button = new Set('Underlay Surface Fillet Inset Inlay'.split(' '))
const title = new Set('Flourish Leaf Glint Pollen'.split(' '))
const metadata = new Set('id parent children name type kind fid x y w h png designSource state'.split(' '))
const present = v => v != null && v !== false && !(Array.isArray(v) && !v.length)
function barrier(n,role,tabs) {
  if (/^Dim(?:\.png)?$/i.test(n.name)||role==='splash') return '遮罩语义独立，禁止使用烘焙背景'
  if (/^(Summary|Confirmation|Caption|Title|Hint|lb_.*)$/i.test(n.name) ||
      ['summary','confirmation','caption','hint'].includes(role) ||
      /^(text|label)$/i.test(n.type||n.kind) || n.liveText || n.textCandidate || n.textIssue ||
      n.rasterText || typeof n.text==='string') return '独立 Label，保留文字绑定'
  if (n.name==='SelectedBouquet'||role==='reward') return '动态奖励可替换'
  if (n.name==='SideRule') return '提示左右布局独立'
  for (const [k,v] of Object.entries(n)) {
    if (tabs?.groupId===n.id && (['exclusive','mutuallyExclusive'].includes(k)&&v===true || k==='selectionMode'&&v==='single')) continue
    if (tabs?.items?.includes(n.id) && k==='selected' && typeof v==='boolean') continue
    if (k==='state' && v!=null && typeof v==='object') return '未知状态边界'
    if (metadata.has(k)) continue
    if (k==='visible'||k==='static') { if(v===true) continue }
    else if (k==='opacity' && v===1) continue
    else if (k==='blendMode' && v==='NORMAL') continue
    else if (k==='rotation' && v===0) continue
    else if (!present(v)) continue
    return '保护属性 '+k
  }
  return ''
}
function plan(input) {
  const {version,root,nodes,layout={},keepSubtrees=[]}=input
  const check = ok=>{if(!ok) throw new TypeError('Invalid P07 tree')}
  check(version===1 && Array.isArray(nodes) && Array.isArray(keepSubtrees))
  const map=new Map(nodes.map(n=>[n.id,n]))
  check(map.size===nodes.length && map.has(root) && map.get(root).parent==null)
  const roles=new Map((Array.isArray(layout.roles)?layout.roles:[]).map(r=>[r.id,r.role]))
  const option=input.config?.tabs
  const disabled=option===false||option?.enabled===false
  const rejected=layout.warnings?.some(w=>w.code==='TABS_NOT_APPLIED')
  const tabs=disabled||rejected?null:layout.tabs??option
  const locked=new Set(keepSubtrees), seen=new Set()
  const merge=[], keep=[], warnings=[]
  for(const id of locked) if(!map.has(id)) warnings.push('包外保护 '+id)
  function retain(n,reason){keep.push({id:n.id,reason})}
  function visit(id,parent,scope,blocked,state) {
    const n=map.get(id)
    check(n && typeof id==='string' && id && !seen.has(id) && Array.isArray(n.children) &&
      (id===root || n.parent===parent))
    seen.add(id)
    const role=roles.get(id)
    const type=String(n.type||n.kind).toLowerCase()
    const guard=locked.has(id)?'显式保留子树':barrier(n,role,tabs)
    const stop=blocked||guard||(layout.template==='Preserve'?'模板要求原样保留':'')
    const current=n.state??state
    if (type==='image'&&!n.children.length) {
      const category=scope?.category
      const eligible=category?.has(n.name) || (scope?.generic && n.static===true && (!role || role==='decoration'))
      if(stop || !eligible || ['effect','close','continue','warehouse','actions','title'].includes(role)) {
        scope?.flush()
        retain(n,guard||blocked||'独立语义或未知素材，保留复核')
        return
      }
      if(scope.state!==current || (category===title && n.name==='Flourish')) scope.flush()
      scope.state=current
      scope.run.push(n)
      return
    }
    const group=['group','frame','component','instance','button'].includes(type)
    const category=n.name==='ResultLight'?light:
      /^(Honey|Action_Store|btnContinue|btnWarehouse|Continue|Warehouse)$/.test(n.name) ||
      ['continue','warehouse'].includes(role)?button:n.name==='ResultTitle'?title:null
    const transparent=group&&!stop&&!category&&scope&&scope.canFlatten&&
      (['Rays','Sparkles'].includes(n.name)&&scope.category===light || n.static===true)&&
      (!role||['group','decoration'].includes(role))
    if(!transparent) scope?.flush()
    const reason=stop || (category===light?'保留独立动画边界':
      category===button?'按钮底饰与热区分离':transparent?'静态容器可折叠，源 ID 留作反查':
      n.children.length===1 && (!role||role==='group')?'无独立职责时可折叠，保持世界坐标':'保留布局或功能边界')
    retain(n,reason)
    const local=transparent?scope:{
      category,generic:group && id!==root && !category,canFlatten:id!==root,run:[],
      flush(){
        const run=this.run.splice(0)
        if(run.length===1) retain(run[0],'连续静饰仅一层')
        if(run.length<2) return
        const ids=run.map(x=>x.id)
        let outputId='gen:merge:'+ids[0]
        while(map.has(outputId)) outputId='gen:'+outputId
        const label=category===light?'整组动画内固定光效':category===button?'btn_img':
          category===title?'标题单侧装饰':'静态装饰'
        merge.push({parent:id,ids,outputId,reason:label+'，同态连续，按绝对坐标原序合成'})
      }
    }
    for(const child of n.children) visit(child,id,local,stop||(!group?'未知容器':''),current)
    if(!transparent) local.flush()
  }
  visit(root,null,null,'',null)
  check(seen.size===nodes.length)
  const result={merge,keep,warnings}
  if(tabs?.enabled===true) {
    const assets=require('./tab-assets')(tabs,map,merge)
    if(assets) result.tabAssets=assets
    else warnings.push({id:root,code:'TAB_ASSETS_UNAVAILABLE'})
  }
  return result
}
module.exports={plan}
