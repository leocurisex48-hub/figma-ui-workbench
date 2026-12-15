// Pairing is memory-only. A new snapshot never replaces unsaved work automatically.
{
  const modal=$('bridgeDialog'),key=$('bridgeKey'),state=$('bridgeState'),connect=$('bridgeConnect'),
    clear=$('bridgeClear'),receive=$('bridgeLoad'),entry=$('bridgeBtn');
  let pair='',timer,revision=0,controller;
  function stop(){
    $('requests').hidden=true;clearTimeout(timer);controller?.abort();pair='';key.value='';key.disabled=false;
    $('sendCreator').disabled=true;$('sentState').textContent='';receive.disabled=clear.disabled=true;connect.textContent='连接';entry.textContent='本地桥接';state.textContent='未连接';
  }
  async function request(route,method='GET',body){
    const abort=new AbortController(),signal=controller.signal;
    const cancel=()=>abort.abort(),timeout=setTimeout(cancel,30000);
    signal.addEventListener('abort',cancel);
    try{
    const res=await fetch('http://127.0.0.1:41739/'+route,{method,body,headers:{Authorization:'Bearer '+pair},
      redirect:'error',credentials:'omit',signal:abort.signal});
    if(!res.ok)throw Error(res.status===401?'配对码失效，请重新连接':'桥接请求失败 '+res.status);
    return res.status===204?null:await res.json();
    }finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
  }
  async function poll(){
    const session=controller;
    try{
      const {current,optimized}=await request('status');
      if(controller!==session)return;
      key.disabled=true;key.value='';connect.textContent='断开';
      entry.textContent=current&&current.revision!==revision?'● 新选区':'● 已连接';
      receive.disabled=!current;clear.disabled=!current&&!optimized;
      $('sendCreator').disabled=!root;
      state.textContent=current?current.name+' · '+current.nodes+' 层 · 第 '+current.revision+' 次更新':'已连接，等待插件发送选区';
      if(controller===session)await approvals();
      if(controller===session&&!session.signal.aborted)timer=setTimeout(poll,2500);
    }catch(e){
      if(session.signal.aborted)return;
      stop();state.textContent=e instanceof TypeError?'无法连接。请检查桥接服务，并允许浏览器访问本地网络。':e.message;
    }
  }
  entry.onclick=()=>modal.showModal();
  $('bridgeClose').onclick=()=>modal.close();
  modal.onclose=()=>{key.value=''};
  connect.onclick=async()=>{
    if(pair)return stop();
    pair=key.value.trim();if(!pair){state.textContent='请输入配对码';return}
    controller=new AbortController();revision=0;state.textContent='连接中…';await poll();
  };
  clear.onclick=async()=>{
    if(!confirm('清空桥接中的选区和优化稿？工作台画面不受影响。'))return;
    try{await request('selection','DELETE');state.textContent='已清空';receive.disabled=clear.disabled=true}
    catch(e){state.textContent=e.message}
  };
  $('sendCreator').onclick=async()=>{
    const clone=n=>({...n,children:n.children.filter(c=>!c.skip).map(clone)});
    const out=$('sentState');
    try{
      out.textContent='正在发送…';
      const result=await request('optimized','POST',JSON.stringify({version:1,root:{...clone(root),name:safeName($('output').value||root.name)}}));
      out.textContent='已发送 '+result.name+' · '+result.nodes+' 层。请在 Creator 选择优化稿并刷新。';
    }catch(e){out.textContent=e.message}
  };
  receive.onclick=()=>receiveBridge('selection');
  window.receiveBridge=async source=>{
    const session=controller;
    receive.disabled=true;
    try{
      const data=await request(source);
      await load(data,false,session.signal);
      if(session.signal.aborted)return;
      if(source==='selection')revision=data.bridgeRevision;modal.close();show('已导入桥接选区 · '+layers.length+' 层');
    }catch(e){if(!session.signal.aborted)state.textContent=e.message}
  };

  async function approvals(code){
    const session=controller;
    const res=await fetch('http://127.0.0.1:41739/approve',{method:'POST',redirect:'error',
      headers:{Authorization:'Bearer '+pair,...(code?{'X-Fui-Code':code}:{})},signal:session.signal});
    if(!res.ok)return;
    const list=await res.json(),box=$('requests');
    if(session!==controller)return;
    box.hidden=!list.length;box.replaceChildren('只允许与你的插件显示相同的短码　');
    for(const item of list){
      const b=document.createElement('button');
      b.textContent='允许 '+item.role+' · '+item.code;
      b.onclick=()=>approvals(item.code).catch(()=>show('请求已过期，请重试'));
      box.append(b);
    }
  }
  if(location.origin==='http://127.0.0.1:41739'){
    fetch('/local-session',{method:'POST',headers:{'X-Fui-Local':'1'},redirect:'error'})
      .then(r=>r.json()).then(d=>{if(!pair&&d.pair){key.value=d.pair;connect.click()}})
      .catch(()=>show('请手动连接本地桥接'));
  }
}
