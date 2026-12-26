'use strict'
const path=require('path'),fs=require('fs')
module.exports=async function ready(db,project,url){
 const feature=path.basename(url,'.prefab')
 if(!/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(feature)||url!=='db://assets/'+feature+'/prefab/dialog/'+feature+'.prefab')throw Error('入口地址异常')
 const paths=[feature]
 const expected=[]
 function collect(rel){
  const f=path.join(project,'assets',rel)
  if(!fs.existsSync(f))return
  if(fs.realpathSync(f)!==f)throw Error('引用路径异常')
  if(fs.statSync(f).isDirectory()){for(const k of fs.readdirSync(f))if(!k.endsWith('.meta'))collect(rel+'/'+k)}
  else expected.push(['db://assets/'+rel,JSON.parse(fs.readFileSync(f+'.meta')).uuid])
 }
 paths.forEach(collect)
 if(!expected.some(([u])=>u===url))throw Error('未找到入口')
 const call=(fn,arg)=>new Promise((resolve,reject)=>{
  const tm=setTimeout(()=>reject(Error('资源刷新超时')),30000)
  try{db[fn](arg,(err,v)=>{clearTimeout(tm);if(err)reject(err);else resolve(v)})}catch(e){clearTimeout(tm);reject(e)}
 })
 const missing=()=>expected.filter(([u,id])=>!id||db.urlToUuid(u)!==id)
 if(missing().length)await call('refresh','db://assets/'+feature)
 for(const [u,uuid] of expected)if(JSON.parse(fs.readFileSync(path.join(project,u.slice(5)+'.meta'))).uuid!==uuid)throw Error('刷新期间 UUID 变化 '+u)
 if(missing().length)throw Error('部分引用尚未导入')
 for(const dir of new Set(expected.flatMap(([u])=>{const a=u.split("/").slice(3,-1);return a.map((_,i)=>"db://assets/"+a.slice(0,i+1).join("/"))}))){const meta=path.join(project,dir.slice(5)+".meta");if(!db.urlToUuid(dir)||db.urlToUuid(dir)!==JSON.parse(fs.readFileSync(meta)).uuid)throw Error("资源目录未就绪 "+dir)}
 return expected.length
}
