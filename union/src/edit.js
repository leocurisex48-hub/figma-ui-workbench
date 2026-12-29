// Keep project textures out of design packs and the generated texture directory.
const projectImages=new Map();
let imageRPC,gesture=null;
function imageKey(n){return JSON.stringify([n.projectFrame,n.projectPath])}
async function decodeProject(item){
  const img=new Image();img.src=item.src;await img.decode();return img;
}
function paintProjectImage(n,opacity,ctx){
  const key=imageKey(n);
  if(!projectImages.has(key)&&imageRPC){
    projectImages.set(key,null);
    imageRPC('getImage',{uuid:n.projectFrame,path:n.projectPath}).then(decodeProject).then(img=>{
      projectImages.set(key,img);showSize();draw();
    }).catch(err=>show('项目图片失效，请重新选择 · '+err.message));
  }
  const img=projectImages.get(key);
  if(img){ctx.save();ctx.globalAlpha=opacity;ctx.drawImage(img,n.x,n.y,n.w,n.h);ctx.restore()}
}
function setupProjectImages(rpc){imageRPC=rpc}
function handles(n){
  return ['nw','n','ne','e','se','s','sw','w'].map(dir=>({
    dir,x:n.x+n.w*(dir.includes('w')?0:dir.includes('e')?1:.5),
    y:n.y+n.h*(dir.includes('n')?0:dir.includes('s')?1:.5)
  }));
}
function editable(e){
  return e&&e.parent&&!e.hidden&&!e.inactive&&!e.locked&&!containsLock(e.n)&&picked.size===1;
}
function drawControls(scale){
  ctx.save();
  ctx.lineWidth=1.5/scale;ctx.strokeStyle='#7653ff';
  for(const e of layers){
    const n=e.n;
    if(!picked.has(n)||!e.parent||e.hidden||e.inactive)continue;
    ctx.strokeRect(n.x,n.y,n.w,n.h);
    if(editable(e)){
      ctx.fillStyle='#fff';
      for(const h of handles(n)){
        const size=7/scale;
        ctx.fillRect(h.x-size/2,h.y-size/2,size,size);ctx.strokeRect(h.x-size/2,h.y-size/2,size,size);
      }
    }
  }
  ctx.strokeStyle='#ec247c';ctx.lineWidth=1/scale;
  if(gesture){
    ctx.beginPath();
    for(const [k,v] of Object.entries(gesture.guides)){
      if(k==='x'){ctx.moveTo(v,root.y);ctx.lineTo(v,root.y+root.h)}
      else{ctx.moveTo(root.x,v);ctx.lineTo(root.x+root.w,v)}
    }
    ctx.stroke();
  }
  ctx.restore();
}
function pointerPoint(e){
  const r=canvas.getBoundingClientRect();
  return {x:root.x+(e.clientX-r.left)*root.w/r.width,y:root.y+(e.clientY-r.top)*root.h/r.height,unit:root.w/r.width};
}
function handleAt(p){
  if(!editable(selected))return;
  return handles(selected.n).find(h=>Math.max(Math.abs(h.x-p.x),Math.abs(h.y-p.y))<=5*p.unit);
}
function targets(e){
  const result={x:[],y:[]};
  for(const row of layers){
    if(row===e||row.hidden||row.inactive||(row!==e.parent&&row.parent!==e.parent))continue;
    const {x,y,w,h}=row.n;
    result.x.push(x,x+w/2,x+w);result.y.push(y,y+h/2,y+h);
  }
  return result;
}
canvas.onpointerdown=event=>{
  if(!root||event.button!==0||gesture)return;
  const p=pointerPoint(event),handle=handleAt(p);
  function inside(n){return n.x<=p.x&&p.x<=n.x+n.w&&n.y<=p.y&&p.y<=n.y+n.h}
  function visible(row){
    for(let parent=row.parent;parent;parent=parent.parent)if((parent.n.mask||root.psdRoot&&!parent.n.psdReview&&PSD.role(parent.n)==='scroll')&&!inside(parent.n))return false;
    return !row.hidden&&!row.inactive&&!row.locked&&inside(row.n);
  }
  if(!handle){
    const hit=event.altKey&&editable(selected)&&inside(selected.n)?selected:layers.slice().reverse().find(visible);
    if(!hit)return;
    reveal(hit);select(hit,event);hit.row.scrollIntoView({block:'nearest'});
  }
  if(!editable(selected)||event.shiftKey||event.ctrlKey||event.metaKey)return;
  const {x,y,w,h}=selected.n;
  if(canvas.hasPointerCapture&&event.isTrusted)canvas.setPointerCapture(event.pointerId);
  gesture={entry:selected,p,id:event.pointerId,box:{x,y,w,h},dir:handle?.dir||'',guides:{},targets:targets(selected)};
};
function snap(g,key,values,allow){
  let delta=0,best=4*g.p.unit;
  if(allow)for(const t of g.targets[key])for(const v of values){
    if(Math.abs(t-v)<best){delta=t-v;best=Math.abs(delta);g.guides[key]=t}
  }
  return delta;
}
canvas.onpointermove=event=>{
  if(!root)return;
  const p=pointerPoint(event),g=gesture;
  if(!g){const h=handleAt(p);canvas.style.cursor=h?h.dir+'-resize':'default';return}
  if(g.id!==event.pointerId)return;
  if(g.entry!==selected){gesture=null;return}
  const dx=p.x-g.p.x,dy=p.y-g.p.y;
  if(!g.before&&Math.hypot(dx,dy)<2*g.p.unit)return;
  if(!g.before)g.before=snapshot();
  g.guides={};
  const {dir,box:b}=g,n=g.entry.n,allow=$('snapEnabled').checked&&!event.altKey;
  let {x,y,w,h}=b;
  if(!dir){
    x+=dx;y+=dy;
    x+=snap(g,'x',[x,x+w/2,x+w],allow);
    y+=snap(g,'y',[y,y+h/2,y+h],allow);
  }else{
    const west=dir.includes('w'),north=dir.includes('n');
    const horizontal=west||dir.includes('e'),vertical=north||dir.includes('s');
    const ratio=event.shiftKey||$('aspect').checked;
    if(horizontal)w=Math.max(1,w+(west?-1:1)*(dx+snap(g,'x',[x+(west?0:w)+dx],allow)));
    if(vertical)h=Math.max(1,h+(north?-1:1)*(dy+snap(g,'y',[y+(north?0:h)+dy],allow)));
    if(ratio){
      if(horizontal&&(!vertical||Math.abs(w/b.w-1)>=Math.abs(h/b.h-1))){h=w*b.h/b.w;delete g.guides.y}
      else{w=h*b.w/b.h;delete g.guides.x}
    }
    if(west)x+=b.w-w;else if(!horizontal)x+=(b.w-w)/2;
    if(north)y+=b.h-h;else if(!vertical)y+=(b.h-h)/2;
  }
  const ox=pivotX(n),oy=pivotY(n);
  Object.assign(n,{x,y,w,h});
  const sx=pivotX(n)-ox,sy=pivotY(n)-oy;
  n.children.forEach(c=>translateTree(c,sx,sy));
  inspectGeometry();showSize();draw();
};
function finishGesture(cancel){
  const g=gesture;if(!g)return;
  gesture=null;
  if(!g.before)return draw();
  if(cancel){root=g.before.tree;return rebuild(g.before.index)}
  each(g.entry.n,c=>c.manualRect=true);
  undoStack.push(g.before);if(undoStack.length>30)undoStack.shift();redoStack=[];refresh();
}
canvas.onpointerup=e=>{if(gesture?.id===e.pointerId)finishGesture(false)};
canvas.onpointercancel=canvas.onlostpointercapture=()=>finishGesture(true);
window.addEventListener('keydown',e=>{if(e.key==='Escape')finishGesture(true)});
