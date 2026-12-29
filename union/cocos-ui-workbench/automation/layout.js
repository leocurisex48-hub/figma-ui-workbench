'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert')
const stat=f=>fs.lstatSync(f,{throwIfNoEntry:false})
module.exports=function(project,name,files,map){
 assert(/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(name),'NAME')
 const base=fs.realpathSync(project),assets=path.join(base,'assets')
 assert(fs.realpathSync(assets)===assets,'LINK')
 const root=name+'/prefab/dialog/'+name+'.prefab',entries=[],dirs=[],written=[],owned=new Set()
 const absent=f=>assert(!stat(f),'EXISTS '+path.basename(f))
 function safe(f){
  let p=base
  for(const k of path.relative(base,path.dirname(f)).split(path.sep)){
   assert(k&&k!=='.'&&k!=='..','PATH')
   p=path.join(p,k)
   const st=stat(p)
   if(st){assert(st.isDirectory()&&!st.isSymbolicLink(),'LINK');const m=stat(p+'.meta');if(m)assert(m.isFile()&&m.nlink===1,'META LINK')}
   else absent(p+'.meta')
  }
 }
 for(const rel of [name,'images/'+name,'scripts/'+name,'prefab/render/'+name,'prefab/dialog/'+name,'prefab/dialog/'+name+'.prefab',root]){
  const f=path.join(assets,rel);safe(f);
  const folder=path.dirname(f),key=path.basename(f).toLowerCase()
  if(stat(folder)&&fs.readdirSync(folder).some(k=>[key,key+'.meta'].includes(k.toLowerCase())))throw Error('EXISTS '+name+'，可尝试 '+name.slice(0,38)+'02')
  absent(f);absent(f+'.meta')
 }
 for(const [k,v] of Object.entries(files)){
  assert(k.startsWith(name+'/')&&!k.includes('..')&&!/[\\:\0]/.test(k),'PATH')
  const leaf=path.basename(k),bare=leaf.replace(/\.meta$/,'')
  assert(k===name+'/'+leaf||k===name+'/textures/'+leaf,'PATH')
  const rel=bare===name+'.prefab'?'prefab/dialog/'+leaf:
    bare.endsWith('.png')?'images/'+leaf:
    /\.(js|ts)$/.test(bare)?'scripts/'+leaf:
    bare.endsWith('.prefab')?'prefab/'+(/Dialog\d*\.prefab$|^Detail\.prefab$/.test(bare)?'dialog':'render')+'/'+leaf:null
  assert(rel,'TYPE '+leaf)
  entries.push([path.join(assets,name,rel),Buffer.from(v)])
 }
 assert(files[name+'/'+name+'.prefab']&&files[name+'/'+name+'.prefab.meta'],'ENTRY')
 if(map){
  const id=crypto.createHash('sha256').update('assets/'+root).digest('hex')
  entries.push([path.join(base,'.fui-sync',id+'.json'),Buffer.from(JSON.stringify({...map,textureDir:'../../images'}))])
 }
 entries.sort(([a],[b])=>Number(a===path.join(assets,root))-Number(b===path.join(assets,root))||Number(b.endsWith('.meta'))-Number(a.endsWith('.meta')))
 for(const [f] of entries){safe(f);absent(f);assert(!owned.has(f.toLowerCase()),'DUPLICATE');owned.add(f.toLowerCase())}
 const scripts=new Set(entries.filter(([f])=>/\.(js|ts)$/i.test(f)).map(([f])=>path.parse(f).name.toLowerCase()))
 function check(dir){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   if(e.isDirectory())check(path.join(dir,e.name))
   else if(/\.(js|ts)(\.meta)?$/i.test(e.name)&&scripts.has(e.name.replace(/\.(js|ts)(\.meta)?$/i,'').toLowerCase()))throw Error('脚本重名 '+e.name+'，请换用 '+name.slice(0,38)+'02')
  }
 }
 if(scripts.size)check(assets)
 const tmp=fs.mkdtempSync(path.join(base,'.workbench-'))
 try{
  entries.forEach(([f,v],i)=>{
   const t=path.join(tmp,String(i));fs.writeFileSync(t,v,{flag:'wx'});assert(fs.readFileSync(t).equals(v))
  })
  entries.forEach(([f,v],i)=>{
   safe(f)
   let p=base
   for(const k of path.relative(base,path.dirname(f)).split(path.sep)){
    p=path.join(p,k)
    if(!stat(p)){fs.mkdirSync(p);dirs.push(p)}
    assert(fs.lstatSync(p).isDirectory()&&fs.realpathSync(p)===p,'LINK')
   }
   const t=path.join(tmp,String(i))
   fs.linkSync(t,f);written.push([t,f,v])
  })
 }catch(e){
  for(const [t,f,v] of written.reverse())try{safe(f);if(stat(f)?.ino===stat(t).ino&&fs.readFileSync(f).equals(v))fs.unlinkSync(f)}catch{}
  for(const d of dirs.reverse())try{safe(d);fs.rmdirSync(d)}catch{}
  throw e
 }finally{
  for(let i=0;i<entries.length;i++){
   const t=path.join(tmp,String(i))
   if(stat(t))fs.unlinkSync(t)
  }
  fs.rmdirSync(tmp)
 }
 return 'db://assets/'+root
}
