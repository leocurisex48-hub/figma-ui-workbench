const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const {read}=require('../cocos-ui-workbench/project-image');
const {writeNew}=require('../cocos-ui-workbench/importer');
const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'cui-sprite-')));
try {
  const rel='assets/coin.png',file=path.join(dir,rel);
  fs.mkdirSync(path.dirname(file));
  for(const ext of ['','.meta'])fs.copyFileSync(process.argv[2]+ext,file+ext);
  const data=read(dir,rel);
  assert(data.src.startsWith('data:image/png;'));
  assert.throws(()=>read(dir,'assets/../secret.png'));
  const tree={kind:'group',name:'Icon',x:0,y:0,w:48,h:48,projectFrame:data.uuid,projectPath:rel,children:[]};
  const save=name=>writeNew(dir,'assets/ui',name,{root:tree,version:1,bridgeRevision:1},1,null);
  assert.strictEqual(save('Coin').images,0);
  const result=JSON.parse(fs.readFileSync(path.join(dir,'assets/ui/Coin/Coin.prefab')));
  assert(result.find(o=>o.__type__==='cc.Sprite')._spriteFrame.__uuid__===data.uuid);
  fs.writeFileSync(file+'.meta',fs.readFileSync(file+'.meta','utf8').replace(data.uuid,'new-uuid'));
  assert.throws(()=>save('Changed'),/UUID/);
  fs.unlinkSync(file);
  assert.throws(()=>save('Missing'));
  console.log('PASS project SpriteFrame, no copy, changed UUID, missing file, path boundary');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
