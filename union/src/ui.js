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

// Coordinates are PSD pixels. This changes the clip only, never the item bounds.
const scrollProps=document.createElement('div')
scrollProps.hidden=true
$('nodeName').after(scrollProps)
scrollProps.innerHTML='<div class="row"><select aria-label="列表方向"><option value="">选择方向</option><option value="x">横向 →</option><option value="y">纵向 ↓</option></select><input type="number" placeholder="自动间距" aria-label="间距"></div><div class="row">'+['左','上','宽','高'].map(k=>'<label>'+k+'<input style="width:100%" type="number" aria-label="视口'+k+'"></label>').join('')+'</div><button type="button">确认视口</button>'
const rangeNote=document.createElement('small')
rangeNote.style.cssText='display:block;overflow-wrap:anywhere'
scrollProps.prepend(rangeNote)
const [axis,gap,...rect]=scrollProps.querySelectorAll('select,input')
window.psdProps=n=>{
  const role=root?.psdRoot&&PSD.role(n)
  if(root?.psdRoot)$('badge').textContent=role?'PSD · '+role:({image:'Sprite',text:'Label',group:'Node'})[n.kind]
  const body=role==='content'&&(n.psdReview||n.psdGuided||n.psdManual)
  scrollProps.hidden=role!=='scroll'&&!body
  if(scrollProps.hidden)return
  axis.parentElement.hidden=!!body
  axis.parentElement.style.display=body?'none':'flex'
  rect.forEach((el,i)=>{el.step='any';el.disabled=!!body&&i>1})
  rangeNote.textContent=[n.psdPath,n.psdReview?n.psdReason:n.psdManual?'已手动确认':n.psdGuided?'文档参考线 · 像素':''].filter(Boolean).join(' · ')
  axis.value=n.psdAxis||''
  gap.value=n.psdGap??''
  rect.forEach((el,i)=>el.value=n[['x','y','w','h'][i]])
  scrollProps.querySelector('button').textContent=body?'确认主体位置':n.psdReview?'请确认方向与视口':'应用方向与视口'
}
scrollProps.querySelector('button').onclick=()=>{
  const n=selected.n
  const body=PSD.role(n)==='content'
  if(selected.locked||!body&&PSD.role(n)!=='scroll')return
  const [x,y,w,h]=rect.map(el=>el.valueAsNumber)
  if((!body&&!axis.value)||![x,y,w,h].every(v=>Number.isFinite(v)&&Math.abs(v)<=32768)||w<=0||h<=0)return show('请选择方向，填写左、上、宽、高')
  const fields=body?{x,y}:{x,y,w,h,psdAxis:axis.value,psdGap:gap.value===''?undefined:gap.valueAsNumber}
  change(()=>Object.assign(n,fields,{psdManual:true,psdReview:false,psdGuided:false,psdReason:''}))
}
