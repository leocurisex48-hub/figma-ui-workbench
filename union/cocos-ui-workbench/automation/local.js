'use strict'
const fs=require('fs'),path=require('path')
function validate(o){
 if(!o||typeof o!=='object'||Array.isArray(o)||Buffer.byteLength(JSON.stringify(o))>65536)throw Error('规则需为64 KB以内对象')
 for(const [k,v] of Object.entries(o)){
  if(k==='inferQuantity'&&typeof v==='boolean'||k==='tabs'&&v===false||k==='template'&&v==='auto')continue
  if(!['aliases','names'].includes(k)||!v||typeof v!=='object'||Array.isArray(v))throw Error('仅记住通用别名、命名、自动模板、数量开关或禁用页签。节点 ID 和强制页签请按稿导入')
  for(const [role,x] of Object.entries(v)){
   if(!'splash popup effect reward title summary confirmation actions continue warehouse buttonImage caption hint close'.split(' ').includes(role)||!(k==='aliases'?Array.isArray(x)&&x.length&&x.every(valid):valid(x)))throw Error('请检查角色和名称 '+role)
  }
 }
 return o
}
function valid(s){return typeof s==='string'&&s.trim()&&!s.includes('/')}
function local(project,obj){
 const dir=path.join(project,'local'),file=path.join(dir,'workbench-rules-v3.json')
 if(fs.existsSync(dir)&&fs.realpathSync(dir)!==dir)throw Error('规则目录不是本地目录')
 if(obj!==undefined){
  validate(obj)
  fs.mkdirSync(dir,{recursive:true})
  const tmp=file+'.'+require('crypto').randomBytes(8).toString('hex')
  fs.writeFileSync(tmp,JSON.stringify(obj),{flag:'wx',mode:384})
  fs.renameSync(tmp,file)
 }
 if(!fs.existsSync(file))return {}
 if(fs.realpathSync(file)!==file||fs.statSync(file).size>65536)throw Error('请检查项目规则文件')
 return validate(JSON.parse(fs.readFileSync(file,'utf8')))
}
module.exports=local
