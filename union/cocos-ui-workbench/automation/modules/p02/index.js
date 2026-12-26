'use strict'

const veto = ['text','dynamic','fx','mask','nineSlice','stateBoundary','backdropBlend','interactive']
const layers = ['underlay','surface','fillet','inset','inlay','inlay']
const lower = x => String(x ?? '').trim().toLowerCase()
const image = n => ['image','bitmap','raster'].includes(lower(n.type))
const group = n => ['group','frame','component','instance','button'].includes(lower(n.type))
const text = n => [n.type,n.kind,n.name,n.role,n.semantic].some(x =>
  /^(summary|confirmation|caption|title|hint|label|text|rastertext|rasterizedtext|文字|文本)$/i.test(lower(x))) ||
  ['text','characters','isText','rasterText','rasterizedText','textContent'].some(k =>
    typeof n[k] === 'string' || !!n[k])

// Only metadata with known compositing semantics can pass through.
const plain = new Set('id parent children type name x y w h width height fid png designSource bounds absoluteBoundingBox'.split(' '))
function unsafe(n) {
  if (text(n) || /bouquet|light|sparkle|glow|mask|pressed|disabled|hover|花束|光效|遮罩/i.test(n.name)) return true
  return Object.entries(n).some(([key,value]) => {
    if (plain.has(key)) return false
    if (key === 'visible' || key === 'static') return value !== true
    if (key === 'opacity') return value !== 1
    if (key === 'blendMode') return lower(value) !== 'normal'
    if (key === 'kind') return lower(value) !== lower(n.type)
    if (value == null || value === false || (Array.isArray(value) && !value.length)) return false
    return true
  })
}

function check(ok) {
  if (!ok) throw new TypeError('Invalid P02 v1 tree')
}
const valid = id => (typeof id === 'string' && !!id.trim()) || Number.isSafeInteger(id)

function plan(input) {
  check(input?.version === 1 && Array.isArray(input.nodes))
  const {root,nodes,keepSubtrees = []} = input
  check(Array.isArray(keepSubtrees) && keepSubtrees.every(valid))
  const keep = new Set(keepSubtrees)
  const byId = new Map()
  for (const n of nodes) {
    check(valid(n?.id) && !byId.has(n.id) && Array.isArray(n.children) &&
      typeof n.type === 'string' && typeof n.name === 'string')
    byId.set(n.id,n)
  }
  check(byId.has(root) && byId.get(root).parent == null)
  const result = {version:1,root,merge:[],text:[],keepSubtrees:[...keepSubtrees],
    veto:[...veto],unknown:'keep_for_review',imagesBefore:0,imagesAfterP02:0}
  const seen = new Set()
  const stack = [[byId.get(root),false]]
  while (stack.length) {
    const [n,blocked] = stack.pop()
    check(!seen.has(n.id))
    seen.add(n.id)
    if (image(n)) result.imagesBefore++
    if (text(n)) result.text.push(n.id)
    const children = n.children.map(id => {
      const child = byId.get(id)
      check(child && child.parent === n.id)
      return child
    })
    const stop = blocked || keep.has(n.id) || !group(n) || unsafe(n)
    for (let i=children.length-1;i>=0;i--) stack.push([children[i],stop])
    if (stop || ![6,7].includes(children.length)) continue

    // Caption belongs either to this group or to the enclosing button.
    const siblings = byId.get(n.parent)?.children
    const label = children.length === 7 ? children[6] :
      siblings?.length === 2 && siblings[0] === n.id && byId.get(siblings[1])
    if (!label || !text(label) || label.children.length) continue
    if (!layers.every((name,i) => {
      const c = children[i]
      return lower(c.name) === name && image(c) && !c.children.length &&
        !keep.has(c.id) && !unsafe(c)
    })) continue
    result.merge.push({parent:n.id,ids:n.children.slice(0,6),
      reason:'同父连续固定按钮底饰，保留按钮和文字',confidence:1})
  }
  check(seen.size === nodes.length)
  result.imagesAfterP02 = result.imagesBefore - result.merge.reduce((sum,m) => sum+m.ids.length-1,0)
  return result
}
module.exports = {plan}
