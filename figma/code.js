// Figma plugin sandbox. Coordinates are absolute in the source document.
figma.showUI(__html__, {width:380,height:430});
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
  if(simple && node.type==='TEXT' && solid && !node.strokes.length &&
      typeof node.fontSize==='number' && node.fontName!==figma.mixed && node.characters.trim()) {
    const f=paints[0], c=f.color;
    return Object.assign(base,{kind:'text',text:node.characters,size:node.fontSize,
      line:node.lineHeight.unit==='PIXELS'?node.lineHeight.value:node.fontSize*1.2,
      align:Math.max(0,['LEFT','CENTER','RIGHT'].indexOf(node.textAlignHorizontal)),
      valign:Math.max(0,['TOP','CENTER','BOTTOM'].indexOf(node.textAlignVertical)),
      color:'#'+[c.r,c.g,c.b].map(v=>('0'+Math.round(v*255).toString(16)).slice(-2)).join(''),
      alpha:Math.round(255*node.opacity*(f.opacity===undefined?1:f.opacity))});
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
  figma.ui.postMessage({changed:true,count:figma.currentPage.selection.length});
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
    const budget={remaining:10000,jobs:[]};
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