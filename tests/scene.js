'use strict';
const assert=require('assert');
const preview=require('../creator/figma-ui-workbench/scene').preview;
let created,reply;
class Prefab{}
const parent={isChildOf:()=>false,uuid:'parent',children:[],name:'Popup'};
const canvas={uuid:'canvas',children:[parent],name:'Canvas'};
const scene={uuid:'scene',children:[canvas]};
global.cc={Prefab,Object:{Flags:{DontSave:8}},director:{getScene:()=>scene},
  find:name=>name==='Canvas'?canvas:null,isValid:n=>!!n&&!n.destroyed,
  assetManager:{loadAny:(req,done)=>done(null,new Prefab())},
  instantiate:()=>created={_objFlags:0,setPosition(){},removeFromParent(){this.parent=null},destroy(){this.destroyed=true}}};
function call(mode,parentId){
  preview({reply:(_,r)=>reply=r},{mode,parentId,uuid:'asset'});
  return reply;
}
assert(call('selected','missing').error);
assert(call('canvas').message);
assert.strictEqual(created.parent,canvas);
assert.strictEqual(created._objFlags&8,8);
const old=created;
assert(call('selected','parent').message);
assert(old.destroyed);
assert.strictEqual(created.parent,parent);
call('clear');
assert(created.destroyed);
console.log('Scene mock passed for missing node, Canvas, selected parent, DontSave, replace and clear');
