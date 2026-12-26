'use strict'
const path=require('path')
let session
function stop(){
 if(session&&!session.busy){
  clearTimeout(session.timer)
  if(session.child.connected)session.child.disconnect()
  session=null
 }
}
module.exports=async function(project,q){
 if(!['preview','generate'].includes(q.op))throw Error('UNKNOWN_OP')
 if(session&&session.busy)throw Error('处理中，请稍后重试')
 require('./automation/preflight')()
 if(session&&(session.project!==project||!session.child.connected))stop()
 if(!session){
  const {exe,env}=require('./node-runtime')(true)
  if(process.env.CUI_LOCAL_AI)env.CUI_LOCAL_AI=process.env.CUI_LOCAL_AI
  const child=require('child_process').spawn(exe,[path.join(__dirname,'automation/worker.js'),project],{env,stdio:['ignore','ignore','ignore','ipc']})
  session={child,project}
 }
 const s=session
 s.child.ref()
 s.busy=true
 clearTimeout(s.timer)
 return new Promise((resolve,reject)=>{
  const done=value=>{
   s.child.removeListener('message',done)
   s.child.removeListener('error',fail)
   s.child.removeListener('exit',fail)
   s.child.removeListener('disconnect',fail)
   s.busy=false
   if(value){
    s.timer=setTimeout(stop,30000)
    s.timer.unref()
    s.child.unref()
    if(s.child.channel&&s.child.channel.unref)s.child.channel.unref()
    if(value.ok&&q.op==='generate'&&value.url&&value.url.includes('/prefab/dialog/')&&typeof Editor!=='undefined'&&Editor.assetdb){
     require('./refresh')(Editor.assetdb,project,value.url).then(n=>resolve({...value,verified:n}),e=>resolve({...value,warning:e.message}))
    }else resolve(value)
   }else{
    stop()
    reject(Error('进程中断，请先核对目录，不要重复生成'))
   }
  }
  const fail=()=>done(null)
  s.child.once('message',done).once('error',fail).once('exit',fail)
  s.child.once('disconnect',fail)
  try{s.child.send(require('./automation/wire').encode(q))}catch(e){fail()}
 })
}
module.exports.stop=stop
