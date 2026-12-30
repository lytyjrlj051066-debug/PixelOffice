'use strict';
// This module only accepts a fixed root from local configuration. No file path comes from a webpage.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {setImmediate: yieldIO} = require('node:timers/promises');
const {parseLine, consume, stamp} = require('../src/reader.js');
const empty=Buffer.alloc(0);
const DAY = 86400000;
const PART = 256 * 1024;
const MAX_LINE = 8800000;
const bound = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const profile = p => p?.creator_account_id && p?.creator_user_id
  ? digest(JSON.stringify([p.creator_account_id, p.creator_user_id])) : '';
const filePattern = /^rollout-[0-9T-]+-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jsonl$/i;
function readPart(fd, position, amount) {
  const buf = Buffer.allocUnsafe(amount);
  return buf.subarray(0, fs.readSync(fd, buf, 0, amount, position));
}
function firstRecord(fd, size) {
  let header = readPart(fd, 0, Math.min(size, 32768));
  let end = header.indexOf(10);
  if (end < 0 && header.length < size) {
    header = readPart(fd, 0, Math.min(size, 1024 * 1024));
    end = header.indexOf(10);
  }
  if (end < 0) return null;
  try {
    const row = JSON.parse(header.toString('utf8', 0, end));
    return row.type === 'session_meta' && row.payload?.id ? {row, offset: end + 1} : null;
  } catch {return null}
}
function recentTime(fd, st) {
  const buf = readPart(fd, Math.max(0, st.size - 32768), Math.min(32768, st.size));
  const pos = buf.lastIndexOf('{"timestamp":"');
  const d = pos < 0 ? 0 : stamp(buf.toString('ascii', pos + 14, pos + 38));
  return d || st.mtimeMs;
}
function directory(root) {
  const list = [];
  function visit(parent, depth) {
    const pattern = [/^20\d{2}$/, /^(0[1-9]|1[0-2])$/, /^(0[1-9]|[12]\d|3[01])$/][depth];
    let nodes;
    try {nodes = fs.readdirSync(parent,{withFileTypes:true})}
    catch(e){if(!depth)throw e;return}
    for (const e of nodes) {
      if (e.isSymbolicLink()) continue;
      if (depth < 3 && e.isDirectory() && pattern.test(e.name)) visit(path.join(parent,e.name),depth+1);
      if (depth === 3 && e.isFile() && filePattern.test(e.name)) list.push(path.join(parent,e.name));
    }
  }
  visit(root,0);
  return list;
}
function metadata(file, st, account) {
  const fd = fs.openSync(file, 'r');
  try {
    const r = firstRecord(fd, st.size);
    if (!r) return null;
    const p = r.row.payload;
    if (!file.toLowerCase().endsWith('-'+String(p.id).toLowerCase()+'.jsonl') ||
        !['user','subagent'].includes(p.thread_source) || profile(p)!==account || !account) return {skip:true};
    const state = {};
    consume(state, r.row);
    if (state.skip || !state.q || (state.q.sub && !state.q.parent)) return {skip:true};
    return {file, id:state.q.id, parent:state.q.parent, seed:state.q, head:r.offset,
      last:recentTime(fd,st), read:null};
  } finally {fs.closeSync(fd)}
}
function identityOf(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const event = firstRecord(fd, fs.fstatSync(fd).size)?.row?.payload;
    if (event?.thread_source!=='user' || !profile(event)) throw Error('当前会话没有可验证的账户标识');
    return {account:profile(event), home:event.id};
  } finally {fs.closeSync(fd)}
}
// Only messages and public status events reach the shared reader. Discard large tool results
// and non-display records before parsing, including any analysis, summaries and context.
function publicLine(s, line) {
  if (!line || line.length > MAX_LINE) return;
  const lead = line.slice(0,300);
  if (!/^\{"timestamp"\s*:\s*"[^"]+",\s*(?:"ordinal"\s*:\s*\d+\s*,\s*)?"type"\s*:\s*"(?:session_meta|event_msg|turn_context|response_item)"/.test(lead)) return;
  if (/"type"\s*:\s*"(?:reasoning|Reasoning|raw_response_completed|custom_tool_call_output|function_call_output|token_usage_record)"/.test(lead)) return;
  if (/"role"\s*:\s*"(?:system|developer|tool)"/.test(lead)) return;
  parseLine(s, line);
}
function ingest(s, chunk) {
  let start=0;
  while(start<chunk.length) {
    const end=chunk.indexOf(10,start),part=chunk.subarray(start,end<0?chunk.length:end);
    if(!s.long && (part.length || s.rest.length)){
      const length=s.rest.length+part.length;
      if (length>MAX_LINE){
        s.rest=empty;s.long=true;
      }else{
        const header=(s.rest.length>=350?s.rest:s.rest.length?Buffer.concat([s.rest,part.subarray(0,350)]):part);
        const p=header.toString('utf8',0,350);
        if ((p.length>200||end>=0) && /"type"\s*:\s*"(?:world_state|compacted|reasoning|Reasoning|raw_response_completed|custom_tool_call_output|function_call_output|token_usage_record|thread_settings_applied|inter_agent_communication_metadata)"|"role"\s*:\s*"(?:system|developer|tool)"/.test(p)) {
          s.long=true;s.rest=empty;
        }else if (end<0) {
          s.rest=s.rest.length?Buffer.concat([s.rest,part]):Buffer.from(part);
        }else{
          const line=s.rest.length?Buffer.concat([s.rest,part]):part;
          publicLine(s,line.toString('utf8'));
        }
      }
    }
    if(end<0)break;
    s.rest=empty;s.long=false;start=end+1;
  }
}
// Tail-follow on byte offsets, not LastWriteTime. Windows can defer mtime while the log is open.
async function follow(entry) {
  const file = entry.file, fd=fs.openSync(file,'r');
  try {
    const st=fs.fstatSync(fd);
    if (st.ino!==entry.ino || st.size<entry.head || !st.isFile()) {entry.read=null;return null}
    let s=entry.read;
    if (s && (s.offset>st.size || (s.offset===st.size && s.mtime!==st.mtimeMs))) s=null;
    if (!s) {
      s={q:structuredClone(entry.seed),meta:true,inherit:false,offset:entry.head,
         rest:empty,long:false};
      entry.read=s;
    }
    let frames=0;
    while (s.offset<st.size) {
      const b=readPart(fd,s.offset,Math.min(PART,st.size-s.offset));
      if (!b.length) break;
      ingest(s,b);s.offset+=b.length;
      if (!(++frames%4)) await yieldIO();
    }
    s.mtime=st.mtimeMs;
    entry.last=Math.max(entry.last,s.q.at);
    return s.q;
  } finally {fs.closeSync(fd)}
}
function redact(str,n) {
  const text=bound(str,n+512).replace(/\u0000/g,'')
    .replace(/(?:[A-Z]:[\\/](?:Users|Documents and Settings)[\\/])[^\\/\s]+/gi,'%USERPROFILE%')
    .replace(/\b(?:sk-[\w-]{16,}|gh[pousr]_[\w]{20,}|github_pat_[\w]{18,}|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_.-]{12,})/g,'[已隐藏]')
    .replace(/((?:bearer|password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|cookie|密码|密钥|令牌)["']?\s*(?:[:=：]\s*|\s+)["']?)[^\s"',;，。]{3,}/gi,'$1[已隐藏]')
    .replace(/([?&](?:token|auth|code|key|signature)=)[^\s&#]+/gi,'$1[已隐藏]');
  return text.length>n?text.slice(0,n-1)+'…':text;
}
const safeTime=t=>Number.isFinite(t)?t:0;
const staleWork=(q,now)=>q.kind==='work'&&now-q.at>900000;
const unknownOrb=()=>({kind:'unknown',count:null});
function safeView(q, short, now) {
  const id=short(q.id);
  const stale=staleWork(q,now);
  const step=stale?'超过 15 分钟没有新活动':q.step;
  const last=q.history.slice(-16);
  return {id,parent:q.parent?short(q.parent):'',name:redact(q.name,70)||(!q.sub?'Codex':''),
    agentPath:redact(q.agentPath,120),sub:q.sub,project:redact(q.project,72),
    title:redact(q.title,420),kind:stale?'unknown':q.kind,step:bound(step,50),
    at:safeTime(q.at),turn:q.turn?short(q.turn):'',started:safeTime(q.started),
    progress:q.progress.slice(-20).map(x=>({at:safeTime(x.at),msg:redact(x.msg,1400)})),
    reply:redact(q.reply,3200),history:last.map(x=>({id,key:short(x.key),at:safeTime(x.at),
      title:redact(x.title,420),reply:redact(x.reply,3200)}))};
}

// Unlike the full desk view, this path never constructs a list of messages.
// Reuse a warm reader, or retain only the parser cursor, state and partial line
// for a cold reader. Completed, unchanged logs do not need to be opened again.
async function compactKind(entry,now) {
  if(!entry.orb||entry.orb.offset!==entry.size||entry.orb.mtime!==entry.mtime) {
    const cursor=entry.read?entry:{...entry,read:entry.orb||null};
    const q=await follow(cursor);
    if(!q)throw Error('Session changed during read');
    const {kind,at,active,turn,created,sub,id}=q;
    entry.orb={...cursor.read,q:{kind,at,active,turn,created,sub,id,progress:[],history:[]}};
  }
  const q=entry.orb.q;
  return staleWork(q,now)?'unknown':q.kind;
}

class Library {
  constructor({root,account,home,secret,boundAt=0,now=Date.now,desktop=null}) {
    if (!account||!secret) throw Error('缺少本地账户配置');
    this.desktop=desktop;this.focusId='';this.focusGroup='';
    this.root=root;this.account=account;this.home=home;this.now=now;this.boundAt=boundAt;
    this.short=v=>crypto.createHmac('sha256',secret).update(String(v)).digest('hex').slice(0,16);
    this.index=new Map();this.dirty=true;this.scanAt=0;this.next=null;this.pending=null;
  }
  watch() {
    if (this.watcher||this.retryAt>this.now()) return;
    try {
      this.watcher=fs.watch(this.root,{recursive:true,persistent:false},(type,name)=>{
        if(type==='rename'||!name) this.dirty=true;
        else if (filePattern.test(path.basename(name))) this.changed.add(path.join(this.root,name));
      });
      this.watcher.on('error',()=>{this.dirty=true;this.watcher?.close();this.watcher=null;this.retryAt=this.now()+5000});
    }catch{this.retryAt=this.now()+5000}
  }
  release() {
    this.watcher?.close();this.watcher=null;this.dirty=true;
    this.index.clear();this.changed?.clear();this.groups=null;this.next=null;
    this.detailAt=null;
    clearTimeout(this.idle);
  }
  async scan(focusId='',orbOnly=false) {
    const now=this.now();
    // A visible badge keeps the index and its own compact byte offsets alive.
    // It must not also keep old titles, history, or other group readers alive.
    if(orbOnly&&this.detailAt!=null&&now-this.detailAt>=45000){
      this.groups=null;this.next=null;this.detailAt=null;
      for(const item of this.index.values())item.read=null;
    }
    if(!this.changed)this.changed=new Set();
    this.watch();
    const all=this.dirty||!this.watcher||now-this.scanAt>12000;
    this.dirty=false;
    const paths=all?directory(this.root):[...this.changed];
    this.changed.clear();
    if(all){
      this.scanAt=now;
      const keep=new Set(paths);
      for(const file of this.index.keys()) if(!keep.has(file)) this.index.delete(file);
    }else{
      for(const [file,e] of this.index)if(e.read||e.orb)paths.push(file);
    }
    let n=0;
    for(const file of new Set(paths)){
      if(!(++n%64))await yieldIO();
      try{
        const old=this.index.get(file);
        if(!all&&!old){this.dirty=true;continue}
        const st=fs.lstatSync(file);
        if(!st.isFile()||st.isSymbolicLink()||!st.size||st.nlink>1){this.index.delete(file);continue}
        if(old&&old.ino===st.ino&&old.size===st.size&&old.mtime===st.mtimeMs)continue;
        let entry=old;
        if(!old||old.ino!==st.ino||old.size>=st.size){
          entry=metadata(file,st,this.account);
          if (!entry){this.index.delete(file);this.dirty=true;continue}
        }else if(!old.skip){
          const fd=fs.openSync(file,'r');
          try{entry.last=recentTime(fd,st)}finally{fs.closeSync(fd)}
        }
        Object.assign(entry,{size:st.size,ino:st.ino,mtime:st.mtimeMs});
        this.index.set(file,entry);
      }catch{
        this.index.delete(file);
        this.dirty=true;
      }
    }
    const byId=new Map();
    for(const item of this.index.values())if(!item.skip)byId.set(item.id,item);
    const trees=new Map();
    for (const entry of byId.values()) {
      let base=entry;
      for(let n=0;n<16&&base?.parent;n++)base=byId.get(base.parent);
      if(!base||base.parent)continue;
      if(!trees.has(base.id))trees.set(base.id,{base,last:0,entries:[]});
      const tree=trees.get(base.id);
      tree.last=Math.max(tree.last,entry.last);
      tree.entries.push(entry);
    }
    let focus=byId.get(focusId);
    for(let depth=0;focus?.parent&&depth<16;depth++)focus=byId.get(focus.parent);
    const focused=trees.get(focus?.id);
    if(orbOnly){
      // The normal 40-row limit controls the UI payload, not the number of
      // agents. Tree entries are unique by ID, including nested descendants.
      const keep=new Set(focused?.entries);
      for(const entry of byId.values())if(!keep.has(entry))entry.orb=null;
      if(!focused||focused.base.seed.sub)return unknownOrb();
      const kind=await compactKind(focused.base,now);
      // A quiet supervisor can still have live workers in a matched group.
      let count=0;
      for(const child of focused.entries){
        if(child===focused.base||!child.seed.sub)continue;
        const state=await compactKind(child,now);
        if(state==='work'||state==='wait')count++;
      }
      return {kind,count};
    }
    const latest=[...trees.values()].sort((a,b)=>b.last-a.last);
    const chosen=latest.filter((tree,i)=>i===0||i<6&&now-tree.last<2*DAY||now-tree.last<900000).slice(0,24);
    if(focused&&!chosen.includes(focused))chosen.push(focused);
    this.focusId=focusId;this.focusGroup=focused?this.short(focused.base.id):'';
    const home=trees.get(this.home);
    if(home&&!chosen.includes(home)&&now-home.last<2*DAY)chosen.push(home);
    const keep=new Set(), groups=[];
    for(const tree of chosen) {
      const list=[];
      const entries=[tree.base,...tree.entries.filter(t=>t!==tree.base).sort((a,b)=>b.last-a.last)].slice(0,40);
      let skipped=0;
      for(const item of entries){
        keep.add(item);
        try {
          const q=await follow(item);
          if(q&&(q.started||q.title||q.progress.length||q.history.length||q.kind!=='unknown')){
            list.push(safeView(q,this.short,now));
          }else if(!q){this.dirty=true;skipped++}
        }catch{skipped++;this.dirty=true}
      }
      const lead=list[0];
      if(!lead||lead.sub)continue;
      const count=k=>list.filter(x=>x.kind===k).length;
      const working=count('work'),waiting=count('wait');
      const last=Math.max(...list.map(x=>x.at));
      const order=Math.max(tree.base.read?.q?.requested||lead.started||last,tree.base.id===this.home?this.boundAt:0);
      const summary={id:lead.id,title:lead.title||lead.project||'主会话',at:last,
        active:working+waiting,working,waiting,children:list.length-1,home:tree.base.id===this.home};
      groups.push({summary,list,order,limited:tree.entries.length>40,skipped});
    }
    for(const entry of byId.values())if(!keep.has(entry))entry.read=null;
    groups.sort((a,b)=>Number(!!b.summary.active)-Number(!!a.summary.active)||
      (a.summary.active?b.order-a.order:0)||b.summary.at-a.summary.at);
    return groups;
  }
  armIdle(){
    clearTimeout(this.idle);
    this.idle=setTimeout(()=>this.release(),45000);this.idle.unref();
  }
  async orbState(){
    const route=this.desktop?.read();
    if(route?.status==='other')return {kind:'idle',count:0};
    if(route?.status!=='local'||!route.id)return unknownOrb();
    // Serialize shared file cursors with any in-flight panel refresh.
    while(this.pending)await this.pending;
    clearTimeout(this.idle);
    this.pending=this.scan(route.id,true);
    try{
      const result=await this.pending;
      const current=this.desktop.read(true);
      return current.status==='local'&&current.id===route.id?result:unknownOrb();
    }catch{
      this.dirty=true;
      return unknownOrb();
    }finally{
      this.pending=null;
      this.armIdle();
    }
  }
  async state(wanted=''){
    while(this.pending)await this.pending;
    clearTimeout(this.idle);
    const route=this.desktop?.read();
    this.detailAt=this.now();
    const focusId=route?.id||'';
    if(!this.pending&&(!this.groups||this.now()>=this.next||this.focusId!==focusId)) {
      this.pending=this.scan(focusId).then(groups=>{
        this.next=this.now()+320;this.groups=groups;
      }).catch(e=>{this.dirty=true;this.groups=null;throw e}).finally(()=>{this.pending=null});
    }
    await this.pending;
    this.armIdle();
    if(wanted==='desktop'){
      const current=this.desktop?.read();
      const status=current?.status||'unavailable';
      const matching=!!current?.id&&this.focusId===current.id;
      const choice=matching?this.groups.find(g=>g.summary.id===this.focusGroup):null;
      const reason=status==='local'?(choice?'matched':matching?'missing':'switching'):status;
      return {groups:this.groups.map(g=>g.summary),selected:choice?.summary.id||'',
        list:choice?.list||[],limited:!!choice?.limited,skipped:choice?.skipped||0,focus:reason};
    }
    if(wanted==='active'){
      const groups=this.groups.filter(g=>g.summary.active);
      const list=groups.flatMap(g=>g.list.filter(t=>!t.sub||['work','wait'].includes(t.kind)));
      return {groups:this.groups.map(g=>g.summary),selected:'active',list:list.slice(0,80),
        limited:list.length>80||groups.some(g=>g.limited),skipped:groups.reduce((a,g)=>a+g.skipped,0)};
    }
    const choice=this.groups.find(g=>g.summary.id===wanted)||this.groups[0];
    return {groups:this.groups.map(g=>g.summary),selected:choice?.summary.id||'',
        list:choice?.list||[],limited:!!choice?.limited,skipped:choice?.skipped||0};
  }
}
module.exports={Library,identityOf,redact,profile,directory};


