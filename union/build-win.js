'use strict'
// Build a new local Windows plugin copy. Never patch the tracked macOS package.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
if(process.platform!=='win32'||process.arch!=='x64'||!process.argv[2])
  throw Error('Usage: node build-win.js <new-output-directory> (Windows x64)')
const out=path.resolve(process.argv[2]),src=path.join(__dirname,'cocos-ui-workbench')
if(fs.existsSync(out)||out.toLowerCase().startsWith(src.toLowerCase()+path.sep))throw Error('Choose an unused output directory')
cp.execFileSync(process.execPath,['build.js'],{cwd:__dirname,stdio:'inherit'})
fs.mkdirSync(out)
fs.cpSync(src,out,{recursive:true,filter:f=>path.basename(f)!=='node_modules'})
const dir=path.join(out,'automation'),base='modules/p01/node_modules/'
const rules=JSON.parse(fs.readFileSync(path.join(dir,'dependencies.json')))
const lf=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n')
const binding=base+'@napi-rs/canvas/js-binding.js',gen='modules/p11-generation/index.js'
const stub=lf(path.join(__dirname,'arm64-binding.js')),generator=lf(path.join(dir,gen))
if(hash(stub)!==rules[binding]||hash(generator)!==rules[gen])throw Error('Unexpected source files')
cp.execFileSync('cmd.exe',['/d','/c','npm.cmd ci --ignore-scripts --omit=dev --no-audit --no-fund'],{
  cwd:path.join(dir,'modules/p01'),stdio:'inherit',windowsHide:true
})
const win=stub.replaceAll('darwin-arm64','win32-x64-msvc').replace('arm64 distribution','Windows distribution')
fs.writeFileSync(path.join(dir,binding),win)
fs.writeFileSync(path.join(dir,gen),generator)
for(const name of Object.keys(rules))if(name.startsWith(base+'@napi-rs/canvas-darwin-arm64/'))delete rules[name]
rules[binding]='39b0aa655ecad3142beaba806d1a56167fed00ccac198e854a00321202de5152'
rules[base+'.package-lock.json']='660a6d0df6aa079ab135e92615ae1c3c24db6f9121af4127ca625347fd76ce3b'
rules[base+'@napi-rs/canvas-win32-x64-msvc/package.json']='c832c82a4532815823bc620bd9f94ae987f5b96f24fdcf9fc9ad938726715091'
rules[base+'@napi-rs/canvas-win32-x64-msvc/skia.win32-x64-msvc.node']='30646342fc284109aa9542155287d37147c97132d5168cf621f851a9c69e0c99'
fs.writeFileSync(path.join(dir,'dependencies.json'),JSON.stringify(rules,null,2))
require(path.join(dir,'preflight'))()
console.log('Windows plugin verified:',out)
