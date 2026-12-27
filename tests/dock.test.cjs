'use strict';
// Real WebView2 under an unshown test form. Never examines a real desktop
// window, uses the user's chat logs, or connects to the running office.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {Dock}=require('../bridge/dock.cjs');
const {createTicket}=require('../bridge/http.cjs');
const test=require('./fixture.cjs')();
const db=require('./routes.cjs')(test);
let dock;
async function wait(goal,ms=14000){
 const until=Date.now()+ms;
 while(Date.now()<until){
  if(goal(dock.status()))return;
  if(dock.state==='stopped'||dock.web==='failed')break;
  await delay(140);
 }
 throw Error('dock stage failed '+JSON.stringify(dock.status()));
}
(async()=>{
 try{
  db.chat(test.config.home);
  const origin=await test.start(),port=new URL(origin).port;
  const exe=path.resolve(__dirname,'../dock/OfficeDock.exe');
  assert(fs.existsSync(exe));
  dock=new Dock(db.desktop,()=>createTicket(test.config.secret),{args:['--probe',port]});
  const base=dock.receive.bind(dock);
  dock.receive=line=>{if(/^(web |state |error |active|hello|ticket)/.test(line))console.log('probe',line.slice(0,96));base(line)};
  dock.start();
  await wait(s=>s.state==='expanded'&&s.web==='paired',26000);
  db.chat(test.fresh());
  await wait(s=>s.web==='empty'&&s.switches>=1);
  db.chat(test.config.home);
  await wait(s=>s.web==='paired'&&s.switches>=2);
  const instance=dock.proc.pid;
  dock.start();assert.equal(dock.proc.pid,instance);
  dock.send('test-close');
  await wait(s=>s.state==='standby'&&!s.active);
  if(process.env.OFFICE_TEST_COLD==='1'){
   await wait(s=>s.web==='cold',75000);
   assert.equal(dock.proc.pid,instance);
   console.log('PASS · inactive WebView2 released after the idle interval');
  }
  db.chat(test.fresh());dock.send('test-reopen');
  await wait(s=>s.state==='expanded'&&s.web==='empty',24000);
  db.chat(test.config.home);await wait(s=>s.web==='paired');
  db.tab(test.config.home);dock.present();
  await wait(s=>s.state==='native');
  await wait(s=>s.state==='expanded',8500);
  db.tab(test.config.home,{},'https://example.invalid/');
  await delay(950);
  assert.equal(dock.state,'expanded');assert.equal(dock.mode,'full');
  dock.send('test-fold');await wait(s=>s.state==='collapsed');
  dock.send('test-expand');await wait(s=>s.state==='expanded');
  dock.send('test-fold');await wait(s=>s.state==='collapsed');
  db.chat(test.fresh());
  await wait(s=>s.state==='expanded'&&s.web==='empty');
  db.tab(test.config.home,{tabsHidden:true});db.chat(test.config.home);
  await wait(s=>s.state==='expanded'&&s.web==='paired');
  dock.receive('seen 7 1 1 404 810');
  assert.deepEqual(dock.status().exposure,{points:7,outOf:7,topmost:true,hostOrDockInFront:true,width:404,height:810});
  dock.send('test-close');await wait(s=>!s.active);
  assert.equal(dock.status().exposure,null);
  dock.send('test-reopen');await wait(s=>s.state==='expanded'&&s.web==='paired');
  await test.stop();await wait(s=>s.web==='wait');
  await test.start();await wait(s=>s.web==='paired');
  assert.equal(dock.status().errors,0,dock.status().notice);
  const closed=once(dock.proc,'exit');dock.stop();
  const result=await Promise.race([closed,delay(5000,null,{ref:false})]);
  assert(result&&result[0]===0);
  assert.equal(dock.online,false);
  dock.start();await wait(s=>s.state==='expanded'&&s.web==='paired',24000);
  assert.notEqual(dock.proc.pid,instance);
  const exited=once(dock.proc,'exit');dock.stopped=true;dock.proc.stdin.end();
  const eof=await Promise.race([exited,delay(5000,null,{ref:false})]);
  assert(eof&&eof[0]===0);
  console.log('PASS · hidden WebView2, private handoff, route change, simulated host close/reopen, native/expired panel, occupied panel remains expanded, voluntary folding and auto-expand on next chat, diagnostic invalidation, reconnect, duplicate launch, dock restart and exit on pipe loss');
 }finally{
  dock?.stop();await test.stop();db.close();await test.clean();
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
