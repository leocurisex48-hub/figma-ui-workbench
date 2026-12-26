'use strict';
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
const encoder={encode:text=>Buffer.from(text,'utf8')};
const uuid=()=>require('crypto').randomBytes(16).toString('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-4$3-8$4-$5');
function safeName(s){
  const name=s.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,64).replace(/[. ]+$/,'');
  return !name||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)?'Design':name;
}
function validate(data){
  if(!data||data.version!==1)throw Error('请选择插件生成的 .fui.json 文件');
  let count=0;
  function visit(n,depth){
    if(++count>10000||depth>80)throw Error('层级过深或节点超过 10000 个，请拆分画框');
    if(!n||typeof n.name!=='string'||!Array.isArray(n.children)||
      !['image','fill','group','text'].includes(n.kind)||
      ![n.x,n.y,n.w,n.h].every(v=>Number.isFinite(v)&&Math.abs(v)<1e7)||n.w<=0||n.h<=0)throw Error('图层数据或尺寸无效');
    if(n.kind==='image'&&(typeof n.png!=='string'||!/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(n.png)))throw Error('PNG 数据无效');
    if(n.kind==='fill'&&(!Array.isArray(n.rgba)||n.rgba.length!==4||!n.rgba.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error('填充色无效');
    if(n.kind==='text'&&(!/^#[0-9a-f]{6}$/i.test(n.color)||typeof n.text!=='string'||!Number.isFinite(n.size)||n.size<=0||!Number.isFinite(n.line)))throw Error('文本设置无效');
    n.children.forEach(c=>visit(c,depth+1));
  }
  visit(data.root,0);
  return data.root;
}
function pack(root,output,onSprite){
  const folder=safeName(output), files={}, images=new Map(), objects=[];
  const ref=i=>({__id__:i}), asset=id=>({__uuid__:id});
  const add=o=>ref(objects.push(o)-1);
  function write(file,val){files[folder+'/'+file]=val instanceof Uint8Array?val:encoder.encode(JSON.stringify(val,null,2))}
  function sprite(n){
    if(images.has(n.png)){
      const cached=images.get(n.png);
      if(onSprite)onSprite(n,cached);
      return cached.frame;
    }
    const bytes=new Uint8Array(Buffer.from(n.png,'base64')), view=new DataView(bytes.buffer);
    const width=view.getUint32(16),height=view.getUint32(20);
    const name=String(images.size+1).padStart(3,'0')+'_'+safeName(n.name);
    const texture=uuid(),frame=uuid();
    write('textures/'+name+'.png',bytes);
    write('textures/'+name+'.png.meta',{ver:'2.3.7',uuid:texture,importer:'texture',type:'sprite',
      wrapMode:'clamp',filterMode:'bilinear',premultiplyAlpha:false,genMipmaps:false,packable:true,
      width,height,platformSettings:{},subMetas:{[name]:{ver:'1.0.6',uuid:frame,importer:'sprite-frame',
      rawTextureUuid:texture,trimType:'none',trimThreshold:1,rotated:false,offsetX:0,offsetY:0,
      trimX:0,trimY:0,width,height,rawWidth:width,rawHeight:height,borderTop:0,borderBottom:0,
      borderLeft:0,borderRight:0,subMetas:{}}}});
    const record={name,texture,frame,width,height};
    images.set(n.png,record);
    if(onSprite)onSprite(n,record);
    return frame;
  }
  add({__type__:'cc.Prefab',_name:folder,_objFlags:0,_native:'',data:ref(1),optimizationPolicy:0,asyncLoadAssets:false,readonly:false});
  function visit(n,parent,parentRef){
    const x=parent?n.x-parent.x+(n.w-parent.w)/2:0;
    const y=parent?parent.y-n.y+(parent.h-n.h)/2:0;
    const rgb=parseInt((n.kind==='text'?n.color:'#ffffff').slice(1),16);
    const node={__type__:'cc.Node',_name:n.name,_objFlags:0,_parent:parentRef,_children:[],_active:n.active!==false,
      _components:[],_prefab:null,_opacity:(n.alpha==null?255:n.alpha),_color:{__type__:'cc.Color',r:rgb>>16,g:(rgb>>8)&255,b:rgb&255,a:255},
      _contentSize:{__type__:'cc.Size',width:n.w,height:n.h},_anchorPoint:{__type__:'cc.Vec2',x:.5,y:.5},
      _trs:{__type__:'TypedArray',ctor:'Float64Array',array:[x,y,0,0,0,0,1,1,1,1]},
      _eulerAngles:{__type__:'cc.Vec3',x:0,y:0,z:0},_skewX:0,_skewY:0,_is3DNode:false,_groupIndex:0,groupIndex:0,_id:''};
    const id=add(node);
    function component(type,fields){
      node._components.push(add({__type__:'cc.'+type,_name:'',_objFlags:0,node:id,_enabled:true,_id:'',...fields}));
    }
    if(n.kind==='image')component('Sprite',{_materials:[asset('eca5d2f2-8ef6-41c2-bbe6-f9c79d09c432')],
      _srcBlendFactor:770,_dstBlendFactor:771,_spriteFrame:asset(sprite(n)),_type:0,_sizeMode:0,_isTrimmedMode:false});
    if(n.kind==='text')component('Label',{_materials:[asset('e02d87d4-e599-4d16-8001-e14891ac6506')],
      _srcBlendFactor:770,_dstBlendFactor:771,_string:n.text,'_N$string':n.text,_fontSize:n.size,
      _lineHeight:n.line,_enableWrapText:true,_isSystemFontUsed:true,'_N$horizontalAlign':(n.align==null?0:n.align),
      '_N$verticalAlign':(n.valign==null?0:n.valign),'_N$fontFamily':'Arial','_N$overflow':1,...(n.textMeta?P03.toLabel({...n,id:n.fid},id):{_enableBold:/bold/i.test(n.fontStyle||''),_enableItalic:/italic/i.test(n.fontStyle||''),'_N$fontFamily':n.fontFamily||'Arial'})});
    if(n.button)component('Button',{clickEvents:[],'_N$interactable':true,'_N$transition':0,transition:0,'_N$target':id});
    for(const c of n.children)if(!c.skip)node._children.push(visit(c,n,id));
    node._prefab=add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:uuid().split('-').join('').slice(0,22),sync:false});
    return id;
  }
  visit(root,null,null);
  write(folder+'.prefab',objects);
  write(folder+'.prefab.meta',{ver:'1.3.2',uuid:uuid(),importer:'prefab',optimizationPolicy:0,asyncLoadAssets:false,readonly:false,subMetas:{}});
  return files;
}

module.exports={validate,pack,safeName};
