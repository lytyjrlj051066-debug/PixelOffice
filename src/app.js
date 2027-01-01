const words={work:'进行中',wait:'待确认',done:'已完成',stop:'已中断',unknown:'待核实'};
const priority={work:0,wait:1,unknown:2,stop:3,done:4};
const esc=v=>String(v??'').replace(/[<>"'&]/g,x=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[x]));
const prefKey='pixelRoom:preferences:1';
let prefs={motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,bubbles:true,children:false,sound:false};
try{const past=JSON.parse(localStorage.getItem(prefKey));for(let key in prefs)if(typeof past?.[key]==='boolean')prefs[key]=past[key]}catch{}
let groupId='',raw=[],mapping=[],deliveries=[],selected=0,tab='office',newItems=new Set(),activeDialog='',noticeTimer=0,ctx,detailKey='';
let currentFloor=0,officePlan=planDesks([],isSupervisor,()=>'',!prefs.children);
const shortID=t=>(t.sub?'子会话 ':'会话 ')+t.id.slice(-6);
const snippet=t=>t.sub&&!t.title&&feed?.live?(t.progress.find(x=>x.msg&&x.msg!==t.reply)?.msg||'').replace(/\s+/g,' ').slice(0,155):'';
const taskName=t=>t.title||snippet(t)||t.name||shortID(t);
const activityTitle=t=>snippet(t)?'首条公开进展':t.sub&&!t.title?'子会话':'当前任务';
const displayTask=t=>t.title||snippet(t)||t.agentPath||t.name||'记录未提供任务描述';
const tag=t=>'<span class="st" data-state="'+t.kind+'"><b></b>'+words[t.kind]+'</span>';
const fmt=at=>{if(!at||!Number.isFinite(at))return '时间未知';const d=new Date(at);return [d.getMonth()+1,d.getDate()].map(pad).join('/')+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
const pad=n=>String(n).padStart(2,'0');
function clock(){
 const now=new Date();$('clock').textContent=pad(now.getHours())+':'+pad(now.getMinutes());$('weekday').textContent='周'+'日一二三四五六'[now.getDay()];
 $('clock').dateTime=now.toISOString();
}
function notice(txt){$('notice').textContent=txt;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,3600)}
function applyPrefs(){
 document.body.classList.toggle('still',!prefs.motion);
 $('muter').innerHTML=ico(prefs.sound?'sound':'muted');$('muter').title=prefs.sound?'关闭提示音':'开启提示音';
 $('muter').setAttribute('aria-label',$('muter').title);$('muter').setAttribute('aria-pressed',prefs.sound);
}
function save(){try{localStorage.setItem(prefKey,JSON.stringify(prefs))}catch{}applyPrefs()}
function unlockAudio(){if(!window.AudioContext)return;try{ctx??=new AudioContext();if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}}
function ping(){if(!prefs.sound)return;unlockAudio();if(!ctx)return;const n=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;n.type='sine';n.frequency.setValueAtTime(960,t);n.frequency.exponentialRampToValueAtTime(710,t+.09);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.055,t+.008);g.gain.exponentialRampToValueAtTime(.00001,t+.2);n.connect(g).connect(ctx.destination);n.start();n.stop(t+.21)}
$('muter').onclick=()=>{prefs.sound=!prefs.sound;save();if(prefs.sound)ping();notice(prefs.sound?'交付提示音已开启':'已静音')};
function summary(){
 $('counts').innerHTML=['work','wait','done','stop'].map(s=>'<button class="stat" data-state="'+s+'" data-filter="'+s+'" title="查看'+words[s]+'的任务">'+statusArt(s)+'<span>'+words[s]+'</span><strong>'+mapping.filter(t=>t.kind===s).length+'</strong></button>').join('');
 const uncertain=mapping.filter(t=>t.kind==='unknown').length;
 $('alltasks').innerHTML=(uncertain?uncertain+' 待核实':'全部')+ico('right');
 $('alltasks').dataset.mode=uncertain?'unknown':''
}
function emptyBody(title,desc,link='接入会话',act='connect'){
 return '<div class="empty"><div class="pic">'+idleArt()+'</div><h3>'+title+'</h3><p>'+desc+'</p>'+(link?'<button class="soft" data-action="'+act+'">'+link+ico('arrow')+'</button>':'')+'</div>'
}
function actionHint(t){
 if(!feed?.live||!t.step||!['work','wait'].includes(t.kind))return '';
 return '<span class="activity" title="最近一项公开操作类别">'+esc(t.step)+'</span>'
}
function detail(){
 const t=mapping[selected],main=officePlan.seats[selected]?.slot===-1;
 $('stationTitle').classList.toggle('supervisorTitle',main);
 $('stationTitle').querySelector('span').textContent=main?'主管工位':'工位详情';
 $('locate').textContent=seatName(selected);
 $('locate').setAttribute('aria-label',(main?'定位主管工位 ':'定位工位 ')+seatName(selected));
 const k=JSON.stringify([main,t?.id,t?.kind,t?.at,t?.progress?.length,t?.progress?.at(-1)?.msg,t?.title,t?.step,!!feed,prefs.children,raw.length]);
 if(detailKey===k)return;detailKey=k;
 if(!t){
  let title='工位空闲',desc='接入本地会话后，点击工位<br>查看任务和进展。',link='如何接入',act='help';
  if(feed){
   if(!mapping.length&&groupId){desc='当前筛选没有匹配的会话。';link='退出本组';act='ungroup'}
   else if(!mapping.length&&prefs.children&&raw.length){desc='已接入的记录中没有子会话。';link='显示全部会话';act='showall'}
   else{desc='这个工位当前没有关联会话。';link=mapping.length?'查看任务列表':'管理数据源';act=mapping.length?'tasks':'connect'}
  }
  $('detail').innerHTML=emptyBody(title,desc,link,act);return
 }
 const oldScroll=$('detail').querySelector('.flow')?.scrollTop||0;
 const last=t.reply||t.progress.at(-1)?.msg||t.step||'暂时没有可展示的进展。';
 $('detail').innerHTML='<div class="infoCard"><div class="who"><span class="portrait">'+avatar(t.id,'face')+'</span><div><strong>'+esc(t.name||shortID(t))+'</strong>'+tag(t)+actionHint(t)+'</div></div><div class="flow"><label>'+activityTitle(t)+'</label><p class="current">'+esc(displayTask(t))+'</p><label>'+(t.kind==='done'?'本轮结果':'最新进展')+'</label><p class="excerpt">'+esc(last)+'</p></div><button class="outline openLog" data-action="log">查看详情'+ico('arrow')+'</button></div>'
 if(oldScroll&&$('detail').dataset.task===t.id)$('detail').querySelector('.flow').scrollTop=oldScroll;
 $('detail').dataset.task=t.id
}
function renderAll(changes){
 fillSeats(changes);summary();detail();rows();
 $('badge').hidden=!newItems.size||tab==='deliveries';$('badge').textContent=newItems.size;
}
// Follow parent identifiers only. Never infer a role or relation from task text.
function rootFor(t,byId){
 let id=t.id;
 for(let hop=0;hop<15;hop++){
  const parent=byId.get(id)?.parent;
  if(!parent||parent===id)break;
  id=parent;
 }
 return id;
}
function focusGroup(id){
 closeModal();
 view('office');
 groupId=id;
 put(raw,true);
 resetZoom();
 const i=mapping.findIndex(t=>t.id===id);
 if(i>0)select(i);
 updateSource()
}
$('unfocusGroup').onclick=()=>focusGroup('');
function put(list,reset=false){
 const old=reset?new Map():new Map(mapping.map(t=>[t.id,t])),prev=reset?null:mapping[selected]?.id;
 const former=officePlan.seats[selected],page=reset?0:currentFloor;
 if(reset){selected=0;newItems.clear();resetZoom();detailKey=''}
 raw=list;
 const byId=new Map(raw.map(t=>[t.id,t]));
 const group=groupId?raw.filter(t=>rootFor(t,byId)===groupId):raw;
 $('unfocusGroup').hidden=!groupId;
 const pool=group.filter(t=>!prefs.children||t.sub).sort((a,b)=>(feed?.live&&feed.selected!=='active'?Number(a.sub)-Number(b.sub):0)||priority[a.kind]-priority[b.kind]||b.at-a.at||a.id.localeCompare(b.id));
 const order=new Map(mapping.map((t,i)=>[t.id,i]));
 if(!reset)pool.sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity));
 mapping=pool;
 const reserve=!prefs.children&&(!feed||feed.live||feed.codexLogs);
 officePlan=planDesks(pool,isSupervisor,t=>rootFor(t,byId),reserve);
 currentFloor=Math.min(page,officePlan.floors.length-1);
 const floor=officePlan.floors[currentFloor];
 const kept=prev?mapping.findIndex(t=>t.id===prev):-1;
 const first=(floor.boss!==null&&mapping[floor.boss])?floor.boss:floor.desks[0];
 selected=kept>=0?kept:(!reset&&!prev&&former?.slot>=0?floor.desks[former.slot]:first);
 currentFloor=deskFloor(officePlan,selected,currentFloor);
 const changes=new Map();let fresh=0;
 for(const t of pool){
  const o=old.get(t.id);
  if(!reset&&t.kind==='work'&&o?.kind!=='work'&&o?.kind!=='wait')changes.set(t.id,'in');
  if(o&&['wait','work','unknown'].includes(o.kind)&&t.kind==='done'&&(!o.turn||!t.turn||o.turn===t.turn)){
   const key=t.history.at(-1)?.key;
   if(key&&!o.history.some(x=>x.key===key)){
    if(tab!=='deliveries')newItems.add(key);
    changes.set(t.id,'out');fresh++
   }
  }
 }
 deliveries=pool.flatMap((t,idx)=>t.history.map(v=>({...v,idx}))).sort((a,b)=>b.at-a.at);
 if(fresh){ping();notice(fresh+' 条新交付，可在交付记录中查看')}
 renderAll(changes);
 if(activeDialog==='log'&&$('modal').open&&$('body').dataset.id){
  const found=mapping.findIndex(t=>t.id===$('body').dataset.id);
  if(found>=0)logInfo(found,false);else closeModal()
 }
}
function rows(){
 if(tab==='office')return;
 const q=$('find').value.toLowerCase().trim(),k=tab==='tasks'?$('filter').value:'',replies=tab==='deliveries';
 let data=replies?deliveries:mapping.map((t,idx)=>({idx,at:t.at,title:taskName(t)})).sort((a,b)=>b.at-a.at);
 data=data.filter(r=>{
  const t=mapping[r.idx];
  return (!k||k===t.kind)&&(!q||[r.title,t.name,t.id,seatName(r.idx),isSupervisor(t)?'主管工位':'',t.project,r.reply].join(' ').toLowerCase().includes(q));
 });
 $('listTitle').innerHTML='<i>'+ico(replies?'tray':'list')+'</i>'+(replies?'交付记录':'任务列表')+'<small>'+data.length+'</small>'+(groupId?'<button class="groupChip" data-action="ungroup">仅本组'+ico('x')+'</button>':'');
 if(!data.length){
  const filtered=!!k||!!q;
  const noSub=feed&&prefs.children&&raw.length&&!mapping.length;
  $('rows').innerHTML=!feed?emptyBody(replies?'暂无交付记录':'暂无任务','选择本地会话记录，在这里查看'+(replies?'已结束轮次的交付结果。':'已有的任务和当前状态。')):
   filtered?emptyBody('未找到匹配的记录','试试其他关键词或状态。','清除条件','clear'):
   noSub?emptyBody('暂时没有子会话','当前只显示子会话。','显示全部会话','showall'):
   emptyBody(replies?'暂无交付记录':'暂无任务',replies?'本轮完成后，结果会出现在这里。':'尚未找到可读的会话。','管理数据源','connect');
  return;
 }
 const header='<div class="gridLine columnNames"><span>工位</span><span>'+(replies?'任务与交付内容':'任务')+'</span><span>会话</span><span>'+(replies?'交付时间':'更新时间')+'</span><span>'+(replies?'查看':'状态')+'</span></div>';
 $('rows').innerHTML=header+data.map(r=>{
  const t=mapping[r.idx],headline=r.title||t.name||shortID(t);
  return '<button class="gridLine job" data-idx="'+r.idx+'" '+(replies?'data-entry="'+esc(r.key)+'"':'')+'><span class="seatCode">'+seatName(r.idx)+'</span><span class="jobText"><b>'+esc(headline)+'</b><small>'+esc(replies?r.reply||'该轮次没有可显示的正文':feed?.live&&t.step&&['work','wait'].includes(t.kind)?(t.sub?'子会话':'主会话')+' · '+t.step:t.sub?'子会话'+(t.agentPath?' · '+t.agentPath:''):'主会话'+(t.project?' · '+t.project:''))+'</small></span><span class="name">'+esc(t.name||shortID(t))+'</span><time>'+fmt(r.at)+'</time>'+(replies?'<span class="read">查看结果'+ico('right')+'</span>':tag(t))+'</button>'
 }).join('')
}
function view(next,k=''){
 if(document.body.classList.contains('wide'))wide(false);
 tab=next;$('overview').hidden=tab!=='office';$('records').hidden=tab==='office';
 $('find').value='';$('filter').value=k;$('filterWrap').hidden=tab!=='tasks';
 if(next==='deliveries'){newItems.clear();$('badge').hidden=true}
 qa('[data-tab]').forEach(b=>{if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 rows();window.scrollTo(0,0)
}
function select(i,fromMap=false){
 if(!Number.isInteger(i)||!officePlan.seats[i])return;
 currentFloor=deskFloor(officePlan,i,currentFloor);
 selected=i;fillSeats();detail();
 if(fromMap&&(document.body.classList.contains('wide')||innerWidth<850)){
  if(mapping[i])logInfo(i);else showModal('vacant',seatName(i)+(officePlan.seats[i].slot===-1?' · 主管工位':' · 工位详情'),$('detail').innerHTML);
 }
}
$('find').oninput=rows;$('filter').onchange=rows;
function turnFloor(step){
 const row=officePlan.floors[currentFloor+step];
 if(!row)return;
 resetZoom();currentFloor+=step;
 select(row.desks[0]);
}
$('prev').onclick=()=>turnFloor(-1);
$('next').onclick=()=>turnFloor(1);
$('alltasks').onclick=()=>view('tasks',$('alltasks').dataset.mode);
function showModal(type,title,html){
 if(activeDialog==='appearance'&&type!=='appearance')appearance.dismiss();
 $('modal').dataset.pane=type;
 activeDialog=type;$('dialogTitle').textContent=title;$('body').innerHTML=html;$('body').scrollTop=0;
 if(!$('modal').open)$('modal').showModal();
 $('close').focus({preventScroll:true})
}
function closeModal(){
 if(activeDialog==='panelLogin')abandonPanel();
 if(activeDialog==='appearance')appearance.dismiss();
 if($('modal').open)$('modal').close();
 activeDialog='';delete $('modal').dataset.pane;delete $('body').dataset.id;$('body').replaceChildren();
}
$('modal').addEventListener('cancel',e=>{e.preventDefault();closeModal()});
$('close').onclick=closeModal;
$('modal').onclick=e=>{if(e.target!==$('modal'))return;const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()};
function logInfo(idx,first=true){
 const t=mapping[idx];if(!t)return;
 const byId=new Map(raw.map(t=>[t.id,t]));
 const root=rootFor(t,byId),inTree=raw.some(r=>r.id!==t.id&&rootFor(r,byId)===root);
 const scope=groupId?'<button class="outline" data-action="ungroup">退出本组</button>':inTree?'<button class="outline" data-group="'+esc(root)+'">只看本组</button>':'';
 const html='<div class="pair"><strong>'+esc(t.name||shortID(t))+'</strong>'+tag(t)+'</div><div class="meta">'+(t.sub?'子会话':'主会话')+(t.project?'　'+esc(t.project):'')+'　'+fmt(t.at)+actionHint(t)+'</div><h3>'+activityTitle(t)+'</h3><p class="paper">'+esc(displayTask(t))+'</p>'+(t.kind==='unknown'||t.step&&t.kind==='stop'?'<p class="warn">'+esc(t.step||'当前状态待核实')+'</p>':'')+'<h3>工作进展</h3><div class="progress">'+[...t.progress].reverse().map(x=>'<div><time>'+fmt(x.at)+'</time><p>'+esc(x.msg)+'</p></div>').join('')+(!t.progress.length?'<p>'+esc(t.reply||t.step||'暂无公开进展。')+'</p>':'')+'</div><div class="actionRow">'+scope+'<button class="outline" data-show="'+idx+'">'+ico('pin')+'定位工位</button></div>';
 const heading=seatName(idx)+(isSupervisor(t)?' · 主管工位':' · 会话详情');
 if(first){showModal('log',heading,html);$('body').dataset.id=t.id}
 else if($('body').innerHTML!==html||$('dialogTitle').textContent!==heading){
  const top=$('body').scrollTop;$('body').innerHTML=html;$('body').scrollTop=top;
  $('dialogTitle').textContent=heading
 }
}
function delivery(key){
 const r=deliveries.find(z=>z.key===key);if(!r)return;
 showModal('receipt','交付详情','<div class="meta">'+seatName(r.idx)+'　'+fmt(r.at)+'</div><h3>'+esc(r.title||shortID(mapping[r.idx]))+'</h3><p class="paper" id="replyBody">'+esc(r.reply||'该轮次没有可显示的正文。')+'</p><div class="actionRow"><button class="outline" data-show="'+r.idx+'">'+ico('pin')+'定位工位</button>'+(r.reply?'<button class="primary" data-action="copy">'+ico('copy')+'复制结果</button>':'')+'</div>')
}

