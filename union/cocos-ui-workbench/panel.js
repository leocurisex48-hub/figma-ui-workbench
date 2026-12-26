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
      if(!['draft','localRules','p09','init','pickImage','getImage','mapping','choose','write','preview'].includes(action))return;
      Editor.Ipc.sendToMain('cocos-ui-workbench:'+action,args,(err,result)=>{
        this.port.postMessage({id,result:err?{error:String(err)}:result});
      },120000);
    };
    frame.onload=()=>{
      frame.onload=null;
      frame.contentWindow.postMessage('creator-port','*',[channel.port2]);
    };
    frame.srcdoc=require('fs').readFileSync(Editor.url('packages://cocos-ui-workbench/runtime/Workbench.html'),'utf8');
  }
});
