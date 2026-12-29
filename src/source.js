let feed=null,inFlight=null,worker=null,cycle=0,refreshTimer,scanState='',scanDetails='',dragged=0;
const localMode=!!document.querySelector('meta[name="office-live"]')&&location.protocol==='http:'&&location.hostname==='127.0.0.1';
const canFollow=typeof window.showDirectoryPicker==='function';
const sourcePath='%USERPROFILE%\\.codex\\sessions';
function connectBox(manual=false){
 if(localMode&&!manual)return liveBox();
 const current=feed?'<div class="currentFeed"><div><b>'+(feed.live?'正在实时跟踪本机 Codex':feed.dir?'正在跟踪文件夹':'已载入文件快照')+'</b><small>'+esc(feed.label)+' · '+esc(scanDetails||scanState||'正在读取')+'</small></div><button class="danger" data-action="disconnect">断开</button></div>':'';
 showModal('connect','接入会话',current+'<p class="lead">选择已有的本地记录。只在当前页面读取，不会创建任务或角色。</p><button class="method" data-action="folder"><i>'+ico('folder')+'</i><span><b>'+(canFollow?'跟踪会话文件夹':'读取会话文件夹')+'</b><small>'+(canFollow?'页面可见时每 5 秒更新，建议选择当天的目录。':'此浏览器支持载入文件夹快照，不会自动刷新。')+'</small></span>'+ico('right')+'</button><button class="method" data-action="files"><i>'+ico('file')+'</i><span><b>导入记录文件</b><small>选择或拖入 .jsonl 会话日志、.json 状态快照。</small></span>'+ico('right')+'</button><div class="pair pathTitle"><span>Windows 常用目录</span><button class="soft" data-action="path">'+ico('copy')+'复制路径</button></div><div class="path" id="pathBox">'+sourcePath+'</div><p class="footnote">在文件选择窗口的地址栏粘贴路径，按年、月、日进入。只选择你希望在本页展示的记录。部分日志可能含有私人对话。</p><p id="sourceError" role="alert"></p>'+(canFollow?'<button class="soft fallback" data-action="offlineFolder">仅载入文件夹快照'+ico('right')+'</button>':''))
}
function updateSource(){
 document.body.classList.toggle('linked',!!feed?.live);
 $('switchGroup').hidden=!feed?.live||!!groupId||!feed?.groups?.length;
 if(feed?.live)return updateLive();
 $('plug').classList.toggle('connected',!!feed);
 $('plug').querySelector('span').textContent=feed?'管理连接':'接入会话';
 $('connection').querySelector('.led').className='led'+(feed?scanState==='error'?' warn':' on':'');
 $('connText').textContent=feed?(scanState==='error'?'读取异常':feed.dir?'本地跟踪':'文件快照'):'未接入会话';
 $('feedback').textContent=feed?(scanState==='loading'?'正在读取本地记录…':scanDetails)+(prefs.children?' · 仅子会话':''):'';
 $('feedback').title=scanDetails;
 $('refresh').hidden=!feed?.dir;$('refresh').disabled=!!inFlight;
}
function sourceError(msg){
 if($('modal').open&&activeDialog==='connect'&&$('sourceError'))$('sourceError').textContent=msg;
 else notice(msg)
}
async function openDirectory(){
 if(!canFollow){$('fileTree').click();return}
 try{
  const dir=await window.showDirectoryPicker({mode:'read',id:'pixelOfficeRecords'});
  begin({dir,label:dir.name});
 }catch(e){if(e.name!=='AbortError')sourceError('浏览器无法读取这个目录。请选择日期子目录，或直接导入文件。')}
}
function filesChosen(files,folder){
 let f=Array.from(files||[]).filter(x=>folder?/^rollout-.*\.jsonl$/i.test(x.name):/\.jsonl?$/i.test(x.name));
 if(!f.length){sourceError('没有找到 .jsonl 或 .json 记录。');return}
 f.sort((a,b)=>b.lastModified-a.lastModified);
 begin({files:f.slice(0,80),label:Math.min(80,f.length)+' 个文件'+(f.length>80?'（仅最近 80 个）':'')})
}
async function collect(root,token){
 const pool=[];let days=0;
 async function walk(dir,depth){
  if(token!==cycle||days>=35)return;
  const dirs=[],handles=[];
  for await(const [name,handle] of dir.entries()){
   if(token!==cycle)return;
   if(handle.kind==='directory'&&depth<3&&/^(?:20\d\d|0[1-9]|[12]\d|3[01])$/.test(name))dirs.push(handle);
   else if(handle.kind==='file'&&/^rollout-.*\.jsonl$/i.test(name))handles.push(handle);
  }
  if(handles.length){
   days++;
   for(let i=0;i<handles.length&&token===cycle;i+=16){
    const found=await Promise.all(handles.slice(i,i+16).map(h=>h.getFile().catch(()=>null)));
    pool.push(...found.filter(Boolean));
   }
  }
  dirs.sort((a,b)=>b.name.localeCompare(a.name));
  for(const sub of dirs){if(pool.length>=80||days>=35||token!==cycle)break;await walk(sub,depth+1)}
 }
 await walk(root,0);
 return pool.sort((a,b)=>b.lastModified-a.lastModified).slice(0,80)
}
// A source change invalidates every in-flight read, then releases its worker and all UI references.
function stopFeed(){
 if(feed?.live&&localMode)queueMicrotask(()=>{if(!feed?.live)dockSignal('manual')});
 ++cycle;document.body.classList.remove('stale');feed?.abort?.abort();clearTimeout(refreshTimer);inFlight=null;worker?.terminate();worker=null;feed=null;groupId='';scanState=scanDetails='';
 $('body').replaceChildren();$('find').value='';$('filter').value='';$('rows').replaceChildren();$('notice').hidden=true;
 put([],true);updateSource()
}
function disconnect(){
 stopFeed();notice('已断开，页面中的会话记录已清空')
}
function begin(source){
 if(document.body.classList.contains('wide'))wide(false);
 closeModal();stopFeed();feed=source;
 // Generic task snapshots need not represent a Codex conversation.
 feed.codexLogs=!!source.dir||!!source.files?.every(f=>/\.jsonl$/i.test(f.name));
 const key=cycle;
 const url=URL.createObjectURL(new Blob([$('parser').textContent],{type:'text/javascript'}));
 try{
  worker=new Worker(url);
  worker.onmessage=e=>{
   if(key!==cycle||!feed)return;
   const {list,failed,excluded,limited}=e.data;
   const first=!feed.read;
   const hash=JSON.stringify(list.map(t=>[t.id,t.sub,t.parent,t.kind,t.title,t.name,t.turn,t.step,t.at,t.progress.at(-1)?.msg,t.history.length,t.reply]));
   const changed=first||hash!==feed.hash;
   feed.hash=hash;
   feed.read=true;
   if(changed)put(list,first);
   if(first){view('office');if(!list.length)notice(failed?'未发现兼容的会话记录，请核对文件格式。':excluded?'只找到系统审核记录，已忽略。':'还没有可显示的会话。')}
   const when=new Date().toLocaleTimeString('zh-CN',{hour12:false});
   scanState=failed&&!list.length?'error':'ready';
   scanDetails=feed.dir?'上次检查 '+when:'已读取 '+list.length+' 条会话';
   if(failed)scanDetails+=' · '+failed+' 项不可读';
   if(excluded)scanDetails+=' · 已跳过 '+excluded+' 项审核记录';
   if(limited)scanDetails+=' · 仅展示前 250 条';
   finishRead(key)
  };
  worker.onerror=()=>{if(key===cycle){scanState='error';scanDetails='记录读取失败，请重新选择。';worker.terminate();worker=null;finishRead(key)}};
  refresh(true)
 }catch{stopFeed();notice('当前浏览器无法启动本地读取，请使用新版 Chrome 或 Edge。')}
 finally{URL.revokeObjectURL(url)}
}
function finishRead(key){
 if(key!==cycle)return;
 inFlight=null;updateSource();clearTimeout(refreshTimer);
 if(feed?.dir&&worker&&!document.hidden)refreshTimer=setTimeout(()=>refresh(),5000)
}
async function refresh(first=false){
 if(!feed||inFlight||!worker)return;
 clearTimeout(refreshTimer);
 const key=cycle;inFlight=key;if(first)scanState='loading';updateSource();
 try{
  const files=feed.dir?await collect(feed.dir,key):feed.files;if(key!==cycle)return;
  worker.postMessage({files,live:!!feed.dir})
 }catch{if(key!==cycle)return;scanState='error';scanDetails='无法更新，保留上次的状态。请检查文件夹权限。';finishRead(key)}
}
$('connection').onclick=$('plug').onclick=()=>connectBox();
$('refresh').onclick=()=>feed?.live?pollLive(true):refresh();
for(const id of ['fileTree','logFiles'])$(id).onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)filesChosen(files,id==='fileTree')};
window.addEventListener('dragenter',e=>{if(!Array.from(e.dataTransfer.types).includes('Files'))return;e.preventDefault();dragged++;$('drop').hidden=false});
window.addEventListener('dragleave',()=>{if(--dragged<=0){dragged=0;$('drop').hidden=true}});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;dragged=0;filesChosen(e.dataTransfer.files,false)});
document.addEventListener('visibilitychange',()=>{clearTimeout(refreshTimer);if(!document.hidden){if(feed?.live)pollLive(true);else if(feed?.dir)refresh()}});
window.addEventListener('pagehide',()=>{if(feed){closeModal();stopFeed()}});
applyPrefs();clock();setInterval(clock,10000);resetZoom();updateSource();renderAll();
