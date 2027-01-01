'use strict';
const http=require('node:http');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {Library}=require('./logs.cjs');
const HOST='127.0.0.1', PORT=17641;
const marker='pixel-office-live/0.10.0';
const PANEL_TTL=15*60*1000;
const codeFormat=/^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/;
const panelActions=new Set(['/bridge/panel/request','/bridge/panel/check','/bridge/panel/cancel']);
const hmac=(secret,value)=>crypto.createHmac('sha256',Buffer.from(secret,'hex')).update(value).digest('hex');
function equal(a,b) {
  const input=Buffer.from(String(a||''));
  return input.length===b.length && crypto.timingSafeEqual(input,Buffer.from(b));
}
function createTicket(secret,now=Date.now()) {
  const challenge=now+'.'+crypto.randomBytes(16).toString('hex');
  return challenge+'.'+hmac(secret,'pair:'+challenge);
}
function createOffice({config,htmlPath,library=new Library(config),now=Date.now,dock=null}) {
  if(!/^[a-f0-9]{64}$/.test(config.secret))throw Error('本机配置不完整');
  const html=Buffer.from(fs.readFileSync(htmlPath,'utf8')
    .replace("connect-src 'none'","connect-src 'self'")
    .replace('<meta name="version"', '<meta name="office-live" content="1"><meta name="version"'));
  const secret=config.secret;
  const used=new Map();
  function verify(ticket) {
    const time=now();
    for(const [item,expiry] of used) if(expiry<time)used.delete(item);
    if(!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(ticket)||used.has(ticket))return false;
    const [ts,random,sign]=ticket.split('.');
    if(Math.abs(time-Number(ts))>60000 || !equal(sign,hmac(secret,'pair:'+ts+'.'+random)))return false;
    used.set(ticket,Number(ts)+60000);
    return true;
  }
  // The displayed ID is not a credential. The local operator approves that ID,
  // and only the requesting tab holds the separate random proof needed to redeem it.
  const panels=new Map();
  function prunePanels(){
    for(const [id,panel] of panels)if(panel.expires<=now())panels.delete(id);
  }
  const credential=hmac(secret,'office-browser-v1');
  const server=http.createServer({maxHeaderSize:8192,requestTimeout:5500,headersTimeout:5000},async (req,res)=>{
    const addr=server.address();
    const host=HOST+':'+addr?.port;
    const origin='http://'+host;
    const h=req.headers;
    res.setHeader('Cache-Control','private, no-store, max-age=0');
    res.setHeader('Pragma','no-cache');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Cross-Origin-Opener-Policy','same-origin');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob:; img-src data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
    const send=(code,obj,type='application/json; charset=utf-8')=>{
      res.writeHead(code,{'Content-Type':type});
      res.end(typeof obj==='string'||Buffer.isBuffer(obj)?obj:JSON.stringify(obj));
    };
    if(req.socket.remoteAddress!==HOST||h.host!==host||h['transfer-encoding']||Number(h['content-length']||0)!==0||
       (h.origin&&h.origin!==origin))return send(403,{error:'local-only'});
    if(req.method==='GET'&&req.url==='/health'){
      const challenge=h['x-office-challenge'];
      if(!h.origin&&!h['sec-fetch-site']&&/^[a-f0-9]{32}$/.test(challenge))
        return send(200,{app:marker,proof:hmac(secret,'instance-v1:'+challenge)});
      return send(200,{app:marker});
    }
    if(req.method==='GET'&&req.url==='/')return send(200,html,'text/html; charset=utf-8');
    if(req.method!=='POST')return send(404,{error:'not-found'});
    if(req.url==='/bridge/dock/status'){
      if(h.origin||h['sec-fetch-site']||!equal(h['x-office-diagnostic'],hmac(secret,'dock-status-v1')))
        return send(403,{error:'local-only'});
      return send(200,dock?.status()||{state:'disabled'});
    }
    if(req.url==='/bridge/panel/approve'){
      // No browser is allowed to approve its own request. This action is signed by the local launcher.
      const id=h['x-office-panel']||'';
      if(h.origin||h['sec-fetch-site']||!codeFormat.test(id)||
          !equal(h['x-office-approval'],hmac(secret,'approve-panel-v1:'+id)))return send(403,{error:'local-confirmation-required'});
      prunePanels();
      const pending=panels.get(id);
      if(!pending||pending.approved)return send(410,{error:'expired-or-used'});
      pending.approved=true;
      return send(200,{approved:true});
    }
    if(!panelActions.has(req.url)&&!['/bridge/pair','/bridge/state'].includes(req.url))return send(404,{error:'not-found'});
    if(h.origin!==origin||h['sec-fetch-site']!=='same-origin'||h['x-office-view']!=='1')
      return send(403,{error:'same-origin-required'});
    const token=h.authorization?.startsWith('Bearer ')?h.authorization.slice(7):'';
    if(panelActions.has(req.url)){
      prunePanels();
      if(!/^[a-f0-9]{64}$/.test(token))return send(401,{error:'invalid-proof'});
      const proof=hmac(secret,'panel-proof-v1:'+token);
      if(req.url==='/bridge/panel/request'){
        for(const [id,p] of panels)if(equal(p.proof,proof))return send(200,{id,expires:p.expires});
        if(panels.size>=16)return send(429,{error:'too-many-requests'});
        let id;
        do{id=crypto.randomBytes(6).toString('hex').toUpperCase().match(/.{4}/g).join('-')}while(panels.has(id));
        const expires=now()+PANEL_TTL;
        panels.set(id,{proof,expires,approved:false});
        return send(200,{id,expires});
      }
      const id=h['x-office-panel']||'';
      const pending=panels.get(id);
      if(!pending||!equal(proof,pending.proof))return send(410,{error:'expired-or-invalid'});
      if(req.url==='/bridge/panel/cancel'){panels.delete(id);return send(200,{cancelled:true})}
      if(!pending.approved)return send(202,{waiting:true});
      panels.delete(id);
      return send(200,{credential});
    }
    if(req.url==='/bridge/pair'){
      if(!verify(token))return send(401,{error:'pairing-required'});
      return send(200,{credential});
    }
    if(!equal(token,credential))return send(401,{error:'pairing-required'});
    const target=h['x-office-group']||'';
    if(target&&!/^(?:[0-9a-f]{16}|active|desktop)$/.test(target))return send(400,{error:'invalid-group'});
    try{
      const result=await library.state(target);
      if(h['x-office-present']==='1')dock?.present();
      if(h['x-office-present']==='dock')dock?.sync(result.focus);
      const payload=JSON.stringify(result);
      const etag='"'+crypto.createHash('sha256').update(payload).digest('base64url')+'"';
      res.setHeader('ETag',etag);
      if(h['if-none-match']===etag){res.writeHead(204);res.end();return}
      return send(200,payload);
    }catch{return send(503,{error:'logs-unavailable'})}
  });
  server.keepAliveTimeout=4500;
  server.on('close',()=>{panels.clear();library.release()});
  return server;
}
function openBrowser(ticket) {
  // Only the explicit --open command requests the default Windows browser.
  const {spawn}=require('node:child_process');
  const proc=spawn(path.join(process.env.SystemRoot,'System32','wscript.exe'),
    ['//B','//NoLogo',path.join(__dirname,'start.vbs'),'url',ticket],
    {detached:true,windowsHide:true,stdio:'ignore'});
  proc.unref();
}
function approvePanel(secret,code,port=PORT) {
  const id=String(code||'').trim().toUpperCase();
  if(!codeFormat.test(id))throw Error('请核对面板上显示的请求编号。');
  const signature=hmac(secret,'approve-panel-v1:'+id);
  return new Promise((resolve,reject)=>{
    const req=http.request({host:HOST,port,method:'POST',path:'/bridge/panel/approve',
      agent:false,headers:{'X-Office-Panel':id,'X-Office-Approval':signature}},res=>{
        res.resume();res.once('end',()=>resolve(res.statusCode===200));
      });
    req.on('error',reject);
    req.setTimeout(4000,()=>req.destroy(Error('连接超时')));
    req.end();
  });
}
async function sameInstance(secret,port=PORT){
  const challenge=crypto.randomBytes(16).toString('hex');
  const check=await fetch('http://'+HOST+':'+port+'/health',{redirect:'error',
    headers:{'X-Office-Challenge':challenge},signal:AbortSignal.timeout(2200)});
  if(!check.ok)return false;
  const result=await check.json();
  return result.app===marker&&equal(result.proof,hmac(secret,'instance-v1:'+challenge));
}
async function main(){
  if(!fs.existsSync(path.join(__dirname,'..','office.local.json'))){
    console.error('首次运行请先用 node bridge/configure.cjs 配置本机连接，详见 docs/实时连接.md。');
    process.exitCode=1;return;
  }
  const config=JSON.parse(fs.readFileSync(path.join(__dirname,'..','office.local.json'),'utf8').replace(/^\uFEFF/,''));
  if(!/^[a-f0-9]{64}$/.test(config.secret)||!/^[a-f0-9]{64}$/.test(config.account)||
     typeof config.root!=='string'||!path.isAbsolute(config.root)||!fs.statSync(config.root).isDirectory()){
    throw Error('invalid configuration');
  }
  if(process.argv[2]==='--approve-panel'){
    const ok=await approvePanel(config.secret,process.argv[3]);
    console.log(ok?'已批准该面板的一次连接请求。':'未批准。编号无效、已使用或已过期。');
    if(!ok)process.exitCode=3;
    return;
  }
  if(process.argv[2]==='--dock-status'){
    const resp=await fetch('http://'+HOST+':'+PORT+'/bridge/dock/status',{redirect:'error',method:'POST',
      headers:{'X-Office-Diagnostic':hmac(config.secret,'dock-status-v1')},signal:AbortSignal.timeout(3000)});
    if(!resp.ok)throw Error('status');
    const result=await resp.json();
    console.log(JSON.stringify(result));
    return;
  }
  const htmlPath=path.join(__dirname,'..','dist','像素办公室.html');
  const {Desktop}=require('./desktop.cjs');
  config.desktop=new Desktop(config.root);
  const {Dock}=require('./dock.cjs');
  const library=new Library(config);
  const dock=new Dock(config.desktop,()=>createTicket(config.secret),{orbState:()=>library.orbState()});
  const app=createOffice({config,htmlPath,library,dock});
  app.once('listening',()=>{
    console.log('像素办公室已在本机启动。请打开应用目录中的 open.html，用 Ctrl+C 停止服务。');
    if(!process.argv.includes('--no-dock'))dock.start();
  });
  app.once('close',()=>{dock.stop();config.desktop.close()});
  const userOpen=process.argv[2]==='--open';
  const show=()=>{if(userOpen)openBrowser(createTicket(config.secret))};
  app.once('error',async e=>{
    if(e.code!=='EADDRINUSE'){console.error('无法在本机启动服务。');process.exitCode=1;return}
    try{
      // Require proof of the same configuration before handing a link to a running instance.
      if(!await sameInstance(config.secret))throw Error('port in use');
      console.log('相同配置的本机服务已经在运行。');show();
    }catch{console.error('端口 17641 已由另一实例或程序占用，请检查后重试。');process.exitCode=2}
  });
  app.listen({host:HOST,port:PORT,exclusive:true},show);
}
if(require.main===module)main().catch(()=>{
  console.error('无法读取本机配置、会话目录或应用文件。请检查目录权限及文件完整性，必要时从新目录重新配置。');
  process.exitCode=1;
});
module.exports={createOffice,createTicket,approvePanel,sameInstance,HOST,PORT,marker};

