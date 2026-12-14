const fs=require('node:fs');
const read=file=>fs.readFileSync('src/'+file,'utf8');
fs.writeFileSync('Workbench.html',read('page.html').replace('/*CORE*/',()=>read('core.js')).replace('/*APP*/',()=>read('app.js')));