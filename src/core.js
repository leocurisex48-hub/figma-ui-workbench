'use strict';
const encoder=new TextEncoder();
const uuid=()=>crypto.randomUUID();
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
    const bytes=Uint8Array.from(atob(n.png),c=>c.charCodeAt(0)), view=new DataView(bytes.buffer);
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
      _components:[],_prefab:null,_opacity:n.alpha??255,_color:{__type__:'cc.Color',r:rgb>>16,g:(rgb>>8)&255,b:rgb&255,a:255},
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
      _lineHeight:n.line,_enableWrapText:true,_isSystemFontUsed:true,'_N$horizontalAlign':n.align??0,
      '_N$verticalAlign':n.valign??0,'_N$fontFamily':'Arial','_N$overflow':1});
    if(n.button)component('Button',{clickEvents:[],'_N$interactable':true,'_N$transition':0,transition:0,'_N$target':id});
    for(const c of n.children)if(!c.skip)node._children.push(visit(c,n,id));
    node._prefab=add({__type__:'cc.PrefabInfo',root:ref(1),asset:ref(0),fileId:uuid().replaceAll('-','').slice(0,22),sync:false});
    return id;
  }
  visit(root,null,null);
  write(folder+'.prefab',objects);
  write(folder+'.prefab.meta',{ver:'1.3.2',uuid:uuid(),importer:'prefab',optimizationPolicy:0,asyncLoadAssets:false,readonly:false,subMetas:{}});
  return files;
}
// ZIP store mode. UTF-8 paths; PNG data is already compressed.
function zip(files){
  const chunks=[],directory=[];
  let offset=0,total=0;
  const table=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n});
  const header=(len,fields)=>{
    const a=new Uint8Array(len),v=new DataView(a.buffer);
    for(const [pos,num,size] of fields)size===2?v.setUint16(pos,num,true):v.setUint32(pos,num,true);
    return a;
  };
  for(const [key,data] of Object.entries(files)){
    const name=encoder.encode(key);
    let crc=-1;
    for(const b of data)crc=(crc>>>8)^table[(crc^b)&255];
    const fields=[[4,20,2],[6,2048,2],[12,33,2],[14,~crc],[18,data.length],[22,data.length],[26,name.length,2]];
    chunks.push(header(30,[[0,0x04034b50],...fields]),name,data);
    directory.push(header(46,[[0,0x02014b50],[4,20,2],...fields.map(([p,n,s])=>[p+2,n,s]),[42,offset]]),name);
    offset+=30+name.length+data.length;
    total+=46+name.length;
  }
  const n=directory.length/2;
  return new Blob([...chunks,...directory,header(22,[[0,0x06054b50],[8,n,2],[10,n,2],[12,total],[16,offset]])],{type:'application/zip'});
}
if(typeof module!=='undefined')module.exports={validate,pack,zip,safeName};