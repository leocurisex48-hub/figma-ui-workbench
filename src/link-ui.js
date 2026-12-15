const linkDialog=$('linkDialog'),linkInput=$('designLink'),keyInput=$('figKey'),frames=$('frames');
let activeRequest;
const trail=[];
function labelAction(){
  const type=frames.selectedOptions[0]?.dataset.type;
  $('readLink').textContent=!type?'读取链接':type==='CANVAS'?'展开页面':type==='SECTION'?'展开分区':'导入选中图层';
  $('browse').disabled=!['FRAME','GROUP','COMPONENT','COMPONENT_SET','INSTANCE','CANVAS','SECTION'].includes(type);
  $('upLevel').disabled=trail.length<2;
}
function renderLevel(){
  const level=trail[trail.length-1];
  frames.replaceChildren();
  const group=document.createElement('optgroup');group.label=level.name;
  for(const n of level.items){
    const option=new Option(n.name+' · '+n.type,n.id);
    option.dataset.type=n.type;group.append(option);
  }
  frames.append(group);
  if(level.selected)frames.value=level.selected;
  $('chooseFrame').hidden=false;labelAction();
  $('linkStatus').textContent=level.name+' · '+level.items.length+' 项。可展开子层或导入画框。';
}
frames.onchange=labelAction;
$('browse').onclick=()=>runLink(true);
$('upLevel').onclick=()=>{if(trail.length>1){trail.pop();renderLevel()}};

function resetFrames(){
  trail.length=0;
  frames.replaceChildren();$('chooseFrame').hidden=true;$('readLink').textContent='读取链接';
}
function clearLink(){
  activeRequest?.abort();activeRequest=null;
  $('shallowLink').checked=false;keyInput.value='';linkInput.value='';resetFrames();$('linkStatus').textContent='';
  for(const el of [keyInput,linkInput,frames,$('readLink')])el.disabled=false;
}
$('fromLink').onclick=()=>{clearLink();linkDialog.showModal();linkInput.focus()};
$('closeLink').onclick=()=>{clearLink();linkDialog.close()};
linkDialog.oncancel=clearLink;
linkDialog.onclose=()=>{if(!linkDialog.open)clearLink()};
linkInput.oninput=()=>{resetFrames();$('linkStatus').textContent=''};
$('readLink').onclick=()=>runLink(false);
async function runLink(browse){
  if(activeRequest)return;
  const request=new AbortController();
  activeRequest=request;
  let timeout;
  const status=msg=>{
    if(activeRequest!==request)return;
    clearTimeout(timeout);
    timeout=setTimeout(()=>request.abort(),120000);
    $('linkStatus').textContent=msg;
  };
  const controls=[keyInput,linkInput,frames,$('readLink'),$('browse'),$('upLevel')];
  try{
    const {key,id}=parseDesignLink(linkInput.value);
    const token=keyInput.value.trim();
    if(!token||/[^\x21-\x7e]/.test(token))throw Error('请填写 Figma 个人访问令牌');
    for(const el of controls)el.disabled=true;
    const data=await readDesign(key,frames.value||id,token,request.signal,status,browse||(!frames.value&&$('shallowLink').checked)||['CANVAS','SECTION'].includes(frames.selectedOptions[0]?.dataset.type));
    if(activeRequest!==request)return;
    if(data.pages){
      const page=data.pages[0];
      const items=(page?.children||[]).filter(n=>n.visible!==false).map(({id,name,type})=>({id,name,type}));
      if(!items.length)throw Error('没有可见子层，请直接导入当前图层或返回上层');
      if(trail.length)trail[trail.length-1].selected=frames.value;
      trail.push({name:page.name||'文件',items});
      renderLevel();
      return;
    }
    status('正在生成预览…');
    await load(data,false,request.signal);
    if(activeRequest!==request)return;
    clearLink();linkDialog.close();show('已从 Figma 导入 · '+layers.length+' 个图层');
  }catch(e){
    status(request.signal.aborted?'读取超时，请重试或选择较小的画框':e instanceof TypeError?'连接失败，请检查网络、代理或浏览器跨域限制，也可改用设计包。':e.message);
    request.abort();
  }finally{
    clearTimeout(timeout);
    if(activeRequest===request){activeRequest=null;for(const el of controls)el.disabled=false;labelAction()}
  }
};
linkDialog.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();$('readLink').click()}};