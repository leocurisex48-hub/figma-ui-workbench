const {createCanvas,ImageData}=require('../p01/node_modules/@napi-rs/canvas/index.js')
const {PNG}=require('../p01/node_modules/pngjs/lib/png.js')
module.exports=function raster(list){
  const x=Math.min(...list.map(n=>n.x)),y=Math.min(...list.map(n=>n.y))
  const w=Math.max(...list.map(n=>n.x+n.w))-x,h=Math.max(...list.map(n=>n.y+n.h))-y
  const W=Math.ceil(w),H=Math.ceil(h)
  if(W*H>4194304||W>4096||H>4096)throw Object.assign(Error(),{reason:'BOUNDS'})
  const canvas=createCanvas(W,H),g=canvas.getContext('2d')
  g.scale(W/w,H/h)
  for(const n of list){
    if(n.kind==='fill'){
      const [r,b,c,a]=n.rgba
      g.fillStyle='rgba('+[r,b,c].map(v=>Math.round(v*255)).join(',')+','+a+')'
      g.fillRect(n.x-x,n.y-y,n.w,n.h)
    }else{
      const bytes=Buffer.from(n.png,'base64')
      if(Math.abs(bytes.readUInt32BE(16)-n.w)>=1||Math.abs(bytes.readUInt32BE(20)-n.h)>=1)throw Object.assign(Error(),{reason:'IMAGE_SIZE'})
      const {data,width,height}=PNG.sync.read(bytes)
      const src=createCanvas(width,height)
      src.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data),width,height),0,0)
      g.drawImage(src,n.x-x,n.y-y,n.w,n.h)
    }
  }
  return {x,y,w,h,png:canvas.toBuffer('image/png').toString('base64')}
}
