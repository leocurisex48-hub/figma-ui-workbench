'use strict'
const {pack}=require('../core')
const {commit}=require('./modules/p08/pack')
const assert=require('assert/strict')
module.exports=function kit(project,{blankKit:type,name}){
 assert(/^(Large|Small)(Tabs)?Popup$/.test(type)&&typeof type==='string')
 assert(typeof name==='string'&&/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(name),'名称需英文开头，2–41 位字母数字或下划线')
 const big=type.startsWith('Large'),tabs=type.includes('Tabs'),h=big?884:532
 const order=[]
 function node(p,name,w,h,x=0,y=0,extra={}){
  const n={kind:'group',name,w,h,x:p?p.x+(p.w-w)/2+x:0,y:p?p.y+(p.h-h)/2-y:0,children:[],...extra}
  if(p)p.children.push(n)
  order.push(n);return n
 }
 const color={r:0,g:0,b:0,a:180}
 const label=(p,k,text,w,h,more={})=>node(p,k,w,h,0,0,{kind:'text',text,size:26,line:32,color:'#ffffff',align:1,valign:1,...more})
 const image=(p,k,w,h,x=0,y=0,opts={})=>node(p,k,w,h,x,y,{emptySprite:true,...opts})
 const root=node(null,name,750,1624,0,0,{widget:true})
 image(root,'splash',750,1624,0,0,{blockInput:true,widget:true})
 const popup=node(root,'popup',750,h,0,0,{blockInput:true,widget:big})
 const base=node(popup,'popupBase',710,h,0,0,{widget:true})
 for(const [k,height,y] of [['header',97,h/2+25.5],['content',h-26,-13],['top',71,h/2-35.5],['shader',148,74-h/2],['btm',32,16-h/2]])
  image(base,'popup_'+k,710,height,0,y,{active:big||k!=='header',widget:true})
 const row=node(base,'layout',360,60,0,h/2-30,{layout:1,widget:true})
 image(row,'popup_star',30,30,-165)
 label(row,'popup_title','标题',300,60,{shadow:{color,x:0,y:-2,blur:1}})
 image(row,'popup_star',30,30,165)
 if(tabs){
  const group=node(popup,'tabs',694,82,0,h/2-124,{layout:1,tabs:true})
  for(let i=0;i<2;i++){
   const t=node(group,'tab'+(i+1),347,82,i?173.5:-173.5,0,{toggle:true,selected:!i})
   for(const checked of [false,true]){
    const state=node(t,checked?'checkMark':'normal',347,82,0,0,{emptySprite:checked,active:!checked||!i})
    image(state,checked?'taskToggleOn':'taskToggleOff',347,82)
    label(state,'label','页签'+(i+1),320,70,checked?{outline:{color,width:1}}:{})
   }
  }
 }
 if(big){
  const height=tabs?654:736,y=h/2-(tabs?178:96)-height/2
  const sc=node(popup,'scroll',690,height,0,y,{scroll:true})
  const view=node(sc,'view',690,height,0,0,{mask:true,widget:true})
  node(view,'content',690,0,0,height/2,{layout:2,ay:1})
  const labels=node(popup,'labels',690,height,0,y,{widget:true})
  label(labels,'noneTips','暂无内容',690,height,{active:false,widget:true})
 }
 const close=node(popup,'btnClose',42,42,312,h/2-30,{button:true})
 image(close,big?'close':'slg_d_close',42,42,0,0,{widget:big})
 if(!big){
  const buttons=node(popup,'btns',600,80,0,85-h/2,{layout:1})
  for(const i of [0,1]){
   const b=node(buttons,i?'btnConfirm':'btnCancel',300,80,i?150:-150,0,{button:true})
   image(b,'btn_img',300,80)
   label(b,i?'lb_confirm':'lb_cancel',280,70,i?'确认':'取消',{outline:{color,width:1}})
  }
  const body=node(popup,'content',670,tabs?132:222,0,tabs?-36:18)
  label(body,'lb_content','请输入说明内容',628,tabs?116:180)
  node(body,'nodes',670,0,0,0,{layout:2,active:false})
 }
 const files=pack(root,name),key=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[key]))
 const ids=a.map((o,i)=>o.__type__==='cc.Node'?i:0).filter(Boolean)
 assert.equal(ids.length,order.length)
 const ref=__id__=>({__id__})
 const id=n=>ids[order.indexOf(n)]
 for(const n of order){
  const i=id(n),add=(k,props)=>a[i]._components.push(ref(a.push({__type__:'cc.'+k,node:ref(i),_enabled:true,...props})-1))
  if(n.widget)add('Widget',{_alignFlags:0})
  if(n.layout)add('Layout',{'_N$layoutType':n.layout,_layoutSize:{__type__:'cc.Size',width:n.w,height:n.h}})
  if(n.scroll)add('ScrollView',{content:ref(id(n.children[0].children[0])),horizontal:false,vertical:true})
  if(n.tabs)add('ToggleContainer',{allowSwitchOff:false,checkEvents:[]})
  if(n.toggle)add('Toggle',{'_N$isChecked':n.selected,'_N$target':ref(i),checkMark:a[id(n.children[1])]._components[0],clickEvents:[],checkEvents:[]})
 }
 files[key]=Buffer.from(JSON.stringify(a,null,2))
 return {ok:true,images:0,url:commit(project,name,files),count:order.length}
}
