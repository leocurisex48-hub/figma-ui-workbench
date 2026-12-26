'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process')
const digest='83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37'
function runtime(workerChecksVersion=false){
 const env={HOME:require('os').homedir(),PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'}
 const options=process.env.CUI_NODE?[process.env.CUI_NODE]:[process.release.name==='node'&&!process.versions.electron?process.execPath:null,'/opt/homebrew/bin/node','/usr/local/bin/node',path.join(env.HOME,'.local/share/nodejs/node-v24.24.0-darwin-arm64/bin/node')]
 for(const file of options){
  if(!file||!path.isAbsolute(file))continue
  try{
   const exe=fs.realpathSync(file),st=fs.statSync(exe)
   if(!st.isFile()||st.size>200000000||(st.mode&2))continue
   fs.accessSync(exe,fs.constants.X_OK)
   if(crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex')!==digest)continue
   if(workerChecksVersion)return {exe,env}
   const r=cp.spawnSync(exe,['-p','[process.version,process.platform,process.arch].join("/")'],{env,timeout:5000,encoding:'utf8'})
   if(r.status===0&&r.stdout.trim()==='v24.24.0/darwin/arm64')return {exe,env}
  }catch(e){}
 }
 throw Error('NODE_UNTRUSTED · 请用 CUI_NODE 指定已验证 Node 24.24.0 macOS arm64 的绝对路径')
}
module.exports=runtime
