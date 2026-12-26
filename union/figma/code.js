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
figma.showUI(__html__, {width:380,height:430});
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
async function collect(node, warnings, budget) {
  if(--budget.remaining<0)throw Error('选区超过 10000 层，请选择较小的画框');
  const b = node.absoluteBoundingBox;
  if (!b || b.width<=0 || b.height<=0) throw Error('无法读取尺寸：'+node.name);
  const base = {fid:node.id,name:node.name,x:b.x,y:b.y,w:b.width,h:b.height,children:[],
    button:/\[button\]/i.test(node.name)};
  const flat = /\[merge\]/i.test(node.name);
  const m=node.absoluteTransform;
  const simple=!flat && !node.isMask && !node.effects.some(e=>e.visible!==false)
    && m[0][0]===1 && m[1][1]===1 && !m[0][1] && !m[1][0];
  const paints=node.fills;
  const solid=Array.isArray(paints)&&paints.length===1&&paints[0].type==='SOLID'&&paints[0].visible!==false;
  if(node.type==='TEXT'){
    Object.assign(base,P03.attachText(node,base));
    if(simple && base.textMeta)return Object.assign(base,{kind:'text'},base.textMeta);
    if(budget.captureText&&!flat)captureText(node,b,m,base);
    if(!simple){delete base.textMeta;base.textIssue='UNSUPPORTED_STYLE'}
  }
  if(simple && 'children' in node && node.opacity===1 && (!paints||Array.isArray(paints)) &&
     !node.children.some(n=>n.visible&&n.isMask) && !(node.strokes && node.strokes.length) &&
     !node.cornerRadius && !node.itemReverseZIndex &&
     (!node.clipsContent||node.children.every(n=>{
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
      for(const child of node.children) if(child.visible) base.children.push(await collect(child,warnings,budget));
      return base;
    }
  }
  if('children' in node||node.type==='TEXT') warnings.push(node.name+' 已合并为 PNG');
  const image=Object.assign(base,{kind:'image'});
  budget.jobs.push(async()=>{
    const bytes=await node.exportAsync({format:'PNG',constraint:{type:'SCALE',value:1}});
    image.png=figma.base64Encode(bytes);
  });
  const r=node.absoluteRenderBounds||b;
  return Object.assign(base,{kind:'image',x:r.x,y:r.y,w:r.width,h:r.height});
}
if(typeof figma.on==='function')figma.on('selectionchange',()=>{
  activeRequest=null;figma.ui.postMessage({changed:true,count:figma.currentPage.selection.length});
});
let activeRequest;
figma.ui.onmessage=async request=>{
  const mode=request && request.mode || request;
  const requestId=request && request.requestId;
  activeRequest=requestId;
  const send=data=>{if(activeRequest===requestId)figma.ui.postMessage({requestId,data})};
  try {
    send({status:'正在解析图层…'});
    const selection=figma.currentPage.selection;
    if(selection.length!==1)throw Error('请先选中一个画框或图层');
    const warnings=[];
    const budget={remaining:10000,jobs:[],captureText:request && request.captureText===true};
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
  }catch(e){send({error:String(e)})}
};