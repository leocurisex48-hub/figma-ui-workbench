'use strict'
const LanhuLayout=(()=>{
  function convert(data,images=new Map()){
    const {name='Lanhu',width,height,layers,coordinates='absolute'}=data
    if(!['absolute','relative'].includes(coordinates))throw Error('坐标模式应为 absolute 或 relative')
    if(!Array.isArray(layers)||!layers.length)throw Error('需要包含 layers 的蓝湖布局文件')
    let count=0
    function size(v){
      if(!Number.isFinite(v)||v<=0||v>32768)throw Error('尺寸须在 0 到 32768 像素之间')
      return v
    }
    function layer(l,parent,depth){
      if(depth>60||++count>8000)throw Error('请拆分复杂画板')
      const n={name:String(l.name||'Layer'+count),x:l.x??l.left,y:l.y??l.top,
        w:size(l.w??l.width),h:size(l.h??l.height),children:[]}
      if(![n.x,n.y].every(Number.isFinite))throw Error(n.name+' 缺少坐标')
      if(coordinates==='relative'){n.x+=parent.x;n.y+=parent.y}
      if(l.opacity!=null){
        if(!Number.isFinite(l.opacity)||l.opacity<0||l.opacity>1)throw Error('透明度超出 0–1')
        n.alpha=Math.round(255*l.opacity)
      }
      if(l.children?.length){
        n.kind='group'
        n.children=l.children.map(x=>layer(x,n,depth+1))
      }else if(typeof l.text==='string'){
        const font=size(l.fontSize??24)
        Object.assign(n,{kind:'text',text:l.text,size:font,line:size(l.lineHeight??font*1.2),
          color:l.color??'#222222',align:l.align==='center'?1:l.align==='right'?2:0})
      }else{
        const png=l.png??images.get(l.file)
        if(typeof png!=='string'||!png.startsWith('iVBORw0KGgo'))throw Error('缺少有效 PNG · '+(l.file||n.name))
        n.kind='image';n.png=png
      }
      return n
    }
    const root={kind:'group',name:String(name),x:0,y:0,w:size(width),h:size(height),designSource:'lanhu:local'}
    root.children=layers.map(l=>layer(l,root,1))
    return {version:1,root}
  }
  return {convert}
})()
if(typeof window==='undefined'&&typeof module!=='undefined'&&module.exports)module.exports=LanhuLayout
