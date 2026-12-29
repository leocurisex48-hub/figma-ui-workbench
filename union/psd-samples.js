'use strict'
// Reuse the writer in our bundled parser. No additional npm packages.
const fs=require('fs'),path=require('path')
const {createCanvas,ImageData}=require('./cocos-ui-workbench/automation/modules/p01/node_modules/@napi-rs/canvas')
const parser=Function('exports',fs.readFileSync(__dirname+'/cocos-ui-workbench/vendor/psd-parser.js','utf8')+'\nreturn require_dist()')({})
parser.initializeCanvas(createCanvas,(w,h)=>new ImageData(w,h))
const out=process.argv[2]||'samples'
fs.mkdirSync(out,{recursive:true})
let id=0
const group=(name,...children)=>({id:++id,name,children,opened:true})
function layer(name,x,y,w,h,color,text,size=24){
 const canvas=createCanvas(w,h),g=canvas.getContext('2d')
 g.fillStyle=color
 const n={id:++id,name,left:x,top:y}
 if(text){
  g.font=size+'px "PingFang SC", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,w/2,h/2)
  n.text={text,transform:[1,0,0,1,x+w/2,y+h*.75],style:{font:{name:'PingFangSC-Regular'},fontSize:size,fillColor:{r:255,g:255,b:255}},paragraphStyle:{justification:'center'}}
 }else{g.beginPath();g.roundRect(0,0,w,h,Math.min(18,h/3));g.fill()}
 return {...n,imageData:g.getImageData(0,0,w,h)}
}
const label=(name,text,x,y,w,h=40,size)=>layer(name+'_label',x,y,w,h,'white',text,size)
function save(name,width,height,...children){
 const canvas=createCanvas(width,height),g=canvas.getContext('2d')
 function draw(n){
  if(n.hidden)return
  if(n.children){
   g.save()
   const frame=n.children.find(c=>c.name==='视口_img')
   if(frame){g.beginPath();g.rect(frame.left,frame.top,frame.imageData.width,frame.imageData.height);g.clip()}
   n.children.forEach(draw);g.restore()
  }else{
   const a=createCanvas(n.imageData.width,n.imageData.height)
   a.getContext('2d').putImageData(n.imageData,0,0);g.drawImage(a,n.left,n.top)
  }
 }
 children.forEach(draw)
 fs.writeFileSync(path.join(out,name+'.psd'),parser.writePsdUint8Array({width,height,children,imageData:g.getImageData(0,0,width,height)}))
}
function tab(name,x,on){
 return group(name+'_tab',{...layer('常态_img',x,103,310,66,'#324564'),hidden:on},
  {...layer('选中态_img',x,103,310,66,'#187f89'),hidden:!on},label('签名',name,x,116,310))
}
save('成长任务',750,1000,group('弹窗_margin',group('主体_content',
 layer('底板_img',0,0,750,1000,'#13253e'),label('标题','成长任务',150,22,450,54,36),
 group('页签_panel',tab('日常',52,false),tab('成长',388,true)),
 group('进度_bar',layer('底槽_img',52,206,646,22,'#334964'),layer('填充_img',52,206,400,22,'#f1b544')),
 group('奖励_scroll',layer('视口_img',52,258,646,130,'#1e3049'),...['金币','树苗','水滴','礼包'].map((t,i)=>group('奖励0'+(i+1)+'_item',
  layer('奖励底_img',62+i*170,268,154,110,['#aa7033','#358666','#2879a6','#955883'][i]),label('奖励名',t,62+i*170,304,154)))),
 group('任务_scroll',layer('视口_img',52,420,646,530,'#1e3049'),...['播种','浇水','收获'].map((t,i)=>{
  const y=430+i*190
  return group('任务0'+(i+1)+'_item',layer('卡片_img',62,y,626,172,'#304664'),layer('图标_img',85,y+47,78,78,'#4ca79c'),
   label('说明',t+' 5 次',166,y+66,260),group('领取_btn',layer('按钮底_img',472,y+50,180,72,'#bf712f'),label('按钮字','领取',472,y+66,180)))
 })),
 layer('关闭_btn',660,22,54,54,'#af5359'),label('关闭字','×',660,28,54))))
save('输入遮罩',480,300,group('头像_mask',layer('头像_img',180,20,120,120,'#258383')),
 group('兑换码_edit',layer('底图_img',20,175,440,80,'#243c5e'),label('提示','请输入兑换码',50,195,380)))
