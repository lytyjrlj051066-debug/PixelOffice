'use strict';
// Local synthetic sessions, route database and in-memory private pipe only.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {setImmediate:tick}=require('node:timers/promises');
const {Library}=require('../bridge/logs.cjs');
const {Dock}=require('../bridge/dock.cjs');
const fixture=require('./fixture.cjs');
const routes=require('./routes.cjs');
const unknown={kind:'unknown',count:null};

async function counts(){
 const test=fixture(),db=routes(test);
 const {config,fresh,add,event,line,user,main}=test;
 let now=Date.now()+1000;
 const lib=new Library({...config,now:()=>now});
 const select=id=>{db.chat(id);db.desktop.read(true)};
 const read=()=>{lib.dirty=true;return lib.orbState()};
 const append=(file,text)=>fs.appendFileSync(file,text);
 function child(parent=config.home,extra={}){
  const id=fresh();
  return {id,file:add(id,{thread_source:'subagent',
   source:{subagent:{thread_spawn:{parent_thread_id:parent}}},...extra})};
 }
 const start=(at=now)=>event('task_started',{turn_id:fresh()},at);
 let duplicate;
 try{
  assert.deepEqual(await read(),unknown);
  db.route('/new');db.desktop.read(true);
  assert.deepEqual(await read(),{kind:'idle',count:0});
  select(fresh());assert.deepEqual(await read(),unknown);
  select(config.home);assert.deepEqual(await read(),{kind:'work',count:0});
  const p=child(),one=child(p.id),two=child(),stale=child();
  append(p.file,start()+event('task_complete'));
  append(one.file,start()+user('合成的子会话内容'));
  append(two.file,start()+line('response_item',{type:'function_call',name:'request_user_input_async'}));
  append(stale.file,start(now-900001));
  append(child().file,start()+event('turn_aborted'));
  append(child().file,start()+event('task_complete'));
  append(child(config.home,{creator_account_id:fresh()}).file,start());
  append(child(config.home,{creator_user_id:fresh()}).file,start());
  append(child(config.home,{thread_source:'guardian_review'}).file,start());
  const separate=fresh();append(add(separate),start());
  append(child(separate).file,start());
  duplicate=one.file.replace('T08-00-00','T07-00-00');
  fs.copyFileSync(one.file,duplicate);
  assert.deepEqual(await read(),{kind:'work',count:2});
  fs.unlinkSync(duplicate);duplicate=null;
  select(one.id);assert.deepEqual(await read(),{kind:'work',count:2});
  select(separate);assert.deepEqual(await read(),{kind:'work',count:1});
  select(config.home);
  append(main,event('request_user_input_async'));
  assert.deepEqual(await read(),{kind:'wait',count:2});
  // A split line cannot terminate a child until its newline arrives.
  const done=event('task_complete');
  append(one.file,done.slice(0,-1));assert.deepEqual(await lib.orbState(),{kind:'wait',count:2});
  append(one.file,done.slice(-1));assert.deepEqual(await lib.orbState(),{kind:'wait',count:1});
  append(main,event('turn_aborted'));assert.deepEqual(await lib.orbState(),{kind:'stop',count:1});
  append(two.file,event('turn_aborted'));assert.deepEqual(await lib.orbState(),{kind:'stop',count:0});
  append(main,start()+event('task_complete'));
  assert.deepEqual(await lib.orbState(),{kind:'done',count:0});
  console.log('PASS orb: account, route, nested/duplicate agents, supervisor, waiting, completion, abort, stale work and split updates');

  const children=Array.from({length:52},()=>child());
  for(const a of children)append(a.file,start());
  const result=await read();
  assert.deepEqual(result,{kind:'done',count:52});
  // The original payload limit remains in force for the full office.
  lib.next=0;
  const [full,small]=await Promise.all([lib.state('desktop'),lib.orbState()]);
  assert(full.limited);assert.equal(full.list.length,40);assert.deepEqual(small,result);
  append(children[51].file,event('task_complete'));
  lib.next=0;
  const [updated,again]=await Promise.all([lib.orbState(),lib.state('desktop')]);
  assert.deepEqual(updated,{kind:'done',count:51});assert.equal(again.focus,'matched');
  const before=lib.index.get(main).orb;
  assert(before&&!JSON.stringify(before).includes('检查本机连接'));
  now+=46000;
  assert.deepEqual(await lib.orbState(),updated);
  assert.equal(lib.index.get(main).orb,before);
  assert.equal(lib.groups,null);
  assert([...lib.index.values()].every(item=>!item.read));
  append(children[0].file,event('turn_aborted'));
  assert.deepEqual(await lib.orbState(),{kind:'done',count:50});
  assert.equal((await lib.state('desktop')).list[0].title,'');
  assert((await lib.state('desktop')).list[0].history.length>0);
  now+=900001;
  assert.deepEqual(await lib.orbState(),{kind:'done',count:0});
  append(main,start(now-901000));
  append(children[1].file,start(now));
  assert.deepEqual(await lib.orbState(),{kind:'unknown',count:1});
  // Simulate a changed route before an asynchronous read finishes.
  const pending=lib.orbState();db.chat(separate);
  assert.deepEqual(await pending,unknown);
  console.log('PASS orb: exact count past the 40-row cap, concurrent reads, time expiry and asynchronous route change');
 }finally{
  if(duplicate&&fs.existsSync(duplicate))fs.unlinkSync(duplicate);
  lib.release();db.close();await test.clean();
 }
}

async function followPipe(){
 const lines=[];
 let id='a',native=false,calls=0,finish,answer=()=>({kind:'work',count:2});
 const desktop={read:()=>({id,status:'local',native})};
 const dock=new Dock(desktop,()=>'',{orbState:()=>{calls++;return answer()}});
 dock.send=line=>lines.push(line);
 dock.stopped=false;
 const last=()=>lines.at(-1);
 const poll=async()=>{dock.orbDue=0;dock.update();await tick()};
 dock.receive('hello');dock.receive('window follow 0 1');dock.receive('active');
 dock.receive('state expanded');await poll();assert.equal(calls,0);
 dock.receive('state collapsed');await tick();
 assert.equal(last(),'orb 0 work 2');assert(dock.status().orbReceiving);
 answer=()=>new Promise(resolve=>{finish=resolve});await poll();
 dock.receive('inactive');const hidden=lines.length;
 finish({kind:'work',count:9});await tick();
 assert.equal(lines.length,hidden);assert(!dock.status().orbReceiving);
 answer=()=>({kind:'wait',count:1});
 dock.receive('active');dock.receive('state collapsed');await tick();
 assert.equal(last(),'orb 0 wait 1');
 dock.receive('web manual');assert.equal(last(),'orb 0 unknown ?');
 const paused=calls;dock.receive('web cold');await poll();assert.equal(calls,paused);
 dock.receive('web paired');await tick();assert.equal(last(),'orb 0 wait 1');
 native=true;dock.present();await poll();
 assert.equal(last(),'layout native 0');assert(!dock.status().orbReceiving);
 dock.receive('state native');const covered=calls;await poll();assert.equal(calls,covered);
 native=false;await poll();assert.equal(last(),'layout full 0');
 dock.receive('state collapsed');await tick();assert.equal(last(),'orb 0 wait 1');
 dock.receive('state hidden');const clipped=calls;await poll();assert.equal(calls,clipped);
 assert(!dock.status().orbReceiving);
 dock.receive('state collapsed');await tick();assert(dock.status().orbReceiving);
 answer=()=>new Promise(resolve=>{finish=resolve});await poll();
 id='b';const pending=calls;await poll();assert.equal(last(),'layout full 1');
 assert.equal(calls,pending);
 dock.receive('state expanded');finish({kind:'work',count:19});await tick();
 assert.equal(last(),'layout full 1');assert(!dock.status().orbReceiving);
 answer=()=>({kind:'done',count:0});dock.receive('state collapsed');await tick();
 assert.equal(last(),'orb 1 done 0');dock.stop();
 console.log('PASS follow orb: folded, native, inactive, hidden, disconnect, resume, chat change and stale replies');
}
async function pipe(){
 const lines=[];
 let id='first',calls=0,answer=()=>({kind:'work',count:3});
 const desktop={read:()=>({id,status:'local',native:false})};
 const dock=new Dock(desktop,()=>'',{orbState:()=>{calls++;return answer()}});
 dock.send=line=>lines.push(line);
 dock.stopped=false;
 const poll=async()=>{dock.orbDue=0;dock.update();await tick()};
 const last=()=>lines.filter(s=>s.startsWith('orb ')).at(-1);
 dock.receive('hello');dock.receive('active');
 dock.receive('state expanded');dock.receive('window floating 1 1');
 await poll();assert.equal(calls,0);
 dock.receive('state collapsed');await tick();
 assert.equal(calls,1);assert.equal(last(),'orb 0 work 3');
 assert.equal(dock.status().orbReceiving,true);
 const total=lines.length;
 dock.update();assert.equal(calls,1);
 await poll();assert.equal(lines.length,total);
 dock.orbSent-=4000;await poll();assert.equal(lines.length,total+1);
 dock.receive('web cold');
 answer=()=>({kind:'wait',count:0});await poll();assert.equal(last(),'orb 0 wait 0');
 let finish;
 answer=()=>new Promise(resolve=>{finish=resolve});await poll();
 id='second';answer=()=>({kind:'done',count:5});dock.update();
 assert.equal(last(),'orb 1 unknown ?');await tick();
 finish({kind:'work',count:21});await tick();assert.equal(last(),'orb 1 done 5');
 answer=()=>{throw Error('temporary failure')};await poll();assert.equal(last(),'orb 1 unknown ?');
 for(const bad of [{kind:'work\npayload',count:2},{kind:'wait',count:9999999},{kind:'work',count:null},{kind:'work',count:-1}]){
  answer=()=>bad;await poll();assert.equal(last(),'orb 1 unknown ?');
 }
 answer=()=>({kind:'unknown',count:2});await poll();assert.equal(last(),'orb 1 unknown 2');
 answer=()=>({kind:'work',count:1});await poll();assert.equal(last(),'orb 1 work 1');
 dock.receive('web manual');assert.equal(last(),'orb 1 unknown ?');
 assert.equal(dock.status().orbReceiving,false);
 const before=calls;
 for(const web of ['cold','loading','wait']){dock.receive('web '+web);await poll()}
 assert.equal(calls,before);
 dock.receive('web paired');await tick();assert.equal(last(),'orb 1 work 1');
 dock.receive('web manual');dock.receive('web empty');await tick();
 assert.equal(last(),'orb 1 work 1');
 dock.receive('state expanded');const open=calls;await poll();assert.equal(calls,open);
 answer=()=>new Promise(resolve=>{finish=resolve});dock.receive('state collapsed');await tick();
 dock.stop();finish({kind:'work',count:73});await tick();assert.equal(lines.at(-1),'quit');
 assert(lines.every(s=>/^(?:layout full [01]|orb [01] (?:(?:work|wait|done|unknown) \d+|unknown \?)|quit)$/.test(s)));
 console.log('PASS orb: private protocol, polling, heartbeat, cold WebView, manual disconnect, race, rejection, resume and shutdown');
}
counts().then(followPipe).then(pipe).catch(err=>{console.error(err);process.exitCode=1});
