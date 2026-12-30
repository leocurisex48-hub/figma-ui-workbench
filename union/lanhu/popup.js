'use strict'
const el=id=>document.getElementById(id)
const view=el('view'),ctx=view.getContext('2d'),image=new Image(),boxes=[]
let origin=null
async function active(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  if(!tab?.url||new URL(tab.url).origin!=='https://lanhuapp.com')throw Error('请在 lanhuapp.com 打开一张有权使用的设计稿')
  return tab
}
el('start').onclick=async()=>{
  el('start').disabled=true
  try{
    const tab=await active()
    const shot=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'png'})
    if((await active()).id!==tab.id)throw Error('页面已切换，请重试')
    image.src=shot
    await image.decode()
    view.width=image.naturalWidth;view.height=image.naturalHeight
    view.hidden=false;el('start').hidden=true
    paint()
  }catch(e){el('hint').textContent=e.message;el('start').disabled=false}
}
function point(e){
  const r=view.getBoundingClientRect()
  const clamp=(n,max)=>Math.round(Math.min(max,Math.max(0,n)))
  return {x:clamp((e.clientX-r.left)*view.width/r.width,view.width),
          y:clamp((e.clientY-r.top)*view.height/r.height,view.height)}
}
function rect(a,b){
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}
}
function paint(draft){
  ctx.drawImage(image,0,0)
  ctx.lineWidth=Math.max(1,view.width/view.clientWidth*1.5)
  boxes.concat(draft?[draft]:[]).forEach(({x,y,w,h},i)=>{
    ctx.strokeStyle=i?'#f57c00':'#00beae'
    ctx.strokeRect(x,y,w,h)
  })
  el('undo').disabled=el('save').disabled=!boxes.length
  el('hint').textContent=!boxes.length?'拖动画框确定画板范围。按截图像素导出，不读取隐藏图层。':
    '画板 '+boxes[0].w+' × '+boxes[0].h+' · '+(boxes.length===1?'直接导出整张图，或在框内继续框选切图。':'将只导出 '+(boxes.length-1)+' 张框内切图及其相对位置。')
}
view.onpointerdown=e=>{
  if(e.button!==0)return
  origin=point(e);view.setPointerCapture(e.pointerId)
}
view.onpointermove=e=>{if(origin)paint(rect(origin,point(e)))}
view.onpointercancel=()=>{origin=null;paint()}
view.onpointerup=e=>{
  if(!origin)return
  const b=rect(origin,point(e)),a=boxes[0]
  origin=null
  if(b.w<2||b.h<2)return paint()
  if(a&&(b.x<a.x||b.y<a.y||b.x+b.w>a.x+a.w||b.y+b.h>a.y+a.h)){
    paint();el('hint').textContent='切图超出画板，请在绿色边框内重新框选。';return
  }
  boxes.push(b);paint()
}
el('undo').onclick=()=>{boxes.pop();paint()}
el('save').onclick=()=>{
  const board=boxes[0],parts=boxes.length===1?boxes:boxes.slice(1)
  const name=el('title').value.trim().replace(/[^a-zA-Z0-9一-龥_-]/g,'_').slice(0,60)||'LanhuPanel'
  if(parts.reduce((n,b)=>n+b.w*b.h,0)>16000000){
    el('hint').textContent='选区总面积过大，请拆分导出。';return
  }
  const canvas=document.createElement('canvas')
  const layers=parts.map(({x,y,w,h},i)=>{
    canvas.width=w;canvas.height=h
    canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h)
    return {name:'Slice_'+(i+1),x:x-board.x,y:y-board.y,w,h,png:canvas.toDataURL().split(',')[1]}
  })
  const blob=new Blob([JSON.stringify({name,width:board.w,height:board.h,layers})],{type:'application/json'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob);link.download=name+'.lanhu.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
