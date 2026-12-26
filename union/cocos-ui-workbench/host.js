'use strict';
const http=require('http');
let owned,starting;
function existing(){
  return new Promise((resolve,reject)=>{
    const req=http.request({host:'127.0.0.1',port:41739,path:'/local-session',method:'POST',
      headers:{Origin:'http://127.0.0.1:41739','X-Fui-Local':'1'}},res=>{
      let text='';
      res.on('data',c=>{if(text.length<512)text+=c});
      res.on('end',()=>{
        try{
          const pair=JSON.parse(text).pair;
          if(res.statusCode!==200||!/^[\w-]{24}$/.test(pair))throw Error();
          resolve(pair);
        }catch(e){reject(Error('41739 端口被其他服务占用，请检查桥接版本'))}
      });
      res.on('error',reject);
    });
    req.setTimeout(3000,()=>req.destroy(Error('本地桥接超时')));
    req.on('error',reject);req.end();
  });
}
function start(creator){
  if(owned)return Promise.resolve(owned.pair);
  if(starting)return starting;
  starting=new Promise((resolve,reject)=>{
    const bridge=require('./runtime/bridge/server').createBridge({creator});
    bridge.server.once('error',err=>err.code==='EADDRINUSE'?reject(Error('41739 已占用，不复用其他项目')):reject(err));
    bridge.server.listen(41739,'127.0.0.1',()=>{owned=bridge;resolve(bridge.pair)});
  }).finally(()=>{starting=null});
  return starting;
}
function stop(){if(owned){owned.server.close();owned=null}}
module.exports={start,stop};
