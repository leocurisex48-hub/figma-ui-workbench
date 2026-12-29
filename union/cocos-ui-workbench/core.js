'use strict';
const PSD=require('./psd');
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
    if(n.kind==='text'){
      for(const fx of [n.outline,n.shadow])if(fx&&(!fx.color||!['r','g','b','a'].every(k=>Number.isFinite(fx.color[k])&&fx.color[k]>=0&&fx.color[k]<=255)))throw Error('文字效果颜色异常');
      if(n.outline&&!(Number.isFinite(n.outline.width)&&n.outline.width>0&&n.outline.width<=128))throw Error('描边宽度异常');
      if(n.shadow&&(!['x','y','blur'].every(k=>Number.isFinite(n.shadow[k])&&Math.abs(n.shadow[k])<=8192)||n.shadow.blur<0))throw Error('阴影参数异常');
    }
    if(n.mask&&(n.kind!=='group'||n.emptySprite||n.projectFrame))throw Error('Mask 需要独立的普通节点');
    if(n.projectFrame&&(n.kind!=='group'||typeof n.projectFrame!=='string'||typeof n.projectPath!=='string'))throw Error('项目图片引用异常');
    for(const k of ['ax','ay','alpha'])if(n[k]!=null&&(!Number.isFinite(n[k])||n[k]<0||n[k]>(k==='alpha'?255:1)))throw Error('锚点或透明度无效');
    n.children.forEach(c=>visit(c,depth+1));
  }
  visit(data.root,0);
  return data.root;
}
function pack(root,output,onSprite,margin,sourceIds,manual=false){
  const source=root,manualRefs=manual&&root.fid&&!root.designSource?.startsWith("psd:")?new Map():null
  const plan=(root.psdRoot||PSD.hasLists(root))&&PSD.compile(root,margin);
  if(plan)root=plan.root;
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
    const ax=t=>t.ax==null ? 0.5 : t.ax,ay=t=>t.ay==null ? 0.5 : t.ay;
    const x=parent?n.x+n.w*ax(n)-parent.x-parent.w*ax(parent):0;
    const y=parent?parent.y+parent.h*(1-ay(parent))-n.y-n.h*(1-ay(n)):0;
    const rgb=parseInt((n.kind==='text'?n.color:'#ffffff').slice(1),16);
    const node={__type__:'cc.Node',_name:n.name,_objFlags:0,_parent:parentRef,_children:[],_active:n.active!==false,
      _components:[],_prefab:null,_opacity:(n.alpha==null?255:n.alpha),_color:{__type__:'cc.Color',r:rgb>>16,g:(rgb>>8)&255,b:rgb&255,a:255},
      _contentSize:{__type__:'cc.Size',width:n.w,height:n.h},_anchorPoint:{__type__:'cc.Vec2',x:ax(n),y:ay(n)},
      _trs:{__type__:'TypedArray',ctor:'Float64Array',array:[x,y,0,0,0,0,1,1,1,1]},
      _eulerAngles:{__type__:'cc.Vec3',x:0,y:0,z:0},_skewX:0,_skewY:0,_is3DNode:false,_groupIndex:0,groupIndex:0,_id:''};
    const id=add(node);if(plan)plan.refs.set(n,id);else if(manualRefs)manualRefs.set(n,id);
    function component(type,fields){
      node._components.push(add({__type__:'cc.'+type,_name:'',_objFlags:0,node:id,_enabled:true,_id:'',...fields}));
    }
    if(n.kind==='image'||n.emptySprite||n.projectFrame)component('Sprite',{_materials:[asset('eca5d2f2-8ef6-41c2-bbe6-f9c79d09c432')],
      _srcBlendFactor:770,_dstBlendFactor:771,_spriteFrame:n.projectFrame?asset(n.projectFrame):n.kind==='image'?asset(sprite(n)):null,_type:0,_sizeMode:0,_isTrimmedMode:false});
    if(n.blockInput)component('BlockInputEvents',{});
    if(n.mask)component('Mask',{_type:0,_inverted:false,_segments:64,_alphaThreshold:1});
    if(n.kind==='text')component('Label',{_materials:[asset('e02d87d4-e599-4d16-8001-e14891ac6506')],
      _srcBlendFactor:770,_dstBlendFactor:771,_string:n.text,'_N$string':n.text,_fontSize:n.size,
      _lineHeight:n.line,_enableWrapText:true,_isSystemFontUsed:true,'_N$horizontalAlign':(n.align==null?0:n.align),
      '_N$verticalAlign':(n.valign==null?0:n.valign),'_N$fontFamily':'Arial','_N$overflow':1});
    if(n.kind==='text'){
      const tint=c=>({__type__:'cc.Color',r:c.r,g:c.g,b:c.b,a:c.a});
      if(n.outline)component('LabelOutline',{_color:tint(n.outline.color),_width:n.outline.width});
      if(n.shadow)component('LabelShadow',{_color:tint(n.shadow.color),_offset:{__type__:'cc.Vec2',x:n.shadow.x,y:n.shadow.y},_blur:n.shadow.blur});
    }
    if(n.button)component('Button',{clickEvents:[],'_N$interactable':true,'_N$transition':0,transition:0,'_N$target':id});
    for(const c of n.children)if(!c.skip)node._children.push(visit(c,n,id));
    node._prefab=add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:uuid().split('-').join('').slice(0,22),sync:false});
    if(sourceIds)sourceIds.set(plan?plan.originals.get(n):n,objects[node._prefab.__id__].fileId);
    return id;
  }
  visit(root,null,null);
  if(plan)plan.bind(objects,add,PSD.scripts(write,uuid,encoder));
  if((plan||manualRefs)&&!root.psdRoot)require('./automation/style').bindLists(plan||{refs:manualRefs},objects,source,folder,write,uuid,encoder,PSD.classId,
    require('./automation/scope-plan'),require('fs').readFileSync(require('path').join(__dirname,'automation/scopes.txt'),'utf8'))
  if(plan)PSD.splitItems(plan,objects,folder,safeName,write,uuid);
  write(folder+'.prefab',objects);
  write(folder+'.prefab.meta',{ver:'1.3.2',uuid:uuid(),importer:'prefab',optimizationPolicy:0,asyncLoadAssets:false,readonly:false,subMetas:{}});
  return files;
}

module.exports={validate,pack,safeName};
