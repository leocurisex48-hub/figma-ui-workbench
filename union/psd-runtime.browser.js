window.onerror=(m,f,l)=>document.title='FAIL '+m+' '+l
function assert(x,m){if(!x)throw Error(m)}
async function run(){
 const load=name=>new Promise((res,rej)=>cc.resources.load(name+'/prefab/dialog/'+name,cc.Prefab,(e,p)=>e?rej(e):res(cc.instantiate(p))))
 const root=await load('Growth'),input=await load('Input')
 const scene=cc.director.getScene()
 scene.addChild(root);scene.addChild(input)
 const lists=root.getComponentsInChildren(cc.ScrollView)
 assert(root.children[0].getComponent('MarginNode'),'margin')
 assert(root.children[0].children[0].width===750,'size')
 assert(lists.length===2,'lists')
 const tabs=root.getComponentsInChildren(cc.Toggle)
 assert(tabs.length===2&&tabs[1].isChecked&&!tabs[0].isChecked,'tab initial')
 tabs[0].check()
 assert(tabs[0].isChecked&&!tabs[1].isChecked&&tabs[0].checkMark.node.active&&!tabs[1].checkMark.node.active,'toggle')
 assert(!tabs[0].node.children[0].active&&tabs[1].node.children[0].active,'normal '+JSON.stringify(tabs.map(t=>[t.node.parent._components.map(c=>c.name),t.node.children.map(c=>[c.name,c.active])])))
 assert(root.getComponentInChildren(cc.ProgressBar).barSprite.node.name==='填充_img','progress')
 const edit=input.getComponentInChildren(cc.EditBox)
 assert(edit.background&&edit.textLabel&&edit.placeholderLabel&&edit.placeholder==='请输入兑换码','edit '+edit.placeholder)
 assert(root.getComponentsInChildren(cc.Sprite).every(s=>s.spriteFrame),'frames')
 assert(root.getComponentsInChildren(cc.Button).length>=4,'buttons')
 const paged=await load('Page')
 scene.addChild(paged)
 const content=paged.children[0].children[0]
 const pages=['日常_panel','成长_panel'].map(k=>content.getChildByName(k))
 assert(!pages[0].active&&pages[1].active,'page initial')
 paged.getComponentsInChildren(cc.Toggle)[0].toggle({})
 assert(pages[0].active&&!pages[1].active,'page switched')
 const progress=root.getComponentInChildren(cc.ProgressBar)
 assert(progress.totalLength===646&&Math.abs(progress.barSprite.node.width-400)<.1,'progress length')
 const left=progress.barSprite.node.x
 progress.progress=.5
 assert(progress.barSprite.node.width===323&&progress.barSprite.node.x===left,'progress position')
 const data=[]
 for(const l of lists){
  const c=l.content
  c.getComponent(cc.Layout).updateLayout()
  assert(c.parent.getComponent(cc.Mask)&&c.parent.parent===l.node,'mask')
  const v=l.getMaxScrollOffset()
  assert(l.horizontal?c.anchorX===0:c.anchorY===1,'anchor')
  data.push([v.x,v.y,c.width,c.height])
  assert(l.horizontal?v.x>0&&v.y===0:v.y>0&&v.x===0,'offset '+JSON.stringify(data))
 }
 const guided=await load('Guided')
 scene.addChild(guided)
 const body=guided.children[0].children[0]
 assert(body.x===-60.75&&body.y===39.5&&body.width===750&&body.height===1000,'offset body')
 const guides=[]
 for(const l of guided.getComponentsInChildren(cc.ScrollView)){
  const c=l.content,view=c.parent
  c.getComponent(cc.Layout).updateLayout()
  const max=l.getMaxScrollOffset()
  assert(view.width===646.25&&view.height===(l.horizontal?130.25:530.125),'guide bounds')
  assert(c.children.length===(l.horizontal?4:3),'all entries')
  assert(l.horizontal?max.x===27.25&&max.y===0:max.x===0&&max.y===31.5,'guided scroll '+max.x+','+max.y)
  guides.push([view.width,view.height,max.x,max.y])
 }
 assert(guides.length===2,'guided count')
 document.title='PASS '+JSON.stringify({data,guides})
}
const timer=setInterval(()=>{if(window.cc&&cc.director&&cc.director.getScene()&&cc.resources){clearInterval(timer);run().catch(e=>document.title='FAIL '+e.stack)}},100)
