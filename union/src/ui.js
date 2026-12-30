const psdDialog=$('psdOptions');
let psdFile;
function choosePSD(f){
  if(!f)return;
  psdFile=f;$('psdName').textContent=f.name;
  psdDialog.showModal();
}
$('importPSD').onclick=()=>$('psdFile').click();
$('psdFile').onchange=e=>{choosePSD(e.target.files[0]);e.target.value=''};
async function importPSD(file,opt,guard){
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

    if(!await load(data,false,null,guard))return;
    show((data.warnings.some(w=>w.includes('源图透明'))?'源图透明，禁止增量覆盖 · ':'')+'PSD 已载入 · '+(layers.length-1)+' 个节点 · '+data.warnings.length+' 条提示');
  }finally{w.terminate();clearTimeout(timer);URL.revokeObjectURL(url)}
}
$('psdStart').onclick=async()=>{
  if($('importPSD').disabled)return;
  const guard=beginSource();if(!guard)return;
  psdDialog.close();$('importPSD').disabled=true;show('正在解析 PSD…');
  try{await importPSD(psdFile,{trim:$('psdTrim').checked,hidden:$('psdHidden').checked,buttons:$('psdButtons').checked,raster:$('psdRaster').checked},guard)}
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
  scrollProps.hidden=role!=='scroll'&&!body&&!PSD.list?.(n)
  if(scrollProps.hidden)return
  axis.parentElement.hidden=!!body
  axis.parentElement.style.display=body?'none':'flex'
  rect.forEach((el,i)=>{el.step='any';el.disabled=!!body&&i>1})
  rangeNote.toggleAttribute('data-scroll-summary',!body)
  rangeNote.style.whiteSpace='pre-wrap'
  if(body){
    rangeNote.textContent=[n.psdPath,n.psdReview?n.psdReason:n.psdManual?'已手动确认':n.psdGuided?'文档参考线 · 像素':''].filter(Boolean).join(' · ')
    delete rangeNote.dataset.state
  }else{
    const summary=PSD.listSummary(n,root,$('output').value,safeName)
    rangeNote.textContent=summary.text
    rangeNote.dataset.state=summary.warning?'warning':'ready'
  }
  axis.value=n.psdAxis||''
  gap.value=n.psdGap??''
  const suggested=body&&n.psdReview&&n.psdSuggestion
  if(suggested)rangeNote.textContent+=' · 已填入参考线候选，核对后确认'
  rect.forEach((el,i)=>el.value=(suggested||n)[['x','y','w','h'][i]])
  scrollProps.querySelector('button').textContent=body?'确认主体位置':n.psdReview?'请确认方向与视口':'应用方向与视口'
}
scrollProps.querySelector('button').onclick=()=>{
  const n=selected.n
  const body=PSD.role(n)==='content'
  if(selected.locked||!body&&PSD.role(n)!=='scroll'&&!PSD.list?.(n))return
  const [x,y,w,h]=rect.map(el=>el.valueAsNumber)
  if((!body&&!axis.value)||![x,y,w,h].every(v=>Number.isFinite(v)&&Math.abs(v)<=32768)||w<=0||h<=0)return show('请选择方向，填写左、上、宽、高')
  if(!body&&(gap.validity.badInput||gap.value!==''&&!(gap.valueAsNumber>=0&&gap.valueAsNumber<=8192)))return show('间距请留空或填写 0 到 8192 之间的数字')
  const fields=body?{x,y}:{x,y,w,h,manualRect:true,psdAxis:axis.value,psdGap:gap.value===''?undefined:gap.valueAsNumber}
  change(()=>Object.assign(n,fields,{psdManual:true,psdReview:false,psdGuided:false,psdReason:''}))
}

function chooseLanhu(){
  const picker=document.createElement('input')
  picker.type='file';picker.multiple=true;picker.accept='.json,.png'
  picker.onchange=()=>importLanhuFiles([...picker.files])
  picker.click()
}
async function importLanhuFiles(files){
  try{
    const layouts=files.filter(f=>/\.json$/i.test(f.name))
    if(layouts.length!==1)throw Error('请选择一份布局 JSON，可同时选中 PNG 切图')
    if(files.reduce((sum,f)=>sum+f.size,0)>100*1024*1024)throw Error('导入总量超过 100 MB')
    const guard=beginSource()
    if(!guard)return
    const data=JSON.parse(await layouts[0].text()), images=new Map()
    for(const f of files.filter(f=>/\.png$/i.test(f.name))){
      if(images.has(f.name))throw Error('重名切图 '+f.name)
      const url=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=()=>reject(Error('读取失败 '+f.name))
        reader.readAsDataURL(f)
      })
      images.set(f.name,url.split(',')[1])
    }
    if(guard())await load(LanhuLayout.convert(data,images),false,null,guard)
  }catch(e){show('蓝湖导入失败 · '+e.message)}
}

$('importLanhu').onclick=chooseLanhu
document.addEventListener('click',event=>{
  if(event.target.closest('[data-source-action="lanhu"]'))chooseLanhu()
})
