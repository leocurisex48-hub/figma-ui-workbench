'use strict';
Editor.Panel.extend({
  style:`
    :host{display:block;overflow:auto;color:#eee;background:#25262b}
    .box{font:13px/1.6 "Microsoft YaHei",sans-serif;padding:18px}
    b{font-size:17px}small{color:#bbb}label{display:block;margin:12px 0 4px}
    input,select,button{box-sizing:border-box;width:100%;padding:8px;border:1px solid #505159;border-radius:5px;background:#17181b;color:#eee}
    button{cursor:pointer;background:#454650;margin-top:10px}button:disabled{opacity:.5;cursor:default}
    #create{background:#6155cd}#state,#summary{white-space:pre-wrap;overflow-wrap:anywhere;color:#b8d7ff;margin:10px 0}
    .actions{display:flex;gap:9px}
  `,
  template:`<div class="box"><b>Figma UI Workbench</b>　<small>0.6</small>
    <label>本机配对码</label><input id="pair" type="password" autocomplete="off" placeholder="Start-Bridge.cmd 启动窗口中的配对码">
    <label>导入来源</label><select id="source"><option value="selection">Figma · 最新发送的选区</option><option value="optimized">工作台 · 最新发送的优化稿</option></select>
    <div class="actions"><button id="sync">连接并刷新</button><button id="disconnect">断开</button></div>
    <div id="summary"></div>
    <label>项目资源目录</label><input id="folder" value="assets/FigmaImport">
    <label>新建目录及 Prefab 名称</label><input id="output" placeholder="例如 SignInPopup">
    <button id="create" disabled>一键导入 Prefab</button>
    <div id="state">请先启动本地桥接服务。</div>
    <small>只新增目录，不覆盖旧资源。导入后可将 Prefab 拖到 Canvas。按钮事件需手动绑定。</small>
  </div>`,
  $:{pair:'#pair',source:'#source',sync:'#sync',disconnect:'#disconnect',summary:'#summary',folder:'#folder',output:'#output',create:'#create',state:'#state'},
  ready(){
    const ui={};
    for(const key of ['pair','source','sync','disconnect','summary','folder','output','create','state'])ui[key]=this['$'+key];
    let snapshot=null;
    function reset(){
      snapshot=null;ui.summary.textContent='';ui.create.disabled=true;
    }
    function call(method,data,cb){
      const controls=[ui.sync,ui.disconnect,ui.source,ui.pair,ui.create,ui.output,ui.folder];
      controls.forEach(el=>el.disabled=true);
      Editor.Ipc.sendToMain('figma-ui-workbench:'+method,data,(error,result)=>{
        controls.forEach(el=>el.disabled=false);
        if(error||!result||result.error){
          ui.state.textContent=result&&result.error||String(error||'请求无响应');
          reset();return;
        }
        cb(result);
      },100000);
    }
    ui.pair.oninput=reset;
    ui.disconnect.onclick=()=>{reset();ui.pair.value='';ui.state.textContent='已断开'};
    ui.sync.onclick=()=>{
      reset();ui.state.textContent='正在读取…';
      call('status',ui.pair.value.trim(),res=>{
        snapshot=ui.source.value==='selection'?res.current:res.optimized;
        ui.create.disabled=!snapshot;
        if(!snapshot){ui.state.textContent='此来源暂无内容，请先发送再刷新。';return}
        ui.summary.textContent=snapshot.name+' · '+snapshot.nodes+' 层 · '+new Date(snapshot.received).toLocaleTimeString();
        ui.output.value=snapshot.name.replace(/[^a-zA-Z0-9_一-龥-]/g,'_').slice(0,60)||'Design';
        ui.state.textContent='已连接。请确认来源和目录。';
      });
    };
    ui.source.onchange=()=>{reset();if(ui.pair.value)ui.sync.click()};
    ui.create.onclick=()=>{
      if(!snapshot)return;
      ui.state.textContent='正在写入并刷新资源库…';
      call('import',{pair:ui.pair.value.trim(),source:ui.source.value,folder:ui.folder.value,name:ui.output.value,revision:snapshot.revision},result=>{
        ui.state.textContent=(result.warning||'导入完成')+' · '+result.images+' 张图片\n'+result.url;
      });
    };
  }
});