'use strict';
// Uses the real dock in its invisible probe mode. It receives synthetic Codex
// state over a private pipe; no mouse, keyboard, user profile or foreground app.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {Dock}=require('../bridge/dock.cjs');
const {createTicket}=require('../bridge/http.cjs');
const test=require('./fixture.cjs')();
const db=require('./routes.cjs')(test);
let dock,reply,storage;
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
  dock=new Dock(db.desktop,()=>createTicket(test.config.secret),{args:['--probe',port]});
  const receive=dock.receive.bind(dock);
  dock.receive=line=>{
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
  const mini=await bounds('fold','drag move 80 100');
  assert.deepEqual(mini,{...free,x:705,y:128,w:110,h:38});
  db.chat(test.config.home);
  await waitFor(s=>s.switches>=before+2);
  assert.equal(dock.status().state,'collapsed');
  free=await bounds('expand');
  assert.deepEqual(free,{...mini,w:556,h:704});await waitFor(s=>s.web==='paired');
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
  await test.stop();db.close();await test.clean();
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1});
