'use strict';
// Exercise the real WebView2 message channel in the invisible probe. Only
// the synthetic test page runs the DOM actions. Never modify the built file.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {Dock}=require('../bridge/dock.cjs');
const {createTicket}=require('../bridge/http.cjs');
const test=require('./fixture.cjs')(),db=require('./routes.cjs')(test);
const page=path.join(test.tmp,'picker.html');
let dock,settings,box;
async function wait(goal,timeout=20000){
 const end=Date.now()+timeout;
 while(Date.now()<end){
  const s=dock.status();
  if(s.errors||s.web==='failed'||s.state==='stopped')break;
  if(goal(s))return;
  await delay(100);
 }
 throw Error('picker timeout '+JSON.stringify(dock.status()));
}
function drivePicker(){
 // The first pairing resets the workspace and closes any startup dialog.
 if(!document.querySelector('#detail .excerpt')){setTimeout(drivePicker,80);return}
 const click=q=>document.querySelector(q).click();
 const chosen=key=>document.querySelector('[data-edge="'+key+'"][aria-pressed=true]');
 function open(){click('#personalize');click('#edgeTab')}
 let stage=0;
 window.chrome.webview.addEventListener('message',({data})=>{
  if(stage===0&&data==='edge current 1 right bay'){
   if(document.querySelector('#lookApply').disabled||!chosen('bay'))return;
   stage=1;
   click('[data-edge=moon]');click('#lookCancel');
   open();
   if(!chosen('bay'))return;
   click('[data-side=left]');click('[data-edge=rail]');click('#lookApply');
  }else if(stage===1&&data==='edge saved 1 left rail'){
   stage=2;
   open();
   if(!chosen('rail')||!document.querySelector('[data-side=left][aria-pressed=true]'))return;
   click('[data-edge=rocket]');click('#lookApply');
  }
 });
 open();
}
(async()=>{
 try{
  const html=fs.readFileSync(path.resolve(__dirname,'../dist/像素办公室.html'),'utf8');
  assert(html.includes('</body>'));
  fs.writeFileSync(page,html.replace('</body>',()=>'<script>('+drivePicker+')()</script></body>'));
  db.chat(test.config.home);
  const origin=await test.start(Date.now,page),port=new URL(origin).port;
  const file=path.resolve(__dirname,'../dock-data/probe-'+port+'.local.json');
  assert(!fs.existsSync(file),'existing test data');
  settings=file;
  dock=new Dock(db.desktop,()=>createTicket(test.config.secret),{args:['--probe',port]});
  const receive=dock.receive.bind(dock);
  dock.receive=line=>{if(line.startsWith('bounds '))box=line;receive(line)};
  dock.start();
  await wait(s=>s.web==='paired'&&s.state==='expanded'&&fs.existsSync(file)
    &&JSON.parse(fs.readFileSync(file,'utf8')).edgeStyle===7,28000);
  const prefs=JSON.parse(fs.readFileSync(file,'utf8'));
  assert(prefs.edgeLeft&&!prefs.edgeOff&&!prefs.floating&&!prefs.folded);
  dock.send('test-float');dock.send('test-fold');dock.send('test-bounds');
  await wait(()=>box);
  assert.equal(box,'bounds 0 432 62 56 floating 1');
  console.log('PASS real WebView2: read native default, cancel, apply, receive saved choice, reopen, change style and dock left');
 }finally{
  if(dock?.proc){
   const done=once(dock.proc,'exit');
   dock.stop();
   const result=await Promise.race([done,delay(5200,null,{ref:false})]);
   assert(result&&result[0]===0,'probe exit');
  }
  if(settings)fs.rmSync(settings,{force:true});
  fs.rmSync(page,{force:true});
  db.close();await test.clean();
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1});
