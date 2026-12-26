'use strict'
// Only a complete, already structured subtree can opt into functional bindings.
function inspect(root){
 const jobs=[],one=(n,re)=>{const a=n?.children.filter(x=>re.test(x.name));return a?.length===1?a[0]:null}
 const add=(n,k,target)=>jobs.push({n,k,target})
 const group=one(root,/^(popup|tipPopup)$/i),tabs=one(group,/^tabs$/i)||(root.name==='tabs'?root:null)
 if(group&&one(root,/^splash$/)&&one(group,/^popupBase$/)){
  const close=one(group,/^btnClose$/),buttons=one(group,/^btns$/),tips=one(group,/^(tipContent|content)$/)
  const sc=one(group,/^(content|scrollView|scroll)$/),view=one(sc,/^view$/),body=one(view,/^content$/)
  if(body&&view.kind==='group'&&sc.kind==='group'&&sc.children.length===1&&view.children.length===1){
   add(sc,'ScrollView',body);add(view,'Mask');if(!body.children.length)add(body,'Layout')
  }
  if(one(tips,/^lb_content$/)&&one(buttons,/^btnCancel$/)&&one(buttons,/^btnConfirm$/)){
   for(const b of buttons.children.filter(x=>/^btn(Cancel|Confirm)$/.test(x.name)))add(b,'Button')
  }
  if(close&&jobs.length)add(close,'Button')
  if(jobs.length){add(group,'BlockInputEvents');add(one(root,/^splash$/),'BlockInputEvents')}
 }
 if(tabs&&tabs.children.length>=2&&tabs.children.every(t=>/^tab.+/i.test(t.name)&&one(t,/^normal$/)&&one(t,/^checkMark$/)&&t.children.length===2)){
  const pairs=tabs.children.map(t=>[t,one(t,/^normal$/),one(t,/^checkMark$/)])
  if(pairs.filter(p=>p[2].active!==false).length===1&&pairs.every(([,n,c])=>n.active!==false&&(c.kind==='image'||c.kind==='group'&&c.children.length>0&&n.children.length>0))){
   add(tabs,'ToggleContainer')
   for(const [t,,c] of pairs){if(c.kind==='group')add(c,'Sprite');add(t,'Toggle',c)}
  }
 }
 return jobs
}
function apply(root,files,name,jobs){
 const key=name+'/'+name+'.prefab',a=JSON.parse(Buffer.from(files[key])),ids=new Map(),ref=__id__=>({__id__})
 function visit(n,i){
  const v=a[i]
  if(v.__type__!=='cc.Node'||v._name!==n.name||v._children.length!==n.children.length)throw Error('层级发生变化')
  ids.set(n,i);n.children.forEach((c,j)=>visit(c,v._children[j].__id__))
 }
 visit(root,1)
 for(const {n,k,target} of jobs){
  const i=ids.get(n),v=a[i],props={node:ref(i),_enabled:true,__type__:'cc.'+k}
  if(k==='ScrollView')Object.assign(props,{content:ref(ids.get(target)),horizontal:false,vertical:true})
  if(k==='Layout')props['_N$layoutType']=2
  if(k==='Button'||k==='Toggle')Object.assign(props,{'_N$target':ref(i),clickEvents:[],_N$transition:0})
  if(k==='ToggleContainer')Object.assign(props,{allowSwitchOff:false,checkEvents:[]})
  if(k==='Toggle')Object.assign(props,{'_N$isChecked':target.active!==false,checkEvents:[],checkMark:a[ids.get(target)]._components.find(r=>a[r.__id__].__type__==='cc.Sprite')})
  v._components.push(ref(a.push(props)-1))
 }
 files[key]=Buffer.from(JSON.stringify(a))
}
module.exports={inspect,apply}
