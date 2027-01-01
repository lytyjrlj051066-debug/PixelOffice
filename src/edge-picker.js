// The native window owns docking, including side changes made by dragging.
// Keep a draft separate from both the host settings and the browser theme.
const edgePicker=(()=>{
 const {models,frameArt}=edgeArt;
 const defaults={enabled:true,side:'right',key:'bay'};
 const index=key=>models.findIndex(m=>m.key===key);
 const tuple=v=>[Number(v.enabled),v.side,v.key].join(' ');
 let current=null,draft=null,pending=null;
 const changed=()=>!!(draft&&current&&tuple(draft)!==tuple(current));
 function receive({data}){
  if(typeof data!=='string'||data.length>50)return;
  const match=/^edge (current|saved|volatile) ([01]) (left|right) ([a-z]+)$/.exec(data);
  if(!match||index(match[4])<0)return;
  const [,kind,on,side,key]=match,next={enabled:on==='1',side,key};
  // A drag while the editor is open should not discard an unrelated style edit.
  if(draft){
   for(const field of Object.keys(defaults)){
    if(!current||draft[field]===current[field])draft[field]=next[field];
   }
  }
  current=next;
  if(draft)render();
  if(kind==='current')return;
  const saved=kind==='saved';
  if(pending?.value===tuple(next)){
   clearTimeout(pending.timer);
   notice(pending.prefix+(saved?'悬浮球设置已保存':'悬浮球仅本次生效，无法保存设置'));
   pending=null;
  }else if(!saved)notice('悬浮球仅本次生效，无法保存设置');
 }
 function sync(){
  if(dockPort)try{dockSignal('edge get')}catch{current=null}
 }
 if(dockPort){
  dockPort.addEventListener('message',receive);
  sync();
 }
 function apply(prefix){
  if(!changed())return;
  clearTimeout(pending?.timer);
  const value=tuple(draft);
  const fail=()=>{pending=null;notice(prefix+'未能确认悬浮球设置，请重新打开个性化检查')};
  pending={value,prefix,timer:setTimeout(fail,2500)};
  try{dockSignal('edge set '+value)}catch{clearTimeout(pending.timer);fail()}
 }
 function tile(m){
  return '<button type="button" class="edgeTile groupOpt" data-edge="'+m.key+'" aria-pressed="false" title="'+m.note+'">'+
   '<span class="edgeInfo"><b>'+m.name+'</b><small>'+m.width+' px'+ico('tick')+'</small></span>'+
   '<span class="edgeMini" aria-hidden="true"></span></button>';
 }
 function fill(){
  $('edgePanel').innerHTML=
   '<div id="edgePreviewOnly" role="status" hidden>仅供预览。请在桌面插件中设置悬浮球。</div>'+
   '<button class="pref" id="edgeEnabled" role="switch" aria-checked="true" aria-label="自动贴边" aria-describedby="edgeScope">'+
   '<span><b>自动贴边</b><small id="edgeScope">仅在「自由悬浮」收起时生效</small></span><span class="switch"></span></button>'+
   '<div id="edgeBoard"><div class="edgeCaption"><b id="edgeName" aria-live="polite"></b>'+
   '<small>示例 · 3 个子智能体 · 进行中</small></div><span id="edgeArt" aria-hidden="true"></span></div>'+
   '<div id="edgeControls"><b>停靠位置</b><div role="group" aria-label="停靠位置">'+
   '<button data-side="left">'+ico('left')+'左侧</button><button data-side="right">右侧'+ico('right')+'</button></div></div>'+
   '<div id="edgeGrid" role="group" aria-label="贴边样式和占宽">'+models.map(tile).join('')+'</div>'+
   '<div id="edgeRound" hidden>已关闭贴边，收起后显示可自由拖动的圆球。</div>';
  $('edgeEnabled').onclick=()=>{draft.enabled=!draft.enabled;render()};
  for(const el of qa('#edgePanel [data-side]'))el.onclick=()=>{draft.side=el.dataset.side;render()};
  for(const el of qa('#edgeGrid [data-edge]'))el.onclick=()=>{draft.key=el.dataset.edge;render()};
 }
 function render(){
  const pane=$('edgePanel');
  if(pane.hidden)return;
  if(!pane.firstChild)fill();
  const {enabled,side,key}=draft,k=index(key),m=models[k];
  $('edgePreviewOnly').hidden=!!current;
  $('lookApply').disabled=!current;
  $('edgeEnabled').setAttribute('aria-checked',enabled);
  $('edgeControls').hidden=$('edgeGrid').hidden=!enabled;
  $('edgeRound').hidden=enabled;
  $('edgeDefault').disabled=tuple(draft)===tuple(defaults);
  $('edgeName').textContent=enabled?m.name+' · '+m.width+' px':'自由圆球';
  const board=$('edgeBoard');
  if(board.dataset.value!==tuple(draft)){
   board.dataset.value=tuple(draft);
   pane.dataset.edgeSide=enabled?side:'free';
   $('edgeArt').innerHTML=frameArt(k,enabled?side:'right',3,0,!enabled);
  }
  if(!enabled)return;
  for(const b of qa('#edgePanel [data-side]'))b.setAttribute('aria-pressed',b.dataset.side===side);
  const grid=$('edgeGrid');
  for(const [i,b] of qa('#edgeGrid [data-edge]').entries()){
   b.setAttribute('aria-pressed',i===k);
   if(grid.dataset.edgeSide!==side)b.querySelector('.edgeMini').innerHTML=frameArt(i,side,3,0);
  }
  grid.dataset.edgeSide=side;
 }
 function mount(){
  draft={...(current||defaults)};
  $('body').insertAdjacentHTML('beforebegin',
   '<div id="lookTabs" role="tablist" aria-label="个性化">'+
   '<button id="lookTab" role="tab" class="primary" aria-selected="true" aria-controls="lookPanel">'+ico('monitor')+'界面外观</button>'+
   '<button id="edgeTab" role="tab" aria-selected="false" tabindex="-1" aria-controls="edgePanel">'+ico('target')+'悬浮球</button></div>');
  $('body').insertAdjacentHTML('beforeend','<section id="edgePanel" role="tabpanel" aria-labelledby="edgeTab" hidden></section>');
  $('lookPeek').insertAdjacentHTML('beforebegin','<button id="edgeDefault" hidden>'+ico('refresh')+'恢复默认</button>');
  $('edgeDefault').onclick=()=>{draft={...defaults};render()};
  const tabs=[$('lookTab'),$('edgeTab')],scroll=[0,0];
  function select(i){
   if(tabs[i].getAttribute('aria-selected')==='true')return;
   scroll[1-i]=$('body').scrollTop;
   for(const [j,tab] of tabs.entries()){
    tab.tabIndex=j===i?0:-1;
    tab.classList.toggle('primary',j===i);
    tab.setAttribute('aria-selected',j===i);
    $(tab.getAttribute('aria-controls')).hidden=j!==i;
   }
   $('lookPeek').hidden=i===1;
   $('edgeDefault').hidden=i===0;
   $('lookApply').disabled=false;
   if(i===1){sync();render()}
   $('body').scrollTop=scroll[i];
  }
  for(const [i,tab] of tabs.entries()){
   tab.onclick=()=>select(i);
   tab.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const j=e.key==='Home'?0:e.key==='End'?1:1-i;
    select(j);tabs[j].focus();
   };
  }
 }
 function dismiss(){
  draft=null;
  $('lookTabs').remove();
  $('edgeDefault').remove();
  $('lookPeek').hidden=false;
  $('lookApply').disabled=false;
 }
 return {mount,dismiss,changed,apply};
})();
