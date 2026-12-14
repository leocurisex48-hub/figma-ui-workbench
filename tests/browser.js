// Local smoke test using an isolated browser profile and a temporary HTML fixture.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fui-test-'));
const page=path.join(dir,'test.html');
fs.writeFileSync(page,fs.readFileSync('Workbench.html','utf8').replace('</html>',`<script>
(async()=>{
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
    document.body.textContent='OK:'+b64;
  }catch(e){document.body.textContent='ERROR:'+e.stack}
})();
</script></html>`));
const r=spawnSync(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
 ['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+dir,'--virtual-time-budget=5000','--dump-dom',require('url').pathToFileURL(page).href],{encoding:'utf8',maxBuffer:8000000,timeout:25000,windowsHide:true});
const m=r.stdout?.match(/<body>OK:([A-Za-z0-9+/=]+)/);
if(!m)throw Error(r.stdout?.split('<body>')[1]?.slice(0,450)||r.error||r.stderr.slice(-300));
fs.writeFileSync('IslandReward.zip',Buffer.from(m[1],'base64'));
console.log('Preview, export, reimport, edit, exclusions and deduplication passed');
if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('fui-test-'))fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});