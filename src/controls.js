let zoom=1,dx=0,dy=0,tracking=null,skipClick=0;
function pan(){
 const w=$('viewport').clientWidth,h=$('viewport').clientHeight;
 dx=Math.max((1-zoom)*w,Math.min(dx,0));dy=Math.max((1-zoom)*h,Math.min(dy,0));
 $('scene').style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')';
 $('scale').textContent=Math.round(zoom*100)+'%';$('zout').disabled=zoom<=1;$('zin').disabled=zoom>=2.5;
 $('viewport').classList.toggle('zoomed',zoom>1)
}
function changeZoom(z,px=$('viewport').clientWidth/2,py=$('viewport').clientHeight/2){
 z=Math.max(1,Math.min(2.5,z));
 dx=px-(px-dx)*z/zoom;dy=py-(py-dy)*z/zoom;zoom=z;pan()
}
function resetZoom(){zoom=1;dx=dy=0;pan()}
function locate(){
 const v=$('viewport'),slot=officePlan.seats[selected].slot,g=slot===-1?leadCenter:geometry[slot];zoom=1.75;dx=(.5-zoom*g[0]/1536)*v.clientWidth;dy=(.48-zoom*g[1]/1024)*v.clientHeight;pan()
}
function wide(val){
 document.body.classList.toggle('wide',val);$('focus').innerHTML=ico(val?'shrink':'expand');
 $('focus').title=val?'退出放大 (Esc)':'放大办公室';$('focus').setAttribute('aria-label',$('focus').title);
 for(const el of [document.querySelector('header'),$('side'),document.querySelector('footer')])el.inert=val;
 resetZoom()
}
$('scale').onclick=$('reset').onclick=resetZoom;$('locate').onclick=()=>zoom===1?locate():resetZoom();
$('zout').onclick=()=>changeZoom(zoom-.25);$('zin').onclick=()=>changeZoom(zoom+.25);
$('focus').onclick=()=>wide(!document.body.classList.contains('wide'));
window.addEventListener('resize',()=>{if(tab==='office')resetZoom()});
window.addEventListener('keydown',e=>{
 if($('modal').open||tab!=='office')return;
 if(e.key==='Escape'){if(document.body.classList.contains('wide'))wide(false);else resetZoom()}
 if(e.target.classList.contains('hit')&&['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(e.key)){
  e.preventDefault();const n=deskStep(officePlan,Number(e.target.dataset.seat),currentFloor,e.key);select(n);document.querySelector('[data-seat="'+n+'"]')?.focus({preventScroll:true})
 }
});
$('viewport').addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||!e.deltaY||window.innerWidth<850)return;
 if(zoom<=1&&e.deltaY>0)return;
 e.preventDefault();const rect=$('viewport').getBoundingClientRect();changeZoom(zoom+(e.deltaY<0?.25:-.25),e.clientX-rect.x,e.clientY-rect.y)
},{passive:false});
$('viewport').addEventListener('pointerdown',e=>{
 if(zoom<=1||e.button!==0||e.target.closest('.overlay'))return;
 tracking={x:e.clientX,y:e.clientY,dx,dy,moved:false,id:e.pointerId}
});
window.addEventListener('pointermove',e=>{
 if(!tracking||tracking.id!==e.pointerId)return;
 const x=e.clientX-tracking.x,y=e.clientY-tracking.y;
 if(!tracking.moved&&Math.hypot(x,y)<5)return;
 tracking.moved=true;dx=tracking.dx+x;dy=tracking.dy+y;$('viewport').classList.add('drag');pan()
});
for(const evt of ['pointerup','pointercancel','blur'])window.addEventListener(evt,()=>{
 if(tracking?.moved)skipClick=performance.now()+180;
 tracking=null;$('viewport').classList.remove('drag')
});
const configLabels={
 bubbles:['任务气泡','在工位上方显示简短的任务描述。'],
 motion:['像素动效','显示工位活动和新交付动画。'],
 children:['只显示子会话','隐藏主会话，保留实际记录中的子智能体。'],
 sound:['交付提示音','本页观察到新交付时发出短促提示音。']
}
function settings(){
 showModal('prefs','办公室设置',Object.entries(configLabels).map(([k,l])=>'<button class="pref" data-option="'+k+'" role="switch" aria-checked="'+prefs[k]+'"><span><b>'+l[0]+'</b><small>'+l[1]+'</small></span><span class="switch"></span></button>').join('')+'<p class="footnote">'+(localMode?'仅保存连接凭据与显示偏好。刷新后自动恢复本机连接。':'仅保存显示偏好。关闭或刷新页面后，需要重新选择记录。')+'</p>')
 $('body').insertAdjacentHTML('afterbegin',appearance.settingsLink());
}
function setPref(k,el){
 prefs[k]=!prefs[k];save();
 if(k==='children'){put(raw,true);updateSource()}
 else if(k==='sound'&&prefs.sound)ping();
 else fillSeats();
 if(el)el.setAttribute('aria-checked',prefs[k])
}
function guide(){
 showModal('guide','使用说明','<div class="guide"><h3>个性化</h3><p>点击标题旁的调色盘或设置中的「个性化」，选择布局和按键、背景。点击「预览全貌」查看当前任务，点击「应用」保存本款搭配。取消或按 Esc 可放弃试调。「原版外观」可切回深蓝界面。</p>'+(localMode?'<h3>本机实时连接</h3><p>窗口会自动连接。内置分栏首次使用时，点「连接 Codex 面板」，按部署说明在本机核对并批准当前请求编号。系统默认浏览器也可用配置生成的 open.html 连接。页面可见时约每秒检查一次。状态来自已写入本机的 Codex 日志，内容包括公开进展、操作类别和本轮交付。</p><h3>切换会话</h3><p>点办公室下方的「跟随聊天」选择范围。默认跟随 Codex 最近选中的本地聊天，旧聊天也能显示。多窗口共用最近一次选择。看不到本地记录时保持空白，可切到「最近任务」「全部活跃」，或锁定一组。会话范围和窗口位置分别控制。</p><h3>窗口模式</h3><p>启用可选的 Windows 桌面窗口后，在顶栏选择「跟随 Codex」，办公室会贴在 Codex 右侧，切到其他应用时隐藏。选择「自由悬浮」后，拖动顶栏中间的手柄移动窗口，拖动边缘或四角调整大小。「已置顶」可取消置顶，窗口也可从任务栏找回。分享屏幕时，收起后仍会显示人数和任务状态。</p><h3>悬浮球</h3><p>自由悬浮收起后，机甲停靠舱默认贴在屏幕右侧。拖动时变回圆球，松手后就近停在左侧或右侧，单击向内展开。在桌面窗口打开「个性化」的「悬浮球」页，可选八款造型和停靠位置，或关闭「自动贴边」保留自由圆球。跟随 Codex 时仍使用原来的圆球。</p><h3>临时导入</h3>':'<h3>接入本地会话</h3>')+'<p>'+(localMode?'在「实时连接」中选择「临时查看其他记录」':'点击「接入会话」')+'，在 Chrome 或 Edge 中选择 Codex 的会话日期文件夹。页面可见时，每 5 秒检查一次新记录，回到页面时会立即刷新。也可以直接拖入选定的 .jsonl 或 .json 文件，查看静态快照。</p><div class="path">%USERPROFILE%\\.codex\\sessions</div><h3>查看工位</h3><p>每个工位对应一条已有会话，显示的头像仅用于区分会话。主会话单独坐在靠窗的「主管工位」M01。每层另有 4 个普通工位，编号从 A01 开始。点击桌牌、显示器或座椅查看最新进展。关闭任务气泡会保留桌牌。开启「只显示子会话」后将隐藏主管工位。会话详情中的「只看本组」会筛选同一个主会话和已载入的子会话。点击「仅本组」可取消筛选。第 5 条普通会话在下一层，同组主管保持可见。不同主会话分层显示，用画面下方的楼层按钮切换。滚轮缩放，拖动平移，按 Esc 复位或退出放大。</p><h3>核对状态和交付</h3><p>工位上的小人表示正在处理或等待确认。在当前楼层看到进行中的任务完成时，交付动画会播放一次。交付记录展示各会话最近 16 轮，详情展示本轮最近 20 条公开进展。长消息会截短，请回到原会话查看全文。</p><p>超过 15 分钟没有新活动的进行中记录标为「待核实」。等待和中断状态以日志可见事件为准，完成仅指该轮回复结束。</p><h3>记录范围</h3><p>文件夹模式按目录日期优先，最多读取 80 个 rollout 日志，自动审核和不支持的记录会跳过。快照可使用 Workroom 的 tasks 或 Pixel Office 的 agents 数据。'+(localMode?'实时模式使用本机只读程序，按当前接入账号筛选近两天会话，优先覆盖活跃分组。请勿分享私人入口文件或浏览器连接凭据。':'日志只在当前页面读取。')+'看板不上传对话、不派发任务，也不调用模型。</p><details><summary>关于像素办公室 · v%%VERSION%%</summary><p>参考 <a href="https://github.com/mooi218/workroom" rel="noreferrer" target="_blank">Workroom</a> 和 <a href="https://github.com/frankshane/pixel-office" rel="noreferrer" target="_blank">Pixel Office</a> 的交互方式，独立编写。办公室底图由内置图像生成工具制作，工位与人物由网页渲染。</p><details><summary>场景生成提示词</summary><p lang="en">%%PROMPT%%</p></details><details><summary>第三方许可</summary><pre>%%LICENSE%%</pre></details></details></div><div class="actionRow"><button class="primary" data-action="connect">'+ico('plug')+'接入会话</button></div>')
}
async function copy(text,b){
 try{await navigator.clipboard.writeText(text);b.textContent='已复制'}
 catch{const range=document.createRange();range.selectNodeContents($('replyBody')||$('pathBox'));const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);b.textContent='请按 Ctrl+C'}
}
$('settings').onclick=settings;$('help').onclick=guide;
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 const d=b.dataset;
 if(d.tab)view(d.tab);
 if(d.filter)view('tasks',d.filter);
 if(d.seat!==undefined&&performance.now()>skipClick)select(Number(d.seat),true);
 if(d.option)setPref(d.option,b);
 if(d.group)focusGroup(d.group);
 if(d.idx!==undefined){if(d.entry)delivery(d.entry);else logInfo(Number(d.idx))}
 if(d.show!==undefined){closeModal();view('office');select(Number(d.show));resetZoom();if(innerWidth<850)$('studio').scrollIntoView()}
 switch(d.action){
  case 'appearance':appearance.open();break;
  case 'connect':connectBox();break;
  case 'ungroup':focusGroup('');break;
  case 'help':guide();break;
  case 'clear':view(tab);break;
  case 'log':logInfo(selected);break;
  case 'folder':openDirectory();break;
  case 'offlineFolder':$('fileTree').click();break;
  case 'files':$('logFiles').click();break;
  case 'tasks':closeModal();view('tasks');break;
  case 'disconnect':closeModal();disconnect();break;
  case 'copy':copy($('replyBody').textContent,b);break;
  case 'path':copy($('pathBox').textContent,b);break;
  case 'showall':if(prefs.children)setPref('children');closeModal();break
 }
});
