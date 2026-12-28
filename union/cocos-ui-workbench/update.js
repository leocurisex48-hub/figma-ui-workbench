'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),https=require('https')
const plugin='cocos-ui-workbench',repo='leocurisex48-hub/figma-ui-workbench'
const current=require('./package.json').version
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
function check(ok,msg='更新包格式异常，已停止'){if(!ok)throw Error(msg)}
function version(v){
 const m=typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-dev\.(0|[1-9]\d{0,5})(?:-r([1-9]\d{0,5}))?)?$/.exec(v)
 return m&&[+m[1],+m[2],+m[3],m[4]?+m[4]:Infinity,+(m[5]||0)]
}
function compare(a,b){
 const x=version(a),y=version(b);check(x&&y)
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]>y[i]?1:-1
 return 0
}
function get(url,limit,hops=0){
 const u=new URL(url)
 check(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hops<=3&&
 (u.hostname==='api.github.com'&&u.pathname==='/repos/'+repo+'/releases'||
 u.hostname==='github.com'&&u.pathname.startsWith('/'+repo+'/releases/download/')||
 hops>0&&['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname)),'拒绝非官方地址')
 return new Promise((resolve,reject)=>{
  let size=0,parts=[]
  const req=https.get(u,{headers:{'User-Agent':'Cocos-UI-Workbench/'+current}},r=>{
   const s=r.statusCode
   if([301,302,303,307,308].includes(s)){
    clearTimeout(timer);r.destroy()
    try{resolve(get(new URL(r.headers.location,u),limit,hops+1))}catch(e){reject(Error('重定向异常'))}
    return
   }
   if(s!==200){r.destroy();return fail([403,429].includes(s)?'GitHub 限流，请稍后再试':'下载失败 HTTP '+s)}
   if(+r.headers['content-length']>limit)return fail('下载超限')
   r.on('data',b=>{size+=b.length;if(size>limit)return fail('下载超限');parts.push(b)})
   r.on('error',()=>fail('下载中断')).on('aborted',()=>fail('下载中断'))
   r.on('end',()=>{clearTimeout(timer);if(!r.complete)return fail('下载不完整');resolve(Buffer.concat(parts))})
  })
  function fail(m){clearTimeout(timer);reject(Error(m));req.destroy()}
  const timer=setTimeout(()=>fail('连接超时，请重试'),45000)
  req.on('error',()=>fail('联网失败，请检查网络'))
 })
}
async function latest(fetch){
 let best
 for(let i=1;i<=10;i++){
  const rows=JSON.parse(await fetch('https://api.github.com/repos/'+repo+'/releases?per_page=100&page='+i,4194304))
  check(Array.isArray(rows)&&rows.length<=100,'版本列表异常')
  for(const row of rows){
   if(!row||row.draft!==false||typeof row.tag_name!=='string'||!row.tag_name.startsWith('v')||!Array.isArray(row.assets))continue
   const v=row.tag_name.slice(1)
   if(!version(v)||best&&compare(best.v,v)>=0)continue
   const zip='Creator-'+v+'.zip',assets=[]
   for(const name of [zip,'SHA256SUMS']){
    const matches=row.assets.filter(a=>a&&a.name===name)
    const url='https://github.com/'+repo+'/releases/download/v'+v+'/'+name
    if(matches.length!==1||matches[0].browser_download_url!==url||matches[0].state!=='uploaded')break
    assets.push({url,digest:matches[0].digest,size:matches[0].size})
   }
   if(assets.length===2)best={v,zip,assets,notes:typeof row.body==='string'?row.body.slice(0,6000):''}
  }
  if(rows.length<100){check(best,'未找到可核实的官方发行包');return best}
 }
 throw Error('版本列表过长，未完成查询')
}
async function download(item,fetch){
 const [zip,sums]=item.assets
 async function read(a,max){
  check(Number.isSafeInteger(a.size)&&a.size>0&&a.size<=max,'附件大小异常')
  const b=await fetch(a.url,a.size)
  check(b.length===a.size&&(a.digest==null||a.digest==='sha256:'+sha(b)),'附件摘要或大小不符')
  return b
 }
 const lines=(await read(sums,65536)).toString().split(/\r?\n/).filter(l=>l.trim().split(/\s+/).pop()===item.zip)
 check(lines.length===1&&/^[a-f0-9]{64}  /.test(lines[0])&&lines[0].slice(66)===item.zip,'校验清单异常')
 const data=await read(zip,50331648)
 check(sha(data)===lines[0].slice(0,64),'SHA256 校验失败')
 return data
}
// Accept the regular-file ZIP profile emitted by union/package.py only.
const table=Array.from({length:256},(_,i)=>{
 for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0)
 return i
})
function crc(b){
 let v=-1
 for(const byte of b)v=(v>>>8)^table[(v^byte)&255]
 return (v^-1)>>>0
}
function unpack(b,dir,v){
 const u=i=>b.readUInt16LE(i),d=i=>b.readUInt32LE(i)
 const end=b.length-22
 check(end>0&&d(end)===0x06054b50&&!d(end+4)&&!u(end+20))
 let p=d(end+16),next=0,total=0
 const n=u(end+10),names=new Set()
 check(n>0&&n<=1024&&u(end+8)===n&&p+d(end+12)===end)
 for(let i=0;i<n;i++){
  const q=d(p+42),len=u(p+28),z=d(p+20),size=d(p+24)
  check(d(p)===0x02014b50&&q===next&&d(q)===0x04034b50&&u(p+40)===0o100644)
  check(!u(p+8)&&u(p+10)===8&&!u(p+30)&&!u(p+32)&&!u(p+34)&&!u(q+28))
  check(b.slice(p+8,p+30).equals(b.slice(q+6,q+28)))
  const name=b.slice(p+46,p+46+len).toString()
  check(name.startsWith(plugin+'/')&&name.length<=240&&name.split('/').every(x=>/^[a-zA-Z0-9_@.+-]+$/.test(x)&&x!=='.'&&x!=='..')&&!names.has(name.toLowerCase()))
  names.add(name.toLowerCase())
  check(name===b.slice(q+30,q+30+len).toString()&&size<=33554432&&(total+=size)<=83886080)
  next=q+30+len+z
  check(next<=d(end+16))
  const buf=require('zlib').inflateRawSync(b.slice(q+30+len,next),{maxOutputLength:size||1})
  check(buf.length===size&&crc(buf)===d(p+16))
  const target=path.join(dir,name)
  fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700})
  fs.writeFileSync(target,buf,{flag:'wx',mode:0o600})
  p+=46+len
 }
 check(p===end&&next===d(end+16))
 const root=path.join(dir,plugin)
 identity(root,v)
 const sender=path.join(root,'figma')
 check(fs.existsSync(sender)&&fs.readdirSync(sender).sort().join(',')==='code.js,manifest.json,ui.html','Figma 发送端文件不完整')
 const manifest=JSON.parse(fs.readFileSync(path.join(sender,'manifest.json'),'utf8'))
 check(manifest.id==='1583062113746140801'&&manifest.main==='code.js'&&manifest.ui==='ui.html','Figma 发送端身份不符')
 for(const name of [manifest.main,manifest.ui]){
  const st=fs.lstatSync(path.join(sender,name))
  check(st.isFile()&&st.size>0,'Figma 发送端入口无效')
 }
 const deps=JSON.parse(fs.readFileSync(path.join(root,"automation/dependencies.json")))
 check(Object.keys(deps).length>0)
 for(const [name,digest] of Object.entries(deps)){
  check(name.startsWith("modules/")&&name.split("/").every(x=>x&&x!==".."&&x!=="."&&!x.includes("\\")))
  check(sha(fs.readFileSync(path.join(root,"automation",name)))===digest,"依赖校验失败")
 }
 return root
}
function identity(root,v){
 const m=JSON.parse(fs.readFileSync(path.join(root,'package.json')))
 check(m.name===plugin&&m.version===v&&m.main==='main.js','扩展身份或版本不符')
 for(const name of ['main.js','panel.js','runtime/Workbench.html','runner.js','automation/index.js']){
  const file=path.join(root,name)
  check(fs.realpathSync(file)===file&&fs.statSync(file).isFile()&&fs.statSync(file).size)
 }
}
function tree(root){
 const h=crypto.createHash('sha256')
 function walk(file){
  const st=fs.lstatSync(file)
  check(!st.isSymbolicLink(),'扩展目录存在链接')
  h.update(JSON.stringify([file.slice(root.length),st.mode]))
  if(st.isDirectory())for(const x of fs.readdirSync(file).sort())walk(path.join(file,x))
  else{check(st.isFile()&&st.nlink===1);h.update(sha(fs.readFileSync(file)))}
 }
 walk(root);return h.digest('hex')
}
function updater(root,fetch,confirm,home=require('os').homedir(),idle=()=>true){
 let busy=false,pending,offer
 return async function update(project,q){
  if(pending&&q.op==='check')return pending
  check(!busy&&!pending,'更新进行中或已安装，请下次启动后再试')
  busy=true
  try{
   check(path.isAbsolute(project)&&path.join(project,'packages',plugin)===root&&fs.realpathSync(root)===root,'仅支持项目级标准安装路径')
   identity(root,current)
   if(q.op==='check'){
    offer=null
    const item=await latest(fetch)
    if(compare(item.v,current)>0)offer={item,id:crypto.randomBytes(16).toString('hex'),stamp:tree(root),time:Date.now()}
    return {current,latest:item.v,notes:item.notes,id:offer&&offer.id}
   }
   check(q.op==='install'&&offer&&offer.id===q.id&&Date.now()-offer.time<600000,'请重新检查更新')
   const {item,stamp}=offer;offer=null
   if(!await confirm(item.v,project))return {cancelled:true}
   const fresh=await latest(fetch)
   check(JSON.stringify(item)===JSON.stringify(fresh)&&compare(item.v,current)>0,'版本已变化，请重新检查')
   const data=await download(item,fetch)
   check(idle(),'请等待当前操作结束')
   const store=path.join(home,'Library','Application Support','CocosUIWorkbenchUpdates',sha(project))
   check(!store.startsWith(project+path.sep),'备份必须位于工程外')
   let parent=home
   for(const part of path.relative(home,store).split(path.sep)){
    parent=path.join(parent,part)
    try{fs.mkdirSync(parent,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
    check(fs.realpathSync(parent)===parent&&fs.statSync(parent).isDirectory(),'备份路径不安全')
   }

   check(fs.realpathSync(store)===store&&fs.statSync(store).isDirectory()&&!(fs.statSync(store).mode&0o022))
   const lock=path.join(store,'install.lock')
   fs.mkdirSync(lock)
   try{
    const dir=fs.mkdtempSync(path.join(store,'upgrade-'))
    const backup=path.join(dir,'previous')
    let keep=false
    try{
     const staged=unpack(data,dir,item.v),expected=tree(staged)
     check(fs.realpathSync(root)===root&&fs.statSync(dir).dev===fs.statSync(root).dev&&tree(root)===stamp,'扩展有变化，请重新检查')
     fs.writeFileSync(path.join(dir,'previous.sha256'),stamp+'\n',{flag:'wx'})
     check(idle(),'当前任务未结束，请稍后重试')
     fs.renameSync(root,backup);keep=true
     try{
      fs.renameSync(staged,root)
      check(tree(root)===expected&&tree(backup)===stamp)
     }catch(e){
      try{if(fs.existsSync(root))fs.renameSync(root,staged);fs.renameSync(backup,root);keep=false}
      catch(err){throw Error('需手动恢复，请保留 '+backup)}
      throw Error('安装失败，已恢复原版')
     }
     pending={current,pending:item.v,backup}
     return pending
    }finally{if(!keep){if(fs.rmSync)fs.rmSync(dir,{recursive:true});else fs.rmdirSync(dir,{recursive:true})}}
   }finally{fs.rmdirSync(lock)}
  }finally{busy=false}
 }
}
exports.updater=updater
exports.compare=compare
exports.get=get
exports.latest=latest
exports.unpack=unpack
exports.tree=tree
exports.create=idle=>updater(__dirname,get,async (v,project)=>{
 const r=await require('electron').dialog.showMessageBox({type:'question',buttons:['取消','备份并升级'],defaultId:0,cancelId:0,message:'从官方 GitHub 下载 '+v+' 并替换本项目工作台及内置 Figma 发送端？',detail:'目标工程 '+project+'。请先保存草稿并关闭 Figma 工作台插件。不会自动关闭编辑器，重新载入扩展或下次正常启动后生效。'})
 return r.response===1
},require('os').homedir(),idle)
