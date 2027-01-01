'use strict';
// Local parser fixtures only, outside the actual sessions folder. No Codex client is involved.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {profile,Library}=require('../bridge/logs.cjs');
const {createOffice,HOST}=require('../bridge/http.cjs');
const {landing}=require('../bridge/configure.cjs');
const {once}=require('node:events');
const htmlPath=path.resolve(__dirname,'../dist/像素办公室.html');
const fresh=()=>crypto.randomUUID();
function make() {
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'office-测试 ')),root=path.join(tmp,'sessions');
  const sub=path.join(root,'2026','12','26');
  fs.mkdirSync(sub,{recursive:true});
  const account={creator_user_id:fresh(),creator_account_id:fresh()};
  const config={account:profile(account),root,secret:crypto.randomBytes(32).toString('hex'),home:fresh(),boundAt:Date.now()};
  const files=new Set();
  let ordinal=0;
  function line(type,row,at=Date.now()) {
    return JSON.stringify({timestamp:new Date(at).toISOString(),ordinal:++ordinal,type,payload:row})+'\n'
  }
  const event=(type,extra={},at)=>line('event_msg',{type,...extra},at);
  function add(id,extra={}) {
    const file=path.join(sub,'rollout-2026-12-26T08-00-00-'+id+'.jsonl');
    fs.writeFileSync(file,line('session_meta',{...account,id,thread_source:'user',...extra}));
    files.add(file);return file;
  }
  const main=add(config.home);
  const user=(text,at)=>event('item_completed',{item:{type:'UserMessage',content:[{type:'text',text}]}},at);
  const progress=(text,at)=>event('item_completed',{item:{type:'AgentMessage',phase:'commentary',content:[{type:'Text',text}]}},at);
  const turn=fresh();
  fs.appendFileSync(main,event('task_started',{turn_id:turn})+user('检查本机连接')+progress('正在核对记录'));
  let server,port=0,lib;
  const file=path.join(tmp,'本机入口.html');
  async function start(now=Date.now, page=htmlPath) {
    lib=new Library(config);
    server=createOffice({config,htmlPath:page,library:lib,now});
    server.listen(port,HOST);
    await once(server,'listening');port=server.address().port;
    fs.writeFileSync(file,landing(config.secret,port));files.add(file);
    return 'http://'+HOST+':'+port;
  }
  async function stop() {
    if(!server?.listening)return;
    const closed=once(server,'close');server.close();server.closeAllConnections();await closed;
  }
  async function clean() {
    await stop();
    for(const item of files)if(fs.existsSync(item))fs.unlinkSync(item);
    for(const dir of [sub,path.dirname(sub),path.dirname(path.dirname(sub)),root,tmp])fs.rmdirSync(dir);
  }
  return {tmp,file,main,turn,add,start,stop,clean,account,config,line,event,user,progress,fresh};
}
module.exports=make;

