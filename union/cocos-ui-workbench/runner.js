module.exports=function(project,q){
 return new Promise((resolve,reject)=>{
  require('./automation/preflight')()
  const {exe,env}=require('./node-runtime')()
  const child=require('child_process').spawn(exe,[require('path').join(__dirname,'automation/worker.js'),project],{env,stdio:['pipe','pipe','ignore']})
  let data=''
  child.stdout.on('data',b=>data+=b.toString('binary'))
  child.stdin.on('error',()=>{})
  child.on('error',reject)
  child.on('close',()=>{try{resolve(JSON.parse(Buffer.from(data,'binary').toString()))}catch(e){reject(Error('P09 未返回结果，请先检查目标目录'))}})
  child.stdin.end(JSON.stringify(q))
 })
}
