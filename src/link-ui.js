const linkDialog=$('linkDialog'),linkInput=$('designLink'),keyInput=$('figKey'),frames=$('frames');
let activeRequest;
function resetFrames(){
  frames.replaceChildren();$('chooseFrame').hidden=true;$('readLink').textContent='读取链接';
}
function clearLink(){
  activeRequest?.abort();activeRequest=null;
  keyInput.value='';linkInput.value='';resetFrames();$('linkStatus').textContent='';
  for(const el of [keyInput,linkInput,frames,$('readLink')])el.disabled=false;
}
$('fromLink').onclick=()=>{clearLink();linkDialog.showModal();linkInput.focus()};
$('closeLink').onclick=()=>{clearLink();linkDialog.close()};
linkDialog.oncancel=clearLink;
linkDialog.onclose=()=>{if(!linkDialog.open)clearLink()};
linkInput.oninput=()=>{resetFrames();$('linkStatus').textContent=''};
$('readLink').onclick=async()=>{
  if(activeRequest)return;
  const request=new AbortController();
  activeRequest=request;
  const status=msg=>{if(activeRequest===request)$('linkStatus').textContent=msg};
  const controls=[keyInput,linkInput,frames,$('readLink')];
  const timeout=setTimeout(()=>request.abort(),120000);
  try{
    const {key,id}=parseDesignLink(linkInput.value);
    const token=keyInput.value.trim();
    if(!token||/[^\x21-\x7e]/.test(token))throw Error('请填写 Figma 个人访问令牌');
    for(const el of controls)el.disabled=true;
    const data=await readDesign(key,frames.value||id,token,request.signal,status);
    if(activeRequest!==request)return;
    if(data.pages){
      resetFrames();
      for(const page of data.pages){
        const group=document.createElement('optgroup');group.label=page.name;
        for(const n of page.children||[])if(n.visible!==false)
          group.append(new Option(n.name+' · '+n.type,n.id));
        if(group.children.length)frames.append(group);
      }
      if(!frames.options.length)throw Error('没有可选图层，请复制具体画框链接');
      $('chooseFrame').hidden=false;$('readLink').textContent='导入选中图层';
      status('找到 '+frames.options.length+' 个顶层图层，请选择要导入的画框。');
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
    if(activeRequest===request){activeRequest=null;for(const el of controls)el.disabled=false}
  }
};
linkDialog.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();$('readLink').click()}};