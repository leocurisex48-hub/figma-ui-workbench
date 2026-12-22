let originalPSD=null,pixelMode=false;
const fxColor=c=>'rgba('+[c.r,c.g,c.b,c.a/255].join(',')+')';
function renderLine(c,n,line,x,y){
  c.save();
  if(n.shadow){
    c.shadowColor=fxColor(n.shadow.color);
    const scale=Math.abs(c.getTransform().a);
    c.shadowOffsetX=n.shadow.x*scale;c.shadowOffsetY=-n.shadow.y*scale;c.shadowBlur=n.shadow.blur*scale;
  }
  if(n.outline){
    c.lineJoin='round';c.strokeStyle=fxColor(n.outline.color);c.lineWidth=n.outline.width*2;
    c.strokeText(line,x,y);c.shadowColor='transparent';
  }
  c.fillText(line,x,y);c.restore();
}
function showSize(){
  const n=selected.n,img=selected.img||projectImages.get(imageKey(n));
  const source=n.sourceSize;
  const lines=['节点 '+Number(n.w.toFixed(2))+' × '+Number(n.h.toFixed(2))];
  if(source)lines.unshift('PSD 图层 '+source.w+' × '+source.h);
  if(img)lines.push('图片 '+img.width+' × '+img.height);
  if(n.trimEdges)lines.push('裁边（左上右下） '+n.trimEdges.join(' / ')+' px');
  if(n.kind==='text'&&n.outline)lines.push('描边 '+n.outline.width+' px');
  if(n.kind==='text'&&n.shadow)lines.push('阴影偏移 '+n.shadow.x+' / '+n.shadow.y);
  $('sourceSize').textContent=lines.join('\n');
  $('isolate').disabled=!img&&n.kind!=='text'&&!n.children.length;
}
function comparePaint(){
  const a=Number($('mixPSD').value);
  if(originalPSD&&a){
    ctx.save();ctx.globalAlpha=a/100;ctx.drawImage(originalPSD,root.x,root.y);ctx.restore();
  }
  if(a===0)drawControls(pixelMode?1:Math.min($('stage').clientWidth/root.w,$('stage').clientHeight/root.h,1)*zoom);
}
function setMix(value){
  $('mixPSD').value=value;$('mixValue').textContent=value?('原稿 '+value+'%'):'工作台';
  canvas.style.pointerEvents=value?'none':'auto';
  if(root)draw();
}
$('mixPSD').oninput=e=>setMix(+e.target.value);
$('comparePSD').onclick=()=>setMix(+$('mixPSD').value?0:100);
$('actualSize').onclick=()=>{pixelMode=true;draw();canvas.scrollIntoView({block:'nearest',inline:'nearest'});
  const b=$('stage'),n=selected.n;
  b.scrollLeft=n.x-root.x+n.w/2-b.clientWidth/2;b.scrollTop=n.y-root.y+n.h/2-b.clientHeight/2;
};
function soloRows(entry){
  const included=new Set();each(entry.n,c=>included.add(c));
  return layers.filter(e=>included.has(e.n));
}
$('isolate').onclick=()=>{
  const n=selected.n,img=selected.img||projectImages.get(imageKey(n));
  const c=$('singleCanvas'),raw=img&&!n.children.length;
  const w=raw?img.width:n.w,h=raw?img.height:n.h;
  const scale=Math.min(1,4096/w,4096/h);
  c.width=Math.ceil(w*scale);c.height=Math.ceil(h*scale);
  const g=c.getContext('2d');g.scale(scale,scale);
  if(raw)g.drawImage(img,0,0);
  else{
    g.translate(-n.x,-n.y);
    for(const entry of soloRows(selected))if(entry===selected||(!entry.hidden&&!entry.inactive))paintLayer(entry,g,true);
  }
  $('singleName').textContent=n.name+' · '+w+' × '+h+(scale<1?' · 缩略预览':' · 100%');
  $('singleDialog').showModal();
};
function coverage(entry){
  const n=entry.n,scale=Math.min(1,512/n.w,512/n.h);
  const c=document.createElement('canvas');c.width=Math.ceil(n.w*scale);c.height=Math.ceil(n.h*scale);
  const g=c.getContext('2d',{willReadFrequently:true});
  g.setTransform(scale,0,0,scale,-n.x*scale,-n.y*scale);
  const own=soloRows(entry),rows=new Set(own);
  for(const item of own)if(!item.hidden&&!item.inactive)paintLayer(item,g);
  const pixels=()=>g.getImageData(0,0,c.width,c.height).data;
  const target=pixels(),hits=[];let total=0;
  for(let i=3;i<target.length;i+=4)if(target[i])total++;
  if(!total)return hits;
  for(const e of layers.slice(layers.indexOf(entry)+1)){
    const m=e.n;
    if(rows.has(e)||e.hidden||e.inactive||(!e.img&&!m.projectFrame&&m.kind!=='text')||
      m.x>=n.x+n.w||m.y>=n.y+n.h||m.x+m.w<=n.x||m.y+m.h<=n.y)continue;
    g.save();g.resetTransform();g.clearRect(0,0,c.width,c.height);g.restore();
    paintLayer(e,g);
    const overlay=pixels();let count=0;
    for(let i=3;i<target.length;i+=4)if(target[i]&&overlay[i])count++;
    if(count)hits.push({e,percent:100*count/total});
  }
  return hits;
}
$('occlusion').onclick=()=>{
  const list=$('overlaps');list.replaceChildren();
  const hits=coverage(selected);
  $('overlapInfo').textContent=selected.n.name+' · '+(hits.length?'前方图层与可见像素重叠比例（含半透明，近似值）':'未检测到前方图层重叠，请检查隐藏状态、父遮罩或画布边界。');
  for(const {e,percent} of hits){
    const b=document.createElement('button');b.textContent=e.n.name+' · '+percent.toFixed(1)+'%　定位';
    b.onclick=()=>{$('coverageDialog').close();reveal(e);select(e);e.row.scrollIntoView({block:'nearest'})};list.append(b);
  }
  $('coverageDialog').showModal();
};
