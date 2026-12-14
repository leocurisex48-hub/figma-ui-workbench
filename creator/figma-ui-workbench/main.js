'use strict';
const {request,writeNew}=require('./importer');
function fillPng(rgba){
  const [r,g,b,a]=rgba;
  const pixel=[b*a,g*a,r*a,a].map(v=>Math.round(v*255));
  return require('electron').nativeImage.createFromBitmap(Buffer.from([...pixel,...pixel,...pixel,...pixel]),{width:2,height:2}).toPNG().toString('base64');
}
function refresh(url){
  return new Promise(resolve=>{
    const done=err=>{
      clearTimeout(timer);
      const uuid=!err&&Editor.assetdb.urlToUuid(url);
      resolve(uuid?'':'文件已写入，资源库仍待刷新。请检查资源管理器，勿重复导入。');
    };
    const timer=setTimeout(()=>resolve('资源刷新超时，请在资源管理器确认文件。'),45000);
    try{Editor.assetdb.refresh('db://assets',done)}catch(e){done(e)}
  });
}
let running=false;
module.exports={
  load(){},unload(){},
  messages:{
    open(){Editor.Panel.open('figma-ui-workbench')},
    join(event,id){
      if(!/^[a-f0-9]{48}$/.test(id))return event.reply(null,{});
      let replied=false;
      const finish=data=>{if(!replied){replied=true;event.reply(null,data)}};
      const req=require('http').request({hostname:'127.0.0.1',port:41739,path:'/join',method:'POST',
        headers:{'X-Fui-Id':id,'X-Fui-Role':'Creator'}},res=>{
        let body='';res.on('data',c=>{if(body.length<500)body+=c});
        res.on('end',()=>{try{finish(JSON.parse(body))}catch(e){finish({})}});
      });
      req.on('error',()=>finish({}));req.setTimeout(2500,()=>req.destroy());req.end();
    },
    async status(event,pair){
      try{
        const info=await request(pair,'/status');
        if(info.version!=='0.7')throw Error('请重启 0.7 版本的桥接服务');
        event.reply(null,info);
      }catch(e){event.reply(null,{error:e.message})}
    },
    async import(event,options){
      if(running)return event.reply(null,{error:'正在导入，请稍后重试'});
      running=true;
      try{
        const {pair,source,folder,name,revision}=options;
        if(!['selection','optimized'].includes(source))throw Error('来源无效');
        const data=await request(pair,'/'+source);
        const project=Editor.Project&&Editor.Project.path||Editor.projectPath;
        const result=writeNew(project,folder,name.trim(),data,revision,fillPng,options.mode,options.token);
        if(options.mode==='preview'){event.reply(null,result);return}
        result.warning=await refresh(result.url);
        Editor.log('[Figma UI Workbench] '+result.url);
        event.reply(null,result);
      }catch(e){event.reply(null,{error:e.message})}
      finally{running=false}
    }
  }
};