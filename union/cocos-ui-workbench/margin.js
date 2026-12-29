'use strict'
const fs=require('fs'),path=require('path'),{classId}=require('./psd')
module.exports=function(project,source){
 const assets=path.join(fs.realpathSync(project),'assets'),matches=[]
 const fail=reason=>{throw Error(source+' · '+reason+'，请在 assets 内保留唯一 MarginNode.ts 或 .js 组件并在 Creator 重新导入')}
 function scan(dir){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,e.name)
   if(/^MarginNode\.(ts|js)$/i.test(e.name)){
    if(!e.isFile())fail('组件路径不是普通文件')
    if(!/^MarginNode\.(ts|js)$/.test(e.name))fail('组件文件名大小写错误')
    matches.push(file)
   }
   if(e.isDirectory()&&!e.name.startsWith('.'))scan(file)
  }
 }
 if(fs.realpathSync(assets)!==assets)fail('assets 路径异常')
 scan(assets)
 // Only a completed scan may signal an optional, absent component.
 if(matches.length===0)return null
 if(matches.length>1)fail('脚本多义 '+matches.map(f=>path.relative(assets,f)).join('、'))
 const file=matches[0]
 let meta
 try{meta=JSON.parse(require('./sync').regular(file+'.meta'))}catch(e){fail('缺少或损坏 '+path.relative(assets,file)+'.meta')}
 if(!meta||meta.isPlugin||meta.importer!==(file.endsWith('.ts')?'typescript':'javascript')||!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(meta.uuid))fail('脚本 .meta 类型或 UUID 无效')
 const code=fs.readFileSync(file,'utf8')
 if(!require('./margin-declaration')(code,file.endsWith('.ts')))fail('MarginNode 组件声明或语法无效，或超出支持范围，请使用标准 @ccclass 默认导出或 cc.Class，直接继承 cc.Component')
 return classId(meta.uuid)
}
