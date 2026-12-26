const psdDialog=$('psdOptions');
let psdFile;
function choosePSD(f){
  if(!f)return;
  psdFile=f;$('psdName').textContent=f.name;
  psdDialog.showModal();
}
$('importPSD').onclick=()=>$('psdFile').click();
$('psdFile').onchange=e=>{choosePSD(e.target.files[0]);e.target.value=''};
async function importPSD(file,opt){
  const url=URL.createObjectURL(new Blob([$('workerCode').textContent],{type:'text/javascript'}));
  const w=new Worker(url);
  let timer;
  try{
    const data=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('PSD 解析超时，请拆分文件')),90000);
      w.onerror=e=>reject(Error(e.message||'PSD 线程无法启动'));
      w.onmessage=({data})=>{
        if(data.progress)show('正在读取图层 '+data.progress);
        else if(data.error)reject(Error(data.error));
        else resolve(data.result);
      };
      w.postMessage({file,opt});
    });
    if(!opt.hidden)each(data.root,n=>{if(n.active===false)n.skip=true});
    await load(data);
    show((data.warnings.some(w=>w.includes('源图透明'))?'源图透明，禁止增量覆盖 · ':'')+'PSD 已载入 · '+(layers.length-1)+' 个节点 · '+data.warnings.length+' 条提示');
  }finally{w.terminate();clearTimeout(timer);URL.revokeObjectURL(url)}
}
$('psdStart').onclick=async()=>{
  if($('importPSD').disabled)return;
  psdDialog.close();$('importPSD').disabled=true;show('正在解析 PSD…');
  try{await importPSD(psdFile,{trim:$('psdTrim').checked,hidden:$('psdHidden').checked,buttons:$('psdButtons').checked,raster:$('psdRaster').checked})}
  catch(e){show('导入失败 · '+e.message)}
  finally{$('importPSD').disabled=false;psdFile=null}
};
