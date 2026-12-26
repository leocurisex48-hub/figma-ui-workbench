'use strict'
const messages={
 missingId:'缺少图层 ID，请用带稳定标识的原稿重新导入',
 duplicateId:'图层 ID 重复，请检查原稿图层标识',
 temporaryId:'临时图层 ID 只能用于新建',
 transparent:'检测到全透明图层，原图已保留',
 alphaUnknown:'无法解码 PNG 或确认透明度，请检查文件是否完整',
 protectedChange:'原始快照、手动绑定或资源信息不匹配'
}
function blocked(reason,id,warnings){
 const code='INCREMENTAL_BLOCKED'
 return Object.assign(Error(code+' · '+reason+' · '+messages[reason]),{
  code,reason,warnings:warnings||[{code,reason,id:id||null}]
 })
}
module.exports={blocked,messages}
