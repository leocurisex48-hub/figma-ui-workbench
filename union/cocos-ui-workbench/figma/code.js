const P03=(function(){const module={exports:{}};
'use strict';
// Read TEXT before the Figma exporter flattens it. Never inspect raster contents.
const finite=Number.isFinite;
const unit=x=>finite(x)&&x>=0&&x<=1;
const issue=textIssue=>({textIssue});
function extractText(n){
 if(!n||n.type!=='TEXT')return {};
 const {characters,fontName,fontSize,lineHeight,fills}=n;
 if(typeof characters!=='string'||!characters.trim())return issue('MISSING_TEXT');
 if(n.mixed||n.mixedStyle||n.mixedStyles||['runs','segments','styleRuns'].some(k=>Array.isArray(n[k])&&n[k].length>1))return issue('MIXED_STYLE');
 if(!fontName||typeof fontName.family!=='string'||typeof fontName.style!=='string'||
    !finite(fontSize)||!Array.isArray(fills)||!lineHeight||typeof lineHeight!=='object')
   return issue('MIXED_OR_MISSING_STYLE');
 if(typeof n.getStyledTextSegments==='function'){
   try{
     const runs=n.getStyledTextSegments(['fontName','fontSize','fills','lineHeight','letterSpacing','textDecoration','textCase','textStyleId']);
     if(runs.length!==1)return issue('MIXED_STYLE');
   }catch(e){return issue('UNREADABLE_STYLE')}
 }
 const paint=fills[0],m=n.absoluteTransform;
 if(fills.length!==1||!paint||paint.type!=='SOLID'||paint.visible===false||
    !paint.color||![paint.color.r,paint.color.g,paint.color.b].every(unit)||
    !unit(n.opacity)||!unit(paint.opacity===undefined?1:paint.opacity)||
    n.isMask||n.hasMissingFont||(n.effects||[]).some(e=>e.visible!==false)||(n.strokes||[]).length||
    (n.textDecoration!==undefined&&n.textDecoration!=='NONE')||
    (n.textCase!==undefined&&n.textCase!=='ORIGINAL')||
    (n.letterSpacing!==undefined&&n.letterSpacing.value!==0)||
    (m&&(!m[0]||!m[1]||m[0][0]!==1||m[1][1]!==1||m[0][1]!==0||m[1][0]!==0)))
   return issue('UNSUPPORTED_STYLE');
 const align=['LEFT','CENTER','RIGHT'].indexOf(n.textAlignHorizontal);
 const valign=['TOP','CENTER','BOTTOM'].indexOf(n.textAlignVertical);
 const line=lineHeight.unit==='AUTO'?fontSize*1.2:lineHeight.unit==='PIXELS'?lineHeight.value:
   lineHeight.unit==='PERCENT'?fontSize*lineHeight.value/100:NaN;
 if(align<0||valign<0||!finite(line)||line<=0||fontSize<=0)return issue('UNSUPPORTED_STYLE');
 const color='#'+['r','g','b'].map(k=>('0'+Math.round(255*paint.color[k]).toString(16)).slice(-2)).join('');
 return {textMeta:{text:characters,size:fontSize,line,align,valign,color,
   alpha:Math.round(255*n.opacity*(paint.opacity===undefined?1:paint.opacity)),
   fontFamily:fontName.family,fontStyle:fontName.style}};
}
function valid(m){
 return !!m&&typeof m.text==='string'&&!!m.text.trim()&&finite(m.size)&&m.size>0&&finite(m.line)&&m.line>0&&
  [0,1,2].includes(m.align)&&[0,1,2].includes(m.valign)&&typeof m.color==='string'&&/^#[0-9a-f]{6}$/i.test(m.color)&&
  Number.isInteger(m.alpha)&&m.alpha>=0&&m.alpha<=255&&
  ['fontFamily','fontStyle'].every(k=>m[k]===undefined||typeof m[k]==='string');
}
function plan(input){
 const text=[],warnings=[],byId=new Map(),dups=new Set(),skip=new Set();
 if(!input||input.version!==1||!Array.isArray(input.nodes))return {text,warnings:[{code:'INVALID_INPUT'}]};
 for(const n of input.nodes){if(byId.has(n.id))dups.add(n.id);byId.set(n.id,n)}
 const pending=[...(input.keepSubtrees||[])];
 while(pending.length){const id=pending.pop();if(skip.has(id))continue;skip.add(id);const n=byId.get(id);if(n)pending.push(...n.children)}
 for(const n of input.nodes){
  const id=n.id;
  if(skip.has(id)||n.button||n.skip||n.active===false||n.visible===false)continue;
  if(dups.has(id)||id==null){warnings.push({id:id==null?null:id,code:'AMBIGUOUS_ID'});continue}
  const type=String(n.type||n.kind).toLowerCase();
  if(n.kind==='text'&&valid(n))continue;
  const m=n.textMeta||((type==='text'||n.kind==='text')&&n);
  // A layer name may flag a legacy raster for review, never supply its content.
  const candidate=n.textCandidate||n.isText||n.rasterText||n.rasterizedText||type==='text'||type==='rastertext'||
    (['image','sprite','cc.sprite','bitmap'].includes(type)&&/^(summary|confirmation|caption|title|hint|label|text|文字|文本)$/i.test(n.name||''));
  if(!m&&!n.textIssue&&!candidate)continue;
  if(m&&!['image','sprite','text','cc.sprite','rastertext','bitmap'].includes(type)&&n.kind!=='image')continue;
  const mixed=[n,m].some(v=>v&&(v.mixed||v.mixedStyle||v.mixedStyles||['runs','segments','styleRuns'].some(k=>Array.isArray(v[k])&&v[k].length>1)));
  const code=(typeof n.textIssue==='string'&&n.textIssue)||(mixed?'MIXED_STYLE':n.children.length?'NON_LEAF':!m?'NO_TEXT_METADATA':!valid(m)?'INVALID_TEXT_METADATA':null);
  if(code){warnings.push({id,code,action:'keep',severity:!m&&!n.textCandidate&&!n.textIssue?'info':'warning'});continue}
  const item={id};
  for(const k of ['text','size','line','align','valign','color','alpha','fontFamily','fontStyle'])if(m[k]!==undefined)item[k]=m[k];
  text.push(item);
 }
 return {text,warnings};
}
function applyText(n,entry){
 if(!valid(entry)||(n.fid===undefined?n.id:n.fid)!==entry.id)throw Error('Text ID or metadata mismatch');
 const attrs={};
 for(const k of ['text','size','line','align','valign','color','alpha','fontFamily','fontStyle'])if(entry[k]!==undefined)attrs[k]=entry[k];
 const result={...n,...attrs,kind:'text'};
 if(n.type!==undefined)result.type='TEXT';
 delete result.png;
 return result;
}
function toLabel(entry,node){
 if(!valid(entry))throw Error('Invalid text entry');
 const style=entry.fontStyle||'';
 return {__type__:'cc.Label',node,_enabled:true,_string:entry.text,'_N$string':entry.text,
  _fontSize:entry.size,_lineHeight:entry.line,_enableWrapText:true,_isSystemFontUsed:true,
  '_N$horizontalAlign':entry.align,'_N$verticalAlign':entry.valign,'_N$overflow':1,
  '_N$fontFamily':entry.fontFamily||'Arial',_enableBold:/bold/i.test(style),_enableItalic:/italic/i.test(style)};
}
// Attach to a leaf only. Keep its PNG until the separate planning step succeeds.
function attachText(figNode,leaf){
 if(!figNode||!leaf||figNode.id!==leaf.fid||!figNode.id)throw Error('Source ID mismatch');
 if(figNode.type!=='TEXT')return {...leaf};
 const out={...leaf,textCandidate:true};
 delete out.textMeta;delete out.textIssue;
 return Object.assign(out,extractText(figNode));
}
module.exports={plan,extractText,attachText,applyText,toLabel};

return module.exports})();
// Figma plugin sandbox. Coordinates are absolute in the source document.

// Export only the style fields needed for optional approximate labels.
function captureText(node,b,m,base){
  if(base.textIssue!=='UNSUPPORTED_STYLE'||node.isMask||node.hasMissingFont||
     node.strokes.length||m[0][0]!==1||m[1][1]!==1||m[0][1]||m[1][0]||
     node.textDecoration!=='NONE'||node.textCase!=='ORIGINAL'||
     !Array.isArray(node.fills)||node.fills.length!==1||
     node.effects.some(e=>e.type!=='DROP_SHADOW'))return;
  const f=node.fills[0];
  if(!['SOLID','GRADIENT_LINEAR'].includes(f.type)||!f.visible)return;
  const paint={type:f.type,visible:f.visible,opacity:f.opacity,blendMode:f.blendMode};
  if(f.type==='SOLID')paint.color=f.color;
  else paint.gradientStops=f.gradientStops.map(s=>({position:s.position,color:s.color}));
  base.liveText={id:node.id,type:node.type,characters:node.characters,font:node.fontName,
    size:node.fontSize,line:node.lineHeight,align:node.textAlignHorizontal,valign:node.textAlignVertical,
    opacity:node.opacity,fills:[paint],letterSpacing:node.letterSpacing,
    effects:node.effects.map(e=>e.type),strokes:0,bounds:b};
}
let focusTicket=null,focusChange=null
function problem(node,reason){
 const e=new Error(reason);e.target=node;throw e
}
function ticket(node,source,id){
 const trail=[]
 for(let n=node;n&&trail.length<82;n=n.parent){
  const peers=(n.parent&&n!==source?n.parent.children:[])||[]
  const same=peers.filter(c=>c.name===n.name)
  trail.unshift(JSON.stringify(n.name)+(same.length>1?'（同名第'+(same.indexOf(n)+1)+'项）':''))
  if(n===source){
   focusTicket={node,source,id,page:figma.currentPage,trail:trail.join(' / ')}
   return focusTicket.trail
  }
 }
 return ''
}
function scopedHidden(scope){
 const hidden=new Set(),children=scope.children||[]
 const groups=children.filter(n=>/^(tabs|benefitTabs|页签组|页签)$/i.test(n.name)&&n.visible)
 for(const list of children.filter(n=>/^(list|列表)$/i.test(n.name))){
  const rows=list.children||[]
  if(!groups.length&&!rows.some(n=>/^item[:：]all[:：]/i.test(n.name)))continue
  const missing=!list.visible?list:rows.find(n=>!n.visible&&/^item[:：]/i.test(n.name))
  if(missing)problem(missing,scope.name+' / '+missing.name+' 被隐藏，不能推断列表或卡片是否参与筛选，请确认后发送')
 }
 if(!groups.length){
  const lists=children.filter(n=>n.visible&&/^(list|列表)$/i.test(n.name))
  const details=children.filter(n=>/^(detail|详情)$/i.test(n.name))
  if(lists.some(n=>(n.children||[]).some(r=>/^item[:：]all[:：]/i.test(r.name)))&&details.some(n=>!n.visible)){
   const d=details[0]
   if(lists.length!==1||details.length!==1||!lists[0].children.every(n=>n.visible&&/^item[:：]all[:：][^:：]+$/i.test(n.name))||!(d.children||[]).some(n=>n.visible&&/^btnClose( \[button\])?$/i.test(n.name))||!d.children.some(n=>n.visible&&/^(title|标题)$/i.test(n.name)))problem(d,scope.name+' / 详情：请核对独立列表与 title、btnClose')
   hidden.add(d)
  }
  return hidden
 }
 const tabs=groups[0].children||[]
 const clean=n=>n.name.trim().replace(/\s*\[(selected|初选)\]$/i,'')
 const key=n=>clean(n).replace(/^(?:tab|toggle|页签|page|页面)[_ :：-]+|^(?:tab|toggle|页签|page|页面)(?=.)/i,'').replace(/Tab$/i,'').trim().toLowerCase()
 const keys=tabs.map(key)
 const err=n=>{problem(n||scope,scope.name+' / '+n.name+'：请核对页签、同键页面、详情和可见性。隐藏的无关层不会发送')}
 const wrappers=children.filter(n=>/^pages$/i.test(n.name))
 const pages=children.filter(n=>/^(page|页面).+/i.test(n.name)&&!wrappers.includes(n)).concat([].concat(...wrappers.map(n=>n.children||[])))
 const details=children.filter(n=>/^(详情|detail)$/i.test(n.name))
 const lists=children.filter(n=>/^(列表|list)$/i.test(n.name)&&n.visible)
 if(wrappers.some(n=>!n.visible))err(wrappers[0])
 if(tabs.some(t=>(t.children||[]).some(c=>/^pressed$/i.test(c.name))))problem(tabs.find(t=>(t.children||[]).some(c=>/^pressed$/i.test(c.name))),scope.name+" / "+tabs.find(t=>(t.children||[]).some(c=>/^pressed$/i.test(c.name))).name+"：pressed 是按下反馈。仅在确为持续选中图时改名 checkMark")
 if(tabs.some(n=>!n.visible))err(tabs.find(n=>!n.visible))
 if(!pages.concat(details).some(n=>!n.visible))return hidden
 if(groups.length!==1||tabs.length<2||keys.includes('')||new Set(keys).size!==keys.length)err(groups[0])
 for(const t of tabs){
  const parts=t.children||[]
  if(!/^(tab.+|toggle.+|.+Tab|页签.+)$/i.test(clean(t))||/\[(button|checkbox|radio)\]/i.test(t.name)||!parts.some(n=>/^normal$/i.test(n.name))||!parts.some(n=>/^(checkMark)$/i.test(n.name)))err(t)
 }
 if(pages.some(n=>!n.visible)){
  if(wrappers.length>1||pages.length!==tabs.length||pages.some(n=>!/^(page|页面).+/i.test(n.name))||keys.some(k=>pages.filter(n=>key(n)===k).length!==1))err(pages.find(n=>!n.visible))
  pages.filter(n=>!n.visible).forEach(n=>hidden.add(n))
 }
 if(details.some(n=>!n.visible)){
  const d=details[0],rows=(lists[0]&&lists[0].children)||[]
  if(details.length!==1||lists.length!==1||!rows.length||!rows.every(n=>n.visible&&/^item[:：][^:：]+[:：][^:：]+$/i.test(n.name)&&keys.includes(n.name.split(/[:：]/)[1].toLowerCase()))||!(d.children||[]).some(n=>n.visible&&/^btnClose( \[button\])?$/i.test(n.name))||!d.children.some(n=>n.visible&&/^(title|标题)$/i.test(n.name)))err(d)
  hidden.add(d)
 }
 return hidden
}

async function collect(node, warnings, budget) {
  if(--budget.remaining<0)throw Error('选区超过 10000 层，请选择较小的画框');
  const b = node.absoluteBoundingBox;
  if (!b || b.width<=0 || b.height<=0) problem(node,'尺寸无效，请检查图层大小：'+node.name);
  const base = {fid:node.id,name:node.name,x:b.x,y:b.y,w:b.width,h:b.height,children:[],
    button:/\[button\]/i.test(node.name)};
  const section=node.type==='SECTION';
  const hidden=scopedHidden(node);for(const n of hidden)budget.hidden.add(n.id)
  const pair=node.parent&&/^(tabs|benefitTabs|页签组|页签)$/i.test(node.parent.name)&&/^(tab.+|toggle.+|.+Tab|页签.+)$/i.test(node.name.replace(/\s*\[(初选|selected)\]$/i,""))&&node.children&&node.children.filter(c=>/^(normal|checkmark)$/i.test(c.name)).length===2&&node.children.some(c=>/^normal$/i.test(c.name))&&node.children.some(c=>/^(checkmark)$/i.test(c.name));
  const flat = /\[merge\]/i.test(node.name);
  const m=node.absoluteTransform||[[1,0,0],[0,1,0]];
  const simple=!flat && !node.isMask && !(node.effects||[]).some(e=>e.visible!==false)
    && m[0][0]===1 && m[1][1]===1 && !m[0][1] && !m[1][0];
  const paints=section?[]:node.fills;
  const solid=Array.isArray(paints)&&paints.length===1&&paints[0].type==='SOLID'&&paints[0].visible!==false;
  if(node.type==='TEXT'){
    if(budget.states&&budget.captureText){
      base.strong=typeof node.fontWeight==="number"?node.fontWeight>=600:!!(node.fontName&&/bold|heavy|black/i.test(node.fontName.style))
      const edge=Array.isArray(node.strokes)&&node.strokes.find(s=>s.visible!==false&&s.type==="SOLID")
      if(edge&&Number.isFinite(node.strokeWeight)&&node.strokeWeight>0){
       const c=edge.color
       base.taskStroke={width:node.strokeWeight,color:{r:Math.round(255*c.r),g:Math.round(255*c.g),b:Math.round(255*c.b),a:Math.round(255*(edge.opacity==null?1:edge.opacity))}}
      }
    }
    Object.assign(base,P03.attachText(node,base));
    if(simple && base.textMeta)return Object.assign(base,{kind:'text'},base.textMeta);
    if(budget.captureText&&!flat){
      captureText(node,b,m,base);
      const f=Array.isArray(paints)&&paints[0];
      if(f&&f.color&&typeof node.fontSize==='number'&&node.characters&&node.characters.trim()&&!node.hasMissingFont)
        base.labelHint={text:node.characters,size:node.fontSize,line:node.lineHeight.unit==='PIXELS'?node.lineHeight.value:node.fontSize*1.2,color:'#'+['r','g','b'].map(k=>('0'+Math.round(255*f.color[k]).toString(16)).slice(-2)).join(''),align:Math.max(0,['LEFT','CENTER','RIGHT'].indexOf(node.textAlignHorizontal)),valign:Math.max(0,['TOP','CENTER','BOTTOM'].indexOf(node.textAlignVertical)),x:b.x,y:b.y,w:b.width,h:b.height};
    }
    if(!simple){delete base.textMeta;base.textIssue='UNSUPPORTED_STYLE'}
  }
  if(section || simple && 'children' in node && (section||node.opacity===1) && (!paints||Array.isArray(paints)) &&
     !node.children.some(n=>n.visible&&n.isMask) && !(node.strokes && node.strokes.length) &&
     !node.cornerRadius && !node.itemReverseZIndex &&
     (!node.clipsContent||/_scroll$/.test(node.name)||node.children.every(n=>{
       const r=n.absoluteRenderBounds;
       return !r||(r.x>=b.x&&r.y>=b.y&&r.x+r.width<=b.x+b.width&&r.y+r.height<=b.y+b.height);
     }))) {
    const visible=(paints||[]).filter(p=>p.visible!==false);
    if(!visible.length||solid){
      base.kind='group';
      if(solid){
        const c=paints[0].color;
        base.children.push({fid:node.id+'#fill',name:'Background',kind:'fill',children:[],x:b.x,y:b.y,w:b.width,h:b.height,
          rgba:[c.r,c.g,c.b,paints[0].opacity===undefined?1:paints[0].opacity]});
      }
      for(const child of node.children) if(child.visible||budget.hidden.has(child.id)||pair&&/^(normal|checkmark|dot|redDot|红点|提示点|badge|hintDot)$/i.test(child.name)){
        const next=await collect(child,warnings,budget);
        if(!child.visible){next.active=false;if(pair)next.tabAlternate=true}
        base.children.push(next);
      }
      if(section)base.sourceKind='SECTION';
      return base;
    }
  }
  if('children' in node||node.type==='TEXT') warnings.push(node.name+' 已合并为 PNG');
  const image=Object.assign(base,{kind:'image'});
  budget.jobs.push(async()=>{
    const alt=node.parent&&node.parent.visible===false&&/^(normal|checkMark)$/i.test(node.parent.name);
    const img=alt&&Array.isArray(paints)&&paints.length===1&&paints[0].type==='IMAGE'&&paints[0].imageHash;
    const bytes=img?await figma.getImageByHash(img).getBytesAsync():await node.exportAsync({format:'PNG',constraint:{type:'SCALE',value:1}});
    image.png=figma.base64Encode(bytes);
  });
  const r=node.absoluteRenderBounds||b;
  return Object.assign(base,{kind:'image',x:r.x,y:r.y,w:r.width,h:r.height});
}
let displayId, lastSerial=0, seq=0, listenFailed=false;
function reply(message){
 if(displayId) figma.ui.postMessage({...message,displayId,seq:++seq})
}
function describe(){
 try{
 const sel=figma.currentPage.selection,n=sel[0]
 reply({selection:sel.length===1?n.name+' · '+n.type+' · '+(n.children||[]).filter(c=>c.visible&&c.type==='FRAME').length+' 个可见子画框':'请选择一个分区、组或画框',listenFailed})
 }catch{reply({selection:'无法读取选区',listenFailed})}
}
let activeRequest;
figma.ui.onmessage=async request=>{
  const mode=request && request.mode || request;
  if(!request||typeof request.displayId!=='string'||!/^([0-9]{1,10}-){3}[0-9]{1,10}$/.test(request.displayId))return;
  if(mode==="describe"){
    if(!displayId)displayId=request.displayId;
    if(displayId===request.displayId)describe();
    return
  }
  if(!displayId||displayId!==request.displayId)return;
  const requestId=request && request.requestId;
  if(mode==='locate'){
    const t=focusTicket
    focusTicket=null
    try{
     if(!t||t.id!==requestId||t.page!==figma.currentPage||t.source.removed||t.node.removed||t.page.selection.length!==1||t.page.selection[0]!==t.source||ticket(t.node,t.source,t.id)!==t.trail)throw Error()
     focusChange=t.node
     t.page.selection=[t.node]
     figma.viewport.scrollAndZoomIntoView([t.node])
     reply({notice:'已定位。修正后请重新选择最外层发送。',requestId})
    }catch(e){reply({notice:'图层或选区已变化，请重新检查。',requestId})}
    finally{focusTicket=null}
    return
  }
  if(mode!=='bridge'&&mode!=='export')return;
  if(typeof requestId!=='string'||!requestId.startsWith(displayId+'-'))return;
  const serial=Number(requestId.slice(displayId.length+1));
  if(!Number.isSafeInteger(serial)||serial<=lastSerial||requestId!==displayId+'-'+serial)return;
  lastSerial=serial;
  focusTicket=null
  activeRequest=requestId;
  const send=data=>{if(activeRequest===requestId)reply({requestId,data})};
  try {
    send({status:'正在解析图层…'});
    const selection=figma.currentPage.selection;
    if(selection.length!==1)throw Error('请先选中一个画框或图层');
    const warnings=[];
    const states=(selection[0].children||[]).filter(n=>n.visible&&n.children&&n.children.some(t=>/任务列表$/.test(t.name))).length>1;
    const budget={hidden:new Set(),states,remaining:10000,jobs:[],captureText:request && request.captureText===true};
    const root=await collect(selection[0],warnings,budget);
    root.designSource='plugin:'+(figma.root?figma.root.name:'')+':'+selection[0].id;
    let cursor=0,done=0;
    const progress=()=>send({status:'正在导出图片 '+done+' / '+budget.jobs.length});
    progress();
    async function worker(){
      while(activeRequest===requestId && cursor<budget.jobs.length){
        const job=budget.jobs[cursor++];await job();
        if(++done<=5 || done%10===0 || done===budget.jobs.length)progress();
      }
    }
    await Promise.all([worker(),worker(),worker(),worker()]);
    const data={version:1,root,warnings};
    if(activeRequest!==requestId)return;
    if(mode==='bridge'){
      send({status:'正在生成预览图…'});
      let timeout;
      try{
        const bytes=await Promise.race([selection[0].exportAsync({format:'PNG',constraint:{type:'SCALE',value:Math.min(1,800/Math.max(root.w,root.h))}}),
          new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('预览超时')),8000)})]);
        data.preview=figma.base64Encode(bytes);
      }catch(e){warnings.push('未生成 MCP 缩略图')}finally{clearTimeout(timeout)}
    }
    send({status:'正在回传设计包…'});
    send(data);
   }catch(e){
    let path=''
    try{const sel=figma.currentPage.selection
    if(e.target&&activeRequest===requestId&&sel.length===1)path=ticket(e.target,sel[0],requestId)}catch{}
    send({error:String(e),path})
  }
};
try{
if(typeof figma.on==='function')figma.on('selectionchange',()=>{
  let selection=[]
  try{selection=figma.currentPage.selection}catch{}
  const local=!!focusChange&&focusChange===selection[0]
  focusChange=null;focusTicket=null
  describe();activeRequest=null;reply({changed:true,local,count:selection.length});
});
}catch{listenFailed=true}
figma.showUI(__html__, {width:380,height:430});
