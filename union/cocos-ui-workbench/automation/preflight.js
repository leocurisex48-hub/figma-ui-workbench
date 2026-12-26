'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto')
const files=require('./dependencies.json')
module.exports=function(){
 for(const [name,expected] of Object.entries(files)){
  const file=path.join(__dirname,name)
  try{
   if(fs.realpathSync(file)===file&&crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')===expected)continue
  }catch(e){}
  throw Error('DEPENDENCY_INVALID · 包内依赖缺失或已更改 '+name)
 }
}
