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
  template:`<div class="box"><b>Figma UI Workbench</b>　<small>0.7</small>
    <label>本机配对码</label><input id="pair" type="password" autocomplete="off" placeholder="Start-Bridge.cmd 启动窗口中的配对码">
    <label>导入来源</label><select id="source"><option value="selection">Figma · 最新发送的选区</option><option value="optimized">工作台 · 最新发送的优化稿</option></select>
    <div class="actions"><button id="sync">连接并刷新</button><button id="disconnect">断开</button></div>
    <div id="summary"></div>
    <label>项目资源目录</label><input id="folder" value="assets/FigmaImport">
    <label>新建目录及 Prefab 名称</label><input id="output" placeholder="例如 SignInPopup">
    <label>操作</label><select id="mode"><option value="new">新建 Prefab 和资源</option><option value="preview">仅更新原图片 · 保留 UUID</option></select>
    <button id="create"  disabled>一键导入 Prefab</button>
    <div id="state">请先启动本地桥接服务。</div>
    <small>增量模式只替换确认过的同尺寸图片。导入后可将 Prefab 拖到 Canvas。按钮事件需手动绑定。</small>
  </div>`,
  $:{mode:'#mode',pair:'#pair',source:'#source',sync:'#sync',disconnect:'#disconnect',summary:'#summary',folder:'#folder',output:'#output',create:'#create',state:'#state'},
  close(){clearInterval(this.discovery)},
  ready(){
    const ui={};
    for(const key of ['mode','pair','source','sync','disconnect','summary','folder','output','create','state'])ui[key]=this['$'+key];
    let snapshot=null,auto=true,connected=false,joining=false;
    const id=require('crypto').randomBytes(24).toString('hex');
    const discover=()=>{
      if(!auto||joining||ui.sync.disabled)return;
      if(connected){
        const pair=ui.pair.value;
        joining=true;
        Editor.Ipc.sendToMain('figma-ui-workbench:status',pair,(err,res)=>{
          joining=false;
          if(!auto||ui.pair.value!==pair||ui.sync.disabled)return;
          if(err||!res||res.error){connected=false;reset();ui.pair.value='';ui.state.textContent='等待重新配对';return}
          const next=ui.source.value==='selection'?res.current:res.optimized;
          if((next&&next.revision)!==(snapshot&&snapshot.revision))ui.sync.click();
        },6000);
        return;
      }
      if(ui.pair.value)return;
      joining=true;
      Editor.Ipc.sendToMain('figma-ui-workbench:join',id,(err,data)=>{
        joining=false;
        if(!auto||ui.pair.value||err||!data)return;
        if(data.pair){ui.pair.value=data.pair;ui.sync.click()}
        else ui.state.textContent=data.code?'请在工作台允许 Creator · '+data.code:'等待桥接服务启动…';
      },5000);
    };
    this.discovery=setInterval(discover,3500);
    discover();
    let token='';
    function invalidate(){
      token='';ui.create.textContent=ui.mode.value==='new'?'一键导入 Prefab':'预览图片变化';
    }
    ui.mode.onchange=ui.output.oninput=ui.folder.oninput=invalidate;
    function reset(){
      invalidate();
      snapshot=null;ui.summary.textContent='';ui.create.disabled=true;
    }
    function call(method,data,cb){
      const controls=[ui.mode,ui.sync,ui.disconnect,ui.source,ui.pair,ui.create,ui.output,ui.folder];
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
    ui.pair.oninput=()=>{connected=false;auto=true;reset()};
    ui.disconnect.onclick=()=>{auto=false;connected=false;reset();ui.pair.value='';ui.state.textContent='已断开'};
    ui.sync.onclick=()=>{
      reset();ui.state.textContent='正在读取…';
      call('status',ui.pair.value.trim(),res=>{
        connected=true;auto=true;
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
      const mode=token?'apply':ui.mode.value;
      ui.state.textContent=mode==='preview'?'检查图片和 UUID…':'正在写入并刷新资源库…';
      call('import',{mode,token,pair:ui.pair.value.trim(),source:ui.source.value,folder:ui.folder.value,name:ui.output.value,revision:snapshot.revision},result=>{
        invalidate();
        if(mode==='preview'){
          ui.state.textContent='变化 '+result.images+' 张，未变化 '+result.unchanged+' 张。未写入。'+String.fromCharCode(10)+result.names.join(String.fromCharCode(10));
          if(result.images){token=result.token;ui.create.textContent='确认更新 '+result.images+' 张图片'}
          return;
        }
        ui.state.textContent=(result.warning||(mode==='apply'?'图片更新完成':'导入完成'))+' · '+result.images+' 张图片\n'+result.url;
      });
    };
  }
});