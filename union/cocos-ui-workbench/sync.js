'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function indexPath(project,target,create=true){
  const dir=path.join(project,'.fui-sync');
  try{
    const st=fs.lstatSync(dir);
    if(st.isSymbolicLink()||!st.isDirectory())throw Error('映射目录异常');
  }catch(e){
    if(e.code!=='ENOENT')throw e;
    if(create)fs.mkdirSync(dir);
  }
  return path.join(dir,hash(path.relative(project,target).split(path.sep).join('/'))+'.json');
}
function record(root,files,name,links){
  return {version:1,source:root.designSource,rows:Array.from(links.values()).map(r=>{
    const png=files[name+'/textures/'+r.name+'.png'];
    return {...r,hash:hash(png)};
  })};
}
function regular(p){
  const stat=fs.lstatSync(p);
  if(!stat.isFile()||stat.nlink!==1)throw Error('文件异常或存在链接：'+path.basename(p));
  return fs.readFileSync(p);
}
function replace(file,data){
  const temp=file+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
  fs.writeFileSync(temp,data,{flag:'wx'});
  try{fs.renameSync(temp,file)}catch(error){fs.unlinkSync(temp);throw error}
}
function update(target,index,root,confirmation,dir=path.join(target,'textures'),previous){
  require('./automation/preflight')()
  if(!fs.existsSync(index))throw Error('无映射。请先用 0.7 新建导入，旧版资源不会自动接管');
  const baseline=regular(index),map=JSON.parse(baseline);
  const guard=require('./automation/modules/p11-generation').guard
  const result=guard(map.p11Snapshot||previous,{version:1,root})
  if(!result.ok)throw Error('INCREMENTAL_BLOCKED '+JSON.stringify(result.warnings.slice(0,4)))
  if(map.prefabUuid){
    const file=path.join(target,path.basename(target)+'.prefab.meta')
    if(JSON.parse(regular(file)).uuid!==map.prefabUuid)throw Error('Prefab UUID 已变化')
  }
  if(!root.designSource||map.source!==root.designSource||map.version!==1)throw Error('来源不同或无稳定标识，请使用同一文件和画框');
  if((map.textureDir||'textures')!==path.relative(target,dir).split(path.sep).join('/'))throw Error('图片目录与首次导入不一致');
  if(fs.realpathSync(dir)!==dir||fs.lstatSync(dir).isSymbolicLink())throw Error('贴图路径异常');
  const incoming=new Map();
  function visit(n){
    if(n.skip)return;
    if(n.kind==='image'){
      if(!n.fid||incoming.has(n.fid))throw Error('图层标识缺失或重复，请重新导入');
      incoming.set(n.fid,n.png);
    }
    n.children.forEach(visit);
  }
  visit(root);
  const changes=[],seen=new Set();
  for(const row of map.rows){
    if(!row.name||/[\\/:]/.test(row.name)||!row.ids.length)throw Error('映射异常');
    const src=incoming.get(row.ids[0]);
    for(const id of row.ids){
      if(!id||!src||incoming.get(id)!==src||seen.has(id))throw Error('缺少原图层或共享图片已分化：'+row.name+'。请新建导入');
      seen.add(id);
    }
    const file=path.join(dir,row.name+'.png');
    const meta=JSON.parse(regular(file+'.meta').toString('utf8'));
    if(meta.uuid!==row.texture||!meta.subMetas||!meta.subMetas[row.name]||meta.subMetas[row.name].uuid!==row.frame||
      meta.subMetas[row.name].rawTextureUuid!==row.texture)throw Error('UUID 或贴图引用已变更：'+row.name);
    const before=regular(file);
    if(hash(before)!==row.hash)throw Error('图片已在本机修改：'+row.name);
    const after=Buffer.from(src,'base64'),digest=hash(after);
    if(row.hash===digest)continue;
    if(after.readUInt32BE(16)!==row.width||after.readUInt32BE(20)!==row.height)throw Error('图片尺寸已变化：'+row.name+'。请新建导入');
    row.hash=digest;
    changes.push({file,before,after});
  }
  if(seen.size!==incoming.size)throw Error('检测到新增图片，请新建导入');
  map.p11Snapshot={version:1,root};
  const next=JSON.stringify(map);
  const token=hash(hash(baseline)+next);
  const plan={token,names:changes.map(c=>path.basename(c.file)),unchanged:map.rows.length-changes.length};
  if(!confirmation)return plan;
  if(token!==confirmation)throw Error('资源发生变化，请重新预览');
  const written=[];
  try{
    for(const item of changes){
      if(!regular(item.file).equals(item.before))throw Error('本机资源已变化');
      replace(item.file,item.after);written.push(item);
    }
    if(changes.length)replace(index,next);
  }catch(error){
    for(const item of written.reverse())replace(item.file,item.before);
    throw error;
  }
  return plan;
}
module.exports={indexPath,record,update,regular,replace,hash};