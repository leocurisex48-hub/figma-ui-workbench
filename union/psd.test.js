'use strict'
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),{spawn}=require('child_process'),assert=require('assert/strict')
const plugin=path.resolve(process.env.PLUGIN||'cocos-ui-workbench')
const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'PSD263-')))
const project=dir+'/project',assets=project+'/assets'
fs.mkdirSync(assets,{recursive:true})
const samples=process.argv[2]||'samples'
const browser=async function(){
 const snapshots=[]
 const port=new MessageChannel()
 let request
 port.port1.onmessage=({data:{id,action,args}})=>{
  let result={}
  if(action==='init')result={pngWire:1}
  if(action==='p09'){
   request=args
   result={ok:true,url:'db://assets/Growth/prefab/dialog/Growth.prefab',images:15}
  }
  port.port1.postMessage({id,result})
 }
 window.postMessage('creator-port','*',[port.port2])
 await new Promise(resolve=>setTimeout(resolve,60))
 for(const [name,data] of Object.entries(SAMPLES)){
  const bytes=Uint8Array.from(atob(data),v=>v.charCodeAt(0))
  await importPSD(new File([bytes],name+'.psd'),{buttons:true})
  if(name.startsWith('参考线')){
   const row=name=>layers.find(e=>e.n.name===name)
   const body=row('主体_content'),reward=row('奖励_scroll'),tasks=row('任务_scroll')
   const area=n=>[n.x,n.y,n.w,n.h].join()
   const expect=(v,m)=>{if(!v)throw Error(name+' '+m+' '+[body,reward,tasks].map(e=>area(e.n)+' '+e.n.psdReason).join(' / '))}
   expect($('personal').textContent==='一键生成'&&!$('personal').hidden&&!$('exportBtn').hidden,'buttons')
   if(name==='参考线唯一'){
    for(const [e,expected] of [[body,'44.25,70.5,750,1000'],[reward,'96.5,328.25,646.25,130.25'],[tasks,'96.5,490.375,646.25,530.125']]){
     select(e)
     expect(e.n.psdGuided&&!e.n.psdReview&&area(e.n)===expected,'guided')
     expect(!scrollProps.hidden&&rect.map(el=>el.value).join()===expected&&rangeNote.textContent.includes('参考线'),'inspector')
    }
    expect(reward.n.children.length===4&&tasks.n.children.length===3,'overflow')
    $('exportBtn').click();expect($('destination').open,'manual export');$('destination').close()
   }else if(name==='参考线明确'){
    expect(area(body.n)==='44,70,750,1000'&&area(reward.n)==='96,328,646,130'&&area(tasks.n)==='96,490,646,530','explicit')
    expect([body,reward,tasks].every(e=>!e.n.psdReview&&!e.n.psdGuided),'precedence')
   }else{
    expect([body,reward,tasks].every(e=>e.n.psdReview&&!e.n.psdGuided),'review')
    let error=''
    try{pack(root,'Unconfirmed',null,()=>MARGIN)}catch(e){error=e.message}
    expect(error.includes('弹窗_margin/主体_content')&&error.includes('参考线'),'block')
    if(name==='参考线歧义'){
     for(const [key,values,dir] of [['主体_content',[45,71]],['奖励_scroll',[97,328,640,130],'x'],['任务_scroll',[97,490,640,530],'y']]){
      select(row(key))
      expect(rangeNote.textContent.includes(key),'path')
      if(dir)axis.value=dir
      values.forEach((v,i)=>rect[i].value=v)
      scrollProps.querySelector('button').click()
     }
     await load(JSON.parse(JSON.stringify({...saveTrees(),version:1})))
     expect(area(row('主体_content').n)==='45,71,750,1000'&&area(row('奖励_scroll').n)==='97,328,640,130'&&row('任务_scroll').n.psdManual,'manual persisted')
    }
   }
  }
  if(name==='成长任务'){
   const rows=layers.filter(e=>PSD.role(e.n)==='scroll')
   if(rows.map(e=>e.n.psdAxis).join()!=='x,y')throw Error('axes')
   select(rows[0])
   rect[2].value=640;scrollProps.querySelector('button').click()
   if(selected.n.w!==640)throw Error('viewport')
   await load(JSON.parse(JSON.stringify({...saveTrees(),version:1})))
   if(layers.find(e=>e.n.name==='奖励_scroll').n.w!==640)throw Error('saved viewport')
   $('output').value='Growth'
   if($('personal').textContent!=='一键生成')throw Error('missing quick')
   await $('personal').onclick()
   if(!request||!request.quick||!request.personal||!$('previewDialog').open)throw Error('one click '+$('review').innerText)
   $('previewDialog').close()
   const files=pack(root,'Demo',null,()=>MARGIN)
   const a=JSON.parse(new TextDecoder().decode(files['Demo/Demo.prefab']))
   if(a.filter(c=>c.__type__==='cc.ScrollView').length!==2)throw Error('zip')
  }
  snapshots.push({version:1,root})
 }
 return [...snapshots,request]
}
const script=assets+'/MarginNode.js'
const uuid=require('crypto').randomUUID()
const PSD=require(plugin+'/psd'),type=PSD.classId(uuid)
const fixture=require('./psd-guides')
const inputs=Object.fromEntries(['成长任务','输入遮罩'].map(k=>[k,fs.readFileSync(path.join(samples,k+'.psd'),'base64')]))
const sample=path.join(samples,'成长任务-参考线.psd')
inputs.参考线唯一=(fs.existsSync(sample)?fs.readFileSync(sample):fixture(samples)).toString('base64')
for(const [label,mode] of [['歧义','ambiguous'],['明确','explicit'],['无关','unrelated']])inputs['参考线'+label]=fixture(samples,mode).toString('base64')
const page=fs.readFileSync(plugin+'/runtime/Workbench.html','utf8').replace('</html>',()=>'<script>const SAMPLES='+JSON.stringify(inputs)+';const MARGIN="'+type+'";('+browser.toString()+')().then(x=>fetch("/test",{method:"POST",body:JSON.stringify(x)})).catch(e=>fetch("/test",{method:"POST",body:e.stack}))</script></html>')
const runner=require(plugin+'/runner')
async function check([snapshot,mini,guided,manual,explicit,unrelated,request]){
 const {root}=snapshot
 const all=n=>[n,...n.children.flatMap(all)]
 const find=(n,name)=>all(n).find(c=>c.name===name)
 const compile=n=>PSD.compile(n,()=>type)
 const bad=(name,mut,reason)=>{
  const n=structuredClone(root);mut(find(n,name));assert.throws(()=>compile(n),reason)
 }
 assert.equal(PSD.role({name:'任务_item01'}),undefined)
 assert.equal(PSD.role({name:'任务_ITEM'}),undefined)
 assert.equal(PSD.role({name:'任务01_item'}),'item')
 assert(!find(root,'选中态_img').skip)
 bad('填充_img',n=>n.skip=true,/进度_bar.*填充/)
 bad('主体_content',n=>n.w=1,/主体_content.*750/)
 bad('任务_scroll',n=>n.psdAxis='',/任务_scroll.*视口/)
 bad('奖励_scroll',n=>n.children[1].name='错误_item01',/奖励_scroll.*编号/)
 const single=structuredClone(find(root,'奖励_scroll'))
 delete single.psdManual;single.children=single.children.slice(0,2)
 const example={name:'示例',kind:'group',x:0,y:0,w:750,h:1000,children:[single]}
 PSD.init(example,[],{})
 assert.throws(()=>compile(example),/方向/)
 Object.assign(single,{psdAxis:'x',psdReview:false,psdGap:12})
 assert.equal(compile(example).root.children[0].children[1].name,'view')
 const legacy={name:'旧稿',children:[{name:'按钮_购买',active:false,button:true,children:[]}]}
 PSD.init(legacy,[],{})
 assert(!legacy.psdRoot&&legacy.children[0].skip&&legacy.children[0].button)
 const paged=structuredClone(root)
 const body=find(paged,'主体_content')
 body.children.push(...['日常','成长'].map(name=>({name:name+'_panel',kind:'group',x:0,y:0,w:40,h:40,children:[]})))
 const pack=require(plugin+'/core').pack
 const files=pack(paged,'Page',null,()=>type)
 const page=JSON.parse(files['Page/Page.prefab'])
 const bind=page.find(o=>o.toggles&&o.pages)
 assert.deepEqual(bind.pages.map(r=>page[r.__id__]._active),[false,true])
 const duplicate=structuredClone(root)
 const list=find(duplicate,'任务_scroll')
 list.children[2].name=list.children[1].name
 assert.equal(find(compile(duplicate).root,'任务_scroll').children[1].children[0].children.length,3)
 const generate=(snapshot,name)=>runner(project,name==='Growth'?request:{op:'generate',personal:true,quick:true,name,key:name,config:{},snapshot})
 const plain=await generate(snapshot,'Plain')
 assert(plain.ok,plain.error)
 const a0=JSON.parse(fs.readFileSync(project+'/'+plain.url.slice(5)))
 assert.deepEqual(a0.find(n=>n._name==='弹窗_margin')._components,[])
 assert.throws(()=>PSD.compile(root),/未能检查/)
 const resolve=require(plugin+'/margin')
 assert.equal(resolve(project,'test'),null)
 assert.throws(()=>resolve(project+'/missing','test'),/ENOENT/)
 const scan=fs.readdirSync
 fs.mkdirSync(assets+'/nested')
 try{
  fs.readdirSync=(dir,...args)=>{if(dir===assets+'/nested')throw Error('EACCES');return scan(dir,...args)}
  assert.throws(()=>resolve(project,'test'),/EACCES/)
 }finally{fs.readdirSync=scan}
 const ts=assets+'/MarginNode.ts'
 fs.writeFileSync(ts,'const {ccclass, property}=cc._decorator; @ccclass export default class MarginNode extends cc.Component {}')
 assert.throws(()=>resolve(project,'test'),/缺少或损坏/)
 fs.writeFileSync(ts+'.meta',JSON.stringify({uuid,importer:'typescript'}))
 assert.equal(resolve(project,'test'),type)
 fs.unlinkSync(ts);fs.unlinkSync(ts+'.meta')
 fs.writeFileSync(script,'cc.Class({extends:cc.Component})')
 fs.writeFileSync(script+'.meta',JSON.stringify({ver:'1.0.5',uuid,importer:'javascript',isPlugin:false,subMetas:{}}))
 fs.mkdirSync(assets+'/other')
 fs.copyFileSync(script,assets+'/other/MarginNode.js')
 assert.match((await generate(snapshot,'Growth')).error,/多义/)
 fs.unlinkSync(assets+'/other/MarginNode.js')
 for(const [data,name,left,top,width] of [[guided,'Guided',44.25,70.5,646.25],[manual,'Manual',45,71,640],[explicit,'Explicit',44,70,646]]){
  const result=await generate(data,name)
  assert(result.ok,result.error)
  const a=JSON.parse(fs.readFileSync(project+'/'+result.url.slice(5)))
  const node=k=>a.find(n=>n._name===k)
  const body=node('主体_content')
  assert.deepEqual(body._trs.array.slice(0,2),[left+375-480,610-top-500])
  const scrolls=a.filter(n=>n.__type__==='cc.ScrollView')
  assert.deepEqual(scrolls.map(s=>s.horizontal),[true,false])
  for(const s of scrolls){
   const c=a[s.content.__id__],view=a[c._parent.__id__]
   assert.equal(view._contentSize.width,width)
   assert.equal(c._children.length,s.horizontal?4:3)
   const axis=s.horizontal?'width':'height'
   assert(c._contentSize[axis]>view._contentSize[axis])
  }
  console.log(name,'body',left,top,'viewport width',width,'items 4/3')
 }
 assert.match((await generate(unrelated,'Unrelated')).error,/主体_content.*参考线/)
 assert(!fs.existsSync(assets+'/Unrelated'))
 const pagesResult=await generate({version:1,root:paged},'Page')
 assert(pagesResult.ok,pagesResult.error)
 const prefabs=[]
 for(const [data,key] of [[snapshot,'Growth'],[mini,'Input'],[snapshot,'Growth2']]){
  const result=await generate(data,key)
  assert(result.ok,result.error)
  const a=JSON.parse(fs.readFileSync(project+'/'+result.url.slice(5)))
  const list=t=>a.filter(v=>v.__type__==='cc.'+t),d=r=>a[r.__id__]
  JSON.stringify(a,(k,v)=>{if(k==='__id__')assert(a[v]);return v})
  const frames=new Set(fs.readdirSync(assets+'/'+key+'/images').filter(k=>k.endsWith('.png.meta')).flatMap(k=>Object.values(JSON.parse(fs.readFileSync(assets+'/'+key+'/images/'+k)).subMetas).map(s=>s.uuid)))
  assert(list('Sprite').every(s=>frames.has(s._spriteFrame.__uuid__)))
  if(key==='Input'){
   const e=list('EditBox')[0]
   assert.equal(d(e._N$placeholderLabel)._string,'请输入兑换码')
   assert.equal(d(e._N$textLabel)._string,'')
   assert.equal(d(e._N$background).__type__,'cc.Sprite')
   assert.equal(list('Mask').length,1)
  }else{
   assert(a.some(v=>v.__type__===type&&d(v.node)._name==='弹窗_margin'))
   assert.equal(list('Toggle').filter(t=>t._N$isChecked).length,1)
   assert(list('Toggle').every(t=>d(t.checkMark).__type__==='cc.Sprite'))
   assert.equal(list('Button').length,4)
   assert.equal(d(list('ProgressBar')[0]._N$barSprite).node.__id__,a.findIndex(n=>n._name==='填充_img'))
   const world=n=>{
    if(!n._parent)return [0,0]
    const p=d(n._parent),[x,y]=world(p)
    return [x+n._trs.array[0]+p._anchorPoint.x*p._contentSize.width-n._anchorPoint.x*n._contentSize.width,
     y-n._trs.array[1]+(1-p._anchorPoint.y)*p._contentSize.height-(1-n._anchorPoint.y)*n._contentSize.height]
   }
   assert.deepEqual(world(a.find(n=>n._name==='填充_img')),[52,206])
   assert.deepEqual(world(a.find(n=>n._name==='奖励04_item')),[572,268])
   assert.deepEqual(world(a.find(n=>n._name==='任务03_item')),[62,810])
   assert.equal(d(d(list('ProgressBar')[0]._N$barSprite).node)._name,'填充_img')
   assert.equal(list('Mask').length,2)
   assert.deepEqual(list('ScrollView').map(s=>s.horizontal),[true,false])
   for(const s of list('ScrollView')){
    const c=d(s._N$content),view=d(c._parent)
    assert.equal(d(s.content),c);assert.equal(c._name,'content');assert.equal(view._name,'view')
    assert.equal(d(view._parent),d(s.node))
    assert.equal(c._children.length,s.horizontal?4:3)
    assert(c._children.every(r=>d(r)._name.endsWith('_item')))
    const k=s.horizontal?'width':'height'
    assert(c._contentSize[k]>view._contentSize[k])
   }
  }
  console.log(key,result.url,a.length,'objects',frames.size,'frames')
  prefabs.push(a)
 }
 assert.match((await generate(snapshot,'Growth')).error,/EXISTS|已存在/)
 assert.deepEqual(prefabs[0].slice(1).map(v=>v._name),prefabs[2].slice(1).map(v=>v._name))
 if(process.env.COPY_PROJECT)fs.cpSync(project,process.env.COPY_PROJECT,{recursive:true,force:false,errorOnExist:true})
}
const server=http.createServer((req,res)=>{
 if(req.method==='GET'){res.setHeader('Content-Type','text/html');return res.end(page)}
 let s='';req.setEncoding('utf8');req.on('data',x=>s+=x)
 req.on('end',async()=>{
  res.end()
  try{if(!s.startsWith('['))throw Error(s);await check(JSON.parse(s));console.log('PSD PASS')}
  catch(e){console.error(e.stack);process.exitCode=1}
  finally{finish()}
 })
})
const timer=setTimeout(()=>{process.exitCode=1;console.error('timeout');finish()},30000)
let chrome
function finish(){clearTimeout(timer);runner.stop();server.close();server.closeAllConnections();chrome.kill()}
server.listen(0,'127.0.0.1',()=>{
 chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--no-first-run','--user-data-dir='+dir+'/browser','http://127.0.0.1:'+server.address().port],{stdio:'ignore'})
 chrome.on('close',()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}))
})
