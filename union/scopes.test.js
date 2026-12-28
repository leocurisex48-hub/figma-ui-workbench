const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const { plan } = require('./cocos-ui-workbench/automation/scopes')
let seq = 0
function node(name, children = [], x = 0, active = true) {
  return { name, children, x, y: 0, w: 70, h: 40, kind: 'group', fid: 's' + ++seq, active }
}
function sample() {
  const tab = (key, x, on) => node('tab' + key + (on ? ' [初选]' : ''),
    [node('normal', [], x, !on), node('checkMark', [], x, on)], x)
  return node('手册', [node('tabs', [tab('甲', 0, false), tab('乙', 100, true)]),
    node('page乙'), node('page甲', [], 0, false)])
}
test('中文键按名字匹配，拒绝重叠热区', () => {
  const root = sample(), [group] = plan(root)
  assert.deepEqual(group.pages.map(p => p.name), ['page甲', 'page乙'])
  root.children[0].children[1].x = 0
  assert.throws(() => plan(root), /热区/)
})
test('发送器仅保留必要隐藏层', async () => {
  const root = sample()
  root.children.push(node('unrelated', [], 0, false))
  function frame(n, parent) {
    const box = { x: n.x, y: n.y, width: n.w, height: n.h }
    const f = { parent, name: n.name, type: 'FRAME', id: n.fid, visible: n.active,
      opacity: 1, fills: [], effects: [], absoluteBoundingBox: box, absoluteRenderBounds: box,
      exportAsync: async () => Buffer.from('demo') }
    f.children = n.children.map(c => frame(c, f))
    return f
  }
  let out
  global.__html__ = ''
  global.figma = { ui: { postMessage({data}) { if (data?.root || data?.error) out = data } },
    currentPage: { selection: [frame(root)] }, showUI() {}, base64Encode: b => b.toString('base64') }
  require('./figma/code')
  const displayId = '1-2-3-4'
  await figma.ui.onmessage({mode: 'describe', displayId})
  await figma.ui.onmessage({mode: 'bridge', displayId, requestId: displayId+'-1', captureText: true})
  assert.ok(out?.root, out?.error)
  assert.equal(out.root.children.length, 3)
  assert.equal(plan(out.root)[0].pages.length, 2)
})
test('普通生成绑定控制器且不覆盖', async t => {
  const project = fs.mkdtempSync(path.join(fs.realpathSync(require('os').tmpdir()), 'book-'))
  t.after(() => fs.rmSync(project, { recursive: true, force: true }))
  fs.mkdirSync(path.join(project,'assets'))
  const run = require('./cocos-ui-workbench/automation').create({project,snapshot:{version:1,root:sample()}})
  const q = { name:'Book', key:'Book', personal:true, quick:true, config:{}, op:'preview' }
  const v = await run(q)
  const write = () => run({...q,op:'generate',token:v.token})
  const result = await write()
  assert.ok(result.ok, result.error)
  const dir = path.join(project,'assets/Book')
  const entry = path.join(dir,'prefab/dialog/Book.prefab')
  assert.ok(fs.existsSync(path.join(dir,'scripts/BookInteractions.js')))
  const first = fs.readFileSync(entry)
  assert.ok(JSON.parse(first).some(c => c.pages?.length === 2))
  const again = await Promise.resolve().then(write).catch(() => ({ok:false}))
  assert.ok(!again.ok)
  assert.deepEqual(fs.readFileSync(entry), first)
})

test('交互脚本切页、筛选、回切和刷新', () => {
  let logic
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('./cocos-ui-workbench/automation/scopes.txt'), 'utf8'),
    {cc: {Class: c => {logic = c}, Component: class {}, Node: class {}, String}})
  const pair = () => [{}, {}]
  const events = []
  const c = {...logic, keys:['甲','乙'], initial:1, tabs:pair(), pages:pair(), checked:pair(),
    normal:pair(), rows:[node('item:甲:1'),node('item:乙:2')], titles:[], detail:[],
    node:{emit:(...args) => events.push(args)}}
  c.onLoad()
  for (const key of ['甲','甲','乙']) {
    c.select(key)
    for (const list of [c.pages,c.rows,c.checked])
      assert.deepEqual(list.map(n => n.active), c.keys.map(k => k === key))
  }
  assert.deepEqual(events, [['ui-tab','甲'],['ui-tab','乙']])
  assert.equal(c.refresh([{id:'3',key:'乙',title:'新'}]), true)
  assert.deepEqual(c.rows.map(n => n.active), [true,false])
})
