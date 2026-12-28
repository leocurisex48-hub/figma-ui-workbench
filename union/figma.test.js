'use strict'
// Simulate both direct delivery and the three-level desktop sandbox without network access.
const vm=require('vm'),fs=require('fs'),assert=require('assert/strict')
async function test(kind,desktop){
 const e={},q=[],timers=[],sent=[];let receive,change,reply
 const node={type:'FRAME',name:'Synthetic',id:'1',opacity:1,visible:true,children:[],absoluteTransform:[[1,0,0],[0,1,0]],effects:[],fills:[],strokes:[],absoluteBoundingBox:{x:0,y:0,width:10,height:10},exportAsync:async()=>new Uint8Array([1])}
 const figma={ui:{postMessage:m=>{reply=m;q.push(()=>receive({source:desktop?top:parent,origin:'https://www.figma.com',isTrusted:true,data:{pluginMessage:m}}))}},showUI(){},on:(n,f)=>{if(kind==='listen')throw Error();change=f},currentPage:{selection:[node]},base64Encode:()=>''}
 const top={};top.parent=top;
 const parent={parent:{parent:top},postMessage:m=>q.push(()=>figma.ui.onmessage(m.pluginMessage))}
 const c=vm.createContext({top,parent,crypto,window:{addEventListener:(n,f)=>receive=f},document:{getElementById:k=>e[k]??={value:''}},AbortController,Blob,URL:{createObjectURL:()=>'',revokeObjectURL(){}},setInterval(){},setTimeout(f,n){const t={f,n};timers.push(t);return t},clearTimeout(t){if(t)t.off=true},fetch:async(path,{body})=>{assert.equal(path,'http://localhost:41739/selection');sent.push(JSON.parse(await body.text()));if(kind==='rejected')return {ok:false,status:409};return {ok:true,json:async()=>({name:'synthetic',nodes:1})}}})
 vm.runInNewContext(fs.readFileSync('figma/code.js','utf8'),{figma,__html__:'',setTimeout,clearTimeout})
 vm.runInContext(fs.readFileSync('figma/ui.html','utf8').split('<script>')[1].split('</script>')[0],c)
 const drain=async()=>{while(q.length)await q.shift()()}
 const emit=(m,source=desktop?top:parent,origin='https://www.figma.com',isTrusted=true)=>receive({source,origin,isTrusted,data:{pluginMessage:m}})
 const fake={selection:'wrong',seq:1,displayId:vm.runInContext('displayId',c)}
 for(const f of [()=>emit(fake,{}),()=>emit(fake,parent.parent),()=>emit(fake,top,'https://invalid.example'),()=>emit(fake,top,undefined,false),()=>emit({...fake,displayId:undefined}),()=>emit({...fake,displayId:'other'})])await f()
 assert(!vm.runInContext('ready',c))
 timers.find(t=>t.n===50).f();q.length=0;timers.find(t=>t.n===350).f();await drain()
 assert.match(e.selection.textContent,/Synthetic/);if(kind==='listen')assert.equal(e.health.textContent,'监听异常')
 for(const [source,m] of [[{},reply],[parent,{...reply,displayId:'wrong'}]])await receive({source,data:{pluginMessage:{...m,seq:100,selection:'wrong'}}})
 assert.match(e.selection.textContent,/Synthetic/)
 vm.runInContext("code='mock';update()",c)
 await emit({...reply,selection:'wrong'})
 await emit({...reply,selection:'wrong',seq:123},desktop?parent:top)
 assert.match(e.selection.textContent,/Synthetic/)
 if(kind==='ok'){figma.currentPage.selection=[];change();await drain();assert.match(e.selection.textContent,/^请/);figma.currentPage.selection=[node];change();await drain();assert.match(e.selection.textContent,/Synthetic/)}
 if(kind==='empty')figma.currentPage.selection=[]
 e.send.onclick();e.send.onclick()
 await emit({displayId:fake.displayId,seq:999,requestId:'wrong',data:{root:{}}})
 assert(!sent.length)
 if(kind==='timeout'){
  timers.at(-1).f()
  assert(!e.send.disabled)
  e.send.onclick() // The old reply must not complete this new job.
 }
 if(kind==='change')change()
 if(kind==='error')Object.defineProperty(figma.currentPage,'selection',{get(){throw Error('mock')}})
 await drain();assert(!e.send.disabled);assert.equal(sent.length,['ok','listen','rejected','timeout'].includes(kind)?1:0)
 if(sent.length){
  assert.equal(sent[0].root.fid,'1')
  assert(!('displayId' in sent[0])&&!('requestId' in sent[0]))
 }
 if(kind==='rejected')assert.match(e.msg.textContent,/正在接收其他选区/)
 console.log(desktop?'desktop':'parent',kind,'ok')
}
;(async()=>{for(const desktop of [true,false])for(const k of ['ok','listen','rejected','timeout','change','empty','error'])await test(k,desktop)})()
