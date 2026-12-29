'use strict';
const parser=exports;
let budget=48000000;
parser.initializeCanvas((w,h)=>new OffscreenCanvas(w,h),(w,h)=>{
  if(w>8192||h>8192||(budget-=w*h)<0)throw Error('图层像素过多，请拆分 PSD');
  return new ImageData(w,h);
});
const byte=v=>Math.max(0,Math.min(255,Math.round(v)));
function readEffects(layer,n,psd,warnings){
  const fx=layer.effects;
  if(!fx||fx.disabled)return;
  const pick=v=>(Array.isArray(v)?v:[v]).find(x=>x&&x.enabled!==false&&x.present!==false);
  const color=effect=>{
    const c=effect.color;
    return {r:byte(c.r),g:byte(c.g),b:byte(c.b),a:byte((effect.opacity??1)*255)};
  };
  const stroke=pick(fx.stroke),shadow=pick(fx.dropShadow);
  if(stroke?.color?.r!=null&&stroke.size?.value>0){
    n.outline={color:color(stroke),width:Math.min(128,stroke.size.value)};
  }
  if(shadow?.color?.r!=null){
    const angle=(shadow.useGlobalLight?psd.imageResources?.globalAngle??shadow.angle:shadow.angle)??120;
    const rad=angle*Math.PI/180,d=shadow.distance?.value||0;
    n.shadow={color:color(shadow),x:Math.round(-d*Math.cos(rad)),y:Math.round(-d*Math.sin(rad)),blur:Math.min(128,shadow.size?.value||0)};
  }
  if((stroke&&!n.outline)||(shadow&&!n.shadow))warnings.push(n.name+' · 非 RGB 文字效果请人工核对');
}
async function png(layer,rect,trim){
  const img=layer.imageData;
  if(!img)return;
  const {width:w,height:h,data}=img;
  rect.sourceSize={w,h};
  let visible=0
  for(let i=3;i<data.length;i+=4)if(data[i])visible++
  rect.visiblePixels=visible;rect.transparent=!visible
  if(!visible)rect.transparentSource=true
  let l=0,t=0,r=w,b=h;
  if(trim){
    l=w;t=h;r=b=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(!data[(y*w+x)*4+3])continue;
      l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1);
    }
    if(!r)return;
  }
  rect.trimEdges=[l,t,w-r,h-b];
  Object.assign(rect,{x:rect.x+l,y:rect.y+t,w:r-l,h:b-t});
  const canvas=new OffscreenCanvas(r-l,b-t);
  canvas.getContext('2d').putImageData(img,-l,-t);
  const blob=await canvas.convertToBlob({type:'image/png'});
  return new FileReaderSync().readAsDataURL(blob).split(',')[1];
}
async function convert(file,opt){
  if(file.size>512*1024*1024)throw Error('PSD 超过 512 MB');
  const buf=await file.arrayBuffer(),v=new DataView(buf);
  if(v.byteLength<26||v.getUint32(0)!==0x38425053||v.getUint16(4)!==1)throw Error('请使用标准 PSD 文件');
  if(v.getUint16(22)!==8||v.getUint16(24)!==3)throw Error('请在 Photoshop 转为 RGB、8 位/通道');
  const options={useImageData:true,skipThumbnail:true,skipLinkedFilesData:true};
  let psd;
  try{psd=parser.readPsd(buf,options)}
  catch(e){
    budget=48000000;
    psd=parser.readPsd(buf,{...options,skipCompositeImageData:true});
  }
  const warnings=[],ids=new Set(),name=file.name.replace(/\.psd$/i,'');
  let count=0,stable=true,total=0;
  async function visit(layer,depth){
    if(++count>3000||depth>64)throw Error('超过 3000 层或 64 级分组，请拆分');
    const label=layer.name||'Layer_'+count;
    const n={name:label,x:layer.left||0,y:layer.top||0,w:layer.right-layer.left,h:layer.bottom-layer.top,
      kind:'group',active:!layer.hidden,alpha:byte((layer.opacity??1)*255),children:[]};
    if(layer.id>0&&!ids.has(layer.id)){ids.add(layer.id);n.fid='psd:'+layer.id}
    else stable=false;
    if(layer.mask||layer.clipping||layer.vectorMask||layer.effects||!['normal','pass through',undefined].includes(layer.blendMode))
      warnings.push(label+' · 蒙版、混合或图层效果需核对');
    if(layer.children){
      for(const child of layer.children){
        const c=await visit(child,depth+1);
        if(c)n.children.push(c);
      }
      const a=layer.artboard?.rect;
      if(a)Object.assign(n,{psdBoard:true,x:a.left,y:a.top,w:a.right-a.left,h:a.bottom-a.top});
      else if(n.children.length){
        const cs=n.children;
        n.x=Math.min(...cs.map(c=>c.x));n.y=Math.min(...cs.map(c=>c.y));
        n.w=Math.max(...cs.map(c=>c.x+c.w))-n.x;n.h=Math.max(...cs.map(c=>c.y+c.h))-n.y;
      }
    }else if(layer.text&&(!opt.raster||!layer.imageData)){
      const t=layer.text,s={...t.style,...t.styleRuns?.[0]?.style},m=t.transform||[1,0,0,1];
      const scale=Math.hypot(m[2],m[3])||1;
      const size=Math.max(1,Math.round((s.fontSize||20)*scale)),color=s.fillColor||{};
      const align=({center:1,right:2})[t.paragraphStyle?.justification]||0;
      const text=t.text.replace(/\r\n?/g,'\n'),line=Math.max(size,Math.round(s.leading>0?s.leading*scale:size*1.2));
      const width=Math.max(n.w||1,Math.ceil(Math.max(...text.split('\n').map(row=>Array.from(row).reduce((w,c)=>w+(c.charCodeAt(0)>255?1:.58),0)))*size)+2);
      const height=Math.max(n.h||1,line*text.split('\n').length);
      n.x-=(width-(n.w||0))*align/2;n.y-=(height-(n.h||0))/2;
      Object.assign(n,{kind:'text',text,size,line,align,valign:1,w:width,h:height,
        color:'#'+['r','g','b'].map(k=>byte(color[k]??color.k??0).toString(16).padStart(2,'0')).join('')});
      readEffects(layer,n,psd,warnings);
      if(m[1]||m[2]||t.styleRuns?.length>1)warnings.push(label+' · 文字采用首段样式，请核对变换和换行');
    }else{
      if(layer.text&&opt.raster)n.psdRaster=true;
      const data=await png(layer,n,opt.trim);
      if(n.transparentSource)warnings.push(label+' · 源图透明，禁止增量覆盖')
      if(data){
        if((total+=data.length)>90*1024*1024)throw Error('图片包过大，请拆分后导入');
        n.kind='image';n.png=data;
      }else warnings.push(label+' · 无可见像素，保留空节点');
    }
    if(!(n.w>0&&n.h>0)){n.w=n.h=1;warnings.push(label+' · 空图层使用 1×1 占位')}
    if(opt.buttons&&/^(btn[_-]|button[_-]|按钮[_-])/i.test(label)&&n.kind!=='text')n.button=true;
    if(count%10===0)postMessage({progress:count});
    return n;
  }
  const root={kind:'group',name,x:0,y:0,w:psd.width,h:psd.height,children:[]};
  for(const layer of psd.children||[])root.children.push(await visit(layer,1));
  if(!root.children.length)throw Error('没有可编辑图层，请使用分层 PSD');
  PSD.init(root,warnings,opt,psd.imageResources?.gridAndGuidesInformation?.guides);
  if(stable){root.fid='psd:root';root.designSource='psd:'+name}
  else warnings.push('图层 ID 不完整，已禁用改稿同步，请另存新预制体');
  let composite;
  if(psd.imageData){
    try{composite=await png(psd,{},false)}catch(e){/* comparison is optional */}
  }
  if(!composite)warnings.push('无可用的 PSD 合成图，可在 Photoshop 启用最大兼容性后另存');
  return {version:1,root,warnings,composite};
}
self.onmessage=async({data})=>{
  try{postMessage({result:await convert(data.file,data.opt)})}
  catch(e){postMessage({error:e.message})}
};
