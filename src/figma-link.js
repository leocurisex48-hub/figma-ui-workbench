// File keys and node IDs are the only parts of pasted URLs sent to Figma.
function parseDesignLink(value){
  let url;
  try{url=new URL(value.trim())}catch{}
  const path=url?.pathname.match(/^\/(?:design|file|proto)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?(?:\/|$)/);
  if(!path||!['https://figma.com','https://www.figma.com'].includes(url.origin)||url.username||url.password)
    throw Error('请粘贴 figma.com 的设计文件或画框链接');
  const id=url.searchParams.get('node-id')?.replace(/(\d)-(\d)/g,'$1:$2')||'';
  if(id&&!/^(?:I?\d+:\d+;)*I?\d+:\d+$/.test(id))throw Error('无法识别图层编号，请重新复制选区链接');
  return {key:path[2]||path[1],id};
}
async function apiRead(path,token,signal){
  const res=await fetch('https://api.figma.com/v1/'+path,{
    headers:{'X-Figma-Token':token},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal
  });
  if(res.status===429){
    const delay=Number(res.headers.get('Retry-After'));
    throw Error('Figma 请求额度受限，'+(delay>0?delay+' 秒后再试':'请稍后再试')+'，也可使用设计包');
  }
  if([401,403].includes(res.status))throw Error('请检查令牌有效期、file_content:read 权限和文件访问权限');
  if(res.status===404)throw Error('未找到文件或无权访问，请核对链接和账号');
  if(!res.ok)throw Error('Figma 读取失败（HTTP '+res.status+'）');
  return res.json();
}
function convertTree(source){
  const images=[],warnings=[];
  let count=0;
  function visit(n,depth){
    if(++count>10000||depth>80)throw Error('图层过多，请选择更小的画框');
    const b=n.absoluteBoundingBox||n.absoluteRenderBounds;
    if(!b)throw Error('无法获取图层边界：'+n.name);
    const item={fid:n.id,name:n.name,x:b.x,y:b.y,w:b.width,h:b.height,children:[],button:/\[button\]/i.test(n.name)};
    const visible=v=>v.visible!==false;
    const fills=(n.fills||[]).filter(visible);
    const solid=fills.length===1&&fills[0].type==='SOLID'?fills[0]:null;
    const plain=!/\[merge\]/i.test(n.name)&&!n.rotation&&!n.isMask&&
      !n.effects?.some(visible)&&!n.strokes?.some(visible)&&b.width>0&&b.height>0;
    const rgba=solid&&[solid.color.r,solid.color.g,solid.color.b,(solid.color.a??1)*(solid.opacity??1)];
    if(plain&&solid&&n.type==='TEXT'&&n.style?.fontSize&&n.characters?.trim()&&!n.characterStyleOverrides?.length){
      const s=n.style;
      return {...item,kind:'text',text:n.characters,size:s.fontSize,line:s.lineHeightPx||s.fontSize*1.2,
        align:Math.max(0,['LEFT','CENTER','RIGHT'].indexOf(s.textAlignHorizontal)),
        valign:Math.max(0,['TOP','CENTER','BOTTOM'].indexOf(s.textAlignVertical)),
        color:'#'+rgba.slice(0,3).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join(''),
        alpha:Math.round(255*rgba[3]*(n.opacity??1))};
    }
    const kids=n.children?.filter(visible);
    const clipped=n.clipsContent&&kids?.some(c=>{
      const r=c.absoluteRenderBounds||c.absoluteBoundingBox;
      return r&&(r.x<b.x||r.y<b.y||r.x+r.width>b.x+b.width||r.y+r.height>b.y+b.height);
    });
    if(plain&&kids&&!clipped&&!kids.some(c=>c.isMask)&&!n.cornerRadius&&!n.rectangleCornerRadii?.some(Boolean)&&
        !n.itemReverseZIndex&&(n.opacity??1)===1&&(!fills.length||solid)){
      item.kind='group';
      if(solid)item.children.push({...item,fid:n.id+'#fill',name:'Background',kind:'fill',button:false,children:[],rgba});
      for(const child of kids)item.children.push(visit(child,depth+1));
      return item;
    }
    if(kids||n.type==='TEXT')warnings.push(n.name+' 已合并为 PNG');
    const r=n.absoluteRenderBounds||b;
    Object.assign(item,{kind:'image',x:r.x,y:r.y,w:r.width,h:r.height});
    images.push({id:n.id,item});
    return item;
  }
  return {root:visit(source,0),warnings,images};
}
async function readDesign(key,id,token,signal,status,browse=false){
  const read=path=>apiRead(path,token,signal);
  status('正在读取图层…');
  let node;
  if(!id||id==='0:0'){
    const file=await read('files/'+key+'?depth=1');
    return {pages:[file.document]};
  }
  const path='files/'+key+'/nodes?ids='+encodeURIComponent(id);
  const shallow=browse||/^0:\d+$/.test(id);
  let result=await read(path+(shallow?'&depth=1':''));
  node=result.nodes?.[id]?.document;
  if(!node||node.visible===false)throw Error('图层不存在或已隐藏，请重新复制可见画框的链接');
  if(node.type==='CANVAS'||browse)return {pages:[node]};
  if(shallow&&node.type!=='DOCUMENT'){
    result=await read(path);
    node=result.nodes?.[id]?.document;
    if(!node)throw Error('图层已变更，请重新读取');
  }
  if(node.type==='DOCUMENT')return {pages:node.children};
  const {root,warnings,images}=convertTree(node);
  root.designSource='api:'+key+':'+node.id;
  let total=0,done=0;
  for(let i=0;i<images.length;i+=40){
    const batch=images.slice(i,i+40);
    status('正在请求切图 '+done+' / '+images.length);
    const query=new URLSearchParams({ids:batch.map(x=>x.id).join(','),format:'png',scale:'1'});
    if(result.version)query.set('version',result.version);
    const data=await read('images/'+key+'?'+query);
    async function worker(){
      while(batch.length){
        const {item,id}=batch.shift();
        const src=data.images?.[id];
        if(!src||new URL(src).protocol!=='https:')throw Error('无法导出图片：'+item.name);
        // Signed image URLs must never receive the Figma API token.
        const response=await fetch(src,{credentials:'omit',referrerPolicy:'no-referrer',signal});
        if(!response.ok)throw Error('下载切图失败：'+item.name);
        const bytes=new Uint8Array(await response.arrayBuffer());
        total+=bytes.length;
        if(total>74*1024*1024)throw Error('图片总量过大，请拆分画框');
        let raw='';
        for(let p=0;p<bytes.length;p+=16384)raw+=String.fromCharCode(...bytes.subarray(p,p+16384));
        item.png=btoa(raw);
        status('已下载 '+(++done)+' / '+images.length);
      }
    }
    await Promise.all(Array.from({length:4},worker));
  }
  return {root,warnings,version:1};
}
if(typeof module!=='undefined')module.exports={parseDesignLink,readDesign,convertTree};
