'use strict'
const assert=require('node:assert/strict')
const {convert}=require('./src/lanhu')
const {pack,validate}=require('./cocos-ui-workbench/core')
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const data={name:'Card',width:360,height:240,coordinates:'relative',layers:[
 {name:'Info',x:10,y:20,w:180,h:100,children:[
 {name:'Badge',left:5,top:7,width:32,height:32,file:'badge.png'},
 {name:'Title',x:42,y:0,w:100,h:32,text:'测试',fontSize:18,color:'#123456'}]}]}
const run=(obj=data)=>convert(obj,new Map([['badge.png',png]]))
const root=validate(run())
assert.equal(root.children[0].children[0].x,15)
assert.equal(root.children[0].children[0].y,27)
assert.equal(run({...data,coordinates:'absolute'}).root.children[0].children[0].x,5)
const files=pack(root,'Card'),objects=JSON.parse(files['Card/Card.prefab'])
assert(objects.some(x=>x.__type__==='cc.Label'&&x._string==='测试'))
assert(objects.some(x=>x.__type__==='cc.Sprite'))
for(const k of Object.keys(files).filter(k=>/\.(png|prefab)$/.test(k)))assert(JSON.parse(files[k+'.meta']).uuid)
assert.throws(()=>convert(data,new Map()),/badge.png/)
for(const change of [{width:0},{layers:[]},{coordinates:'other'},{layers:[{name:'Empty',x:0,y:0,w:20,h:20}]}])assert.throws(()=>run({...data,...change}))
assert(run({name:'Shot',width:10,height:10,layers:[{x:0,y:0,w:10,h:10,png}]}).root.children[0].png===png)
console.log('Lanhu layout, images, label, coordinate modes, invalid data and Prefab OK')
