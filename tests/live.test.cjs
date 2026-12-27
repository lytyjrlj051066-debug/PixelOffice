'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const fixture=require('./fixture.cjs');
const {Library}=require('../bridge/logs.cjs');
const {createTicket,approvePanel}=require('../bridge/http.cjs');
const crypto=require('node:crypto');
(async()=>{
 const test=fixture();
 const {main,turn,config,event,line,add,progress,user,fresh}=test;
 const lib=new Library(config);
 const read=()=>{lib.next=0;lib.dirty=true;return lib.state()};
 try{
  const id=fresh(),redactionSample=fresh();
  const sub=add(id,{thread_source:'subagent',source:{subagent:{thread_spawn:{parent_thread_id:config.home,agent_path:'/root/check'}}}});
  fs.appendFileSync(sub,event('task_started',{turn_id:fresh()})+progress('Message Type: NEW_TASK\nTask name: 不应显示派发信息')+progress('子会话公开消息'));
  for(const extra of [{thread_source:'guardian_review'},{creator_account_id:fresh()},{creator_user_id:fresh()}]){
   fs.appendFileSync(add(fresh(),extra),user('不应显示的其他记录'));
  }
  fs.appendFileSync(main,line('response_item',{type:'reasoning',summary:'不应显示的内容'})+
   line('response_item',{type:'message',role:'developer',content:[{type:'input_text',text:'不应显示的内容'}]})+
   event('item_completed',{item:{type:'AgentMessage',phase:'analysis',content:[{type:'Text',text:'不应显示的内容'}]}})+
   event('item_completed',{item:{type:'CommandExecution',command:'不应显示原命令',aggregated_output:'不应显示输出'}})+
   progress('api_key='+redactionSample+' 检查完毕')+user('<send_user_message_question_reply>私人选项</send_user_message_question_reply>'));
  let data=await read();
  assert.equal(data.list.length,2);
  assert.equal(data.groups.length,1);
  assert.equal(data.list[0].title,'检查本机连接');
  assert.equal(data.list[1].parent,data.list[0].id);
  assert.equal(data.list[1].progress.at(-1).msg,'子会话公开消息');
  assert.equal(data.list[1].progress.length,1);
  for(const privateText of ['私人选项','不应显示',id,config.home,config.root,redactionSample,config.secret])assert(!JSON.stringify(data).includes(privateText));
  const next=Buffer.from(progress('追加内容不丢字'));
  const split=next.indexOf('内')+1;
  fs.appendFileSync(main,next.subarray(0,split));
  assert(!(await read()).list[0].progress.at(-1).msg.includes('追加'));
  fs.appendFileSync(main,next.subarray(split));
  assert.equal((await read()).list[0].progress.at(-1).msg,'追加内容不丢字');
  fs.appendFileSync(main,line('response_item',{type:'function_call',name:'request_user_input_async',arguments:'不应显示'})+
    line('response_item',{type:'function_call_output',output:'不应显示'}));
  assert.equal((await read()).list[0].kind,'wait');
  fs.appendFileSync(main,user('<send_user_message_question_reply>回答</send_user_message_question_reply>'));
  assert.equal((await read()).list[0].kind,'work');
  fs.appendFileSync(main,event('task_complete',{turn_id:turn,last_agent_message:'交付'}));
  assert.equal((await read()).list[0].history.length,1);
  assert.equal((await lib.state('active')).list.length,2);
  fs.appendFileSync(sub,event('turn_aborted'));
  assert.equal((await read()).list[1].kind,'stop');
  assert.equal((await lib.state('active')).list.length,0);
  fs.writeFileSync(main,line('session_meta',{...test.account,id:config.home,thread_source:'user'})+user('重新写入'));
  assert.equal((await read()).list[0].title,'重新写入');
  let shift=0;
  const origin=await test.start(()=>Date.now()+shift);
  const call=(route,token={},extra={},method='POST')=>new Promise((resolve,reject)=>{
   const req=http.request(origin+route,{method,headers:{
    Origin:origin,'Sec-Fetch-Site':'same-origin','X-Office-View':'1',Authorization:'Bearer '+token,...extra
   }},res=>{let b='';res.setEncoding('utf8');res.on('data',p=>b+=p);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:b}))});
   req.on('error',reject);req.end()
  });
  const ticket=createTicket(config.secret);
  const port=Number(new URL(origin).port);
  const proof=crypto.randomBytes(32).toString('hex');
  const wrong=crypto.randomBytes(32).toString('hex');
  const challenge=async p=>JSON.parse((await call('/bridge/panel/request',p)).body);
  const {id:requestId,expires}=await challenge(proof);
  const panelHeader={'X-Office-Panel':requestId};
  assert(expires>Date.now()&&expires<Date.now()+901000);
  assert.match(requestId,/^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/);
  assert.equal((await challenge(proof)).id,requestId);
  assert.equal((await call('/bridge/panel/request',wrong,{Origin:'https://example.invalid'})).status,403);
  assert.equal((await call('/bridge/panel/check',wrong,panelHeader)).status,410);
  assert.equal((await call('/bridge/panel/check',proof,panelHeader)).status,202);
  assert.equal((await call('/bridge/panel/approve',proof,panelHeader)).status,403);
  assert.equal(await approvePanel(wrong,requestId,port),false);
  assert.equal(await approvePanel(config.secret,requestId,port),true);
  assert.equal(await approvePanel(config.secret,requestId,port),false);
  assert.equal((await call('/bridge/panel/check',wrong,panelHeader)).status,410);
  const issued=await call('/bridge/panel/check',proof,panelHeader);
  assert.equal(issued.status,200);
  assert.equal((await call('/bridge/state',JSON.parse(issued.body).credential)).status,200);
  assert.equal((await call('/bridge/panel/check',proof,panelHeader)).status,410);
  const second=await challenge(wrong);
  assert.equal((await call('/bridge/panel/cancel',wrong,{'X-Office-Panel':second.id})).status,200);
  assert.equal(await approvePanel(config.secret,second.id,port),false);
  assert.throws(()=>approvePanel(config.secret,'',port));
  const expired=await challenge(wrong);
  assert.equal(await approvePanel(config.secret,expired.id,port),true);
  const expiredHeader={'X-Office-Panel':expired.id};
  shift=901000;
  assert.equal((await call('/bridge/panel/check',wrong,expiredHeader)).status,410);
  assert.equal(await approvePanel(config.secret,expired.id,port),false);
  shift=0;
  console.log('PASS · unclaimed request expires even after approval');
  console.log('PASS · private panel proof, local approval only, invalid ID, wrong signature, different tab, cancel and one-time redemption');
  assert.equal((await call('/bridge/state','')).status,401);
  assert.equal((await call('/bridge/pair',createTicket(config.secret,Date.now()-90000))).status,401);
  const first=await call('/bridge/pair',ticket);
  assert.equal(first.status,200);
  assert.equal((await call('/bridge/pair',ticket)).status,401);
  const key=JSON.parse(first.body).credential;
  for(const h of [{Origin:'https://example.invalid'},{Host:'example.invalid'},{'Sec-Fetch-Site':'cross-site'},{'X-Office-View':'0'}]){
   assert.equal((await call('/bridge/state',key,h)).status,403);
  }
  assert.equal((await call('/bridge/state',key,{},'GET')).status,404);
  assert.equal((await call('/office.local.json',key,{},'GET')).status,404);
  assert.equal((await call('/bridge/state',key,{'X-Office-Group':'invalid'})).status,400);
  const ok=await call('/bridge/state',key);
  assert.equal(ok.status,200);
  assert.equal(ok.headers['access-control-allow-origin'],undefined);
  assert.match(ok.headers['cache-control'],/no-store/);
  assert.equal((await call('/bridge/state',key,{'If-None-Match':ok.headers.etag})).status,204);
  assert(JSON.parse(ok.body).list.length===2);
  const html=await call('/',key,{},'GET');
  assert.equal(html.status,200);
  assert(!html.body.includes(config.secret)&&!html.body.includes(key)&&!html.body.includes('重新写入'));
  console.log('PASS · account isolation, child grouping, public data only, UTF-8 deltas, wait/resume, truncate, fresh ticket, host and origin, no-store, conditional polling');
 }finally{lib.release();await test.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});

