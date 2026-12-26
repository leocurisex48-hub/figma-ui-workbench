'use strict'
// Quantity text is only meaningful within a unique reward → receipt → actions layout.
module.exports=function infer(nodes,roles,config,keep,warnings){
 const byId=new Map(nodes.map((n,i)=>[n.id,roles[i]]))
 const find=r=>nodes.filter(n=>byId.get(n.id).role===r)
 const single=r=>find(r).length===1&&find(r)[0]
 const reward=single('reward'),receipt=single('confirmation'),actions=single('actions')
 if(!reward||!receipt||!actions||!receipt.liveText||find('summary').length)return
 const family=nodes.filter(n=>n.parent===reward.parent)
 const center=n=>n.x+n.w/2
 const between=n=>n.y>=reward.y+reward.h-1&&n.y+n.h<=receipt.y+1
 const candidates=family.filter(n=>n.liveText&&between(n))
 if(candidates.length!==1||!family.includes(receipt)||!family.includes(actions)||receipt.y+receipt.h>actions.y)return
 const n=candidates[0],t=n.liveText,r=byId.get(n.id)
 if(r.role!=='decoration'||n.role||Object.hasOwn(config.roles||{},n.id)||n.children.length||
   n.button||n.binding||n.events||n.components||n.manual||n.locked||n.skip||keep.includes(n.id)||
   t.id!==n.id||!Number.isFinite(t.size)||!(t.size>receipt.liveText.size)||
   typeof t.characters!=='string'||t.characters.length>80||
   !/^[^×✕\n]*\p{L}[^\p{Nd}×✕\n]*(?:[×✕]|\s[xX]\s)\s*\p{Nd}{1,6}\s*$/u.test(t.characters)||
   ![reward,receipt,actions].every(o=>Math.abs(center(n)-center(o))<actions.w*.1))return
 r.role='summary'
 warnings.push({code:'SUMMARY_EVIDENCE',id:n.id,reason:'同组唯一数量文字，位于奖励与确认之间，字号较大且与动作行居中'})
}
