'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {rpc,indexDesign}=require('./tools');
const {validate}=require('../src/core');
const secret=()=>crypto.randomBytes(18).toString('base64url');
function createBridge({pair=secret(),mcp=secret()}={}){
  const pairing=require('./pairing')(pair);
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
    if(req.method==='GET'&&route==='/status')return send(200,{version:'0.7',optimized:optimized?.summary??null,revision,current:current?.summary??null});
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
      validate(obj);
      if(obj.preview!==undefined&&(typeof obj.preview!=='string'||obj.preview.length>6000000||!/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(obj.preview)))return send(400);
      const next=indexDesign({version:1,root:obj.root,preview:obj.preview,
        warnings:Array.isArray(obj.warnings)?obj.warnings.filter(x=>typeof x==='string'):[]},revision+1);
      if(route==='/optimized')optimized=next;else current=next;
      revision++;
      return send(200,next.summary);
    }catch{return send(400,uploading?{error:'设计包无效，限 10000 层、80 级深度'}:{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
    finally{if(uploading)busy=false}
  });
  return {server,pair,mcp};
}
if(require.main===module){
  const {server,pair,mcp}=createBridge({mcp:process.env.FUI_MCP_TOKEN||undefined});
  server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'端口 41739 已占用，请检查已有桥接窗口。':e.message);process.exitCode=1});
  server.listen(41739,'127.0.0.1',()=>{
    if(process.argv.includes('--open')){
      const url='http://127.0.0.1:41739/';
      const win=process.platform==='win32';
      require('node:child_process').execFile(win?'rundll32.exe':'/usr/bin/open',win?['url.dll,FileProtocolHandler',url]:[url],{windowsHide:true},err=>{if(err)console.error('请手动打开 '+url)});
    }
    console.log('Figma UI Workbench 0.7  http://127.0.0.1:41739/');
    console.log('插件与工作台配对码：',pair);
    console.log('MCP 地址：http://127.0.0.1:41739/mcp');
    if(!process.env.FUI_MCP_TOKEN)console.log('MCP Bearer（仅限本次运行）：',mcp);
    console.log('请勿分享以上信息。保持此窗口开启，按 Ctrl+C 停止服务并清空选区。');
  });
}
module.exports={createBridge};