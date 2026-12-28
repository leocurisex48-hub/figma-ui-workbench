'use strict'
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),cp=require('child_process')
const u=require('./cocos-ui-workbench/update'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const home=fs.realpathSync(fs.mkdtempSync(path.join(require('os').tmpdir(),'update-test-')))
const project=home+'/project space',root=project+'/packages/cocos-ui-workbench'
const version=require('./cocos-ui-workbench/package.json').version
function fixture(v,kind='ok'){
 const zip='Creator-'+v+'.zip'
 const data=cp.execFileSync('python3',['-c',`
import zipfile,sys,json,io,hashlib
out=io.BytesIO()
with zipfile.ZipFile(out,'w') as z:
 for f in ['package.json','main.js','panel.js','runner.js','automation/index.js','runtime/Workbench.html']+({'duplicate':['MAIN.js'],'escape':['../x'],'link':['link']}.get(sys.argv[2],[])):
  info=zipfile.ZipInfo('cocos-ui-workbench/'+f)
  info.external_attr=(0o120777 if f=='link' else 0o100644)<<16
  z.writestr(info,json.dumps(dict(name='cocos-ui-workbench',main='main.js',version=sys.argv[1])),8)
 if sys.argv[2]!='missing':
  for f in ['manifest.json','ui.html','code.js']:
   info=zipfile.ZipInfo('cocos-ui-workbench/figma/'+f)
   info.external_attr=0o100644<<16
   z.writestr(info,json.dumps(dict(id='wrong' if sys.argv[2]=='wrong' else '1583062113746140801',main='code.js',ui='ui.html')),8)
 for name,data in [("modules/p01/node_modules/test.js","test"),("dependencies.json",json.dumps({"modules/p01/node_modules/test.js":hashlib.sha256(b"test").hexdigest()}))]:
  info=zipfile.ZipInfo("cocos-ui-workbench/automation/"+name)
  info.external_attr=0o100644<<16
  z.writestr(info,data,8)
sys.stdout.buffer.write(out.getvalue())`,v,kind])
 const files={[zip]:data,SHA256SUMS:Buffer.from(hash(data)+'  '+zip+'\n')}
 const row={draft:false,tag_name:'v'+v,body:'<b>release</b>',assets:Object.entries(files).map(([name,b])=>({name,state:'uploaded',digest:'sha256:'+hash(b),size:b.length,browser_download_url:'https://github.com/leocurisex48-hub/figma-ui-workbench/releases/download/v'+v+'/'+name}))}
 return {row,fetch:async url=>url.includes('api.github.com')?Buffer.from(JSON.stringify([row])):files[path.basename(url)]}
}
async function run(){
 const order=['2.4.0-dev.6','2.4.0-dev.13-r1','2.4.0-dev.15',version,'2.4.0','2.5.0-dev.1']
 for(let i=1;i<order.length;i++)assert(u.compare(order[i],order[i-1])>0)
 assert.throws(()=>u.compare('2.4.0-dev.01',version))
 const a=fixture('2.4.0-dev.18'),b=fixture('2.4.0-dev.19')
 assert.equal((await u.latest(async url=>JSON.stringify(url.endsWith('=1')?Array(100).fill(a.row):[b.row,{...b.row,draft:true}]))).v,'2.4.0-dev.19')
 fs.mkdirSync(root+'/runtime',{recursive:true});fs.mkdirSync(root+'/automation')
 for(const f of ['main.js','panel.js','runner.js','automation/index.js','runtime/Workbench.html'])fs.writeFileSync(root+'/'+f,'old')
 fs.copyFileSync(__dirname+'/cocos-ui-workbench/package.json',root+'/package.json')
 const old=u.tree(root)
 async function attempt(f,yes=true){
  const call=u.updater(root,f.fetch,async()=>yes,home)
  const q=call(project,{op:'check'})
  await assert.rejects(call(project,{op:'check'}))
  const {id}=await q
  await assert.rejects(call(project,{op:'install',id:'stale'}))
  return call(project,{op:'install',id})
 }
 for(const k of ['duplicate','escape','link'])await assert.rejects(attempt(fixture('2.4.0-dev.18',k)),/格式/)
 for(const k of ['missing','wrong'])await assert.rejects(attempt(fixture('2.4.0-dev.18',k)),/Figma/)
 assert((await attempt(a,false)).cancelled)
 b.row.assets[0].digest='sha256:wrong';await assert.rejects(attempt(b),/摘要/)
 const rename=fs.renameSync
 try{
  fs.renameSync=(x,y)=>{if(y===root&&!x.endsWith('previous'))throw Error('fault');return rename(x,y)}
  await assert.rejects(attempt(a),/恢复/)
 }finally{fs.renameSync=rename}
 assert.equal(u.tree(root),old)
 const r=await attempt(a)
 assert.equal(u.tree(r.backup),old);assert.equal(r.pending,'2.4.0-dev.18')
 console.log('PASS version, pagination, invalid ZIP, digest, stale, concurrent, cancel, rollback, upgrade')
}
run().finally(()=>fs.rmSync(home,{recursive:true,force:true}))
