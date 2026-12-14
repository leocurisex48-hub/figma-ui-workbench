const test=require('node:test'),assert=require('node:assert/strict');
const {parseDesignLink,readDesign}=require('../src/figma-link');
const {validate}=require('../src/core');
const base='https://www.figma.com/';
test('design, branch, proto, file and encoded IDs',()=>{
  assert.deepEqual(parseDesignLink(base+'design/Ab2/name?node-id=1-2'),{key:'Ab2',id:'1:2'});
  assert.equal(parseDesignLink(base+'file/xyz/branch/Test/name').key,'Test');
  assert.equal(parseDesignLink(base+'proto/abc/?node-id=3%3A4').id,'3:4');
  for(const url of ['https://figma.com.invalid/design/x',base+'community/file/1','http://figma.com/file/abc',base+'design/a?node-id=bad'])assert.throws(()=>parseDesignLink(url));
});
const read=(id='1:2')=>readDesign('abc',id,'mock-token',new AbortController().signal,()=>{});
test('API authentication only, signed PNG download and nested text',async t=>{
  const b={x:0,y:0,width:80,height:40};
  const document={id:'1:2',name:'Panel',type:'FRAME',absoluteBoundingBox:b,children:[
    {id:'1:3',name:'[button] Box',type:'RECTANGLE',absoluteBoundingBox:b},
    {id:'1:4',name:'Text',type:'TEXT',absoluteBoundingBox:b,characters:'确定',style:{fontSize:12},fills:[{type:'SOLID',color:{r:1,g:1,b:1}}]},
    {visible:false}
  ]};
  t.mock.method(global,'fetch',async(url,opts)=>{
    if(url.startsWith('https://api.figma.com/')){
      assert.equal(opts.headers['X-Figma-Token'],'mock-token');
      assert.equal(opts.redirect,'error');
      if(url.includes('/nodes?'))return Response.json({nodes:{'1:2':{document}}});
      if(url.includes('/images/'))return Response.json({images:{'1:3':'https://example.com/image'}});
      return Response.json({document:{children:[{name:'Page',children:[document]}]}});
    }
    assert.equal(opts.headers,undefined);assert.equal(opts.credentials,'omit');
    return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
  });
  assert.equal((await read('')).pages[0].children[0].name,'Page');
  const data=await read(),root=validate(data);
  assert.equal(root.children.length,2);assert(root.children[0].button);
  assert.equal(root.children[1].text,'确定');assert(!JSON.stringify(data).includes('mock-token'));
});
test('rate limits, missing file and permission denial',async t=>{
  for(const [status,pattern] of [[429,/120 秒/],[403,/权限/],[404,/文件/]]){
    const f=t.mock.method(global,'fetch',async()=>new Response(null,{status,headers:{'Retry-After':'120'}}));
    await assert.rejects(read(),pattern);f.mock.restore();
  }
});
test('large page lists only immediate children without downloading any images',async t=>{
  const children=Array.from({length:2500},(_,i)=>({id:'7:'+i,name:'Frame '+i,type:'FRAME'}));
  const calls=[];
  t.mock.method(global,'fetch',async url=>{
    calls.push(url);
    return Response.json({nodes:{'0:1':{document:{name:'Page',type:'CANVAS',children}}}});
  });
  const {id}=parseDesignLink(base+'design/mock/name?node-id=0-1&p=f');
  const page=await read(id);
  assert.equal(page.pages[0].children.length,2500);
  assert.deepEqual(calls,['https://api.figma.com/v1/files/abc/nodes?ids=0%3A1&depth=1']);
});
