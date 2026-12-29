'use strict'
// Node's bundled TypeScript parser is part of the pinned workbench runtime.
// Strip mode preserves source offsets. Never evaluate or import its output.
function parse(source){
 try{
  const stripped=require('node:module').stripTypeScriptTypes(source,{mode:'strip'})
  // TS accepts implementation-free overloads. Reject erased call signatures
  // rather than binding a class whose methods may only be declarations.
  const clean=source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\r\n\u2028\u2029]*|\/\*[\s\S]*?\*\//g,s=>' '.repeat(s.length))
  for(const m of clean.matchAll(/(?<![\w$])[\w$]+\s*(?:\?\s*)?\(/g)){
   if(/\s/.test(stripped[m.index])&&/\s/.test(stripped[m.index+m[0].length-1]))return false
  }
  return true
 }catch(e){return false}
}
if(require.main===module){
 const source=require('fs').readFileSync(0,'utf8')
 process.exitCode=parse(source)?0:1
}
module.exports=function(source){
 if(!process.versions.electron&&process.version==='v24.24.0')return parse(source)
 // Creator's Electron lacks the parser. Pass data on stdin, never as code.
 const {exe,env}=require('./node-runtime')()
 const r=require('child_process').spawnSync(exe,[__filename],{env,input:source,timeout:5000,stdio:['pipe','ignore','ignore']})
 if(r.error||r.signal)throw Error('无法完成 TypeScript 静态检查，请检查工作台 Node 运行环境')
 return r.status===0
}
