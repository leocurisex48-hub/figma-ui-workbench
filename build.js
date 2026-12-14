const fs=require('node:fs');
const read=file=>fs.readFileSync('src/'+file,'utf8');
fs.writeFileSync('Workbench.html',read('page.html').replace('/*CORE*/',()=>read('core.js')).replace('/*APP*/',()=>['app.js','editor.js','figma-link.js','link-ui.js'].map(read).join('\n')));