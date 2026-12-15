const $=id=>document.getElementById(id);
const canvas=$('view'),ctx=canvas.getContext('2d');
let root,selected,layers=[],zoom=1,serial=0;
function bitmap(w,h,paint){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  paint(c.getContext('2d'));return c.toDataURL().split(',')[1];
}
function rounded(c,w,h,r){
  c.moveTo(r,0);c.arcTo(w,0,w,h,r);c.arcTo(w,h,0,h,r);
  c.arcTo(0,h,0,0,r);c.arcTo(0,0,w,0,r);c.closePath();
}
function demo(){
  const group=(name,x,y,w,h)=>({kind:'group',name,x,y,w,h,children:[]});
  const image=(name,x,y,w,h,paint)=>({...group(name,x,y,w,h),kind:'image',png:bitmap(w,h,paint)});
  const text=(name,x,y,w,h,content,size,color)=>({...group(name,x,y,w,h),kind:'text',size,line:size*1.25,text:content,color,align:1,valign:1});
  const card=group('IslandReward',0,0,420,504);
  card.children.push(image('Card',0,0,420,504,c=>{
    c.beginPath();rounded(c,420,504,26);c.clip();c.fillStyle='#fffdf9';c.fillRect(0,0,420,504);
    const sky=c.createLinearGradient(0,0,0,230);sky.addColorStop(0,'#8796ed');sky.addColorStop(1,'#ffccab');c.fillStyle=sky;c.fillRect(0,0,420,245);
    const circle=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill()};
    circle(245,135,63,'#fff4ca');for(let i=0;i<26;i++)circle((i*157)%420,(i*39)%116,1+i%2,'#fff9e6');
    const shape=(path,color)=>{c.fillStyle=color;c.fill(new Path2D(path))};
    shape('M0 130L65 99L126 149L158 138L235 188H0Z M300 178L380 106L420 120V190H300Z','#947da9');
    c.fillStyle='#5e80c4';c.fillRect(0,177,420,72);
    for(let i=0;i<20;i++){c.fillStyle='#ffdfae';c.fillRect(214+i*17%40,180+i*3,9+i%4*4,1.5)}
    shape('M0 190 Q78 129 166 177 L231 235H0Z','#41437d');
    shape('M98 167L109 76H132L145 167Z','#fff5db');
    shape('M101 132L104 110H137L140 132Z M96 73L120 50L145 73Z','#ec7667');
    c.fillStyle='#3c3865';c.fillRect(104,73,33,24);c.fillStyle='#ffd471';c.fillRect(111,75,18,17);
    shape('M0 217 Q91 197 188 232 T420 207 V260H0Z','#fffdf9');
  }),text('Subtitle',40,266,340,22,'D A I L Y   R E W A R D',13,'#8867cd'),
    text('Title',30,299,360,48,'海岛签到礼',32,'#302952'),
    text('Description',25,354,370,26,'今日奖励已送达，记得来领取',16,'#706987'));
  const button=image('Claim',46,410,328,60,c=>{c.fillStyle='#6545d9';c.beginPath();rounded(c,328,60,17);c.fill()});
  button.button=true;button.children.push(text('Label',46,410,328,60,'领取奖励',19,'#ffffff'));card.children.push(button);
  return {version:1,root:card};
}
function show(msg){$('note').textContent=msg}
async function load(data,isDemo=false,signal){
  data=unpackEditor(data);
  const seq=++serial, next=validate(data),list=[],images=new Map();
  function walk(n,parent,depth){
    const entry={n,parent,depth};list.push(entry);
    if(n.kind==='fill'){
      n.png=bitmap(2,2,c=>{const [r,g,b,a]=n.rgba;c.fillStyle='rgba('+[r*255,g*255,b*255,a].join(',')+')';c.fillRect(0,0,2,2)});
      n.kind='image';
    }
    if(n.kind==='image'){
      if(!images.has(n.png)){
        images.set(n.png,new Image());
      }
      entry.img=images.get(n.png);
    }
    n.skip=depth>0 && n.skip===true;n.button=!!n.button;
    for(const c of n.children)walk(c,entry,depth+1);
  }
  if(data.original){
    validate({version:1,root:data.original});
    walk(data.original,null,0);
    list.length=0;
  }
  walk(next,null,0);
  const pending=images.entries();
  let decoded=0;
  async function decode(){
    for(const [png,img] of pending){
      if(seq!==serial||signal?.aborted)return;
      img.src='data:image/png;base64,'+png;
      await img.decode();
      if(++decoded%32===0)show('解码图片 '+decoded+' / '+images.size);
    }
  }
  await Promise.all(Array.from({length:6},decode));
  if(seq!==serial||signal?.aborted)return;
  root=next;layers=list;zoom=1;startEditor(data,images);
  $('output').value=safeName(typeof data.output==='string'?data.output:root.name);$('title').textContent=isDemo?'示例 · 海岛签到礼':root.name;
  $('size').textContent=Math.round(root.w)+' × '+Math.round(root.h);
  $('warn').textContent=Array.isArray(data.warnings)?data.warnings.join('\n'):'';
  select(layers[0]);show(isDemo?'已载入内置示例，可直接试导出':'设计包已载入');
}
function select(e,event){
  e=choose(e,event);
  selected=e;const n=e.n;
  $('nodeName').value=n.name;$('badge').textContent={image:'Sprite',text:'Label',group:'Node'}[n.kind];
  $('btn').checked=n.button;$('omit').checked=n.skip;$('omit').disabled=n===root;
  $('textBox').hidden=n.kind!=='text';$('copy').value=n.text||'';$('font').value=n.size||16;
  $('dims').replaceChildren(...['x','y','w','h'].map(k=>{
    const s=document.createElement('span');s.textContent=k.toUpperCase()+'　'+Math.round(n[k]);return s;
  }));
  refresh();
}
function refresh(){
  const tree=$('tree');
  const reuse=tree.childElementCount===layers.length&&layers.every((e,i)=>e.row===tree.children[i]);
  if(!reuse)tree.replaceChildren();
  const unique=new Set();let sprites=0,count=0;
  for(const e of layers){
    const n=e.n;e.hidden=n.skip||!!e.parent?.hidden;
    e.inactive=n.active===false||!!e.parent?.inactive;
    e.locked=!!n.locked||!!e.parent?.locked;
    const b=reuse?e.row:document.createElement('button');b.style.paddingLeft=8+e.depth*14+'px';
    b.className=picked.has(n)?'on':'';b.style.opacity=e.hidden?.45:1;
    if(reuse){
      e.collapsed=!!e.parent&&(e.parent.collapsed||folded.has(e.parent.n));b.hidden=e.collapsed;
      b.lastChild.textContent=b.title=n.name;
      b.firstChild.textContent=n.children.length?(folded.has(n)?'▸':'▾'):n.button?'◈':n.kind==='text'?'T':'▧';
    }else{
    const icon=document.createElement('span');icon.textContent=n.button?'◈':({group:'▾',image:'▧',text:'T'})[n.kind];
    b.append(icon,n.name);b.title=n.name;bindRow(b,e);tree.append(b);e.row=b;
    }
    decorateRow(b,e);
    if(!e.hidden){count++;if(e.img){sprites++;unique.add(n.png)}}
  }
  $('active').checked=selected.n.active!==false;
  for(const id of ['active','btn','nodeName','font','copy','omit'])$(id).disabled=selected.locked||(id==='omit'&&selected.n===root);
  updateTools(count);
  $('count').textContent=' · '+count;$('stats').textContent=unique.size+' 张图片　'+(sprites-unique.size)+' 次复用'+metrics();draw();
}
function draw(){
  if(!root)return;
  const box=$('stage'),scale=Math.min(box.clientWidth/root.w,box.clientHeight/root.h,1)*zoom;
  const w=root.w*scale,h=root.h*scale,d=Math.min(devicePixelRatio,2,4096/Math.max(w,h));
  canvas.width=Math.ceil(w*d);canvas.height=Math.ceil(h*d);canvas.style.width=w+'px';canvas.style.height=h+'px';
  $('ratio').textContent=Math.round(scale*100)+'%';
  ctx.scale(scale*d,scale*d);ctx.translate(-root.x,-root.y);
  for(const e of layers){
    if(e.hidden||e.inactive)continue;
    const n=e.n;
    if(e.img)ctx.drawImage(e.img,n.x,n.y,n.w,n.h);
    if(n.kind==='text'){
      ctx.save();ctx.beginPath();ctx.rect(n.x,n.y,n.w,n.h);ctx.clip();
      ctx.fillStyle=n.color;ctx.globalAlpha=(n.alpha??255)/255;ctx.font=n.size+'px Arial, sans-serif';
      ctx.textBaseline='middle';ctx.textAlign=['left','center','right'][n.align||0];
      const lines=[];
      for(const row of n.text.split('\n')){
        let line='';
        for(const ch of row){if(line&&ctx.measureText(line+ch).width>n.w){lines.push(line);line=''}line+=ch}
        lines.push(line);
      }
      lines.forEach((line,i)=>ctx.fillText(line,n.x+n.w*(n.align||0)/2,n.y+(n.h-n.line*lines.length)*(n.valign||0)/2+(i+.5)*n.line));ctx.restore();
    }
  }
  for(const {n,hidden,inactive} of layers)if(picked.has(n)&&n!==root&&!hidden&&!inactive){ctx.lineWidth=1.5/scale;ctx.strokeStyle='#7952ff';ctx.strokeRect(n.x,n.y,n.w,n.h)}
}
canvas.onclick=event=>{
  const r=canvas.getBoundingClientRect(),x=root.x+event.offsetX*root.w/r.width,y=root.y+event.offsetY*root.h/r.height;
  const hit=layers.slice().reverse().find(({hidden,n,inactive,locked})=>!hidden&&!inactive&&!locked&&n.x<=x&&x<=n.x+n.w&&n.y<=y&&y<=n.y+n.h);
  if(hit){
    reveal(hit);select(hit,event);
    $('tree').children[layers.indexOf(hit)].scrollIntoView({block:'nearest'});
  }
};
$('nodeName').oninput=e=>{selected.n.name=e.target.value;refresh()};
$('copy').oninput=e=>{selected.n.text=e.target.value;draw()};
$('font').onchange=e=>{const n=selected.n;n.size=Math.min(512,Math.max(1,+e.target.value));e.target.value=n.size;n.line=n.size*1.25;draw()};
$('btn').onchange=e=>{selected.n.button=e.target.checked;refresh()};
$('omit').onchange=e=>{selected.n.skip=e.target.checked;refresh()};
$('minus').onclick=()=>{zoom=Math.max(.25,zoom/1.2);draw()};
$('plus').onclick=()=>{zoom=Math.min(3,zoom*1.2);draw()};
$('fit').onclick=()=>{zoom=1;draw()};
$('guide').onclick=()=>$('help').showModal();
$('demo').onclick=()=>load(demo(),true);
$('openFile').onclick=()=>$('file').click();
async function openPack(f){
  if(!f)return;
  try{if(f.size>100*1024*1024)throw Error('文件超过 100 MB');await load(JSON.parse(await f.text()))}
  catch(e){show('导入失败 · '+e.message)}
}
$('file').onchange=e=>{openPack(e.target.files[0]);e.target.value=''};
window.ondragover=e=>e.preventDefault();
window.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)openPack(e.dataTransfer.files[0])};
$('savePack').onclick=()=>{
  if(!root)return;
  const output=safeName($('output').value);
  const data={...saveTrees(),version:1,output,warnings:$('warn').textContent.split('\n').filter(Boolean)};
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  if(blob.size>100*1024*1024){show('设计包超过 100 MB，请拆分画框');return}
  const a=document.createElement('a');a.download=output+'.fui.json';a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);show('已生成可编辑的设计包');
};
$('exportBtn').onclick=()=>{
  try{
    const out=safeName($('output').value);
    const files=pack(root,out);
    const a=document.createElement('a');a.download=out+'.zip';a.href=URL.createObjectURL(zip(files));a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);show('已生成 '+out+'.zip · '+Object.keys(files).length+' 个文件');
  }catch(e){show('导出失败 · '+e.message)}
};
window.onresize=draw;
async function loadExample(){await load(demo(),true)}
loadExample().catch(e=>show(e.message));