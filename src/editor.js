// Layout coordinates stay absolute until pack() computes parent-relative positions.
let folded=new WeakSet(),original, picked=new Set(), anchor, undoStack=[], redoStack=[], cache=new Map(), dragged;
const cloneTree=n=>({...n,children:n.children.map(cloneTree)});
function each(n,fn,depth=0){
  fn(n,depth);
  for(const child of n.children)each(child,fn,depth+1);
}
function unpackEditor(data){
  if(!data?.textures)return data;
  if(!Array.isArray(data.textures))throw Error('设计包资源表无效');
  const expand=(key,value)=>key==='png'&&Number.isInteger(value)?data.textures[value]:value;
  return JSON.parse(JSON.stringify(data),expand);
}
function saveTrees(){
  const ids=new Map();
  function compact(n){
    const copy={...n,children:n.children.map(compact)};
    if(n.kind==='image'){
      if(!ids.has(n.png))ids.set(n.png,ids.size);
      copy.png=ids.get(n.png);
    }
    return copy;
  }
  return {root:compact(root),original:compact(original),textures:[...ids.keys()]};
}
function startEditor(data,images){
  cache=images;$('findNode').value='';
  if(!data.original)layers.forEach(({n},i)=>n.sourceId=i);
  original=cloneTree(data.original||root);
  picked.clear();anchor=null;undoStack=[];redoStack=[];
  const raw=$('raw');raw.replaceChildren();
  const rawRows=[];
  each(original,(n,d)=>{
    const b=document.createElement('button');
    b.style.paddingLeft=6+d*13+'px';
    const icon=document.createElement('span');
    icon.textContent=n.children.length?'▾':n.kind==='text'?'T':'◇';
    b.append(icon,n.name);rawRows.push({b,d,icon,n});
    if(n.children.length)icon.onclick=event=>{
      event.stopPropagation();toggleFold(n);
      let max=Infinity;
      for(const row of rawRows){
        row.b.hidden=row.d>max;
        if(!row.b.hidden)max=folded.has(row.n)?row.d:Infinity;
        if(row.n.children.length)row.icon.textContent=folded.has(row.n)?'▸':'▾';
      }
    };
    b.title=n.name;
    b.onclick=()=>{
      const match=layers.find(e=>e.n.sourceId===n.sourceId||e.n.sources?.includes(n.sourceId));
      if(!match){show('此容器已移除，可通过撤销或还原原稿恢复');return}
      reveal(match);select(match);$('tree').children[layers.indexOf(match)].scrollIntoView({block:'nearest'});
    };
    raw.append(b);
  });
  $('rawCount').textContent=' · '+raw.children.length;
}
function choose(e,event){
  if(event?.shiftKey&&layers.includes(anchor)){
    const a=layers.indexOf(anchor),b=layers.indexOf(e);
    picked=new Set(layers.slice(Math.min(a,b),Math.max(a,b)+1).filter(v=>!v.row.hidden).map(v=>v.n));
  }else{
    if(event?.ctrlKey||event?.metaKey){
      if(picked.has(e.n)&&picked.size>1)picked.delete(e.n);else picked.add(e.n);
      if(!picked.has(e.n))e=layers.find(v=>picked.has(v.n));
    }else picked=new Set([e.n]);
    anchor=e;
  }
  return e;
}
function updateTools(count){
  $('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length;
  $('merge').disabled=picked.size<2;
  $('lift').disabled=picked.size!==1||selected.n===root||selected.n.kind!=='group';
  const linked=new Set([...picked].flatMap(n=>n.sources||[n.sourceId]));
  Array.from($('raw').children).forEach((b,i)=>b.classList.toggle('on',linked.has(i)));
  show('已选 '+picked.size+' 层 · 导出 '+count+' 个节点');
}
function metrics(){
  const visible=layers.filter(e=>!e.hidden);
  return '\n最大深度 '+Math.max(...visible.map(e=>e.depth+1))+' 层　按钮 '+visible.filter(e=>e.n.button).length+' 个';
}
function snapshot(){return {tree:cloneTree(root),index:layers.indexOf(selected)}}
function record(){
  undoStack.push(snapshot());if(undoStack.length>30)undoStack.shift();redoStack=[];
}
function rebuild(focus){
  validate({version:1,root});
  layers=[];
  function walk(n,parent,depth){
    const e={n,parent,depth,img:n.kind==='image'?cache.get(n.png):undefined};
    layers.push(e);n.children.forEach(c=>walk(c,e,depth+1));
  }
  walk(root,null,0);
  const entry=layers.find(e=>e.n===focus)||layers[focus]||layers[0];
  reveal(entry);select(entry);
}
function change(action){
  record();
  try{rebuild(action())}
  catch(e){const old=undoStack.pop();root=old.tree;rebuild(old.index);show(e.message)}
}
function travel(from,to){
  if(!from.length)return;
  to.push(snapshot());const state=from.pop();root=state.tree;rebuild(state.index);
}
$('undo').onclick=()=>travel(undoStack,redoStack);
$('redo').onclick=()=>travel(redoStack,undoStack);
for(const id of ['nodeName','copy','font','btn','omit']){
  const el=$(id),event=el.type==='checkbox'||id==='font'?'onchange':'oninput',handler=el[event];
  el[event]=e=>{record();handler(e);$('undo').disabled=false;$('redo').disabled=true};
}
window.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.matches('input,textarea,select')||!(e.ctrlKey||e.metaKey))return;
  if(['z','y'].includes(e.key.toLowerCase())){
    e.preventDefault();$(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo').click();
  }
});
function bindRow(b,e){
  e.collapsed=!!e.parent&&(e.parent.collapsed||folded.has(e.parent.n));
  b.hidden=e.collapsed;
  if(e.n.children.length){
    const arrow=b.firstChild;
    arrow.textContent=folded.has(e.n)?'▸':'▾';
    arrow.onclick=event=>{event.stopPropagation();toggleFold(e.n);refresh()};
  }
  b.onclick=event=>select(e,event);b.draggable=!!e.parent;
  b.ondragstart=event=>{dragged=e;event.dataTransfer.setData('text/plain',e.n.name)};
  const clear=()=>b.classList.remove('before','after','inside');
  const zone=event=>{
    const r=b.getBoundingClientRect(),pos=(event.clientY-r.top)/r.height;
    return !e.parent?'inside':pos<.28?'before':pos>.72?'after':'inside';
  };
  b.ondragend=()=>{dragged=null;clear()};
  b.ondragleave=clear;
  b.ondragover=event=>{if(dragged){event.preventDefault();clear();b.classList.add(zone(event))}};
  b.ondrop=event=>{
    if(!dragged)return;
    event.preventDefault();event.stopPropagation();clear();
    move(dragged,e,zone(event));dragged=null;
  };
}
function move(a,b,zone){
  if(!a.parent||a===b||a.locked||containsLock(a.n)||b.locked)return;
  const dest=zone==='inside'?b:b.parent;
  if(!dest)return;
  for(let p=dest;p;p=p.parent)if(p===a)return show('不能把父节点移入自己的子树');
  change(()=>{
    const src=a.parent.n.children,arr=dest.n.children;
    src.splice(src.indexOf(a.n),1);
    const at=zone==='inside'?arr.length:arr.indexOf(b.n)+Number(zone==='after');
    arr.splice(at,0,a.n);return a.n;
  });
}
function siblings(){
  const entries=layers.filter(e=>picked.has(e.n)),parent=entries[0].parent;
  if(!parent||entries.some(e=>e.parent!==parent||e.hidden||e.locked||e.inactive||containsLock(e.n)))return;
  const list=parent.n.children,start=list.indexOf(entries[0].n);
  if(entries.some((e,i)=>list[start+i]!==e.n))return;
  return {list,start,nodes:entries.map(e=>e.n)};
}
function bounds(nodes){
  const x=Math.min(...nodes.map(n=>n.x)),y=Math.min(...nodes.map(n=>n.y));
  return {x,y,w:Math.max(...nodes.map(n=>n.x+n.w))-x,h:Math.max(...nodes.map(n=>n.y+n.h))-y};
}
$('group').onclick=()=>{
  const set=siblings();
  if(!set)return show('请选中同一父层下连续的可见节点，不含根节点');
  change(()=>{
    const {nodes,list,start}=set;
    const group={name:'Group',kind:'group',...bounds(nodes),children:nodes};
    list.splice(start,nodes.length,group);return group;
  });
};
$('lift').onclick=()=>{
  const {n,parent}=selected;
  if(!parent||n.kind!=='group'||n.button||selected.hidden||selected.inactive||selected.locked||containsLock(n))return show('只可解除可见的普通分组');
  change(()=>{
    const list=parent.n.children;
    list.splice(list.indexOf(n),1,...n.children);return n.children[0]||parent.n;
  });
};
function confirmPlan(title,details,apply){
  $('planTitle').textContent=title;$('details').textContent=details;
  $('applyPlan').hidden=!apply;
  $('applyPlan').onclick=()=>{$('plan').close();apply()};
  $('cancelPlan').textContent=apply?'取消':'关闭';
  $('cancelPlan').onclick=()=>$('plan').close();$('plan').showModal();
}
$('restore').onclick=()=>confirmPlan('还原原稿','用首次载入的结构和属性替换当前导出树。此操作可撤销。',()=>change(()=>{root=cloneTree(original);return root}));
$('optimize').onclick=()=>{
  const candidates=new Set();
  for(const e of layers){
    const n=e.n;
    if(!e.parent||e.hidden||e.inactive||e.locked||containsLock(n)||n.kind!=='group'||n.button||n.children.length>1||n.children.some(c=>c.skip))continue;
    if(/mask|scroll|layout|widget|list|item|anim|slot|按钮|列表|动画|挂点|遮罩/i.test(n.name))continue;
    if(!/^(group|frame|组|画框|容器|分组)([ _-]*\d+)?$/i.test(n.name.trim()))continue;
    candidates.add(n);
  }
  if(!candidates.size)return confirmPlan('结构检查完成','没有可精简的通用容器。可手动选择连续静态图片合并切图。');
  const count=layers.filter(e=>!e.hidden).length;
  const summary='导出节点 '+count+' → '+(count-candidates.size)+'。仅移除下列通用空容器或单子层通用分组，保留原坐标和顺序。请确认它们不是业务挂点。\n\n';
  confirmPlan('智能优化 · '+candidates.size+' 项',summary+[...candidates].map(n=>'• '+n.name).join('\n'),()=>change(()=>{
    function reduce(n){
      if(!n.children.length)return candidates.has(n)?[]:[n];
      n.children=n.children.flatMap(reduce);
      return candidates.has(n)?n.children:[n];
    }
    reduce(root);return root;
  }));
};
$('merge').onclick=()=>{
  const set=siblings();
  if(!set||set.nodes.length<2)return show('请选同一父层下连续的可见图片，避免改变遮挡顺序');
  const {nodes,list,start}=set,parts=[];
  nodes.forEach(n=>each(n,c=>parts.push(c)));
  if(parts.some(n=>n.button||n.skip||n.active===false||n.kind==='text'))return show('合并仅限静态图，请移出文字、按钮及排除项');
  const pics=parts.filter(n=>n.kind==='image');
  if(pics.length<2)return show('至少需要两张图片');
  const box=bounds(pics),w=Math.ceil(box.w),h=Math.ceil(box.h);
  if(w>4096||h>4096)return show('合图超过 4096 像素，请缩小范围');
  const area=pics.reduce((s,n)=>s+n.w*n.h,0);
  const note=w*h>area*1.5?'\n注意：合图面积明显增大，建议分开导出。':'';
  confirmPlan('合并切图',parts.length+' 个节点 → 1 张 PNG · '+w+' × '+h+'\nRGBA 像素占用约 '+(w*h/262144).toFixed(2)+' MiB（不含图集与压缩）。合并后可撤销。'+note+'\n\n'+pics.map(n=>n.name).join('\n'),()=>{
    change(()=>{
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const g=c.getContext('2d');g.scale(w/box.w,h/box.h);
      for(const n of pics)g.drawImage(cache.get(n.png),n.x-box.x,n.y-box.y,n.w,n.h);
      const png=c.toDataURL('image/png').split(',')[1];
      if(!png)throw Error('图片生成失败');
      cache.set(png,c);
      const stable=pics.map(n=>n.fid);
      const merged={...box,fid:stable.every(Boolean)?'merged:'+JSON.stringify(stable):undefined,kind:'image',name:nodes[0].name+'_merged',png,children:[],
        sources:parts.flatMap(n=>n.sources||[n.sourceId]).filter(Number.isInteger)};
      list.splice(start,nodes.length,merged);return merged;
    });
  });
};
function toggleFold(n){if(folded.has(n))folded.delete(n);else folded.add(n)}
function reveal(e){for(let p=e.parent;p;p=p.parent)folded.delete(p.n)}
function practice(){
  const data=demo(),card=data.root;
  const group={name:'Frame 24',kind:'group',x:45,y:60,w:300,h:80,children:[]};
  const star=bitmap(28,28,c=>{
    c.fillStyle='#fff6b3';c.fill(new Path2D('M14 0L17 11L28 14L17 17L14 28L11 17L0 14L11 11Z'));
  });
  for(let i=0;i<3;i++)group.children.push({name:'Star '+(i+1),kind:'image',png:star,x:180+i*35,y:47+i%2*20,w:28,h:28,children:[]});
  card.children.splice(1,0,{...group,name:'Group 12',children:[group]});
  return data;
}
$('practice').onclick=async()=>{
  await load(practice());
  show('练习 · 在右侧点 Star 1，按住 Shift 点 Star 3，再点击合并切图。');
};
