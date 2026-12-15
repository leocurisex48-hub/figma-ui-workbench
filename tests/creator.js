'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
const {writeNew}=require('../creator/figma-ui-workbench/importer');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'creator-check-'));
const plugin='../creator/figma-ui-workbench/';
const http=require('http');
async function bridge(){
  const {server,pair}=require(plugin+'runtime/bridge/server').createBridge();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const info=await require(plugin+'importer').request(pair,'/status',server.address().port);
    assert.strictEqual(info.current,null);
    const auth=await new Promise((resolve,reject)=>{
      const req=http.request({host:'127.0.0.1',port:server.address().port,path:'/approve',method:'POST',
        headers:{Origin:'null',Authorization:'Bearer '+pair}},res=>{res.resume();resolve(res.statusCode)});
      req.on('error',reject);req.end();
    });
    assert.strictEqual(auth,200);
  }finally{server.close()}
}
(async()=>{
  try{
    fs.mkdirSync(path.join(dir,'assets'));
    const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    const node={name:'icon',x:0,y:0,w:1,h:1,kind:'image',png,children:[],fid:'x',active:false};
    const data={version:1,bridgeRevision:1,root:{...node,name:'Demo',kind:'group',active:true,designSource:'test',children:[node,{...node,skip:true}]}};
    const write=(images='assets/art',mode='new')=>writeNew(dir,'assets/ui','Demo',data,1,null,mode,null,images);
    assert.throws(()=>write('assets/../outside'));
    const result=write();
    assert.strictEqual(result.url,'db://assets/ui/Demo/Demo.prefab');
    const nodes=JSON.parse(fs.readFileSync(path.join(dir,'assets/ui/Demo/Demo.prefab'))).filter(x=>x.__type__==='cc.Node');
    assert.strictEqual(nodes.length,2);assert.strictEqual(nodes[1]._active,false);
    assert(fs.existsSync(path.join(dir,'assets/art/Demo/001_icon.png.meta')));
    assert.throws(()=>write());
    assert.throws(()=>write('assets','preview'));
    assert.strictEqual(write('assets/art','preview').unchanged,1);
    await bridge();
    console.log('Creator split paths, active, exclusion, sync, overwrite and runtime bridge passed');
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
