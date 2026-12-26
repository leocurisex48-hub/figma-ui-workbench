'use strict'
if(process.version!=='v24.24.0'||process.platform!=='darwin'||process.arch!=='arm64')throw Error('NODE_UNTRUSTED')
const {create}=require('./index')
let key,call
function execute({snapshot,...q}){
 if(!['preview','generate'].includes(q.op))throw Error('UNKNOWN_OP')
 if(q.aiCreate&&!(q.aiCreate===true&&q.op==='generate'&&q.personal===true&&q.quick===true&&!q.blankKit&&/(系统|System)$/i.test(snapshot?.root?.name?.trim())))throw Error('AI 新建只支持完整系统')
 if(q.op==='generate'&&q.blankKit&&!snapshot&&!q.incremental&&!q.config)return require('./kit')(process.argv[2],q)
 const next=q.quick?null:JSON.stringify(snapshot)
 if(q.quick||!call||key!==next){
  call=create({project:process.argv[2],snapshot})
  key=next
 }
 if(q.op==='generate'&&q.quick===true){
  if(q.token||q.config?.mode==='legacy'||q.incremental||q.config?.incremental)throw Error('需重新比较或单独确认增量')
  const v=call({...q,op:'preview'})
  if(!v.ok)return v
  const unsafe=v.warnings.filter(w=>!['MATCH','SUMMARY_EVIDENCE','APPROXIMATE_TEXT_STYLE','TEXT_APPROXIMATION'].includes(w.code))
  if(q.aiCreate){
   if(!v.personal||unsafe.length||q.keepSubtrees?.length)throw Error('受保护或无法确认系统，已停止')
   return combined(call,q,v,snapshot)
  }
  if(v.personal&&!unsafe.length&&!q.keepSubtrees?.length)return {...call({...q,token:v.token}),components:v.components}
  if(v.layout?.template!=='ResultPopup'||unsafe.length||v.keepSubtrees?.length||q.keepSubtrees?.length||
     !v.layout.roles||v.mapping.length!==v.before.length||!v.warnings.some(w=>w.code==='MATCH'))
   return {ok:false,error:'规则不确定或存在保护项，请比较层级或按原稿生成',warnings:v.warnings}
  const result=call({...q,token:v.token})
  return {...result,comparisonMs:v.ms,warnings:v.warnings}
 }
 return call(q)
}
async function combined(plan,q,preview,snapshot){
 const strip=n=>({name:n.name,button:!!n.button,children:n.children.map(strip)})
 const draft=require('./draft').analyze(strip(snapshot.root))
 const packed=plan({...q,token:preview.token})
 const {script}=await draft
 if(!packed.ok)return packed
 if(!script||typeof packed.write!=='function')throw Error('缺少草稿或系统产物')
 const check=plan({...q,op:'preview'})
 if(!check.ok||check.token!==preview.token)throw Error(check.error||'规则已变化，请重新核对')
 const v=packed.write()
 return {...v,script:'// '+v.url+' · system-request / system-state / system-data / system-tab\n'+script}
}
if(process.send)process.on('message',async q=>{
 try{process.send(await execute(require('./wire').decode(q)))}catch(e){process.send({ok:false,error:e.message})}
})
else Promise.resolve(execute(JSON.parse(require('fs').readFileSync(0,'utf8')))).then(v=>process.stdout.write(JSON.stringify(v)))
