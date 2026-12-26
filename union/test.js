const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto')
const dir=fs.realpathSync(process.argv[2]||'cocos-ui-workbench')
const api=require(dir+'/automation'),sync=require(dir+'/sync'),{writeNew}=require(dir+'/importer')
const {PNG}=require(dir+'/automation/modules/p01/node_modules/pngjs')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const gen=dir+'/automation/modules/p11-generation'
assert.equal(hash(fs.readFileSync(gen+'/index.js')),'1ef932e22390cc7e0eee7c50e7f93c3c2668a6768cac1ef6ef5a3dc8cb75349e')
const png=require.resolve(gen+'/../p01/node_modules/pngjs/lib/png.js')
assert(png.startsWith(dir+'/')); console.log(png)
const project=fs.realpathSync(fs.mkdtempSync(path.join(require('os').tmpdir(),'guard-')))
fs.mkdirSync(project+'/assets')
const target=project+'/assets/Icon',name='Icon'
const snapshot=rgba=>({version:1,root:{fid:'psd:root',designSource:'psd:Icon',name:'Icon',kind:'group',x:0,y:0,w:1,h:1,children:[{fid:'psd:7',name:'red',kind:'image',x:0,y:0,w:1,h:1,children:[],png:PNG.sync.write({width:1,height:1,data:Buffer.from(rgba)}).toString('base64')}]}})
const old=snapshot([255,0,0,255]),next=snapshot([0,0,255,255])
const call=snapshot=>api.create({project,snapshot})
const opts={name,config:{mode:'native'}}
const c=call(old),v=c({...opts,op:'preview'})
const r=c({...opts,key:name,op:'generate',token:v.token});assert(r.ok,r.error)
const idx=sync.indexPath(project,target)
const digest=()=>Object.fromEntries(fs.readdirSync(project,{recursive:true}).sort().map(f=>[f,fs.statSync(project+'/'+f).isFile()?hash(fs.readFileSync(project+'/'+f)):'directory']))
fs.writeFileSync(target+'/hand-bound.asset','fixture')
const base=digest()
function reject(fn){
 let count=0;const methods=['writeFileSync','renameSync','mkdirSync','unlinkSync'],orig=methods.map(k=>fs[k])
 try{
 methods.forEach(k=>fs[k]=()=>{count++;throw Error('attempted write')})
 assert.throws(fn);assert.equal(count,0)
 }finally{methods.forEach((k,i)=>fs[k]=orig[i])}
 assert.deepEqual(digest(),base)
}
for(const patch of [{fid:'p11-local:1'},{transparent:true},{alphaMax:0},{png:snapshot([0,0,0,0]).root.children[0].png},{fid:null},{fid:'psd:root'},{png:'iVBORw0KGgoAAAAA'},{bindings:['changed']}]){
 const bad=structuredClone(next);Object.assign(bad.root.children[0],patch)
 reject(()=>sync.update(target,idx,bad.root,'bad'))
 reject(()=>writeNew(project,'assets',name,{...bad,bridgeRevision:0},0,null,'apply','bad'))
 reject(()=>{const res=call(bad)({name,op:'apply',before:old,token:'bad'});if(!res.ok)throw Error(res.error)})
}
console.log('8 invalid × 3 routes, no writes, directory hash identical')
const update=call(next),q={name,op:'changes',before:old}
const plan=update(q);assert(plan.ok,plan.error);assert.equal(plan.images,1)
const result=update({...q,op:'apply',token:plan.token});assert(result.ok,result.error)
const now=digest(),changed=Object.keys(now).filter(k=>base[k]!==now[k]);assert.equal(changed.length,2)
assert(changed.some(k=>k.endsWith('.png'))&&changed.some(k=>k.startsWith('.fui-sync/')))
console.log('valid update, UUID/meta/prefab/hand-bound preserved',changed)
for(const skip of [true,false]){
 const design=structuredClone(old)
 design.root.children=[{fid:'group',kind:'group',name:'Hidden',active:false,skip,x:0,y:0,w:1,h:1,children:design.root.children}]
 const request={...opts,name:skip?'Default':'IncludeHidden'}
 const run=call(design),preview=run({...request,op:'preview'})
 assert.equal(preview.before.length,3)
 assert.equal(preview.nodes.length,skip?1:3)
 assert.deepEqual(preview.mapping.map(e=>e.reason),skip?['serialize','skip','ancestorSkip']:Array(3).fill('serialize'))
 const out=run({...request,op:'generate',key:request.name,token:preview.token})
 assert(out.ok,out.error)
 const prefab=JSON.parse(fs.readFileSync(path.join(project,'assets',request.name,request.name+'.prefab')))
 assert.equal(prefab.filter(x=>x.__type__==='cc.Node').length,preview.nodes.length)
}
fs.rmSync(project,{recursive:true,force:true})
console.log('Hidden group preview and export agree')
