'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {Library}=require('../bridge/logs.cjs');
const {parseRoute,parseTabs}=require('../bridge/desktop.cjs');
const {modeFor}=require('../bridge/dock.cjs');
const test=require('./fixture.cjs')();
const {file,writer,route,chat,tab,desktop,close}=require('./routes.cjs')(test);
const {config,add,event,progress,user,fresh}=test;
const lib=new Library(config);
(async()=>{
 try{
  const now=Date.now(),old=now-12*86400000;
  const parent=fresh(),child=fresh(),other=fresh();
  fs.appendFileSync(add(parent),event('task_started',{turn_id:fresh()},old)+user('过去的本地聊天',old)+event('task_complete',{last_agent_message:'过往交付'},old+5));
  fs.appendFileSync(add(child,{thread_source:'subagent',source:{subagent:{thread_spawn:{parent_thread_id:parent,agent_path:'/root/old'}}}}),
    event('task_started',{turn_id:fresh()},old)+progress('旧聊天的子会话',old+1));
  const foreign=add(other,{creator_user_id:fresh()});
  fs.appendFileSync(foreign,user('其他账户的消息'));
  for(let i=0;i<10;i++)fs.appendFileSync(add(fresh()),user('其他任务 '+i));
  assert.equal(desktop.read(true).status,'unavailable');
  const read=()=>{desktop.read(true);return lib.state('desktop')};
  chat(config.home);
  assert.equal((await read()).list[0].title,'检查本机连接');
  assert.equal(desktop.db.prepare('PRAGMA query_only').get().query_only,1);
  assert.throws(()=>desktop.db.exec('CREATE TABLE forbidden(i INTEGER)'),/readonly/i);
  const mtime=fs.statSync(file).mtimeMs;
  for(let i=0;i<10;i++)desktop.read(true);
  assert.equal(fs.statSync(file).mtimeMs,mtime);
  assert.equal((await read()).groups.some(g=>g.id===lib.short(parent)),false);
  chat(parent);const res=await read();
  assert.equal(res.list.length,2);assert.equal(res.list[0].title,'过去的本地聊天');
  assert(!JSON.stringify(res).includes(parent));assert.equal(res.focus,'matched');
  route('/local/'+child);
  assert.equal((await read()).selected,lib.short(parent));
  for(const id of [other,fresh()]){
   chat(id);const empty=await read();
   assert.equal(empty.focus,'missing');assert.equal(empty.list.length,0);
   assert(!JSON.stringify(empty).includes('其他账户的消息'));
  }
  route('/new');assert.equal((await read()).focus,'other');
  route({unknown:'x'});assert.equal((await read()).focus,'unavailable');
  assert.equal(parseRoute('not json').status,'unavailable');
  assert.equal(parseRoute(JSON.stringify('/local/'+parent+'/secret')).id,'');
  assert.deepEqual(parseTabs('not json',''),{});
  chat(config.home);tab(config.home);
  const native=desktop.read(true);
  assert.equal(native.native,true);
  assert.equal(modeFor(native,now,now-900,now-9000),'native');
  assert.equal(modeFor(native,now,0,now-200),'native');
  assert.equal(modeFor(native,now,0,now-5500),'full');
  tab(config.home,{tabsHidden:true});assert.equal(desktop.read(true).native,false);
  tab(config.home,{},'http://127.0.0.1:17641.example.invalid/');
  assert.equal(modeFor(desktop.read(true),now,now-300,now-8000),'full');
  assert.equal(modeFor({status:'other',occupied:true},now,now-300,now-220),'full');
  assert.equal(modeFor({status:'unavailable'},now,0,0),'full');
  route('/new','other-owner');assert.equal((await read()).focus,'unavailable');
  writer.exec("DELETE FROM settings WHERE scope='other-owner'");
  writer.exec('BEGIN EXCLUSIVE');
  try{assert.equal(desktop.read(true).status,'unavailable')}finally{writer.exec('ROLLBACK')}
  assert.equal((await read()).list[0].title,'检查本机连接');
  console.log('PASS · read-only desktop, both route shapes, old parent and child, account isolation, missing/new chat, ambiguous profile, busy database recovery, native layout heartbeat and overlap');
 }finally{lib.release();close();await test.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});
