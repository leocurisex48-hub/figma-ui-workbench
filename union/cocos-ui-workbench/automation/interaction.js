;(function (api) {
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (typeof window !== 'undefined') window.P11Interaction = api
})((function () {
  'use strict'
  const flags = [
    'locked','skip','hidden','disabled','button','interactive','events','binding','components',
    'blockInput','mask','clipping','vectorMask','nineSlice','slice','layout','widget',
    'autoLayout','constraints','dynamic','animation','fx','stateBoundary','backdropBlend',
    'projectFrame','projectPath','emptySprite','renderOverride','reuse','transform','rotation',
    'outline','shadow','effects','manual','edited','parts','sources','manualRect','manualBindings',
    'manualBinding','bindings','handBindings','clickEvents','animations','scaleX','scaleY',
    'copyOf','localId','keep','protected','spriteFrame','frameUuid','textureUuid'
  ]
  const set = v => Array.isArray(v) ? v.length>0 : Boolean(v)
  function risk(n) {
    if (n.active===false || n.visible===false) return 'inactive'
    if (n.alpha!=null && n.alpha!==255 || n.opacity!=null && n.opacity!==1) return 'opacity'
    if (n.blendMode && String(n.blendMode).toLowerCase()!=='normal') return 'blendMode'
    if (n.kind==='text') return 'text'
    if (/^merged:/.test(n.fid)) return 'manualMerge'
    return flags.find(k=>set(n[k]))
  }
  // Native Figma text needs to reach P06 for editable Label conversion.
  function manualBoundary(n) {
    return n.liveText || n.textCandidate || n.textIssue || n.rasterText ||
      typeof n.text==='string' || /^(Caption|Hint|Title|Summary|Confirmation|SelectedBouquet|Dim|ResultLight|SideRule|lb_.*)$/i.test(n.name)
  }
  function plan({snapshot,config={},keepSubtrees=[]}) {
    if (snapshot?.version!==1 || !snapshot.root || !Array.isArray(keepSubtrees)) throw TypeError('Invalid snapshot')
    const out=JSON.parse(JSON.stringify(config))
    const keep=new Set([...keepSubtrees,...(snapshot.keepSubtrees||[])]), warnings=[], byId=new Map(), parents=new Map()
    const stack=[[snapshot.root,null]], seen=new Set()
    let unstable=false
    function deny(id,reason) {
      out.incremental=false
      out.nativeOnly=true
      warnings.push({code:'INCREMENTAL_BLOCKED',id:id||null,reason})
    }
    while(stack.length) {
      const [n,parent]=stack.pop()
      if (!n || seen.has(n) || !Array.isArray(n.children)) throw TypeError('Invalid tree')
      seen.add(n)
      parents.set(n,parent)
      const id=n.fid
      const missing=typeof id!=='string'||!id.trim()
      const duplicate=!missing&&byId.has(id)
      const temporary=!missing&&(id.startsWith('p11-local:')||Object.prototype.hasOwnProperty.call(n,'p11OriginalFid'))
      if(missing||duplicate||temporary) {
        unstable=true
        deny(missing?null:id,missing?'missingId':duplicate?'duplicateId':'temporaryId')
      }
      if(!missing&&!duplicate) byId.set(id,n)
      if(temporary||duplicate) keep.add(id)
      const transparent=n.transparent===true || n.alphaMax===0 ||
        (n.sourceSize&&!n.png)
      const unknown=n.kind==='image'&&(!n.png || n.sourceSize && n.alphaMax==null && n.transparent!==false)
      if(transparent||unknown) deny(id,transparent?'transparent':'alphaUnknown')
      const reason=transparent?'transparent':unknown?'alphaUnknown':risk(n)
      if(reason) {
        if(!missing) keep.add(id)
        out.nativeOnly=true
        warnings.push({code:'PROTECTED_LAYER',id:id||null,reason})
      }
      for(let i=n.children.length-1;i>=0;i--) stack.push([n.children[i],n])
    }
    for(const id of keep) if(!byId.has(id)) warnings.push({code:'UNKNOWN_KEEP_ID',id})
    if(unstable) {
      out.template='Preserve'
      if(out.tabs) out.tabs=false
    }
    const blocked=n=>{
      for(let p=n;p;p=parents.get(p)) if(keep.has(p.fid)) return true
      return false
    }
    const tabs=out.tabs
    if(tabs?.enabled===true && Array.isArray(tabs.items)) {
      const roots=tabs.items.map(id=>byId.get(id))
      const bad=roots.length!==2 || !roots[0] || !roots[1] || roots[0]===roots[1] ||
        parents.get(roots[0])!==parents.get(roots[1]) ||
        (tabs.selectedId!=null&&!tabs.items.includes(tabs.selectedId)) ||
        roots.some(blocked) || [...keep].some(id=>{
          for(let n=byId.get(id);n;n=parents.get(n)) if(roots.includes(n)) return true
          return false
        })
      if(bad) {
        out.tabs=false
        warnings.push({code:'TABS_PROTECTED_OR_INVALID'})
      }
    }
    if(out.manualMerge!==undefined) {
      const ids=out.manualMerge
      const nodes=Array.isArray(ids)?ids.map(id=>byId.get(id)):[]
      const parent=parents.get(nodes[0])
      const first=parent?.children.indexOf(nodes[0])
      let reason
      if(unstable || nodes.length<2 || !parent ||
          nodes.some((n,i)=>!n || parent.children[first+i]!==n)) reason='selection'
      else {
        const pending=nodes.slice()
        const states=new Set()
        let images=0
        while(pending.length && !reason) {
          const n=pending.pop()
          if(blocked(n)||manualBoundary(n)) reason='protected'
          else if(n.state!=null && states.add(n.state).size>1) reason='state'
          else if(n.kind==='image' && !n.children.length && n.png) {
            let owner=n
            while(owner && owner.state==null) owner=parents.get(owner)
            if(states.add(owner?.state).size>1) reason='state'
            images++
          }
          else if(n.kind==='group' && n.children.length) pending.push(...n.children)
          else reason='unsupported'
        }
        if(!reason && images<2) reason='images'
      }
      if(reason) {
        delete out.manualMerge
        warnings.push({code:'MANUAL_MERGE_BLOCKED',reason})
      }
    }
    return {config:out,keepSubtrees:[...keep],warnings}
  }
  return {plan}
})())
