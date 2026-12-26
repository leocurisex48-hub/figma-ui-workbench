'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {rpc,indexDesign}=require('./tools');
const {validate}=require('../../core');
const secret=()=>crypto.randomBytes(18).toString('base64').replace(/\+/g,'-').replace(/\//g,'_');
function createBridge({pair=secret(),mcp=secret(),creator}={}){
  const pairing=require('./pairing')(pair);
  let capture;
  let optimized=null,current=null,revision=0,busy=false;
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    const origin=req.headers.origin,route=req.url;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    const send=(code,obj)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
      res.end(obj===undefined?'':JSON.stringify(obj));
    };
    if(req.headers.host!==host&&req.headers.host!=='localhost:'+server.address().port)return send(403);
    if(origin){
      const local=origin==='http://'+host;
      if(!local&&(route==='/mcp'||!['null','https://www.figma.com','https://figma.com'].includes(origin)))return send(403);
      res.setHeader('Access-Control-Allow-Origin',origin);
      res.setHeader('Vary','Origin');
      res.setHeader('Access-Control-Allow-Headers','Authorization, X-Fui-Id, X-Fui-Role, X-Fui-Code, Content-Type, MCP-Protocol-Version');
      res.setHeader('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Private-Network','true');
    }
    if(req.method==='OPTIONS')return send(204);
    if(pairing(req,send,host))return;
    if(route==='/'&&req.method==='GET'){
      const file=path.join(__dirname,'../Workbench.html');
      if(!fs.existsSync(file))return send(404,{error:'Run node build.js'});
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      return fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }
    if(req.headers.authorization!=='Bearer '+(route==='/mcp'?mcp:pair))return send(401);
    if(req.method==='POST'&&route==='/capture'&&!origin){
      if(capture)return send(409);
      const id=secret();
      const timer=setTimeout(()=>{capture=null;send(408)},20000);
      capture={id,finish:revision=>{clearTimeout(timer);capture=null;send(200,{revision})}};
      res.once('close',()=>{if(capture&&capture.id===id){clearTimeout(timer);capture=null}});
      return;
    }
    if(req.method==='GET'&&route==='/pending')return send(200,{id:capture?capture.id:null});
    if(req.method==='POST'&&route.startsWith('/refresh/')&&!origin&&creator){
      const match=/^\/refresh\/([a-f0-9]{64})\/([A-Za-z][A-Za-z0-9_-]{0,47})$/.exec(route);
      if(!match||match[1]!==creator.project)return send(403);
      try{return send(200,{ready:await creator.refresh(match[2])})}catch{return send(500)}
    }
    if(route==='/preview09'&&req.method==='POST'&&!origin&&creator){
      let size=0,chunks=[]
      req.on('data',b=>{size+=b.length;if(size<=33554432)chunks.push(b)})
      req.on('end',async()=>{
        if(size>33554432)return send(413)
        try{return send(200,await creator.preview09(JSON.parse(Buffer.concat(chunks))))}catch(e){send(400,{error:'INVALID'})}
      })
      return
    }
    if(req.method==='GET'&&route==='/status')return send(200,{version:'0.7',automation:1,union:'2.2.0-dev.3',p09:creator&&creator.p09,entry:!origin&&creator&&creator.entry,creator:creator&&creator.project,optimized:optimized?.summary??null,revision,current:current?.summary??null});
    if(req.method==='GET'&&route==='/optimized')return optimized?send(200,{...optimized.data,bridgeRevision:optimized.summary.revision}):send(404);
    if(req.method==='GET'&&route==='/selection')return current?send(200,{...current.data,bridgeRevision:current.summary.revision}):send(404);
    if(req.method==='DELETE'&&route==='/selection'){revision++;current=null;optimized=null;return send(204)}
    if(!['/mcp','/selection','/optimized'].includes(route))return send(404);
    if(req.method!=='POST')return send(405);
    const uploading=route!=='/mcp';
    if(uploading&&busy)return send(409);
    if(uploading)busy=true;
    const limit=uploading?100*1024*1024:128*1024;
    try{
      let size=0;const chunks=[];
      for await(const chunk of req){
        size+=chunk.length;
        if(size>limit)return send(413);
        chunks.push(chunk);
      }
      const obj=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!uploading){
        const reply=rpc(obj,current);
        return reply?send(200,reply):send(202);
      }
      if(obj.captureId&&(!capture||capture.id!==obj.captureId||route!=='/selection'))return send(409);
      validate(obj);
      if(obj.preview!==undefined&&(typeof obj.preview!=='string'||obj.preview.length>6000000||!/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(obj.preview)))return send(400);
      const next=indexDesign({version:1,root:obj.root,preview:obj.preview,
        warnings:Array.isArray(obj.warnings)?obj.warnings.filter(x=>typeof x==='string'):[]},revision+1);
      if(route==='/optimized')optimized=next;else current=next;
      revision++;
      if(obj.captureId)capture.finish(revision);
      return send(200,next.summary);
    }catch{return send(400,uploading?{error:'设计包无效，限 10000 层、80 级深度'}:{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
    finally{if(uploading)busy=false}
  });
  return {server,pair,mcp};
}

module.exports={createBridge};
