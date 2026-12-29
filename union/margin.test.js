'use strict'
const assert=require('assert/strict'),valid=require('./cocos-ui-workbench/margin-declaration')
const ts='const {ccclass,property}=cc._decorator; @ccclass export default class MarginNode extends cc.Component {}'
const js='cc.Class({extends:cc.Component,properties:{gap:0},onLoad(){this.gap=2}});'
for(const [code,isTS] of [[ts,true],[js,false]]){
 assert(valid(code,isTS))
 for(const invalid of [code.replace('cc.Component','Object'),'/*'+code+'*/',JSON.stringify(code),'`'+code+'`',code+code,code.slice(0,-2),'const cc={};'+code])assert(!valid(invalid,isTS))
}
assert(!valid(ts.replace('cc._decorator','other'),true))
assert(!valid(js.replace('cc.Class','fake.cc.Class'),false))
assert(!valid(js.replace('properties','extends'),false))
console.log('Margin declaration checks passed')
const header='@cc._decorator.ccclass export default class MarginNode extends cc.Component '
for(const body of ['()','[]','{ foo: ; }','{ foo: /*empty*/ ; }','{ a = ; }','{ f(a:):void{} }',
 '{ f(): ; }','{ f(): {} }','{ f():void; }','{ f(a,,b){} }','{ f(a=){} }','{ f(x:number]{} }','{} class Another {}'])
 assert(!valid(header+body,true),body)
for(const body of ['{ foo:\nnumber = 1; }',"{ x:string='a: ;'; y={x:true}; f(a:number=1):number { /* : ; */ return a?1:0 } }"])
 assert(valid(header+body,true),body)
