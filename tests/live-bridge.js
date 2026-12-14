// Simulate the Figma host only. Exercise the real plugin UI, HTTP service and Workbench in Chrome.
const {createBridge}=require('../bridge/server');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {once}=require('node:events');
(async()=>{
  const {server,pair,mcp}=createBridge();
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const port=server.address().port;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fui-live-'));
  try{
    const plugin=fs.readFileSync('figma/ui.html','utf8').replaceAll('41739',port);
    const page=fs.readFileSync('Workbench.html','utf8').replaceAll('41739',port);
    const test=async function(){
      try{
        const frame=document.createElement('iframe');
        const ready=new Promise(resolve=>frame.onload=resolve);
        frame.srcdoc=decodeURIComponent(escape(atob('PLUGIN_B64')));
        document.body.append(frame);await ready;
        const ui=id=>frame.contentDocument.getElementById(id);
        window.onmessage=e=>{
          if(e.data.pluginMessage!=='bridge')return;
          const sample=demo();sample.root.name='BridgePanel';sample.preview=sample.root.children[0].png;
          frame.contentWindow.postMessage({pluginMessage:sample},'*');
        };
        ui('key').value='PAIR_CODE';
        await ui('connect').onclick();
        if(ui('send').disabled)throw Error(ui('state').textContent);
        ui('send').click();
        for(let i=0;i<100&&ui('send').disabled;i++)await new Promise(r=>setTimeout(r,25));
        if(!ui('msg').textContent.includes('已发送'))throw Error(ui('msg').textContent);
        $('bridgeBtn').click();$('bridgeKey').value='PAIR_CODE';await $('bridgeConnect').onclick();
        if($('bridgeLoad').disabled)throw Error($('bridgeState').textContent);
        await $('bridgeLoad').onclick();
        if(root.name!=='BridgePanel'||layers.length!==7)throw Error('snapshot mismatch');
        $('output').value='Optimized';
        await $('sendCreator').onclick();
        if(!$('sentState').textContent.includes('已发送'))throw Error('publish');
        $('bridgeConnect').click();
        document.body.textContent='BRIDGE_OK';
      }catch(e){document.body.textContent='BRIDGE_FAIL '+e.message}
    };
    const script='('+test.toString().replace('PLUGIN_B64',Buffer.from(plugin).toString('base64')).replaceAll('PAIR_CODE',pair)+')()';
    const file=path.join(dir,'test.html');
    fs.writeFileSync(file,page.replace('</html>',()=>'<script>'+script+'</script></html>'));
    const {stdout}=await promisify(execFile)(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
      ['--headless','--disable-gpu','--user-data-dir='+dir,'--virtual-time-budget=8000','--dump-dom',require('node:url').pathToFileURL(file).href],
      {timeout:25000,windowsHide:true,maxBuffer:8000000});
    if(!stdout.includes('<body>BRIDGE_OK'))throw Error(stdout.match(/<body>BRIDGE_FAIL ([^<]+)/)?.[1]||'browser timeout');
    console.log('Chrome plugin UI → loopback → Workbench passed');
    const importer=require('../creator/figma-ui-workbench/importer');
    const assert=require('node:assert/strict');
    const info=await importer.request(pair,'/status',port);
    assert.equal(info.current.name,'BridgePanel');
    assert.equal(info.optimized.name,'Optimized');
    const data=await importer.request(pair,'/optimized',port);
    fs.mkdirSync(path.join(dir,'assets'));
    const write=(folder,rev)=>importer.writeNew(dir,folder,'Demo',data,rev);
    assert.throws(()=>write('assets/../Unsafe',info.optimized.revision));
    assert.throws(()=>write('assets/FigmaImport',info.current.revision));
    const saved=write('assets/FigmaImport',info.optimized.revision);
    assert.equal(saved.images,2);
    const prefab=path.join(dir,'assets/FigmaImport/Demo/Demo.prefab');
    const original=fs.readFileSync(prefab,'utf8');
    assert.equal(JSON.parse(original).filter(n=>n.__type__==='cc.Node').length,7);
    assert.throws(()=>write('assets/FigmaImport',info.optimized.revision));
    assert.equal(fs.readFileSync(prefab,'utf8'),original);
    console.log('Creator optimized import, path, revision and overwrite checks passed');
    if(process.env.FUI_TEST_SDK){
      const sdk=process.env.FUI_TEST_SDK+'/dist/cjs/client/';
      const {Client}=require(sdk+'index.js'),{StreamableHTTPClientTransport}=require(sdk+'streamableHttp.js');
      const client=new Client({name:'integration',version:'1'});
      const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+port+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+mcp}}});
      try{
        await client.connect(transport);
        const {tools}=await client.listTools();
        for(const tool of tools){
          const result=await client.callTool({name:tool.name,arguments:{}});
          if(result.isError)throw Error(tool.name);
        }
        console.log('MCP SDK initialized and called '+tools.length+' tools');
      }finally{await client.close()}
    }
  }finally{
    server.close();
    if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('fui-live-'))fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});
  }
})();