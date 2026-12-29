'use strict';
const fs=require('fs'),path=require('path'),http=require('http');
const sync=require('./sync');
const {pack,validate,safeName}=require('./core');
function request(pair,route,port=41739){
  return new Promise((resolve,reject)=>{
    if(!/^[a-zA-Z0-9_-]{24}$/.test(pair))return reject(Error('请输入启动窗口中的 24 位配对码'));
    const req=http.get({hostname:'127.0.0.1',port,path:route,headers:{Authorization:'Bearer '+pair}},res=>{
      if(res.statusCode!==200){
        res.resume();
        return reject(Error(({401:'配对码无效，请重新配对',404:'此来源尚未发送，请先发送并刷新'})[res.statusCode]||'桥接服务返回 '+res.statusCode));
      }
      let size=0;const chunks=[];
      res.on('error',reject);
      res.on('aborted',()=>reject(Error('接收中断，请重试')));
      res.on('data',chunk=>{
        size+=chunk.length;
        if(size>101*1024*1024){reject(Error('数据超过上限'));res.destroy();return}
        chunks.push(chunk);
      });
      res.on('end',()=>{
        try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}
        catch(e){reject(Error('桥接数据无法解析'))}
      });
    });
    req.setTimeout(30000,()=>req.destroy(Error('接收超时')));
    req.on('error',err=>reject(err.code==='ECONNREFUSED'?Error('请启动 Start-Bridge.cmd'):err));
  });
}
function segment(s){
  if(typeof s!=='string'||!s||s!==safeName(s)||s.startsWith('.')||/[\\/:]/.test(s))throw Error('目录或名称无效，请使用不超过 64 字符的普通名称');
  return s;
}
function writeNew(project,folder,name,snapshot,revision,fillPng,mode='new',token,imagesFolder='',previous,decorate,organized){
  require('./automation/preflight')()
  if(!Number.isInteger(revision)||snapshot.bridgeRevision!==revision)throw Error('选区已更新，请刷新后再导入');
  if(mode!=='new'){
    const {blocked}=require('./block')
    const g=require('./automation/modules/p11-generation').guard(snapshot,snapshot)
    if(!g.ok){
      const issue=g.warnings.find(w=>w.reason&&w.code==='INCREMENTAL_BLOCKED')
      throw blocked(issue?issue.reason:'protectedChange',issue&&issue.id,g.warnings)
    }
  }
  const root=validate(snapshot);
  function prepare(n){
    if(n.projectFrame&&!n.skip)require('./project-image').read(project,n.projectPath,n.projectFrame,false);
    if(n.kind==='fill'){n.kind='image';n.png=fillPng(n.rgba)}
    if(n.kind==='image'){
      const buf=Buffer.from(n.png,'base64');
      if(buf.length<33||buf.toString('ascii',12,16)!=='IHDR'||!buf.readUInt32BE(16)||!buf.readUInt32BE(20))throw Error('图片数据异常：'+n.name);
    }
    n.children.forEach(prepare);
  }
  const parts=folder.trim().replace(/\\/g,'/').replace(/\/$/,'').split('/');
  if(parts.shift()!=='assets')throw Error('目标必须在当前项目的 assets 内');
  parts.forEach(segment);segment(name);
  const base=fs.realpathSync(project);
  let dir=path.join(base,'assets');
  function check(p){
    const info=fs.lstatSync(p);
    if(!info.isDirectory()||info.isSymbolicLink()||fs.realpathSync(p)!==p)throw Error('目录无效或包含链接：'+p);
  }
  check(dir);
  prepare(root);

  // Plan missing parents without touching the project during preflight.
  const pending=new Set();
  function presentEntry(file){
    try{fs.lstatSync(file);return true}
    catch(e){if(e.code==='ENOENT')return false;throw e}
  }
  function planParent(file){
    if(mode==='new'&&!presentEntry(file))pending.add(file);
    else check(file);
  }
  for(const part of parts){
    dir=path.join(dir,part);
    planParent(dir);
  }
  const target=path.join(dir,name);
  const url=['db://assets',...parts,name,name+'.prefab'].join('/');
  let textures=path.join(target,'textures');
  if(imagesFolder){
    const pathParts=imagesFolder.trim().replace(/\\/g,'/').replace(/\/$/,'').split('/');
    if(pathParts.shift()!=='assets')throw Error('图片必须保存在 assets 内');
    pathParts.forEach(segment);
    let parent=path.join(base,'assets');
    for(const part of pathParts){
      parent=path.join(parent,part);
      if(parent===target)throw Error('图片目录不能放入待生成的预制体目录');
      planParent(parent);
    }
    if(parent!==dir)textures=path.join(parent,name);
  }
  const split=textures!==path.join(target,'textures');
  if(mode!=='new'){
    // Old Electron ignores throwIfNoEntry. Only ENOENT means absent.
    const present=file=>{
      try{fs.lstatSync(file);return true}
      catch(e){if(e.code==='ENOENT')return false;throw e}
    }
    check(target);
    const prefab=path.join(target,'prefab');
    if(present(prefab)){
      check(prefab);
      if(present(path.join(prefab,'dialog')))
        throw Error('INCREMENTAL_BLOCKED：分包预制体与旧平铺索引不兼容，已保留原脚本、绑定与资源，请另取名称新建');
    }
  }
  if(mode!=='new'&&!fs.existsSync(path.join(base,'.fui-sync')))throw Error('无映射，禁止更新');
  const index=organized?null:sync.indexPath(base,target,false);
  if(mode!=='new'){
    if(!['preview','apply'].includes(mode)||mode==='apply'&&!token)throw Error('请先预览变更');
    check(target);
    const map=JSON.parse(sync.regular(index))
    require('./mapping').verifyItems(target,map)
    const baseline=map.p11Snapshot||previous
    if(!baseline)throw Error('旧映射缺少原始快照，请用 Bot 传入 before 或面板选择原设计包后预检，或新建')
    const g=require('./automation/modules/p11-generation').guard(baseline,{version:1,root})
    if(!g.ok)throw require('./block').blocked('protectedChange',null,g.warnings)
    if(map.prefabUuid&&JSON.parse(sync.regular(path.join(target,name+'.prefab.meta'))).uuid!==map.prefabUuid)throw Error('Prefab UUID 已变化')
    if(require('./psd').hasLists(root)||require('./psd').hasLists(baseline.root)){
      const structure=n=>[n.name,n.x,n.y,n.w,n.h,n.psdAxis,n.psdManual,n.psdReview,n.psdGap,n.children.map(structure)]
      if(JSON.stringify(structure(root))!==JSON.stringify(structure(baseline.root)))
        throw Error('列表结构、方向或位置已变化，仅支持同尺寸换图，请另取名称新建')
    }
    const plan=sync.update(target,index,root,mode==='apply'?token:null,textures,previous);
    return {...plan,url,images:plan.names.length};
  }
  if(!root.psdRoot&&root.fid&&require('./psd').hasLists(root)){
    const input=require('./automation/modules/p08/sample').flatten({root},{inferQuantity:false})
    const ids=input.nodes.map(n=>n.id)
    if(ids.every(Boolean)&&new Set(ids).size===ids.length&&require('./automation/modules/p05').plan(input).template==='ResultPopup')
      throw Error(root.name+' · 结果弹窗控制器不能与新列表混合生成，请分别发送原结果弹窗和列表画框')
  }
  const links=new Map(),sourceIds=new Map();
  const files=pack(root,name,(n,r)=>{
    if(!links.has(r.name))links.set(r.name,{...r,ids:[]});
    links.get(r.name).ids.push(n.fid||null);
  },n=>require('./margin')(base,n.psdPath||n.name),sourceIds,!decorate&&!organized);
  if(decorate)decorate(root,files,name);
  if(organized&&mode==='new'){
    const map=sync.record(root,files,name,links)
    require('./mapping').attach(map,snapshot.recipe,files,name,root,sourceIds)
    map.p11Snapshot={version:1,root}
    map.prefabUuid=JSON.parse(files[name+'/'+name+'.prefab.meta']).uuid
    return {url:require('./automation/layout')(base,name,files,map),images:links.size}
  }
  if(presentEntry(index))throw Error('已存在历史映射，请更换名称');
  if(presentEntry(target)||presentEntry(target+'.meta'))throw Error('同名目录已存在，请更换名称。未覆盖原资源');
  // Stage outside assets. Only a complete folder is presented to AssetDB.
  if(split&&(presentEntry(textures)||presentEntry(textures+'.meta')))throw Error('同名图片目录已存在，未覆盖');
  const stage=fs.mkdtempSync(path.join(base,'.fui-stage-'));
  const written=[],created=[];
  try{
    for(const [key,bytes] of Object.entries(files)){
      const parts=key.split('/');
      if(parts.shift()!==name||parts.some(s=>!s||s==='.'||s==='..'||/[\\:]/.test(s)))throw Error('非法资源路径');
      const file=path.join(stage,...parts);
      if(!fs.existsSync(path.dirname(file)))fs.mkdirSync(path.dirname(file));
      const fd=fs.openSync(file,'wx');written.push(file);
      try{fs.writeFileSync(fd,Buffer.from(bytes))}finally{fs.closeSync(fd)}
      if(!fs.readFileSync(file).equals(Buffer.from(bytes)))throw Error('写入校验失败 '+key);
    }
    if(presentEntry(target)||presentEntry(target+'.meta'))throw Error('目标目录发生变化，请重试');
    const map=sync.record(root,files,name,links);
    require('./mapping').attach(map,snapshot.recipe,files,name,root,sourceIds);
    map.p11Snapshot={version:1,root}
    map.prefabUuid=JSON.parse(Buffer.from(files[name+'/'+name+'.prefab.meta'])).uuid
    map.textureDir=path.relative(target,textures).split(path.sep).join('/');
    const json=JSON.stringify(map);
    for(const folder of pending){
      check(path.dirname(folder));
      if(!presentEntry(folder)){fs.mkdirSync(folder);created.push(folder)}
      check(folder);
    }
    const metadata=path.dirname(index);
    if(!presentEntry(metadata)){fs.mkdirSync(metadata);created.push(metadata)}
    sync.indexPath(base,target,false);
    const fd=fs.openSync(index,'wx');written.push(index);
    try{fs.writeFileSync(fd,json)}finally{fs.closeSync(fd)}
    if(sync.regular(index).toString()!==json)throw Error('映射写入校验失败');
    const tex=path.join(stage,'textures');
    let moved=false;
    try{
      if(split&&fs.existsSync(tex)){
        if(presentEntry(textures)||presentEntry(textures+'.meta'))throw Error('图片目录已变化');
        fs.renameSync(tex,textures);moved=true;
      }
      if(presentEntry(target)||presentEntry(target+'.meta'))throw Error('目标目录发生变化，请重试');
      fs.renameSync(stage,target);
    }catch(error){
      if(moved)fs.renameSync(textures,tex);
      throw error;
    }
  }catch(error){
    for(const f of written)if(fs.existsSync(f))fs.unlinkSync(f);
    const tex=path.join(stage,'textures');
    if(fs.existsSync(tex))fs.rmdirSync(tex);
    fs.rmdirSync(stage);
    for(const dir of created.reverse())if(!fs.readdirSync(dir).length)fs.rmdirSync(dir);
    throw error;
  }
  return {url,images:written.filter(f=>f.endsWith('.png')).length};
}
module.exports={request,writeNew};