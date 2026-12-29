'use strict'
// Recognize a deliberately small, unshadowed Creator 2.x declaration.
// No project code is imported or executed. Reject ambiguous lexical forms.
function tokens(text){
 const lex=/\s+|\/\/[^\r\n\u2028\u2029]*|\/\*[\s\S]*?\*\/|"(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*'|[\w$]+|[^\s]/gy
 const out=[]
 for(let m;(m=lex.exec(text));){
  const t=m[0]
  if(/^\s|^\/[/\*]/.test(t))continue
  if(['"',"'",'`','/','\\'].includes(t))return []
  out.push(t)
 }
 return out
}
module.exports=function valid(text,ts){
 if(text.length>2*1024*1024)return false
 const a=tokens(text)
 let i=0
 const take=(...words)=>{
  if(!words.every((w,k)=>a[i+k]===w))return false
  i+=words.length;return true
 }
 const literal=name=>take("'"+name+"'")||take('"'+name+'"')
 const identifier=()=>/^[A-Za-z_$][\w$]*$/.test(a[i]||'')
 const end=()=>{take(';');return i===a.length}
 const pairs=new Map([['{','}'],['(',')'],['[',']']])
 function group(){
  if(!pairs.has(a[i]))return false
  const stack=[pairs.get(a[i++])]
  while(stack.length&&i<a.length){
   const t=a[i++]
   if(pairs.has(t))stack.push(pairs.get(t))
   else if(['}',')',']'].includes(t)&&stack.pop()!==t)return false
  }
  return stack.length===0
 }
 if(literal('use strict'))take(';')
 if(ts){
  let bound=false
  if(take('const','{')){
   const names=new Set()
   while(identifier()){
    const name=a[i++]
    if(!['ccclass','property','executeInEditMode','menu','requireComponent','disallowMultiple'].includes(name)||names.has(name))return false
    names.add(name)
    if(!take(','))break
   }
   if(!take('}','=', 'cc','.','_decorator'))return false
   take(';');bound=names.has('ccclass')
  }
  if(!take('@'))return false
  if(!(bound&&take('ccclass'))&&!take('cc','.','_decorator','.','ccclass'))return false
  if(take('(')){literal('MarginNode');if(!take(')'))return false}
  return take('export','default','class','MarginNode','extends','cc','.','Component')&&a[i]==='{'&&group()&&end()&&require('./margin-syntax')(text)
 }
 if(!take('cc','.','Class','(','{'))return false
 let base=false
 const keys=new Set()
 while(i<a.length&&a[i]!=='}'){
  if(!identifier())return false
  const key=a[i++]
  if(keys.has(key)||key==='__proto__')return false
  keys.add(key)
  if(key==='extends'){
   if(!take(':','cc','.','Component'))return false
   base=true
  }else if(key==='name'){
   if(!take(':')||!literal('MarginNode'))return false
  }else{
   if(take(':')){
    if(take('function')){if(identifier())i++}
    else if(a[i]==='{'){if(!group())return false;if(!take(','))break;continue}
    else return false
   }
   if(a[i]!=='('||!group()||a[i]!=='{'||!group())return false
  }
  if(!take(','))break
 }
 if(!base||!take('}',')')||!end())return false
 // Parse JavaScript syntax only. Never call run* on this script.
 try{new (require('vm').Script)(text);return true}catch(e){return false}
}
