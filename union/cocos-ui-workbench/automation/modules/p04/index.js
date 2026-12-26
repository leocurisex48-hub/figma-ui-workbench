'use strict';
// Only proven, generated, unreferenced leaf shells. Never reparent artwork.
const allowed=new Set('id fid designSource parent children name type kind x y w h width height emptyShell unreferenced button active visible alpha opacity'.split(' '));
const validId=id=>Number.isSafeInteger(id)||(typeof id==='string'&&!!id.trim());
function plan(input){
 const invalid=()=>({remove:[],warnings:[{code:'INVALID_TREE'}]});
 if(!input||input.version!==1||!Array.isArray(input.nodes))return invalid();
 const map=new Map(),refs=new Set(),queue=[];
 for(const n of input.nodes){
  if(!n||!validId(n.id)||map.has(n.id)||!Array.isArray(n.children)||typeof n.name!=='string'||typeof n.type!=='string')return invalid();
  map.set(n.id,n);
  for(const k of Object.keys(n))if(!allowed.has(k))queue.push(n[k]);
 }
 for(const k of Object.keys(input))if(!['version','nodes','root','keepSubtrees'].includes(k))queue.push(input[k]);
 while(queue.length){
  const v=queue.pop();
  if(v&&typeof v==='object'){for(const k of Object.keys(v)){refs.add(k);queue.push(v[k])}}
  else if(validId(v)){
   refs.add(v);
   if(typeof v==='string')for(const part of v.split(/[/.]/))refs.add(part);
  }
 }
 const keep=input.keepSubtrees===undefined?[]:input.keepSubtrees;
 if(!Array.isArray(keep)||!keep.every(id=>map.has(id))||!map.has(input.root)||map.get(input.root).parent!=null)return invalid();
 const protectedIds=new Set(keep),seen=new Set(),remove=[],warnings=[],stack=[[input.root,false]];
 while(stack.length){
  const [id,inherited]=stack.pop(),n=map.get(id);
  if(!n||seen.has(id))return invalid();
  seen.add(id);
  const plain=(n.fid===undefined||n.fid===id)&&(n.designSource===undefined||id===input.root)&&n.type.toLowerCase()==='group'&&(n.kind===undefined||n.kind==='group')&&
   Object.keys(n).every(k=>allowed.has(k))&&
   [n.button,n.active,n.visible,n.opacity,n.alpha].every((v,i)=>v===undefined||v===[false,true,true,1,255][i]);
  const blocked=inherited||protectedIds.has(id)||!plain||refs.has(id)||refs.has(String(id))||refs.has(n.name);
  if(!n.children.length&&id!==input.root&&n.type.toLowerCase()==='group'){
   if(!blocked&&n.emptyShell===true&&n.unreferenced===true)remove.push(id);
   else warnings.push({id,code:blocked?'PROTECTED_GROUP':'UNPROVEN_EMPTY',action:'keep'});
  }
  for(let j=n.children.length-1;j>=0;j--){
   const child=map.get(n.children[j]);
   if(!child||child.parent!==id)return invalid();
   // A shell containing descendants is not an empty leaf, even after pruning.
   stack.push([child.id,blocked||n.emptyShell===true]);
  }
 }
 return seen.size===map.size?{remove,warnings}:invalid();
}
module.exports={plan};
