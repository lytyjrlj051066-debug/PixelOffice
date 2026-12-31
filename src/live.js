// Runs only on the loopback edition. The offline build never initiates a request.
const accessKey='pixelRoom:browser:1',scopeKey='pixelRoom:scope:2';
const dockPort=localMode&&location.hash==='#dock'&&window.chrome?.webview;
const dockSignal=message=>{if(dockPort)dockPort.postMessage(message)};
let dockSleeping=false;
const currentNotes={
 other:['等待本地聊天','请打开一条本机 Codex 对话。'],
 missing:['没有匹配的记录','新对话发出第一条消息后会自动更新。<br>仅显示已连接账号的本地记录。'],
 unavailable:['暂时无法识别聊天','稍后会自动重试。也可以选择「最近任务」。'],
 switching:['正在切换聊天','正在读取这条对话的工位。']
};
const memoryRead=k=>{try{return localStorage.getItem(k)||''}catch{return ''}};
const memoryWrite=(k,v)=>{try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k)}catch{}};
let access=localMode&&!dockPort?memoryRead(accessKey):'';
let scope=localMode&&!dockPort?memoryRead(scopeKey):'desktop';
if(!/^(?:active|recent|desktop|[0-9a-f]{16})$/.test(scope))scope='desktop';
const timeNow=()=>new Date().toLocaleTimeString('zh-CN',{hour12:false});
function scopeName(){return scope==='active'?'全部活跃':scope==='desktop'?'跟随聊天':scope==='recent'?'最近任务':'已锁定'}
function updateLive(){
 const ok=scanState==='ready',retry=scanState==='error',locked=scanState==='locked';
 $('plug').classList.toggle('connected',ok);
 $('plug').querySelector('span').textContent=ok?'实时连接':locked?'连接本机':retry?'连接异常':'连接中';
 $('connection').querySelector('.led').className='led'+(ok?' on':retry||locked?' warn':'');
 $('connText').textContent=ok?'Codex 实时':locked?'等待连接':retry?'暂未同步':'连接本机';
 $('feedback').textContent=scanDetails+(prefs.children?' · 仅子会话':'');
 $('feedback').title=scanDetails;
 $('refresh').hidden=!!locked;$('refresh').disabled=!!inFlight;
 $('switchGroup').querySelector('span').textContent=scopeName();
 const current=feed.groups?.find(g=>g.id===feed.selected);
 $('switchGroup').title=current?scopeName()+' · '+current.title:'选择跟踪范围';
 document.body.classList.toggle('stale',retry);
 if(activeDialog==='live'&&$('localState'))$('localState').textContent=scanDetails;
}
function liveBox(){
 const online=feed?.live,authorized=!!access;
 const label=online?'本机 Codex':feed?'手动读取':'未连接';
 const desc=online?scanDetails:feed?feed.label:'打开网页时自动连接';
 const mode=online&&authorized?'<button class="method" data-live="scope"><i>'+ico('office')+'</i><span><b>选择会话 · '+scopeName()+'</b><small>查看主会话和子智能体，或汇总所有活跃工位。</small></span>'+ico('right')+'</button>':'';
 const invite=authorized?'':'<button class="method" data-live="pairPanel"><i>'+ico('plug')+'</i><span><b>连接 Codex 面板</b><small>在此面板验证一次，之后直接查看实时会话。</small></span>'+ico('right')+'</button><p class="footnote">也可用本机生成的 open.html 连接默认浏览器。两处的验证信息独立保存。</p>';
 showModal('live','管理连接','<div class="currentFeed"><div><b>'+label+'</b><small id="localState">'+esc(desc)+'</small></div>'+(online&&authorized||!online&&feed?'<button class="danger" data-action="disconnect">断开</button>':'')+'</div>'+invite+
  (authorized&&!online?'<button class="method" data-live="start"><i>'+ico('plug')+'</i><span><b>恢复本机实时连接</b><small>只读跟踪 Codex，自动查找主会话和子会话。</small></span>'+ico('right')+'</button>':'')+mode+
  '<button class="method" data-live="manual"><i>'+ico('folder')+'</i><span><b>临时查看其他记录</b><small>手动选择日志或快照，刷新网页将恢复实时连接。</small></span>'+ico('right')+'</button>'+
  '<p class="footnote">仅连接这台电脑的 127.0.0.1。页面可见时约每秒检查一次，切回页面立即同步。两种桌面模式收起后，悬浮球的金色标牌显示当前对话中活跃的子智能体人数，不含主管。会话内容不写入浏览器存储，不发送至外部。断开仅清空当前页面。</p>'+
  (authorized&&!dockPort?'<div class="actionRow"><button class="soft" data-live="forget">清除此浏览器的连接凭据</button></div>':''))
}
function groupsBox(){
 if(!feed?.live)return;
 const groups=feed.groups||[];
 const option=(id,label,info,icon)=>'<button class="groupOpt" data-scope="'+esc(id)+'" aria-pressed="'+(id===scope)+'"><i>'+ico(icon)+'</i><span><b>'+esc(label)+'</b><small>'+esc(info)+'</small></span><em></em></button>';
 const count=groups.filter(g=>g.active).length;
 const choices=option('desktop','跟随聊天','跟随 Codex 最近选中的本机对话，包括较早的聊天。','target')+
  option('recent','最近任务','按最近发起的任务选择，优先显示活跃会话。','monitor')+
  option('active','全部活跃','当前有 '+count+' 组活跃会话，汇总正在处理或等待确认的工位。','office');
 const rows=groups.map(g=>option(g.id,g.title,(g.home?'本次接入 · ':'')+(g.active?g.active+' 个活跃':'本组空闲')+' · '+g.children+' 个子会话 · '+fmt(g.at),'monitor')).join('');
 showModal('groups','选择会话',choices+'<h3 class="scopeHeading">锁定某个主会话</h3>'+(rows||'<p class="footnote">还没有找到已有会话。</p>')+'<p class="footnote">单组模式保留最近的子会话与交付。切换范围只改变看板，不会向 Codex 发出指令。</p>')
}
$('switchGroup').onclick=groupsBox;
document.addEventListener('click',e=>{
 if(!localMode)return;
 const btn=e.target.closest('button');if(!btn)return;
 const d=btn.dataset;
 if(d.scope!==undefined){
  scope=d.scope;if(!dockPort)memoryWrite(scopeKey,scope);
  startLive();return;
 }
 if(d.live==='pairPanel'||d.action==='pairPanel')pairPanel();
 if(d.live==='cancelPanel')closeModal();
 if(d.live==='scope')groupsBox();
 if(d.live==='manual')connectBox(true);
 if(d.live==='start')startLive();
 if(d.live==='forget'){
  access='';scope='desktop';memoryWrite(accessKey,'');memoryWrite(scopeKey,'');
  closeModal();stopFeed();startLive()
 }
});
function liveRequest(action,key,headers={},signal){
 return fetch('/bridge/'+action,{method:'POST',credentials:'omit',mode:'same-origin',redirect:'error',
  cache:'no-store',signal,headers:{Authorization:'Bearer '+key,'X-Office-View':'1',...headers}})
}
function needPair(){
 access='';
 if(dockPort){
  scanState='loading';scanDetails='正在验证本机贴边窗';updateSource();
  dockSignal('ticket');return;
 }
 memoryWrite(accessKey,'');
 scanState='locked';scanDetails='首次使用请先验证当前面板';
 $('detail').innerHTML=emptyBody('连接这台电脑','在此面板验证一次，即可<br>自动查看任务和进展。','连接 Codex 面板','pairPanel');
 updateSource();
}
function startLive(ticket=''){
 closeModal();stopFeed();view('office');
 feed={live:true,groups:[],label:'本机 Codex',ticket};
 scanState='loading';scanDetails='正在读取本机 Codex…';
 $('detail').innerHTML=emptyBody('正在连接','正在查找主会话和子智能体。','');
 if(!ticket&&!access){needPair();return}
 pollLive(true)
}
async function pollLive(force=false){
 if(!feed?.live||inFlight||(!access&&!feed.ticket))return;
 const current=feed,key=cycle;
 clearTimeout(refreshTimer);inFlight=key;
 const ctrl=current.abort=new AbortController(),timer=setTimeout(()=>ctrl.abort(),15000);
 if(force)updateSource();
 try{
  if(current.ticket){
   const pair=await liveRequest('pair',current.ticket,{},ctrl.signal);
   if(key!==cycle)return;
   current.ticket='';
   if(pair.ok){
    const answer=await pair.json();if(key!==cycle)return;
    if(!/^[a-f0-9]{64}$/.test(answer.credential))throw Error('pair');
    access=answer.credential;if(!dockPort)memoryWrite(accessKey,access)
   }else if(!access){needPair();return}
  }
  const headers={};
  if(scope!=='recent')headers['X-Office-Group']=scope;
  if(dockPort)headers['X-Office-Present']='dock';
  else if(!document.hidden)headers['X-Office-Present']='1';
  if(current.etag&&!force)headers['If-None-Match']=current.etag;
  const r=await liveRequest('state',access,headers,ctrl.signal);
  if(key!==cycle)return;
  if(r.status===401){
   closeModal();groupId='';put([],true);current.groups=[];
   current.read=false;needPair();return
  }
  if(!r.ok)throw Error(r.status===503?'logs':'request');
  if(r.status!==204){
   const data=await r.json();if(key!==cycle)return;
   const first=!current.read,switched=!first&&(current.selected!==data.selected||current.focus!==data.focus);
   current.focus=data.focus;
   current.etag=r.headers.get('ETag')||'';
   current.groups=data.groups;current.selected=data.selected;
   current.limited=data.limited;current.skipped=data.skipped;
   if(/^[0-9a-f]{16}$/.test(scope)&&scope!==data.selected){
    scope='recent';if(!dockPort)memoryWrite(scopeKey,scope);notice('锁定的会话已离开最近范围，改为最近任务')
   }
   const hash=JSON.stringify(data.list);
   if(first||switched||current.hash!==hash){
    if(switched){groupId='';if(['log','receipt','vacant'].includes(activeDialog))closeModal()}
    current.hash=hash;
    if(groupId&&!data.list.some(t=>t.id===groupId))groupId='';
    put(data.list,first||switched);
    if(!data.list.length){
     const [title,desc]=currentNotes[data.focus]||[scope==='active'?'暂无活跃任务':'暂无可读会话','有新任务时，工位会自动更新。'];
     $('detail').innerHTML=emptyBody(title,desc,'管理连接','connect');
    }
   }
   current.read=true;
  }
  scanState='ready';current.failures=0;
  dockSignal(currentNotes[current.focus]?'empty':'paired');
  scanDetails=(currentNotes[current.focus]?.[0]||'上次同步')+' '+timeNow()+(current.limited?' · 已限制展示数量':'')+(current.skipped?' · '+current.skipped+' 项暂不可读':'');
 }catch(e){
  if(key!==cycle)return;
  if(scope==='desktop'&&current.read){
   if(['log','receipt','vacant','groups'].includes(activeDialog))closeModal();
   current.read=false;current.etag='';current.groups=[];groupId='';put([],true);
  }
  dockSignal('wait');
  current.failures=(current.failures||0)+1;scanState='error';
  scanDetails=(e.message==='logs'?'日志暂不可读':'本机连接中断')+(current.read?'，保留上次结果':'')+' · 正在重试';
  if(!current.read)$('detail').innerHTML=emptyBody('等待重新连接','请重新启动本机连接后<br>再打开应用目录中的 open.html。','管理连接','connect')
 }finally{
  clearTimeout(timer);
  if(key===cycle){
   inFlight=null;updateSource();
   if((dockPort?!dockSleeping:!document.hidden)&&(access||current.ticket)){
    const wait=scanState==='error'?Math.min(7000,1500*(current.failures||1)):1100;
    refreshTimer=setTimeout(()=>pollLive(),scope==='desktop'&&scanState==='ready'?780:wait)
   }
  }
 }
}
if(dockPort){
 document.body.classList.add('dock');
 dockPort.addEventListener('message',e=>{
  if(typeof e.data!=='string')return;
  if(/^ticket [a-f0-9.]{111}$/.test(e.data)){startLive(e.data.slice(7));return}
  if(e.data==='pause'){dockSleeping=true;clearTimeout(refreshTimer);return}
  if(e.data==='wake'){
   dockSleeping=false;
   if(!feed?.live)dockSignal('manual');
   else if(access)pollLive(true);
   else if(!inFlight)dockSignal('ticket');
   return;
  }
  if(e.data==='sync'&&feed?.live&&access){
   if(scope==='desktop')startLive();else pollLive(true);
  }
 });
 startLive();
}else if(localMode){
 const link=/^#link=([a-f0-9.]{111})$/.exec(location.hash)?.[1]||'';
 if(location.hash)history.replaceState(null,'','/');
 startLive(link);
 window.addEventListener('pageshow',e=>{if(e.persisted&&!feed)startLive()});
 window.addEventListener('storage',e=>{
  if(e.key!==accessKey)return;
  access=e.newValue||'';startLive()
 })
}


