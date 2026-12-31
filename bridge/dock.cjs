'use strict';
// The executable is optional. It owns only its own window. No keys, window
// contents, or dialog controls are read. IPC is private to the child.
const path=require('node:path');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const realExe=path.resolve(__dirname,'..','dock','OfficeDock.exe');
function modeFor(route,now,presentAt,enteredAt){
 if(route.native&&(now-presentAt<5200||now-enteredAt<4200))return 'native';
 // A pre-existing file, browser or review tab is not the office.
 // Leave folding to the user, even on small windows and new conversations.
 return 'full';
}
class Dock{
 constructor(desktop,ticket,options={}){
  this.desktop=desktop;this.ticket=ticket;this.exe=options.exe||realExe;
  this.orbState=options.orbState;this.orbGeneration=0;this.manual=false;this.resetOrb();
  this.args=options.args||[];this.stopped=true;this.active=false;this.online=false;
  this.state='disabled';this.web='cold';this.switches=0;this.presentAt=0;this.backoff=6500;
  this.lastPoll=0;this.lastMatch='none';this.errors=0;this.lastError='';this.activations=0;
  this.takeovers=0;this.transitions=[];
  this.exposure=null;this.exposureAt=0;this.repositions=0;
  this.windowMode='follow';this.pinned=false;this.settingsOk=true;
 }
 present(){this.presentAt=Date.now()}
 sync(focus){
  this.lastPoll=Date.now();
  this.lastMatch=['matched','other','missing','unavailable','switching'].includes(focus)?focus:'manual';
 }
 status(){
  const current=this.active&&this.online&&['expanded','collapsed'].includes(this.state)&&Date.now()-this.exposureAt<3000;
  return {state:this.state,web:this.web,active:this.active,online:this.online,
    windowMode:this.windowMode,pinned:this.pinned,settingsOk:this.settingsOk,
    orbReceiving:this.showingOrb()&&this.orbHealthy&&performance.now()-this.orbSent<5500,
    exposure:current?this.exposure:null,repositions:this.repositions,
    switches:this.switches,activations:this.activations,nativeViews:this.takeovers,lastModes:this.transitions.slice(-8),
    receiving:Date.now()-this.lastPoll<5500,selection:this.lastMatch,errors:this.errors,notice:this.lastError,
    layout:this.mode||'none',panelRecent:Date.now()-this.presentAt<5200};
 }
 start(){
  if(this.proc||!fs.existsSync(this.exe)||process.platform!=='win32')return;
  this.manual=false;this.resetOrb();
  this.windowMode='follow';this.pinned=false;this.settingsOk=true;
  this.stopped=false;this.online=false;this.active=false;this.web='cold';this.state='starting';this.mode=null;
  const p=this.proc=spawn(this.exe,this.args,{windowsHide:true,stdio:['pipe','pipe','ignore'],cwd:path.dirname(this.exe)});
  const end=()=>{
   if(p!==this.proc)return;
   this.proc=null;this.active=false;this.online=false;this.state='stopped';
   clearInterval(this.timer);this.resetOrb();
   if(!this.stopped){
    this.retry=setTimeout(()=>this.start(),this.backoff);this.retry.unref();
    this.backoff=Math.min(this.backoff*2,300000);
   }
  };
  p.once('exit',end);p.once('error',end);p.stdin.on('error',()=>{});
  const lines=createInterface({input:p.stdout,crlfDelay:Infinity});
  lines.on('line',line=>{if(p===this.proc)this.receive(line)});
  this.timer=setInterval(()=>{if(this.active)this.update()},440);this.timer.unref();
 }
 send(line){
  if(this.proc?.stdin.writable&&this.proc.stdin.writableLength<32768)this.proc.stdin.write(line+'\n');
 }
 resetOrb(){
  this.orbGeneration++;this.orbBusy=false;this.orbDue=0;this.orbLast='';this.orbSent=0;this.orbHealthy=false;
 }
 showingOrb(){
  return !this.stopped&&this.online&&this.active&&this.state==='collapsed'&&this.mode==='full'&&typeof this.orbState==='function';
 }
 publishOrb(data){
  // Only a generation, a known status and an integer cross the private pipe.
  // No session identifiers, titles or other strings come from the reader.
  const valid=['work','wait','done','stop','idle','unknown'].includes(data?.kind)&&
    Number.isSafeInteger(data.count)&&data.count>=0&&data.count<=999999;
  const line='orb '+this.switches+' '+(valid?data.kind+' '+data.count:'unknown ?');
  const now=performance.now();
  if(line===this.orbLast&&now-this.orbSent<2450)return;
  this.orbLast=line;this.orbSent=now;this.orbHealthy=valid;this.send(line);
 }
 async pollOrb(){
  if(!this.showingOrb())return;
  if(!this.orbLast||this.manual)this.publishOrb(null);
  const now=performance.now();
  if(this.manual||this.orbBusy||now<this.orbDue)return;
  this.orbBusy=true;this.orbDue=now+830;
  const token=this.orbGeneration;
  let result;
  try{result=await this.orbState()}catch{result=null}
  if(token!==this.orbGeneration)return;
  this.orbBusy=false;
  if(!this.showingOrb()||this.manual)return;
  const route=this.desktop.read();
  if((route.id||route.status)!==this.lastKey){this.update(true);return}
  this.publishOrb(result);
 }
 receive(line){
  if(/^window (follow|floating) [01] [01]$/.test(line)){
   const [,kind,pin,ok]=line.split(' ');
   const changed=kind!==this.windowMode;
   this.windowMode=kind;this.pinned=pin==='1';this.settingsOk=ok==='1';
   if(changed)this.resetOrb();
   if(changed&&this.active)this.update(true);
  }
  else if(/^seen [0-7] [01] [01] [0-9]{1,6} [0-9]{1,6}$/.test(line)){
   const [,points,top,focused,width,height]=line.split(' ').map(Number);
   this.exposure={points,outOf:7,topmost:!!top,hostOrDockInFront:!!focused,width,height};this.exposureAt=Date.now();
  }
  else if(line==='raised'){this.repositions++}
  else if(line==='hello'){this.online=true;this.state='standby';this.backoff=6500}
  else if(/^error [A-Za-z0-9_. -]{1,80}$/.test(line)){this.errors++;this.lastError=line.slice(6)}
  else if(line==='active'){this.activations++;this.active=true;this.mode=null;this.update(true)}
  else if(line==='inactive'){this.exposureAt=0;this.active=false;this.state='standby';this.mode=null;this.resetOrb()}
  else if(line==='ticket'){this.send('ticket '+this.ticket())}
  else if(/^web (ready|wait|failed|cold|paired|loading|empty|manual)$/.test(line)){
   this.web=line.slice(4);
   // A released WebView does not revoke a user's explicit disconnect.
   const manual=this.web==='manual'||(this.manual&&!['paired','empty'].includes(this.web));
   if(manual!==this.manual){this.manual=manual;this.resetOrb();this.pollOrb()}
  }
  else if(/^state (hidden|native|expanded|collapsed|standby|failed)$/.test(line)){
   const state=line.slice(6);
   if(state!==this.state)this.resetOrb();
   this.state=state;this.exposureAt=0;
   if(this.showingOrb())this.update();
  }
 }
 update(force=false){
  const r=this.desktop.read(force),now=Date.now();
  const key=r.id||r.status;
  const changed=key!==this.lastKey;
  if(changed||this.wasNative!==r.native){
   if(changed)this.resetOrb();
   if(changed&&this.lastKey)this.switches++;
   this.enteredAt=now;this.lastKey=key;this.wasNative=r.native;
  }
  const mode=this.windowMode==='floating'?'full':modeFor(r,now,this.presentAt,this.enteredAt);
  if(changed||this.mode!==mode||force){
   if(mode==='native')this.takeovers++;
   this.transitions.push(mode);if(this.transitions.length>8)this.transitions.shift();
   this.mode=mode;this.send('layout '+mode+' '+this.switches);
  }
  // On a new chat the attached window expands. Only a free orb stays folded.
  if(this.showingOrb()&&(!changed||this.windowMode==='floating'))this.pollOrb();
 }
 stop(){
  this.stopped=true;clearInterval(this.timer);clearTimeout(this.retry);this.resetOrb();
  this.send('quit');this.proc?.stdin.end();
 }
}
module.exports={Dock,modeFor};
