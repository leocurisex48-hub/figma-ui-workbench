const fs=require('fs'),read=p=>fs.readFileSync(p,'utf8'),dir='cocos-ui-workbench/';
const psd=read(dir+'psd.js')+'\n';
const worker=psd+'var exports={};\n'+read(dir+'vendor/psd-parser.js')+'\n'+read('src/worker.js');
const scopeSource=read(dir+'automation/scope-plan.js')
const scopeScript=JSON.stringify(read(dir+'automation/scopes.txt'))
const page=read('src/base.html').replace('/* PSD */',()=>psd+"const scopePlan=(()=>{const module={};"+scopeSource+";return module.exports})(),scopeScript="+scopeScript+";\nconst listStyle=(()=>{const module={};"+read(dir+'automation/style.js')+";return module.exports})()\n").replace('<!--EDIT_SCRIPT-->',()=>read('src/edit.js')+'\n'+read('src/compare.js')).replaceAll('Figma UI Workbench','Cocos UI Workbench')
.replace('节点映射 · 0.9','节点映射 · 1.3')
.replace('<button id="fromLink">','<button id="importPSD" class="primary">导入 PSD</button><input hidden id="psdFile" type="file" accept=".psd"><button id="fromLink">')
.replace('async function openPack(f){','async function openPack(f){if(f&&/\\.psd$/i.test(f.name))return choosePSD(f);')
.replace('if(e.img)ctx.drawImage(e.img,n.x,n.y,n.w,n.h);',`e.opacity=(!solo&&e.parent?e.parent.opacity:1)*(n.alpha??255)/255;
    if(e.img){ctx.save();ctx.globalAlpha=e.opacity;ctx.drawImage(e.img,n.x,n.y,n.w,n.h);ctx.restore()}`)
.replace('ctx.globalAlpha=(n.alpha??255)/255','ctx.globalAlpha=e.opacity')
.replaceAll('for(const n of pics)g.drawImage(cache.get(n.png),n.x-box.x,n.y-box.y,n.w,n.h);','for(const n of pics){g.globalAlpha=(n.alpha??255)/255;g.drawImage(cache.get(n.png),n.x-box.x,n.y-box.y,n.w,n.h)}')
.replace('</html>',()=>`<dialog id="psdOptions" style="max-width:420px;padding:24px;border-radius:14px;border:0">
<h3>导入 PSD</h3><p id="psdName" style="overflow-wrap:anywhere"></p>
<p><label><input id="psdTrim" type="checkbox"> 裁去透明边缘（默认保留原始像素范围）</label></p>
<p><label><input id="psdHidden" type="checkbox"> 导出隐藏层并保持未激活</label></p>
<p><label><input id="psdButtons" type="checkbox" checked> 将 btn_、button_、按钮_ 前缀识别为按钮</label></p>
<p><label><input id="psdRaster" type="checkbox"> 文字使用图片（默认生成可编辑 Label）</label></p>
<p>仅本机处理 RGB 8 位分层文件。复杂效果请先在 Photoshop 栅格化。导入会替换当前草稿。</p>
<button onclick="this.closest('dialog').close()">取消</button> <button class="primary" id="psdStart">导入工作台</button></dialog>
<script type="text/plain" id="workerCode">${worker.replace(/<\/script/gi,'<\\/script')}</script><script>${read('src/lanhu.js')}\n${read('src/ui.js')}</script></html>`);
fs.writeFileSync(dir+'runtime/Workbench.html',page.replace('</html>',()=>'<script>window.p11Reasons='+JSON.stringify(require('./cocos-ui-workbench/block').messages)+';'+read(dir+'automation/interaction.js')+'</script>'+read('src/auto.html')+'<style>'+read('src/visual.css')+'</style><script>'+read('src/visual.js')+'</script></html>'));

// Keep the standalone sender as the single source for both downloads.
const sender=dir+'figma';
if(!fs.existsSync(sender))fs.mkdirSync(sender);
if(!fs.lstatSync(sender).isDirectory())throw Error('Invalid Figma destination');
for(const file of ['manifest.json','code.js','ui.html']){
 const src='figma/'+file,dst=sender+'/'+file;
 if(!fs.lstatSync(src).isFile())throw Error(src);
 if(fs.existsSync(dst)){
  const st=fs.lstatSync(dst);
  if(!st.isFile()||st.nlink!==1)throw Error(dst);
  fs.unlinkSync(dst);
 }
 fs.writeFileSync(dst,fs.readFileSync(src),{flag:'wx'});
}
