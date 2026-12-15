// Local smoke test using an isolated browser profile and a temporary HTML fixture.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fui-test-'));
const page=path.join(dir,'test.html');
fs.writeFileSync(page,fs.readFileSync('Workbench.html','utf8').replace('</html>',`<script>
(async()=>{
  const report=window.fetch.bind(window);
  try{
    await load(demo(),true);
    if(layers.length!==7||canvas.width<1)throw Error('demo');
    const orig=URL.createObjectURL;let result;
    URL.createObjectURL=b=>{result=b;return orig(b)};
    HTMLAnchorElement.prototype.click=function(){};
    $('exportBtn').click();
    const b64=await new Promise(resolve=>{const f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.readAsDataURL(result)});
    await openPack(new File([JSON.stringify(demo())],'test.json'));
    $('tree').children[3].click();$('copy').value='新标题';$('copy').dispatchEvent(new Event('input'));
    $('tree').children[4].click();$('omit').click();
    const files=pack(root,'Check'),s=new TextDecoder().decode(files['Check/Check.prefab']);
    if(!s.includes('新标题')||s.includes('Description'))throw Error('edit');
    $('savePack').click();await openPack(result);
    if(!layers[4].n.skip||layers[3].n.text!=='新标题')throw Error('save');
    const d=demo();d.root.children.push({...d.root.children[0]});await load(d);
    if(Object.keys(pack(root,'Test')).length!==6)throw Error('duplicate');
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const big=practice();
    for(let i=0;i<129;i++)big.root.children.push({...big.root.children[1].children[0].children[0],name:'Extra '+i});
    await load(big);
    check(layers.length===141,'141 nodes');
    const rows=$('tree').children;
    rows[2].firstChild.click();check(rows[4].hidden,'fold');
    rows[2].firstChild.click();check(!rows[4].hidden,'unfold');
    rows[4].click();rows[6].dispatchEvent(new MouseEvent('click',{shiftKey:true}));
    check(picked.size===3,'range');
    $('merge').click();check($('plan').open,'merge dialog');$('applyPlan').click();
    check(layers.length===139&&selected.n.w===98&&selected.n.h===48,'merge dimensions');
    const png=selected.n.png;
    check($('raw').children.length===141&&document.querySelectorAll('#raw .on').length===3,'source');
    $('undo').click();check(layers.length===141,'undo');
    $('redo').click();check(layers.length===139,'redo');
    $('optimize').click();check($('plan').open&&layers.length===139,'preview');
    $('cancelPlan').click();check(layers.length===139,'cancel');
    $('optimize').click();$('applyPlan').click();
    check(layers.length===137&&layers[2].n.png===png,'optimize');
    $('savePack').click();await openPack(result);
    check(layers.length===137&&$('raw').children.length===141&&layers[2].img.complete,'reload');
    const treeJSON=JSON.parse(new TextDecoder().decode(pack(root,'Merged')['Merged/Merged.prefab']));
    check(treeJSON.filter(v=>v.__type__==='cc.Node').length===137,'prefab count');
    $('restore').click();$('applyPlan').click();
    check(layers.length===141&&layers[4].img.complete,'restore');
    const a=layers[4].n;
    move(layers[2],layers[4],'inside');check(layers[2].n.name==='Group 12','cycle');
    const transfer=new DataTransfer(),r=rows[1].getBoundingClientRect();
    rows[4].dispatchEvent(new DragEvent('dragstart',{dataTransfer:transfer}));
    rows[1].dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,clientY:r.top+r.height/2}));
    check(layers[2].n===a&&a.x===180&&a.y===47,'drag');
    rows[3].click();rows[4].dispatchEvent(new MouseEvent('click',{ctrlKey:true}));
    check(picked.size===2,'ctrl');
    await load(practice());
    rows[4].click();rows[5].dispatchEvent(new MouseEvent('click',{ctrlKey:true}));
    $('group').click();check(layers.length===13,'group');
    $('lift').click();check(layers.length===12,'ungroup');
    rows[7].click();rows[8].dispatchEvent(new MouseEvent('click',{ctrlKey:true}));$('merge').click();
    check(!$('plan').open&&layers.length===12,'protected text');
    const huge=demo();
    huge.root.children=Array.from({length:9999},(_,i)=>({...huge.root.children[1],name:'Layer'+i}));
    await load(huge);
    check(layers.length===10000&&rows.length===10000,'large selection');
    const first=rows[0];rows[9999].click();
    check(rows[0]===first&&selected.n.name==='Layer9998','reuse rows');
    const panel={id:'4:5',name:'LinkPanel',type:'FRAME',absoluteBoundingBox:{x:12,y:12,width:300,height:200},children:[]};
    const pageNode={id:'0:1',type:'CANVAS',name:'Page',children:[panel]};
    window.fetch=async url=>{
      if(url.includes('0%3A1')){
        check(url.endsWith('&depth=1'),'page depth');
        return Response.json({nodes:{'0:1':{document:pageNode}}});
      }
      if(url.includes('/nodes?'))return Response.json({nodes:{'4:5':{document:panel}}});
      check(url.endsWith('?depth=1'),'file depth');
      return Response.json({document:{children:[{...pageNode,children:[]}]}});
    };
    $('fromLink').click();
    $('designLink').value='https://www.figma.com/design/Mock/name';$('figKey').value='mock';
    await $('readLink').onclick();
    check($('frames').value==='0:1','page list');
    await $('readLink').onclick();
    $('upLevel').click();
    check($('frames').value==='0:1','back');
    await $('browse').onclick();
    if($('frames').value!=='4:5')throw Error('frame list');
    await $('readLink').onclick();
    await new Promise(r=>setTimeout(r,100));
    if(root.name!=='LinkPanel'||$('figKey').value||$('linkDialog').open)throw Error('link import or token cleanup');
    $('fromLink').click();$('designLink').value='https://www.figma.com/design/Mock/name?node-id=4-5';$('figKey').value='mock';
    window.fetch=async()=>new Response(null,{status:403});
    await $('readLink').onclick();
    if(!$('linkStatus').textContent.includes('权限')||root.name!=='LinkPanel')throw Error('failed import');
    await report('/result',{method:'POST',body:'OK:'+b64});
  }catch(e){await report('/result',{method:'POST',body:'ERROR:'+e.stack})}
})();
</script></html>`));
// Wait for an explicit result. Virtual time can finish before deferred image decoding.
let chrome;
const server=require('node:http').createServer((req,res)=>{
  if(req.method==='GET'){res.setHeader('Content-Type','text/html');return res.end(fs.readFileSync(page))}
  let body='';
  req.on('data',buf=>body+=buf);
  req.on('end',()=>{
    res.end();
    if(!/^OK:[A-Za-z0-9+/=]+$/.test(body))return finish(body);
    fs.writeFileSync('IslandReward.zip',Buffer.from(body.slice(3),'base64'));
    console.log('10000-node tree, 141-layer editor, merge, history, drag, optimization, preview, export, reimport, edit, exclusions and deduplication passed');
    finish();
  });
});
const timer=setTimeout(()=>finish('Browser test timeout'),30000);
function finish(err){
  clearTimeout(timer);
  if(err){console.error(err);process.exitCode=1}
  chrome.kill();server.close();server.closeAllConnections();
}
server.listen(0,'127.0.0.1',()=>{
  chrome=spawn(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless','--disable-gpu','--no-first-run','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
  chrome.on('close',()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
});
