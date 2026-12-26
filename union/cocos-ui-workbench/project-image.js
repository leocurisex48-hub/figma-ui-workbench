'use strict';
const fs=require('fs'),path=require('path');
function read(project,relative,expected,preview=true){
  const base=fs.realpathSync(project),assets=path.join(base,'assets');
  if(typeof relative!=='string'||!/^assets\/.+\.(png|jpe?g)$/i.test(relative))throw Error('请选择项目 assets 下的 PNG 或 JPEG');
  const file=path.resolve(base,relative);
  if(!file.startsWith(assets+path.sep))throw Error('图片超出项目目录');
  for(const item of [file,file+'.meta']){
    if(fs.realpathSync(item)!==item||!fs.statSync(item).isFile()||fs.statSync(item).size>16*1024*1024)throw Error('图片路径无效或超过 16 MB');
  }
  const meta=JSON.parse(fs.readFileSync(file+'.meta','utf8'));
  const frames=Object.values(meta.subMetas||{}).filter(f=>f.importer==='sprite-frame'&&f.uuid);
  if(frames.length!==1)throw Error('请选择已导入的单张 SpriteFrame 图片');
  const uuid=frames[0].uuid;
  if(expected&&uuid!==expected)throw Error('图片 UUID 已变化，请重新选择 '+relative);
  return {uuid,path:relative,...(preview?{src:'data:image/'+(/\.png$/i.test(file)?'png':'jpeg')+';base64,'+fs.readFileSync(file).toString('base64')}:{})};
}
module.exports={read};
