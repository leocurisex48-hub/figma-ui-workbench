'use strict';
const fs=require('fs'),path=require('path');
const {indexPath,regular,replace,hash}=require('./sync');
function inspect(objects){
  const nodes=[],ids=new Set(),seen=new Set();
  function visit(ref,parent,depth){
    const i=ref&&ref.__id__,n=objects[i];
    if(!n||n.__type__!=='cc.Node'||seen.has(i)||depth>100||seen.size>=20000)throw Error('预制体层级无效');
    seen.add(i);
    const info=n._prefab&&objects[n._prefab.__id__];
    const fileId=info&&info.fileId;
    if(fileId&&ids.has(fileId))throw Error('Prefab 中存在重复的 fileId，不能安全关联');
    if(fileId)ids.add(fileId);
    const label=parent?parent+'/'+n._name:n._name;
    nodes.push({fileId,path:label});
    for(const child of n._children||[])visit(child,label,depth+1);
  }
  visit(objects[0].data,'',0);return nodes;
}
function flatten(recipe){
  const rows=[];
  function visit(n,skip){
    rows.push({rule:n,skip:skip||!!n.props.skip});
    n.children.forEach(c=>visit(c,skip||!!n.props.skip));
  }
  visit(recipe.tree,false);return rows;
}
function verifyItems(target,map){
  if(!map.itemHashes)return
  if(fs.realpathSync(target)!==target)throw Error('条目路径异常')
  for(const [leaf,digest] of Object.entries(map.itemHashes||{})){
    if(!/^[^/\\:]+_scroll_item\.prefab(?:\.meta)?$/.test(leaf))throw Error('条目映射路径异常')
    if(hash(regular(path.join(target,leaf)))!==digest)throw Error('条目文件已变化，请换名称新建 '+leaf)
  }
}
function attach(map,recipe,files,name,root,sourceIds){
  if(root&&require('./psd').hasLists(root)){
    const items=Object.keys(files).filter(k=>k!==name+'/'+name+'.prefab'&&k.endsWith('_scroll_item.prefab'))
    if(items.length)map.itemHashes=Object.fromEntries(items.flatMap(k=>[k,k+'.meta']).map(k=>[path.basename(k),hash(files[k])]))
  }
  if(!recipe)return;
  const nodes=inspect(JSON.parse(Buffer.from(files[name+'/'+name+'.prefab'])));
  const rows=flatten(recipe).filter(r=>!r.skip);
  if(root&&sourceIds&&require('./psd').hasLists(root)){
    const ids=new Set(nodes.map(n=>n.fileId))
    function bind(rule,n){
      if(rule.children.length!==n.children.length||!!rule.props.skip!==!!n.skip)throw Error('节点映射与列表层级不一致 '+n.name)
      if(n.skip)return
      const id=sourceIds.get(n)
      if(!id||!ids.delete(id))throw Error('缺少列表节点映射 '+n.name)
      rule.fileId=id
      n.children.forEach((child,i)=>bind(rule.children[i],child))
    }
    if(recipe.source!==map.source)throw Error('画框来源不一致')
    bind(recipe.tree,root)
  }else if(rows.length!==nodes.length||recipe.source!==map.source)throw Error('节点映射与导出层级不一致');
  else rows.forEach(({rule},i)=>rule.fileId=nodes[i].fileId);
  map.recipe=recipe;
  map.prefabUuid=JSON.parse(Buffer.from(files[name+'/'+name+'.prefab.meta'])).uuid;
}
function read(project,url){
  if(typeof url!=='string'||!url.startsWith('assets/')||!url.endsWith('.prefab')||url.includes('\\')||url.includes(':')||
    url.split('/').some(s=>!s||s.startsWith('.')))throw Error('请选择项目 assets 内的 Prefab');
  const base=fs.realpathSync(project),file=path.join(base,url);
  if(fs.realpathSync(file)!==file)throw Error('不支持链接路径');
  const index=indexPath(base,url.includes('/prefab/dialog/')&&fs.existsSync(indexPath(base,file))?file:path.dirname(file));
  if(!fs.existsSync(index))throw Error('没有找到首次导入的 .fui-sync 记录，请选择原生成路径');
  const raw=regular(index),map=JSON.parse(raw);
  if(map.version!==1||!Array.isArray(map.rows))throw Error('不支持的映射版本');
  const uuid=JSON.parse(regular(file+'.meta')).uuid;
  if(!uuid||map.prefabUuid&&map.prefabUuid!==uuid)throw Error('Prefab UUID 已变化，不能覆盖映射');
  if(!map.prefabUuid&&path.basename(file,'.prefab')!==path.basename(path.dirname(file)))throw Error('旧版请使用原始文件名');
  if(map.itemHashes){
    const dir=url.includes('/prefab/dialog/')&&map.textureDir==='../../images'?path.resolve(path.dirname(file),'../render'):path.dirname(file)
    verifyItems(dir,map)
  }
  const bytes=regular(file),nodes=inspect(JSON.parse(bytes));
  return {index,map,nodes,uuid,stamp:hash(hash(raw)+uuid+hash(bytes))};
}
function mapping(project,{url,stamp,recipe,aliases=[]}){
  const state=read(project,url);
  const {map,index,uuid,nodes}=state;
  if(recipe){
    if(stamp!==state.stamp)throw Error('预制体或同步记录已变化，请重新读取');
    if(!map.source||recipe.source!==map.source||recipe.version!==1)throw Error('画框来源不一致');
    const ids=new Set(nodes.map(n=>n.fileId).filter(Boolean)),assigned=new Set();
    for(const {rule} of flatten(recipe)){
      if(!rule.fileId)continue;
      if(!ids.has(rule.fileId)||assigned.has(rule.fileId))throw Error('目标节点不存在或已被占用');
      assigned.add(rule.fileId);
    }
    const replacements=new Map(aliases);
    const remap=id=>{
      if(replacements.has(id))return replacements.get(id);
      if(id&&id.startsWith('merged:'))return 'merged:'+JSON.stringify(JSON.parse(id.slice(7)).map(remap));
      return id;
    };
    const seen=new Set();
    for(const row of map.rows)row.ids=row.ids.map(id=>{
      const next=remap(id);
      if(next&&seen.has(next))throw Error('图片重新关联冲突');
      if(next)seen.add(next);
      return next;
    });
    if(map.p11Snapshot){
      const visit=n=>{n.fid=remap(n.fid);n.children.forEach(visit)}
      visit(map.p11Snapshot.root)
    }
    map.recipe=recipe;map.prefabUuid=uuid;
    replace(index,JSON.stringify(map));
    return mapping(project,{url});
  }
  return {stamp:state.stamp,nodes,source:map.source,recipe:map.recipe,textureDir:map.textureDir||'textures'};
}
module.exports={mapping,attach,inspect,verifyItems};
