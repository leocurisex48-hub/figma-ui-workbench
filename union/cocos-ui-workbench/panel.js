'use strict';
// The editor has no Node access. Only this port can request project operations.
Editor.Panel.extend({
  style:':host{display:block;height:100%;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}',
  template:'<iframe id="work" sandbox="allow-scripts allow-downloads allow-modals" title="Cocos UI Workbench"></iframe>',
  $:{work:'#work'},
  close(){if(this.port)this.port.close()},
  ready(){
    const frame=this.$work;
    const channel=new MessageChannel();
    this.port=channel.port1;
    this.port.onmessage=({data})=>{
      const {id,action,args}=data;
      if(!["update",'draft','localRules','p09','init','pickImage','getImage','psdMargin','mapping','choose','write','preview'].includes(action))return;
      Editor.Ipc.sendToMain('cocos-ui-workbench:'+action,args,async(err,result)=>{
        if(!err&&action==='p09'&&args.op==='generate'&&result&&result.ok&&!result.organized&&result.url&&result.url.includes('/prefab/dialog/')){
          try{result.verified=await require('./refresh')(Editor.assetdb,Editor.Project&&Editor.Project.path||Editor.projectPath,result.url);result.warning=''}
          catch(e){result.warning='已写入，请先核对资源库，不要重复生成 · '+e.message}
        }
        this.port.postMessage({id,result:err?{error:String(err)}:result});
      },action==="update"?900000:120000);
    };
    frame.onload=()=>{
      frame.onload=null;
      frame.contentWindow.postMessage('creator-port','*',[channel.port2]);
    };
    frame.srcdoc=require('fs').readFileSync(Editor.url('packages://cocos-ui-workbench/runtime/Workbench.html'),'utf8');
  }
});
