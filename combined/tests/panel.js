'use strict';
// Exercise the packaged sandbox and its actual panel adapter with a mock Creator host.
const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm');
const {spawn}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fui-panel-'));
const dest=path.join(dir,'panel.html');
const runtime='cocos-ui-workbench/runtime/Workbench.html';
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
    $('previewDialog').close();
    original.designSource=root.designSource='test';
    for(const tree of [original,root]){let id=0;each(tree,n=>n.fid='id'+(++id))}
    $('openMap').click();await $('pickMap').onclick();
    check(!$('mapBody').hidden,'legacy '+$('mapStatus').textContent);
    $('rule').selectedIndex=1;$('rule').onchange();$('target').value='item';await $('bindNode').onclick();
    await $('saveMap').onclick();
    check($('mapStatus').textContent.includes('已保存'),'save '+$('mapStatus').textContent);
    root.children[0].active=true;
    await $('replay').onclick();
    check(root.children[0].active===false&&$('output').value==='Demo','replay '+$('mapStatus').textContent);
    select(layers[0]);
    const set=(id,x)=>{const el=$(id);el.value=x;el.dispatchEvent(new Event('change'))};
    set('newType','Node');
    const dim=(k,v)=>set('dim_'+k,v);
    dim('w',240);dim('h',120);dim('ax',0);dim('ay',1);dim('x',12);dim('y',-8);
    set('newType','Label');set('labelColor','#234567');set('labelAlign',2);
    dim('x',20);dim('y',-30);dim('alpha',145);
    $('aspect').checked=true;dim('w',360);check(selected.n.h===104,'aspect');
    $('aspect').checked=false;
    dim('w',-1);check(selected.n.w===360,'invalid');
    $('undo').click();check(selected.n.w===180,'undo width');$('redo').click();
    const box=selected.parent.n;select(selected.parent);dim('x',35);
    check(box.children[0].x===pivotX(box)+20-180,'move children');
    createChild('Sprite');$('fitParent').click();check(selected.n.w===240,'fit');
    select(selected.parent);createChild('Button');$('centerNode').click();
    const recipe=Recipes.capture(original,root);
    const restored=Recipes.restore(recipe,original,[],()=>{});
    const restoredBox=restored.children[restored.children.length-1];
    check(restoredBox.ax===0&&restoredBox.children[0].kind==='text'&&restoredBox.children[0].w===360&&restoredBox.children[1].emptySprite,'replay local nodes');
    const obj=JSON.parse(new TextDecoder().decode(pack(root,'Check')['Check/Check.prefab']));
    const node=obj.find(o=>o.__type__==='cc.Node'&&o._opacity===145);
    check(node._trs.array[0]===20&&node._trs.array[1]===-30&&node._contentSize.width===360,'export geometry');
    check(obj.some(o=>o.__type__==='cc.Sprite'&&o._spriteFrame===null),'empty sprite');
    check(obj.some(o=>o.__type__==='cc.Label'&&o._string==='文字'&&o['_N$horizontalAlign']===2),'new Label');
    console.log('inspector passed');
    select(layers[0]);createChild('Node');dim('w',160);dim('h',80);
    check(!document.querySelector('#components,#maskComp,#blockInput,#renderer,#pickImage,#resetImage,#imageInfo,#btn'),'removed component controls');
    createChild('Sprite');dim('w',50);dim('h',40);
    // The picker remains an adapter API. Older design packs retain these fields.
    const pic=await imageRPC('pickImage');
    check(pic.uuid==='proj-test'&&pic.path==='assets/fixture.png','project picker');
    const legacy=cloneTree(root),boxNode=legacy.children.at(-1),sprite=boxNode.children[0];
    Object.assign(boxNode,{mask:true,blockInput:true});
    Object.assign(sprite,{emptySprite:false,projectFrame:pic.uuid,projectPath:pic.path});
    await load(JSON.parse(JSON.stringify({version:1,root:legacy,original})));
    select(layers.find(e=>e.n===root.children.at(-1).children[0]));
    await wait(()=>projectImages.get(imageKey(selected.n))?.naturalWidth);
    check(selected.n.projectFrame==='proj-test'&&selected.parent.n.mask&&selected.parent.n.blockInput,'legacy component import');
    const invalid=cloneTree(selected.parent.n);invalid.emptySprite=true;
    let rejected=false;
    try{validate({version:1,root:invalid})}catch(e){rejected=e.message.includes('Mask')}
    check(rejected,'mask exclusive');
    const packed=JSON.parse(new TextDecoder().decode(pack(root,'Bound')['Bound/Bound.prefab']));
    check(packed.some(o=>o._spriteFrame?.__uuid__==='proj-test')&&packed.some(o=>o.__type__==='cc.Mask')&&packed.some(o=>o.__type__==='cc.BlockInputEvents'),'component export');
    // Replay an old text override through the real recipe and undo paths.
    const textTree=cloneTree(root),textNode=textTree.children.at(-1).children[0];
    delete textNode.projectFrame;delete textNode.projectPath;
    Object.assign(textNode,{renderOverride:'text',text:'文字',size:24,line:30,color:'#333333'});
    const textRule=Recipes.capture(original,textTree);
    change(()=>{root=Recipes.restore(textRule,original,[],()=>{});return root.children.at(-1).children[0]});
    check(selected.n.kind==='text'&&!selected.n.projectFrame,'switch renderer');
    $('undo').click();check(selected.n.projectFrame==='proj-test','restore frame');
    const r=canvas.getBoundingClientRect();
    check(r.width>0&&r.height>0,'stage size');
    function ptr(x,y,altKey=false){return {clientX:r.left+(x-root.x)*r.width/root.w,clientY:r.top+(y-root.y)*r.height/root.h,button:0,pointerId:1,altKey}}
    const near=(a,b)=>Math.abs(a-b)<.001;
    for(const dir of ['nw','n','ne','e','se','s','sw','w']){
      const h=handles(selected.n).find(q=>q.dir===dir);
      canvas.onpointerdown(ptr(h.x,h.y));check(gesture?.dir===dir,'handle '+dir);
      canvas.onpointermove(ptr(h.x+12,h.y+12,true));canvas.onpointerup({pointerId:1});
      check(!near(selected.n.w,50)||!near(selected.n.h,40),'resize '+dir);
      $('undo').click();check(near(selected.n.w,50)&&near(selected.n.h,40),'resize undo');
    }
    dim('x',-18);const cx=pivotX(selected.n),cy=pivotY(selected.n);
    canvas.onpointerdown(ptr(cx,cy));canvas.onpointermove(ptr(cx+17,cy));
    check(gesture.guides.x!=null&&near(pivotX(selected.n),pivotX(selected.parent.n)),'center snap');
    canvas.onpointerup({pointerId:1});$('undo').click();
    canvas.onpointerdown(ptr(cx,cy));canvas.onpointermove(ptr(cx+17,cy,true));
    check(near(pivotX(selected.n),cx+17),'bypass snap');finishGesture(true);
    check(near(pivotX(selected.n),cx),'cancel move');
    const bytes=Uint8Array.from(atob('PSD_SAMPLE'),v=>v.charCodeAt(0));
    await importPSD(new File([bytes],'test.psd'),{trim:true,buttons:true});
    check(layers.some(e=>e.n.kind==='text'&&e.n.text),'label');
    if(root.w===750){
      check(!$('psdTrim').checked,'trim default');
      const sizes=layers.filter(e=>e.img).map(e=>[e.n.name,e.n.x,e.n.y,e.n.w,e.n.h,e.n.png]);
      await importPSD(new File([bytes],'test.psd'),{trim:false,buttons:true});
      check(!!originalPSD,'missing composite');
      check(layers.filter(e=>e.img).every((e,i)=>!e.n.trimEdges.some(Boolean)&&e.img.width===e.n.sourceSize.w&&e.img.height===e.n.sourceSize.h),'source dimensions');
      const arrows=layers.filter(e=>e.n.name.includes('箭头'));
      check(arrows.length===2&&arrows.every(e=>e.img.width===107&&e.img.height===143&&sizes.some(a=>a[5]===e.n.png)),'both arrows original');
      check(layers.filter(e=>e.n.name.includes('按钮底图')).every(e=>sizes.some(a=>a[5]===e.n.png)),'button PNGs');
      select(arrows[0]);$('actualSize').click();check(canvas.width===750&&canvas.height===1624,'actual size');
      $('isolate').click();check($('singleCanvas').width===107,'solo');$('singleDialog').close();
      const hits=coverage(selected);
      check(hits.some(h=>h.e.n.name==='城堡底板'&&h.percent>0),'overlap');
      const sample=()=>Array.from(ctx.getImageData(510,822,1,1).data);
      const base=sample();setMix(100);check(sample().every((v,i)=>Math.abs(v-base[i])<3),'composite pixel');
      setMix(50);setMix(0);$('fit').click();
    }
    const files=pack(root,'Test');
    const prefab=JSON.parse(new TextDecoder().decode(files['Test/Test.prefab']));
    check(prefab.some(o=>o.__type__==='cc.Label'&&o._string),'text export');
    if(root.w===750){
      check(prefab.some(o=>o.__type__==='cc.LabelOutline'&&o._width===2&&o._color.r===104),'outline');
      check(prefab.some(o=>o.__type__==='cc.LabelShadow'&&o._offset.y===-3),'shadow');
      check(prefab.filter(o=>o.__type__==='cc.Label').length===10,'text count');
      const ids=Object.entries(files).filter(([k])=>k.endsWith('.png.meta')).flatMap(([,v])=>Object.values(JSON.parse(new TextDecoder().decode(v)).subMetas).map(x=>x.uuid));
      check(ids.length>0&&prefab.filter(o=>o.__type__==='cc.Sprite').every(o=>ids.includes(o._spriteFrame.__uuid__)),'sprite refs');
    }
    parent.postMessage(JSON.stringify({version:1,root,recipe:Recipes.capture(original,root),bridgeRevision:1}),'*');
  }catch(e){parent.postMessage('ERROR:'+e.stack,'*')}
};
const page=fs.readFileSync(runtime,'utf8').replace('</html>',()=>'<script>('+test.toString().replace('PSD_SAMPLE',fs.readFileSync(process.argv[2]||'tests/layout.psd').toString('base64'))+')()</script></html>');
const host=function(){
  const Editor={url(){return ''},Panel:{extend(settings){
    document.body.insertAdjacentHTML('beforeend',settings.template);document.querySelector('iframe').style.cssText='width:1280px;height:830px';
    settings.ready.call({$work:document.querySelector('iframe')});
  }},Ipc:{sendToMain(action,args,cb){
    const c=document.createElement('canvas');
    const pic={uuid:'proj-test',path:'assets/fixture.png',src:c.toDataURL()};
    const methods={pickImage:pic,getImage:pic,mapping:{source:'test',url:'assets/ui/Demo/Demo.prefab',textureDir:'textures',recipe:args.recipe,nodes:[{fileId:'root',path:'Demo'},{fileId:'item',path:'Demo/Item'}]},init:{},choose:{folder:'assets/art'},preview:{message:args.mode==='selected'?'ok':'bad'},write:{url:'db://assets/test',images:1}};
    if(action.endsWith(':write')&&args.data.root.children[0].active!==false)throw Error('missing state');
    cb(null,methods[action.split(':')[1]]);
  }}};
  function require(){return {readFileSync:()=>new TextDecoder().decode(Uint8Array.from(atob('EMBED'),c=>c.charCodeAt(0)))}}
  window.onmessage=e=>{if(e.source===document.querySelector('iframe').contentWindow&&typeof e.data==='string')fetch('/result',{method:'POST',body:e.data})};
  /*PANEL*/
};
try{
  fs.writeFileSync(dest,'<body><script>('+host.toString().replace('EMBED',Buffer.from(page).toString('base64')).replace('/*PANEL*/',()=>fs.readFileSync('cocos-ui-workbench/panel.js','utf8'))+')()</script></body>');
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
    if(result.startsWith('{')){
      try{
        const data=JSON.parse(result), {writeNew}=require('../cocos-ui-workbench/importer');
        const tmp=fs.realpathSync(fs.mkdtempSync(path.join(dir,'project-')));
        fs.mkdirSync(path.join(tmp,'assets'));
        const write=mode=>writeNew(tmp,'assets/ui','Test',data,1,null,mode);
        const out=write('new');
        require('assert').throws(()=>write('new'),/已存在/);
        if(data.root.designSource)require('assert').equal(write('preview').images,0);
        const pf=JSON.parse(fs.readFileSync(path.join(tmp,'assets/ui/Test/Test.prefab')));
        console.log('Disk export OK',out.images,'images',pf.filter(n=>n.__type__==='cc.Label').length,'Labels');
        result='OK:panel';
      }catch(e){result=e.stack}
    }
    if(result!=='OK:panel'){console.error(result);process.exitCode=1}
    else console.log('Sandbox panel, edit, history, directory selection, export and preview IPC passed');
    chrome.kill();server.close();server.closeAllConnections();
  }
  server.listen(0,'127.0.0.1',()=>{
    chrome=spawn(process.env.CHROME,['--headless','--disable-gpu','--no-first-run','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
    chrome.on('close',()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  });
} catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e}
