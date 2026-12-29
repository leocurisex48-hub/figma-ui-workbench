'use strict';
const {writeNew}=require('./importer');
function fillPng(rgba){
  const [r,g,b,a]=rgba;
  const pixel=[b*a,g*a,r*a,a].map(v=>Math.round(v*255));
  return require('electron').nativeImage.createFromBitmap(Buffer.from([...pixel,...pixel,...pixel,...pixel]),{width:2,height:2}).toPNG().toString('base64');
}
function refresh(url,scope='db://assets',texture){
  return new Promise(resolve=>{
    const done=err=>{
      clearTimeout(timer);
      let uuid
      try{
        const actual=!err&&Editor.assetdb.urlToUuid(url)
        if(actual&&url.startsWith('db://assets/')){
          const meta=path.join(project(),url.slice(5)+'.meta')
          if(JSON.parse(fs.readFileSync(meta,'utf8')).uuid===actual)uuid=actual
        }
      }catch(e){uuid=null}
      resolve(uuid?'':'文件已写入，资源库仍待刷新。请检查资源管理器，勿重复导入。');
    };
    const timer=setTimeout(()=>resolve('资源刷新超时，请在资源管理器确认文件。'),45000);
    const scan=err=>{if(err)return done(err);try{Editor.assetdb.refresh(scope,done)}catch(e){done(e)}}
    try{if(texture)Editor.assetdb.refresh(texture,scan);else scan()}catch(e){done(e)}
  });
}
const host=require('./host');
const path=require('path'),fs=require('fs');
const project=()=>Editor.Project&&Editor.Project.path||Editor.projectPath;
let running=false,lastUrl,pendingRefresh;
async function checkReady(url,scope,texture,organized){
 lastUrl=null
 pendingRefresh={url,scope,texture,organized}
 try{
  const warning=organized?(await require('./refresh')(Editor.assetdb,project(),url),''):await refresh(url,scope,texture)
  if(warning)return warning
  pendingRefresh=null;lastUrl=url;return ''
 }catch(e){return '已写入，待刷新，请勿重复生成 · '+e.message}
}
const settings=()=>path.join(project(),'local','cocos-ui-workbench.json');
function readSettings(){
  try{
    const {folder,images}=JSON.parse(fs.readFileSync(settings(),'utf8'));
    return {folder,images};
  }catch(e){return {}}
}
const update=require('./update').create(()=>!running&&!pendingRefresh)
function reply(event,fn){
  Promise.resolve().then(fn).then(result=>event.reply(null,result),e=>event.reply(null,{error:e.message,code:e.code,reason:e.reason,warnings:e.warnings}));
}
module.exports={
  load(){},unload(){require('./runner').stop();host.stop()},
  messages:{
    update(event,q){reply(event,async()=>{
      if(running||pendingRefresh)throw Error("请先完成当前任务或资源刷新")
      return update(project(),q)
    })},
    open(){Editor.Panel.open('cocos-ui-workbench')},
    p09(event,q){reply(event,async()=>{
      if(running)throw Error('正在处理')
      running=true
      try{
        const v=await require('./runner')(project(),q)
        if(v.ok&&q.op==='generate'){
          lastUrl=null;pendingRefresh=null
          if(v.url.includes('/prefab/dialog/')){ v.organized=true;
            try{v.verified=await require('./refresh')(Editor.assetdb,project(),v.url);v.warning=''}
            catch(e){v.warning='已写入，等待资源库确认，勿重复生成 · '+e.message}
          }else v.warning=await refresh(v.url,v.url.slice(0,v.url.lastIndexOf('/')))
          if(!v.warning)lastUrl=v.url;else pendingRefresh={url:v.url,scope:v.url.slice(0,v.url.lastIndexOf("/")),organized:v.organized}
        }
        return v
      }finally{running=false}
    })},
    draft(event,args){reply(event,()=>require('./automation/draft').analyze(args.root))},
    localRules(event,args){reply(event,async()=>({rules:require('./automation/local')(project(),args.value)}))},
    init(event){reply(event,async()=>({...readSettings(),pngWire:1,pair:await host.start({
        p09:'2.1.0-dev.1',entry:__filename,
        preview09:q=>require('./runner')(project(),Object.assign({},q,{op:'preview'})),
        project:require('crypto').createHash('sha256').update(fs.realpathSync(project())).digest('hex'),
        async refresh(name){
          const base=fs.realpathSync(project());
          const file=path.join(base,'assets','P01',name,name+'.prefab');
          if(fs.realpathSync(file)!==file)return false;
          return !(await refresh('db://assets/P01/'+name+'/'+name+'.prefab','db://assets/P01/'+name));
        }
      })}))},

    mapping(event,args){
      reply(event,async()=>{
        const base=fs.realpathSync(project());
        if(!args.url){
          const picked=await require('electron').dialog.showOpenDialog({
            title:'选择已有映射的预制体',defaultPath:path.join(base,'assets'),properties:['openFile'],
            filters:[{name:'Prefab',extensions:['prefab']}]});
          if(picked.canceled||!picked.filePaths.length)return {};
          args.url=path.relative(base,picked.filePaths[0]).split(path.sep).join('/');
        }
        return {url:args.url,...require('./mapping').mapping(base,args)};
      });
    },
    pickImage(event){
      reply(event,async()=>{
        const base=fs.realpathSync(project());
        const pick=await require('electron').dialog.showOpenDialog({title:'选择项目图片',defaultPath:path.join(base,'assets'),properties:['openFile'],filters:[{name:'Sprite',extensions:['png','jpg','jpeg']}]});
        if(pick.canceled||!pick.filePaths.length)return {};
        return require('./project-image').read(base,path.relative(base,pick.filePaths[0]).split(path.sep).join('/'));
      });
    },
    psdMargin(event,args){reply(event,()=>({type:require('./margin')(project(),args.source)}))},
    getImage(event,{path:relative,uuid}){
      reply(event,()=>require('./project-image').read(project(),relative,uuid));
    },
    choose(event){
      reply(event,async()=>{
        const base=fs.realpathSync(project());
        const result=await require('electron').dialog.showOpenDialog({
          title:'选择项目 assets 内的目录',defaultPath:path.join(base,'assets'),properties:['openDirectory','createDirectory']});
        if(result.canceled||!result.filePaths.length)return {};
        const folder=path.relative(base,fs.realpathSync(result.filePaths[0])).split(path.sep).join('/');
        if(folder!=='assets'&&!folder.startsWith('assets/'))throw Error('只能选择当前项目 assets 内的目录');
        return {folder};
      });
    },
    write(event,options){
      reply(event,async()=>{
        if(running)throw Error('正在导入，请稍后重试');
        running=true;
        try{
          const {folder,images,name,mode,token,data}=options;
          if(!['new','preview','apply'].includes(mode))throw Error('操作无效');
          const result=writeNew(project(),folder,name.trim(),{...data,bridgeRevision:0},0,fillPng,mode,token,images,options.previous);
          if(mode==='preview')return result;
          lastUrl=null;pendingRefresh=null;
          try{
            fs.mkdirSync(path.dirname(settings()),{recursive:true});
            fs.writeFileSync(settings(),JSON.stringify({folder,images}));
          }catch(e){Editor.warn('目录偏好未保存')}
          const scope=result.url.slice(0,result.url.lastIndexOf('/'));
          const texture=images&&images!==folder?'db://'+images+'/'+name.trim():null;
          result.warning=await checkReady(result.url,scope,texture,false);
          return result;
        }finally{running=false}
      });
    },
    preview(event,{url,mode}){
      reply(event,()=>{
        if(mode==='retry'){
          const p=pendingRefresh
          if(running||!p||p.url!==url)throw Error('无匹配的待刷新任务')
          running=true
          return checkReady(p.url,p.scope,p.texture,p.organized).then(w=>{if(w)throw Error(w);return {message:'资源已就绪，可定位或预览'}}).finally(()=>{running=false})
        }
        if(!['locate','open','canvas','selected','clear'].includes(mode))throw Error('预览方式无效');
        if(mode!=='clear'&&(!lastUrl||lastUrl!==url))throw Error('请先生成预制体');
        const uuid=mode==='clear'?null:Editor.assetdb.urlToUuid(url);
        if(mode!=='clear'&&JSON.parse(require('fs').readFileSync(require('path').join(project(),url.slice(5)+'.meta'))).uuid!==uuid)throw Error('入口 UUID 不一致，已阻止定位')
        if(mode!=='clear'&&!uuid)throw Error('资源尚未导入，请稍后再试');
        if(mode==='open'){
          Editor.Ipc.sendToAll('scene:enter-prefab-edit-mode',uuid);
          return {message:'已请求打开 Prefab'};
        }
        if(mode==='locate'){
          Editor.Selection.select('asset',uuid);
          return {message:'已选中 '+url};
        }
        const selected=Editor.Selection.curSelection('node')||[];
        if(mode==='selected'&&selected.length!==1)throw Error('请先在层级管理器中选择一个父节点');
        return new Promise((resolve,reject)=>Editor.Scene.callSceneScript('cocos-ui-workbench','preview',
          {mode,uuid,parentId:selected[0]},(err,data)=>err?reject(err):resolve(data)));
      });
    }
  }
};
