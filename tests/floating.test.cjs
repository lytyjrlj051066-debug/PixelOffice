'use strict';
// Uses the real dock in its invisible probe mode. It receives synthetic Codex
// state over a private pipe; no mouse, keyboard, user profile or foreground app.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {Dock}=require('../bridge/dock.cjs');
const {Library}=require('../bridge/logs.cjs');
const {createTicket}=require('../bridge/http.cjs');
const test=require('./fixture.cjs')();
const db=require('./routes.cjs')(test);
const library=new Library(test.config);
let dock,reply,storage,ball;
async function seeBall(kind,count,limit=7500){
 const until=Date.now()+limit;
 do{
  ball=null;dock.send('test-orb');await waitFor(()=>ball!==null,3000);
  if(ball==='orb-view '+kind+' '+count+' 1')return;
  await delay(110);
 }while(Date.now()<until);
 throw Error('expected '+kind+' '+count+', received '+ball);
}
function checkErrors(){
 const s=dock.status();
 assert.equal(s.errors,0,s.notice);
 if(s.web==='failed'||s.state==='stopped') throw Error('window stopped unexpectedly');
}
async function waitFor(fn,limit=20000){
 const until=Date.now()+limit;
 while(Date.now()<until){
  checkErrors();
  if(fn(dock.status()))return;
  await delay(80);
 }
 throw Error('timeout: '+JSON.stringify(dock.status()));
}
async function bounds(...events){
 reply=null;
 for(const e of events)dock.send('test-'+e);
 dock.send('test-bounds');
 await waitFor(()=>reply!==null,6000);
 return reply;
}
async function stop(){
 const closed=once(dock.proc,'exit');
 dock.stop();
 const result=await Promise.race([closed,delay(5200,null,{ref:false})]);
 assert(result&&result[0]===0);
}
(async()=>{
 try{
  db.chat(test.config.home);
  const origin=await test.start(),port=new URL(origin).port;
  storage=path.resolve(__dirname,'../dock-data/probe-'+port+'.local.json');
  assert(!fs.existsSync(storage),'do not overwrite existing test data');
  dock=new Dock(db.desktop,()=>createTicket(test.config.secret),{args:['--probe',port],orbState:()=>library.orbState()});
  const receive=dock.receive.bind(dock);
  dock.receive=line=>{
   if(line.startsWith('orb-view '))ball=line;
   const m=/^bounds (-?\d+) (-?\d+) (\d+) (\d+) (follow|floating) ([01])$/.exec(line);
   if(m)reply={x:+m[1],y:+m[2],w:+m[3],h:+m[4],mode:m[5],pin:+m[6]};
   receive(line);
  };
  dock.start();
  await waitFor(s=>s.web==='paired'&&s.state==='expanded'&&s.windowMode==='follow',28000);
  const start=await bounds();
  assert.deepEqual(start,{x:1027,y:52,w:404,h:856,mode:'follow',pin:1});
  const pid=dock.proc.pid;
  let free=await bounds('float');
  assert.equal(free.mode,'floating');assert.equal(free.pin,1);
  await waitFor(s=>s.pinned&&s.windowMode==='floating'&&s.settingsOk);
  free=await bounds('drag move -402 -24','drag se 152 -152','unpin');
  assert.deepEqual(free,{x:625,y:28,w:556,h:704,mode:'floating',pin:0});
  assert.equal(dock.proc.pid,pid);assert.equal(dock.status().pinned,false);
  assert.equal(dock.status().settingsOk,true);
  const saved=JSON.parse(fs.readFileSync(storage,'utf8'));
  assert(saved.floating&&!saved.pinned&&!saved.folded&&saved.width===556);
  assert(Object.values(saved).every(v=>typeof v==='boolean'||typeof v==='number'));
  console.log('PASS: selector, default pin, move, resize, unpin and preferences without chat data');
  await bounds('close');
  await delay(700);
  assert.equal(dock.status().state,'expanded');assert(dock.status().active);
  assert.deepEqual(await bounds(),free);
  db.tab(test.config.home);dock.present();
  await delay(950);
  assert.equal(dock.status().layout,'full');
  assert.equal(dock.status().state,'expanded');
  const before=dock.status().switches;
  db.chat(test.fresh());
  await waitFor(s=>s.switches>before&&s.web==='empty');
  assert.deepEqual(await bounds(),free);
  const bay={...free,x:1396,y:421,w:44,h:78};
  assert.deepEqual(await bounds('fold'),bay);
  assert.deepEqual(await bounds('edge set 1 right bad'),bay);
  const mini=await bounds('drag move -1234 100');
  assert.deepEqual(mini,{...bay,x:0,y:521});
  const rail=await bounds('edge set 1 left rail');
  assert.deepEqual(rail,{...mini,w:24,h:70,y:526});
  assert.deepEqual(await bounds('edge set 1 left bay'),mini);
  assert(JSON.parse(fs.readFileSync(storage,'utf8')).edgeLeft);
  console.log('PASS: default 44 px mecha bay, nearest side on release, height preserved across styles');
  await seeBall('unknown',-1);
  db.chat(test.config.home);
  await waitFor(s=>s.switches>=before+2);
  await seeBall('work',0);
  const workers=[];
  for(let j=0;j<5;j++){
   const f=test.add(test.fresh(),{thread_source:'subagent',source:{subagent:{thread_spawn:{parent_thread_id:test.config.home,agent_path:'/root/unit'+j}}}});
   fs.appendFileSync(f,test.event('task_started',{turn_id:test.fresh()}));
   workers.push(f);
  }
  await seeBall('work',5,18000);
  fs.appendFileSync(workers[0],test.event('turn_aborted'));
  await seeBall('work',4);
  if(process.env.OFFICE_TEST_COLD==='1'){
   await waitFor(s=>s.web==='cold',75000);
   fs.appendFileSync(workers[1],test.event('task_complete'));
   await seeBall('work',3);
   console.log('PASS: native badge still updates after WebView release');
  }
  await stop();dock.start();
  await waitFor(s=>s.state==='collapsed'&&s.windowMode==='floating',22000);
  assert.deepEqual(await bounds(),mini);
  await seeBall('work',process.env.OFFICE_TEST_COLD==='1'?3:4);
  console.log('PASS: real bridge to hidden native agent badge, switch, live updates, folded restart');
  assert.equal(dock.status().state,'collapsed');
  // Reopening a cold bay starts WebView2 asynchronously. Switching before
  // pairing must not destroy its parent window during controller creation.
  assert.deepEqual(await bounds('expand','follow','fold'),{...start,x:1375,y:266,w:60,h:60,pin:0});
  await waitFor(s=>s.state==='collapsed'&&s.orbReceiving);
  assert.deepEqual(await bounds('expand'),{...start,pin:0});
  await waitFor(s=>s.web==='paired'&&s.state==='expanded');
  free=await bounds('float');
  assert.deepEqual(free,{...mini,x:8,y:208,w:556,h:704});
  console.log('PASS: rapid mode switch during WebView2 startup after a folded restart');
  assert.deepEqual(await bounds('edge set 0 right bay','fold','drag move 80 100'),{...mini,x:88,y:308,w:60,h:60});
  free=await bounds('expand','edge set 1 right bay');
  assert.deepEqual(free,{...mini,x:88,y:216,w:556,h:704});
  console.log('PASS: inward expansion with restored dimensions and optional free round orb');
  console.log('PASS: stays visible off-host, no native takeover, tracks chats, folded tab moves and stays folded across switches');
  await stop();dock.start();
  await waitFor(s=>s.state==='expanded'&&s.web==='paired'&&s.windowMode==='floating',27000);
  assert.deepEqual(await bounds(),free);assert(!dock.status().pinned);
  const huge=await bounds('drag move -20000 -20000','drag se 20000 20000');
  assert.deepEqual(huge,{...free,x:0,y:0,w:1440,h:920});
  const tiny=await bounds('drag nw 12000 12000');
  assert.deepEqual(tiny,{...free,x:1104,y:610,w:336,h:310});
  const pinned=await bounds('pin');assert.equal(pinned.pin,1);
  await bounds('close','follow');
  await waitFor(s=>s.state==='standby'&&!s.active&&s.windowMode==='follow');
  db.tab(test.config.home,{tabsHidden:true});
  await bounds('reopen');await waitFor(s=>s.state==='expanded'&&s.active);
  assert.deepEqual(await bounds(),start);
  assert.deepEqual(await bounds('float'),pinned);
  const right=await bounds('drag left -100 0','drag top 0 -60','drag right -40 0','drag bottom 0 -20');
  assert.deepEqual(right,{...pinned,x:1004,y:550,w:396,h:350});
  await bounds('follow');
  assert.deepEqual(await bounds(),start);
  // The attached orb shares the live badge, but must stay anchored to the
  // host, yield to the native panel, and expand on the next conversation.
  // test-bounds carries the remembered free-window pin. The live status
  // reports that this control is not a separately pinned floating window.
  const attached={...start,x:1375,y:266,w:60,h:60};
  const active=process.env.OFFICE_TEST_COLD==='1'?3:4;
  assert.deepEqual(await bounds('fold','drag move -100 120'),attached);
  await seeBall('work',active);
  assert.equal(dock.status().pinned,false);
  assert(dock.status().orbReceiving);
  dock.send('test-close');
  await waitFor(s=>s.state==='standby'&&!s.active&&!s.orbReceiving);
  fs.appendFileSync(workers[2],test.event('task_complete'));
  dock.send('test-reopen');
  await waitFor(s=>s.state==='collapsed'&&s.active);
  await seeBall('work',active-1);
  assert.deepEqual(await bounds(),attached);
  db.tab(test.config.home);dock.present();
  await waitFor(s=>s.state==='native'&&!s.orbReceiving);
  db.tab(test.config.home,{tabsHidden:true});
  await waitFor(s=>s.state==='collapsed'&&s.orbReceiving);
  await seeBall('work',active-1);
  if(process.env.OFFICE_TEST_COLD==='1'){
   await waitFor(s=>s.web==='cold',75000);
   fs.appendFileSync(workers[3],test.event('turn_aborted'));
   await seeBall('work',active-2);
   console.log('PASS: follow orb updates after the WebView is released');
  }
  assert.deepEqual(await bounds('expand'),start);
  await waitFor(s=>s.state==='expanded'&&s.web==='paired'&&!s.orbReceiving);
  assert.deepEqual(await bounds('fold'),attached);
  await waitFor(s=>s.orbReceiving);
  db.chat(test.fresh());
  await waitFor(s=>s.state==='expanded'&&s.web==='empty'&&!s.orbReceiving);
  assert.deepEqual(await bounds(),start);
  db.chat(test.config.home);
  await waitFor(s=>s.web==='paired');
  console.log('PASS: follow orb, pin to host, hide/return, native takeover, updated count, expand on chat change');
  await stop();dock.start();
  await waitFor(s=>s.state==='expanded'&&s.windowMode==='follow'&&s.web==='paired',27000);
  assert.deepEqual(await bounds(),start);assert.deepEqual(await bounds('float'),right);
  console.log('PASS: restart restores choice and bounds, all edges, corners and clamping, back to follow and return');
  await stop();
  fs.writeFileSync(storage,'{"not valid":');
  dock.start();
  await waitFor(s=>s.state==='expanded'&&s.web==='paired'&&s.windowMode==='follow',27000);
  assert.deepEqual(await bounds(),start);
  assert.equal(dock.status().settingsOk,false);
  await bounds('float');await waitFor(s=>s.settingsOk);
  assert(JSON.parse(fs.readFileSync(storage,'utf8')).floating);
  console.log('PASS: corrupted settings fall back to follow and recover on explicit mode change');
  await stop();
 }finally{
  if(dock?.proc)await stop().catch(()=>dock.stop());
  if(storage&&dock)fs.rmSync(storage,{force:true});
  library.release();await test.stop();db.close();await test.clean();
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1});
