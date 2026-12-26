'use strict'

// The configured order identifies the two style sources. Selection only
// controls visibility at runtime, never the meaning of either source.
module.exports=function tabAssets(tabs,map,merge) {
  const {items,selectedId}=tabs
  if (!Array.isArray(items)||items.length!==2||items[0]===items[1]||
      !items.includes(selectedId)) return
  const [left,right]=items.map(id=>map.get(id))
  if(!left||!right||left.parent!==right.parent||left.w!==right.w||left.h!==right.h) return
  const siblings=map.get(left.parent)?.children
  if(!siblings||siblings.indexOf(left.id)>=siblings.indexOf(right.id)) return
  const sources=items.map(id=>{
    const root=map.get(id)
    const children=root.children.map(i=>map.get(i))
    if(children.filter(n=>/^(Caption$|lb_)/i.test(n.name)).length!==1) return
    const groups=merge.filter(g=>g.parent===id || root.children.includes(g.parent))
    if(groups.length!==1) return
    const g=groups[0]
    const names=g.ids.map(i=>map.get(i).name)
    if(names.join('/')!=='Underlay/Surface/Fillet/Inset/Inlay/Inlay') return
    return g.outputId
  })
  if(sources.every(Boolean)&&sources[0]!==sources[1])
    return {normalId:sources[0],checkMarkId:sources[1]}
}
