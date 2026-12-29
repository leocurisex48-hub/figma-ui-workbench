'use strict'
const fs=require('fs'),path=require('path'),{classId}=require('./psd')
module.exports=function(project,source){
 const assets=path.join(fs.realpathSync(project),'assets'),matches=[]
 const fail=reason=>{throw Error(source+' · '+reason+'，请在 assets 内保留唯一 MarginNode.ts 或 .js 组件并在 Creator 重新导入')}
 function scan(dir){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,e.name)
   if(e.isDirectory()&&!e.name.startsWith('.'))scan(file)
   else if(e.isFile()&&/^MarginNode\.(ts|js)$/.test(e.name))matches.push(file)
  }
 }
 if(fs.realpathSync(assets)!==assets)fail('assets 路径异常')
 scan(assets)
 if(matches.length!==1)fail(matches.length?'脚本多义 '+matches.map(f=>path.relative(assets,f)).join('、'):'未找到 MarginNode')
 const file=matches[0]
 let meta
 try{meta=JSON.parse(require('./sync').regular(file+'.meta'))}catch(e){fail('缺少或损坏 '+path.relative(assets,file)+'.meta')}
 if(meta.isPlugin||!['typescript','javascript'].includes(meta.importer)||!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(meta.uuid))fail('脚本 .meta 类型或 UUID 无效')
 const code=fs.readFileSync(file,'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'')
 if(!/\bclass\s+MarginNode\s+extends\s+|\bcc\.Class\s*\(\s*\{[^}]*extends\s*:/.test(code))fail('无法确定 MarginNode 组件声明')
 return classId(meta.uuid)
}
