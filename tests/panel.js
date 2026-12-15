'use strict';
// Exercise the packaged sandbox and its actual panel adapter with a mock Creator host.
const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm');
const {spawn}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fui-panel-'));
const dest=path.join(dir,'panel.html');
const runtime='creator/figma-ui-workbench/runtime/Workbench.html';
const test=async function(){
  try{
    await load(demo(),true);
    const check=(v,m)=>{if(!v)throw Error(m)};
    const wait=async test=>{for(let i=0;i<100;i++){if(test())return;await new Promise(ok=>setTimeout(ok,30))}throw Error('timeout '+$('result')?.textContent)};
    await wait(()=>$('assetName'));
    $('tree').children[1].click();
    nodeAction('duplicate');check(layers.length===8,'duplicate');
    nodeAction('remove');check(layers.length===7,'remove');
    $('undo').click();check(layers.length===8,'undo');$('redo').click();
    $('tree').children[1].click();nodeAction('lock');check($('nodeName').disabled,'lock');
    nodeAction('remove');check(layers.length===7,'locked delete');
    nodeAction('lock');$('active').click();
    check(layers[1].inactive&&!layers[1].hidden,'active');
    $('exportBtn').click();check($('destination').open,'export dialog');
    await $('chooseImages').onclick();check($('imageFolder').value==='assets/art','picker');
    await $('write').onclick();check($('previewDialog').open,'preview dialog '+$('result').textContent);
    await document.querySelector('[data-mode=selected]').onclick();
    check($('previewMessage').textContent==='ok','preview request');
    parent.postMessage('OK:panel','*');
  }catch(e){parent.postMessage('ERROR:'+e.stack,'*')}
};
const page=fs.readFileSync(runtime,'utf8').replace('</html>',()=>'<script>('+test+')()</script></html>');
const host=function(){
  const Editor={url(){return ''},Panel:{extend(settings){
    document.body.insertAdjacentHTML('beforeend',settings.template);
    settings.ready.call({$work:document.querySelector('iframe')});
  }},Ipc:{sendToMain(action,args,cb){
    const methods={init:{},choose:{folder:'assets/art'},preview:{message:args.mode==='selected'?'ok':'bad'},write:{url:'db://assets/test',images:1}};
    if(action.endsWith(':write')&&args.data.root.children[0].active!==false)throw Error('missing state');
    cb(null,methods[action.split(':')[1]]);
  }}};
  function require(){return {readFileSync:()=>new TextDecoder().decode(Uint8Array.from(atob('EMBED'),c=>c.charCodeAt(0)))}}
  window.onmessage=e=>{if(e.source===document.querySelector('iframe').contentWindow&&typeof e.data==='string')fetch('/result',{method:'POST',body:e.data})};
  /*PANEL*/
};
try{
  fs.writeFileSync(dest,'<body><script>('+host.toString().replace('EMBED',Buffer.from(page).toString('base64')).replace('/*PANEL*/',()=>fs.readFileSync('creator/figma-ui-workbench/panel.js','utf8'))+')()</script></body>');
  const server=require('node:http').createServer((req,res)=>{
    if(req.method==='GET'){res.setHeader('Content-Type','text/html');return res.end(fs.readFileSync(dest))}
    let body='';
    req.on('data',buf=>body+=buf);
    req.on('end',()=>{res.end();finish(body)});
  });
  let chrome;
  const timer=setTimeout(()=>finish('timeout'),18000);
  function finish(result){
    clearTimeout(timer);
    if(result!=='OK:panel'){console.error(result);process.exitCode=1}
    else console.log('Sandbox panel, edit, history, directory selection, export and preview IPC passed');
    chrome.kill();server.close();server.closeAllConnections();
  }
  server.listen(0,'127.0.0.1',()=>{
    chrome=spawn(process.env.CHROME,['--headless','--disable-gpu','--no-first-run','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
    chrome.on('close',()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  });
} catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e}
