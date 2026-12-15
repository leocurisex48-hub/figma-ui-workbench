const nodeMenu=$('nodeMenu');
function decorateRow(b,e){
  const n=e.n;
  if(!e.eye){
    e.eye=document.createElement('span');e.pin=document.createElement('span');
    b.firstChild.after(e.pin,e.eye);
    e.eye.onclick=ev=>{ev.stopPropagation();if(!e.locked)change(()=>{n.active=n.active===false;return n})};
    e.pin.onclick=ev=>{ev.stopPropagation();if(!e.parent?.locked)change(()=>{n.locked=!n.locked;return n})};
    b.oncontextmenu=ev=>{
      ev.preventDefault();
      if(!picked.has(n))select(e);
      nodeMenu.hidden=false;
      nodeMenu.style.left=Math.max(0,Math.min(ev.clientX,innerWidth-nodeMenu.offsetWidth))+'px';
      nodeMenu.style.top=Math.max(0,Math.min(ev.clientY,innerHeight-nodeMenu.offsetHeight))+'px';
    };
  }
  e.eye.title=n.active===false?'展示节点':'隐藏节点，导出时保留';
  e.eye.textContent=n.active===false?'○':'◉';
  e.pin.title=n.locked?'解锁':'锁定';
  e.pin.textContent=e.locked?'🔒':'◇';
  b.draggable=!!e.parent&&!e.locked;
  b.style.opacity=(e.hidden||e.inactive) ? 0.5 : 1;
  const query=$('findNode').value.trim().toLowerCase();
  b.hidden=query?!n.name.toLowerCase().includes(query):e.collapsed;
}
function containsLock(n){return n.locked||n.children.some(containsLock)}
function nodeAction(action){
  nodeMenu.hidden=true;
  if(!selected)return;
  const entries=layers.filter(e=>picked.has(e.n));
  const {n}=selected;
  if(action==='lock'){
    if(entries.some(e=>e.parent?.locked))return show('请先解锁父节点');
    const lock=!n.locked;
    return change(()=>{entries.forEach(e=>e.n.locked=lock);return n});
  }
  if(action==='collapse'||action==='expand'){
    folded=new WeakSet(action==='collapse'?layers.map(e=>e.n):[]);refresh();return;
  }
  if(action==='path'){
    const names=[];for(let e=selected;e;e=e.parent)names.unshift(e.n.name);
    const temp=document.createElement('textarea');document.body.append(temp);
    temp.value=names.join('/');temp.select();show(document.execCommand('copy')?'已复制 '+temp.value:temp.value);temp.remove();return;
  }
  if(entries.some(e=>e.locked))return show('请先解锁节点');
  if(action==='rename'){$('nodeName').focus();$('nodeName').select();return}
  if(action==='active'){
    const active=n.active===false;
    return change(()=>{entries.forEach(e=>e.n.active=active);return n});
  }
  if(action==='empty')return change(()=>{
    const child={name:'Node',kind:'group',children:[],x:n.x,y:n.y,w:n.w,h:n.h};
    n.children.push(child);return child;
  });
  if(entries.some(e=>!e.parent||containsLock(e.n)))return show('根节点或包含锁定节点，无法操作');
  const top=entries.filter(e=>{
    for(let p=e.parent;p;p=p.parent)if(picked.has(p.n))return false;
    return true;
  });
  change(()=>{
    let focus=top[0].parent.n;
    for(const e of action==='bottom'?top.slice().reverse():top){
      const list=e.parent.n.children,i=list.indexOf(e.n);
      if(action==='duplicate'){
        const copy=cloneTree(e.n);copy.name+=' Copy';
        each(copy,c=>{delete c.fid;delete c.sourceId;delete c.sources});
        list.splice(i+1,0,copy);focus=copy;
      }else{
        list.splice(i,1);
        if(action==='top'||action==='bottom'){
          if(action==='top')list.push(e.n);else list.unshift(e.n);
          focus=e.n;
        }
      }
    }
    return focus;
  });
}
for(const [key,label] of Object.entries({rename:'重命名',active:'显示 / 隐藏',lock:'锁定 / 解锁',duplicate:'复制节点',empty:'新建空节点',top:'置于最前',bottom:'置于最后',path:'复制节点路径',expand:'全部展开',collapse:'全部折叠',remove:'删除节点'})){
  const b=document.createElement('button');b.textContent=label;b.onclick=()=>nodeAction(key);nodeMenu.append(b);
}
document.addEventListener('pointerdown',e=>{if(!nodeMenu.contains(e.target))nodeMenu.hidden=true});
$('findNode').oninput=()=>{if(root)refresh()};
$('active').onchange=()=>nodeAction('active');
$('removeNode').onclick=()=>nodeAction('remove');
window.addEventListener('keydown',e=>{
  if(e.key==='Escape')nodeMenu.hidden=true;
  if(!selected||document.querySelector('dialog[open]')||e.target.matches('input,textarea,select'))return;
  const cmd=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
  const action=cmd?(e.shiftKey?{h:'active',l:'lock',n:'empty',g:'lift'}:{d:'duplicate',g:'group'})[key]:
    ({delete:'remove',backspace:'remove',enter:'rename'})[key];
  if(!action)return;
  e.preventDefault();
  if(action==='group'||action==='lift')$(action).click();else nodeAction(action);
});
