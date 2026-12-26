'use strict';
let instance,revision=0;
function clear(){
  if(instance&&cc.isValid(instance)){instance.removeFromParent();instance.destroy()}
  instance=null;
}
module.exports={
  preview(event,{mode,uuid,parentId}){
    const job=++revision;
    if(mode==='clear'){clear();return event.reply(null,{message:'已清除工作台预览'})}
    const scene=cc.director.getScene();
    function find(n){if(n.uuid===parentId)return n;for(const child of n.children){const hit=find(child);if(hit)return hit}}
    const parent=scene&&(mode==='canvas'?cc.find('Canvas',scene):find(scene));
    if(!parent||parent===scene||cc.isValid(instance)&&(parent===instance||parent.isChildOf(instance)))
      return event.reply(null,{error:'请在场景中选择有效父节点，或确认场景含 Canvas'});
    cc.assetManager.loadAny({uuid},(err,asset)=>{
      try{
        if(job!==revision)throw Error('预览已取消');
        if(err||!(asset instanceof cc.Prefab))throw Error('无法加载预制体，请等待资源导入完成');
        if(!cc.isValid(parent)||scene!==cc.director.getScene())throw Error('场景已变化，请重新选择');
        const node=cc.instantiate(asset);
        node._objFlags|=cc.Object.Flags.DontSave;
        node.name='[预览] '+asset.name;
        clear();instance=node;node.parent=parent;node.setPosition(0,0);
        event.reply(null,{message:'已在 '+parent.name+' 下预览，未保存场景'});
      }catch(e){event.reply(null,{error:e.message})}
    });
  }
};
