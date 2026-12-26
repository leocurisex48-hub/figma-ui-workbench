const test=require('node:test'),assert=require('node:assert/strict')
const {systemDraft}=require('./cocos-ui-workbench/automation/draft')
for(const [title,intent] of [['领取','claim'],['购买','purchase']]){
 test(title,()=>{
  const rows=['main','main/list/item','detail','detail/'+title].map(path=>({path,depth:path.split('/').length}))
  const roles={main:0,item:1,detail:2,action:3,intent}
  const script=systemDraft(rows,roles)
  assert(script.includes('data.'+intent+'(id)'))
  for(const s of ['system-request','system-state','system-tab','system-data','addCleanup'])assert(script.includes(s))
  for(const wrong of ['unknown',intent==='claim'?'purchase':'claim'])assert.throws(()=>systemDraft(rows,{...roles,intent:wrong}))
  assert.throws(()=>systemDraft(rows,{...roles,item:0}))
 })
}
