'use strict';
const {randomBytes}=require('node:crypto');
module.exports=function pairing(pair){
  const waiting=new Map();
  const list=()=>Array.from(waiting.values()).filter(x=>!x.ok).map(x=>({code:x.code,role:x.role}));
  return (req,send,host)=>{
    const route=req.url;
    if(!['/local-session','/join','/approve'].includes(route))return false;
    const respond=(code,body)=>{send(code,body);return true};
    if(req.method!=='POST')return respond(405);
    for(const [key,v] of waiting)if(Date.now()>v.until)waiting.delete(key);
    if(route==='/local-session'){
      // Only the bridge-hosted workbench can bootstrap without a pairing code.
      if(req.headers.origin!=='http://'+host||req.headers['x-fui-local']!=='1')return respond(403);
      return respond(200,{pair});
    }
    if(route==='/approve'){
      if(req.headers.authorization!=='Bearer '+pair)return respond(401);
      const code=req.headers['x-fui-code'];
      if(!code)return respond(200,list());
      const request=Array.from(waiting.values()).find(v=>v.code===code);
      if(!request)return respond(404);
      request.ok=true;return respond(200,list());
    }
    const role=req.headers['x-fui-role'];
    const id=req.headers['x-fui-id'];
    if(!['Figma','Creator'].includes(role)||!id||! /^[a-f0-9]{48}$/.test(id))return respond(400);
    if(!waiting.has(id)){
      if(waiting.size>=12)return respond(429);
      waiting.set(id,{role,code:randomBytes(4).toString('hex').toUpperCase(),until:Date.now()+60000});
    }
    const item=waiting.get(id);
    if(item.role!==role)return respond(403);
    if(item.ok){waiting.delete(id);return respond(200,{pair})}
    return respond(200,{code:item.code});
  };
};