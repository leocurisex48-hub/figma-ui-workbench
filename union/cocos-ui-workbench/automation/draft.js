'use strict'
const fs=require('fs'),path=require('path')
function render(rows,actions){
 const seen=new Set()
 if(!Array.isArray(actions)||!actions.length)throw Error('未找到可靠绑定')
 const lines=actions.map(({index,action})=>{
  const row=rows[index]
  if(!Number.isInteger(index)||!row||seen.has(index)||!['confirm','cancel','continue','warehouse','select','use'].includes(action)||!row.path||!row.path.split('/').every(k=>k.trim()&&k!=='.'&&k!=='..')||row.path.includes('/')&&row.path.split('/').includes('btnClose')||row.path==='btnClose'||rows.filter(x=>x.path===row.path).length!==1||!row.event)throw Error('模型绑定不确定，请检查')
  seen.add(index)
  return '    this.bind('+JSON.stringify(row.path)+', '+JSON.stringify(row.event)+', '+JSON.stringify(action)+');'
 })
 return `import BasePopup from "../BasePopup";
import { EventType } from "../../../../enum/EventType";
const { ccclass } = cc._decorator;
@ccclass
export default class PopupDraft extends BasePopup<void> {
  protected onShow(): void {
${lines.join('\n')}
  }
  private bind(path:string, kind:string, action:string):void {
    const n = cc.find(path,this.node);
    if (!n) throw Error(path);
    const event = kind === "toggle" ? "toggle" : EventType.Click;
    const f = () => this.node.emit("popup-action",action,path);
    n.on(event,f,this);
    this.addCleanup(()=>n.off(event,f,this));
  }
  protected onHide():void {}
}`
}
function systemDraft(rows,answer){
 const {main,item,detail,action,intent}=answer
 if(![main,item,detail,action].every(i=>Number.isInteger(i)&&rows[i])||new Set([main,item,detail,action]).size!==4||
 ![main,detail].every(i=>rows[i].depth===1)||!(rows[item].depth===1||rows[item].path.startsWith(rows[main].path+'/'))||!rows[action].path.startsWith(rows[detail].path+'/')||
 !['claim','purchase','inspect'].includes(intent))throw Error('系统语义不确定')
 const label=rows[action].path.split('/').pop()
 if(label==='领取'&&intent!=='claim'||label==='购买'&&intent!=='purchase'||!['领取','购买'].includes(label))throw Error('操作意图待确认')
 return `// Review the following role indexes against the hierarchy: ${[main,item,detail,action].join(', ')}
import BasePopup from "../BasePopup";
const { ccclass } = cc._decorator;
type Entry = {id:string,title:string,status:string,disabled?:boolean,repeatable?:boolean};
@ccclass
export default class SystemDraft extends BasePopup<{rows:Entry[],onTab?:(key:string)=>void,${intent}:(id:string)=>void}> {
  protected onShow(data:{rows:Entry[],onTab?:(key:string)=>void,${intent}:(id:string)=>void}):void {
    const request = (id:string) => data.${intent}(id);
    this.node.on("system-request", request, this);
    this.addCleanup(()=>this.node.off("system-request",request,this));
    const tab = (key:string) => { if(data.onTab) data.onTab(key); };
    this.node.on("system-tab",tab,this);
    this.addCleanup(()=>this.node.off("system-tab",tab,this));
    this.setRows(data.rows);
  }
  public setRows(rows:Entry[]):void {
    this.node.emit("system-data",rows);
  }
  public refreshState(id:string,status:string|{status?:string,disabled?:boolean,failed?:boolean}):void {this.node.emit("system-state",id,status)}
  protected onHide():void {}
}`
}
// Collapse concurrent duplicates only. Never reuse a completed answer.
const pending=new Map()
async function analyze(root){
 const payload=JSON.stringify(root)
 const key=require('crypto').createHash('sha256').update(JSON.stringify([require('../package.json').version,process.env.CUI_LOCAL_AI||'',payload])).digest('hex')
 if(pending.has(key))return pending.get(key)
 const job=infer(JSON.parse(payload))
 pending.set(key,job)
 try{return await job}finally{pending.delete(key)}
}
function infer(root){
 const local=path.join(require('os').homedir(),'.workbench','local-ai-v1')
 const dir=process.env.CUI_LOCAL_AI||(fs.existsSync(local)?local:null)
 const exe=dir?path.join(dir,'llama-b13718','llama-completion'):['/opt/homebrew/bin/llama-cli','/usr/local/bin/llama-cli'].find(f=>fs.existsSync(f))
 const model=dir?path.join(dir,"qwen.gguf"):path.join(require('os').homedir(),'.workbench','popup.gguf')
 if(!exe||!fs.existsSync(model))throw Error('缺本地 llama-cli 或 ~/.workbench/popup.gguf，未调用 AI，未写入')
 const rows=[]
 function walk(n,p){if(!n.name.trim()||n.name.includes('/')||n.name.length>100)throw Error('需唯一短路径');const index=rows.length;rows.push({index,depth:p?p.split("/").length:0,path:p,event:n.button||/^btn[A-Z]/.test(n.name)?'click':/^tab[A-Z0-9]/.test(n.name)?'toggle':null});for(const c of n.children)walk(c,p?p+'/'+c.name:c.name)}
 walk(root,'')
 const system=/(系统|System)$/i.test(root.name.trim())
 let prompt=system?'Infer main page, reusable item (possibly nested under main/list), detail page, action in detail and its intent. Reply only JSON {main:number,item:number,detail:number,action:number,intent:claim|purchase|inspect} with row indexes. '+JSON.stringify(rows):'Infer popup actions from the hierarchy. Output only JSON array of {index,action} for interactive rows. Allowed confirm,cancel,continue,warehouse,select,use. Skip btnClose. '+JSON.stringify(rows)
 if(prompt.length>24000)throw Error('层级过长')
 let indexes
 const args=['-m',model,'--offline','--no-display-prompt','-no-cnv','-n','256']
 if(dir){
  if(system){
   const one=(a,label)=>{if(a.length!==1)throw Error(label+'不唯一');return a[0]}
   const top=rows.filter(r=>r.depth===1)
   const main=one(top.filter(r=>/(主界面|首页|^main)$/i.test(r.path)),'主界面')
   const detail=one(top.filter(r=>/(详情|详情页|^detail)$/i.test(r.path)),'详情')
   const isCard=r=>rows.some(x=>x.path.startsWith(r.path+'/')&&/(标题|名称|lb_title)$/i.test(x.path))&&rows.some(x=>x.path.startsWith(r.path+'/')&&/(状态|状态文字|lb_status)$/i.test(x.path))
   const item=rows.find(r=>r.depth===3&&r.path.startsWith(main.path+'/')&&isCard(r))||one(top.filter(r=>r!==main&&r!==detail&&isCard(r)),'列表项')
   const action=one(rows.filter(r=>r.path.startsWith(detail.path+'/')&&/\/(领取|操作|购买|btnAction)$/i.test(r.path)),'详情动作')
   indexes={main:main.index,item:item.index,detail:detail.index,action:action.index}
   args[args.length-1]='20'
   args.push('-j',JSON.stringify({type:'object',properties:{intent:{enum:['claim','purchase','unknown']}},required:['intent']}),'--device','none','--fit','off')
   prompt='Classify button text as JSON intent. 领取 means claim. 购买 means purchase. If unclear use unknown. Button: '+action.path.split('/').pop()
  }else args.push('-j',JSON.stringify({type:'array',items:{type:'object',properties:{index:{type:'integer'},action:{enum:['confirm','cancel','continue','warehouse','select','use']}},required:['index','action']}}))
  args.push('-ngl','0','-c',system?'512':'4096','--no-warmup','--temp','0')
  prompt='<|im_start|>user\n'+prompt+' /no_think<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
 }
 args.push('-p',prompt)
 return new Promise((resolve,reject)=>require('child_process').execFile(exe,args,{timeout:60000,maxBuffer:1048576,env:dir?{HOME:dir,PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'}:process.env},(err,out)=>{
  out=out.replace(/\s*\[end of text\]\s*$/,'')
  try{if(err)throw Error('本地推理失败或超时');const value=JSON.parse(out);resolve({script:(system?systemDraft:render)(rows,indexes?{...indexes,intent:value.intent}:value)})}catch(e){reject(Error('未获得可靠脚本，请检查本机模型与层级'))}
 }))
}
module.exports={render,analyze,systemDraft}
