const fs=require('node:fs');
const read=file=>fs.readFileSync('src/'+file,'utf8');
fs.writeFileSync('Workbench.html',read('page.html').replace('/*CORE*/',()=>read('core.js')).replace('/*APP*/',()=>['app.js','editor.js','node-tools.js','figma-link.js','link-ui.js','bridge-ui.js'].map(read).join('\n')));
// Bundle the same serializer for Creator 2.4's older Electron runtime.
const legacy=read('core.js').split('// ZIP store mode')[0]
  .replace('new TextEncoder()',"{encode:text=>Buffer.from(text,'utf8')}")
  .replace('crypto.randomUUID()',`require('crypto').randomBytes(16).toString('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-4$3-8$4-$5')`)
  .replace("replaceAll('-','')","split('-').join('')")
  .replace('Uint8Array.from(atob(n.png),c=>c.charCodeAt(0))',"new Uint8Array(Buffer.from(n.png,'base64'))")
  .replace(/n\.(alpha|align|valign)\?\?(\d+)/g,'(n.$1==null?$2:n.$1)');
fs.writeFileSync('creator/figma-ui-workbench/core.js',legacy+'\nmodule.exports={validate,pack,safeName};\n');

// Creator 2.4.10 embeds Electron with Node 14 and Chromium 91.
const runtime='creator/figma-ui-workbench/runtime/';
fs.mkdirSync(runtime+'bridge',{recursive:true});
const page=fs.readFileSync('Workbench.html','utf8').replace('</html>',()=>'<script>'+read('creator-ui.js')+'</script></html>')
  .replace('crypto.randomUUID()', "Array.from(crypto.getRandomValues(new Uint8Array(16)),(v,i)=>([4,6,8,10].includes(i)?'-':'')+(i===6?v&15|64:i===8?v&63|128:v).toString(16).padStart(2,'0')).join('')");
fs.writeFileSync(runtime+'Workbench.html',page);
for(const file of ['server.js','pairing.js','tools.js']){
  const source=fs.readFileSync('bridge/'+file,'utf8').split('if(require.main===module)')[0]
    .replaceAll("require('node:","require('").replace('../src/core','../../core')
    .replace('Object.hasOwn(','Object.prototype.hasOwnProperty.call(')
    .replace("toString('base64url')","toString('base64').replace(/\\+/g,'-').replace(/\\//g,'_')");
  fs.writeFileSync(runtime+'bridge/'+file,source+(file==='server.js'?'\nmodule.exports={createBridge};\n':''));
}
