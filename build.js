const fs=require('node:fs');
const read=file=>fs.readFileSync('src/'+file,'utf8');
fs.writeFileSync('Workbench.html',read('page.html').replace('/*CORE*/',()=>read('core.js')).replace('/*APP*/',()=>['app.js','editor.js','figma-link.js','link-ui.js','bridge-ui.js'].map(read).join('\n')));
// Bundle the same serializer for Creator 2.4's older Electron runtime.
const legacy=read('core.js').split('// ZIP store mode')[0]
  .replace('new TextEncoder()',"{encode:text=>Buffer.from(text,'utf8')}")
  .replace('crypto.randomUUID()',`require('crypto').randomBytes(16).toString('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-4$3-8$4-$5')`)
  .replace("replaceAll('-','')","split('-').join('')")
  .replace('Uint8Array.from(atob(n.png),c=>c.charCodeAt(0))',"new Uint8Array(Buffer.from(n.png,'base64'))")
  .replace(/n\.(alpha|align|valign)\?\?(\d+)/g,'(n.$1==null?$2:n.$1)');
fs.writeFileSync('creator/figma-ui-workbench/core.js',legacy+'\nmodule.exports={validate,pack,safeName};\n');
