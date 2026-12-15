// This file is included only in Creator's isolated editor frame.
window.addEventListener('message',function setup(e){
  if(e.source!==parent||e.data!=='creator-port'||!e.ports[0])return;
  window.removeEventListener('message',setup);
  const port=e.ports[0],calls=new Map();
  let serialId=0,latest,plan;
  function rpc(action,args={}){
    return new Promise((resolve,reject)=>{
      const id=++serialId;
      calls.set(id,{resolve,reject});
      port.postMessage({id,action,args});
    });
  }
  port.onmessage=({data:{id,result}})=>{
    const task=calls.get(id);
    if(!task)return;
    calls.delete(id);
    if(!result||result.error)task.reject(Error(result?.error||'编辑器未响应'));
    else task.resolve(result);
  };
  const exportButton=$('exportBtn');
  exportButton.insertAdjacentHTML('beforebegin','<button id="zip">ZIP</button><button id="previewLast">预览</button>');
  $('zip').onclick=exportButton.onclick;
  exportButton.textContent='生成 Prefab';
  document.body.insertAdjacentHTML('beforeend',`
    <dialog id="destination">
      <h3>生成到当前项目</h3>
      <label>预制体名称<input id="assetName"></label>
      <label>Prefab 目录</label><div class="row"><input id="prefabFolder" value="assets/FigmaImport"><button id="choosePrefab">选择…</button></div>
      <label>图片目录 · 留空时放在预制体目录内</label><div class="row"><input id="imageFolder" placeholder="例如 assets/resources/images"><button id="chooseImages">选择…</button></div>
      <p id="paths" class="muted"></p>
      <select id="writeMode"><option value="new">新建资源，不覆盖</option><option value="preview">仅更新同尺寸图片，保留 UUID</option></select>
      <p id="result" role="status"></p>
      <div class="row"><button class="push" id="cancelWrite">取消</button><button class="primary" id="write">生成</button></div>
    </dialog>
    <dialog id="previewDialog"><h3>选择预览位置</h3>
      <p id="generated"></p>
      <div class="row"><button data-mode="locate">定位资源</button><button data-mode="open">打开 Prefab</button>
      <button data-mode="canvas">当前 Canvas</button><button data-mode="selected">选中节点下</button></div>
      <p class="muted">预览仅添加临时实例。选择父节点时可先关闭此窗口，在层级管理器中选中节点后重新点「预览」。</p>
      <p id="previewMessage"></p>
      <div class="row"><button data-mode="clear">清除预览</button><button class="primary push" id="finish">关闭</button></div>
    </dialog>
    <style>
    #destination,#previewDialog{width:510px;max-width:95vw;overflow-wrap:anywhere}
    #destination input,#destination select{border:1px solid #cccddd;padding:9px;border-radius:6px;width:100%;min-width:0}
    #destination label{display:block;margin:14px 0 6px}#destination button{white-space:nowrap}
    #result,#previewMessage{color:#a34723;white-space:pre-wrap;max-height:150px;overflow:auto}
    #paths{white-space:pre-line}header{flex-wrap:wrap;height:auto;padding:9px 12px;gap:6px}header button{font-size:12px;padding:6px 9px}
    </style>`);
  const dialog=$('destination'),preview=$('previewDialog'),write=$('write');
  function paths(){
    plan=null;$('result').textContent='';
    const folder=$('prefabFolder').value.trim(),images=$('imageFolder').value.trim(),name=$('assetName').value.trim();
    $('paths').textContent=folder+'/'+name+'/'+name+'.prefab\n'+(images&&images!==folder?images+'/'+name:folder+'/'+name+'/textures');
    write.textContent=$('writeMode').value==='new'?'生成':'检查变更';
  }
  dialog.oninput=paths;
  for(const field of ['prefabFolder','imageFolder']){
    $(field).ondrop=e=>{
      e.stopPropagation();e.preventDefault();
      const text=e.dataTransfer.getData('text/plain').trim().replace(/^db:\/\//,'');
      if(/^assets(\/|$)/.test(text)){$(field).value=text;paths()}
      else $('result').textContent='请拖入 db://assets 目录路径，或点击选择按钮';
    };
  }
  for(const [id,field] of [['choosePrefab','prefabFolder'],['chooseImages','imageFolder']]){
    $(id).onclick=async()=>{
      try{const {folder}=await rpc('choose');if(folder){$(field).value=folder;paths()}}
      catch(e){$('result').textContent=e.message}
    };
  }
  exportButton.onclick=()=>{if(root){$('assetName').value=safeName($('output').value);paths();dialog.showModal()}};
  $('cancelWrite').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(write.disabled)e.preventDefault()};
  write.onclick=async()=>{
    for(const el of dialog.querySelectorAll('input,select,button'))el.disabled=true;
    $('result').textContent='正在处理，请稍候…';
    try{
      const mode=plan?'apply':$('writeMode').value;
      const result=await rpc('write',{mode,token:plan?.token,folder:$('prefabFolder').value.trim(),
        images:$('imageFolder').value.trim(),name:$('assetName').value.trim(),data:{version:1,root}});
      if(mode==='preview'){
        $('result').textContent=result.names.length?'待更新 '+result.names.length+' 张图片\n'+result.names.join('\n'):'图片没有变化';
        if(result.names.length){plan=result;write.textContent='确认替换'}
        return;
      }
      latest=result.url;$('output').value=$('assetName').value.trim();
      $('generated').textContent=latest+' · '+result.images+' 张图片';
      $('previewMessage').textContent=result.warning||'';
      dialog.close();preview.showModal();
    }catch(e){paths();$('result').textContent=e.message}
    finally{for(const el of dialog.querySelectorAll('input,select,button'))el.disabled=false}
  };
  $('finish').onclick=()=>preview.close();
  $('previewLast').onclick=()=>preview.showModal();
  preview.querySelectorAll('[data-mode]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    try{
      const r=await rpc('preview',{mode:btn.dataset.mode,url:latest});
      $('previewMessage').textContent=r.message;
    }catch(e){$('previewMessage').textContent=e.message}
    finally{btn.disabled=false}
  });
  $('sendCreator').hidden=true;
  $('props').querySelector('p.muted').textContent='点击生成 Prefab 选择工程目录。也可使用 ZIP 离线导出。';
  $('help').querySelector('p').textContent='工作台会自动连接本地桥接。核对并允许 Figma 短码，发送画框后点击新选区导入。';
  $('help').querySelectorAll('p')[3].textContent='生成 Prefab 可选择目录和预览位置。右键节点可复制、锁定或隐藏，删除可撤销。';
  $('bridgeConnect').insertAdjacentHTML('afterend',' <button id="reconnect">重新启动桥接</button>');
  $('reconnect').onclick=async()=>{
    if($('bridgeKey').disabled)$('bridgeConnect').click();
    try{const {pair}=await rpc('init');$('bridgeKey').value=pair;$('bridgeConnect').click()}
    catch(e){$('bridgeState').textContent=e.message}
  };
  $('bridgeDialog').querySelector('.muted').textContent='在 Figma 发送选区，核对短码后点导入。导入会替换当前编辑，请先保存设计包。';
  $('bridgeLoad').insertAdjacentHTML('afterend',' <button id="optimized">导入网页版优化稿</button>');
  $('optimized').onclick=()=>receiveBridge('optimized');
  rpc('init').then(({pair,folder,images})=>{
    if(folder)$('prefabFolder').value=folder;
    if(images)$('imageFolder').value=images;
    $('bridgeKey').value=pair;$('bridgeConnect').click();
  }).catch(e=>show('桥接启动失败 · '+e.message));
});
