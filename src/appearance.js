// The picker stages changes in memory. Only Apply writes the five bounded fields.
// The bridge receives styles, never the task payload or any browser credentials.
const appearance=(()=>{
 const presets=[
  ['aurora','极光电路','发光晶键','青蓝电路'],
  ['orbit','星港舷窗','玻璃胶囊','紫色星环'],
  ['arcade','像素街机','街机方键','像素晚霞'],
  ['blueprint','冰川蓝图','瓷面方键','蓝图坐标'],
  ['alloy','机甲座舱','切角金属','金属仪表'],
  ['mint','薄荷掌机','掌机圆键','薄荷几何'],
  ['neon','霓虹夜城','霓虹描边','落日夜城'],
  ['amber','琥珀工坊','复古键帽','复古彩条']
 ];
 const ids=presets.map(r=>r[0]);
 const base='alloy',key='pixelRoom:appearance:1',root=document.documentElement;
 const defaults=id=>({layout:id,keys:id,back:id,depth:100,strength:100});
 const label=id=>id==='classic'?'原版外观':presets[ids.indexOf(id)][1];
 const isCustom=t=>t.layout!==t.keys||t.layout!==t.back||t.depth!==100||t.strength!==100;
 const description=t=>label(t.layout)+(isCustom(t)?' · 混搭':'');
 const clamp=(v,limit,step)=>Number.isInteger(v)&&v>=0&&v<=limit&&v%step===0?v:100;
 function read(raw){
  let data;
  try{data=JSON.parse(raw)}catch{}
  const stored={};
  for(const id of ids){
   const m=data?.saved?.[id];
   if(!m||!ids.includes(m.keys)||!ids.includes(m.back))continue;
   stored[id]={layout:id,keys:m.keys,back:m.back,depth:clamp(m.depth,140,10),strength:clamp(m.strength,125,5)};
  }
  const selected=data?.selected;
  return {selected:ids.includes(selected)||selected==='classic'?selected:base,saved:stored};
 }
 function load(){try{return read(localStorage.getItem(key))}catch{return read(null)}}
 let memory=load(),draft=null,candidates={},lastSignal='',peekScroll=0,editorScroll=0;
 const restored=()=>memory.saved[memory.selected]||defaults(memory.selected);
 const art=id=>'<svg viewBox="0 0 400 204" preserveAspectRatio="none" aria-hidden="true"><use href="#pg-'+id+'"/></svg>';
 function paint(t){
  const old=t.layout==='classic';
  root.classList.toggle('finish',!old);
  root.dataset.layout=t.layout;root.dataset.keys=t.keys;
  root.style.setProperty('--strength',String(t.strength/100));
  root.style.setProperty('--depth',String(t.depth/100));
  if(root.dataset.back!==t.back){
   root.dataset.back=t.back;
   $('officeArt').hidden=old;
   $('officeArt').innerHTML=old?'':art(t.back).repeat(2);
   $('officeArt').dataset.sky=t.back;
   document.querySelector('meta[name=theme-color]').content=old?'#101b2e':getComputedStyle(root).getPropertyValue('--base').trim();
  }
  $('personalize').title='个性化 · '+description(t);
  if(dockPort){
   const msg=['appearance',t.keys,t.back,t.depth,t.strength].join(' ');
   if(lastSignal!==msg){
    try{dockSignal(msg);lastSignal=msg}catch{lastSignal=''}
   }
  }
 }
 function optionList(n){
  return presets.map(r=>'<option value="'+r[0]+'">'+r[n]+'</option>').join('');
 }
 function tile([id,name]){
  return '<button type="button" class="lookTile" data-look="'+id+'" aria-pressed="false" aria-label="'+name+'">'+
   '<span class="finish swatch" data-keys="'+id+'" data-back="'+id+'" aria-hidden="true"><span class="sampleFrame">'+
   '<span class="backdropArt">'+art(id)+'</span><span class="sampleKeys"><b></b><b></b></span></span></span>'+
   '<span class="lookName">'+name+'</span><span class="checkMark">'+ico('tick')+'</span></button>';
 }
 function slider(id,title,max,step){
  return '<div class="dial"><label for="'+id+'">'+title+'</label><output for="'+id+'"></output>'+
    '<input id="'+id+'" type="range" min="0" max="'+max+'" step="'+step+'"></div>';
 }
 function field(id,title,n){
  return '<label class="choice">'+title+'<span><select id="'+id+'">'+optionList(n)+'</select>'+ico('down')+'</span></label>';
 }
 function settingsLink(){
  return '<button class="method appearanceLink" data-action="appearance"><i>'+ico('palette')+'</i><span><b>个性化</b><small>'+description(restored())+' · 界面外观与悬浮球</small></span>'+ico('right')+'</button>';
 }
 function update(){
  paint(draft);
  const classic=draft.layout==='classic';
  for(const b of qa('#body [data-look]'))b.setAttribute('aria-pressed',String(b.dataset.look===draft.layout));
  $('lookLabel').textContent=description(draft);
  $('customizeLook').hidden=classic;
  $('classicNote').hidden=!classic;
  if(classic)return;
  $('lookKeys').value=draft.keys;$('lookBack').value=draft.back;
  for(const [name,id] of [['depth','lookDepth'],['strength','lookStrength']]){
   const slider=$(id),text=draft[name]+'%';
   slider.value=draft[name];
   slider.setAttribute('aria-valuetext',text);
   slider.style.setProperty('--fill',100*slider.valueAsNumber/Number(slider.max)+'%');
   slider.previousElementSibling.textContent=text;
  }
  $('lookSample').dataset.back=draft.back;
  $('lookSample').dataset.keys=draft.keys;
  const sky=$('lookSample').querySelector('.backdropArt');
  if(sky.dataset.sky!==draft.back){sky.dataset.sky=draft.back;sky.innerHTML=art(draft.back)}
  $('lookReset').disabled=!isCustom(draft);
 }
 function peek(on){
  if(on){
   editorScroll=$('body').scrollTop;
   peekScroll=scrollY;
   window.scrollTo({top:0,behavior:'instant'});
  }
  $('modal').classList.toggle('lookPeek',on);
  $('lookPeek').innerHTML=ico(on?'tune':'eye')+(on?'返回调整':'预览全貌');
  $('lookPeek').setAttribute('aria-pressed',String(on));
  if(!on){$('body').scrollTop=editorScroll;window.scrollTo({top:peekScroll,behavior:'instant'})}
 }
 function open(){
  if(draft)return;
  candidates=Object.fromEntries(Object.entries(memory.saved).map(([id,t])=>[id,{...t}]));
  draft={...restored()};candidates[draft.layout]=draft;
  peekScroll=scrollY;editorScroll=0;
  $('lookActions').hidden=false;
  $('lookStorage').hidden=true;
  showModal('appearance','个性化',
   '<section id="lookPanel" role="tabpanel" aria-labelledby="lookTab">'+
   '<div class="lookIntro"><b>选择布局</b><span id="lookLabel" aria-live="polite"></span></div>'+
   '<div class="lookGrid" role="group" aria-label="选择布局">'+presets.map(tile).join('')+'</div>'+
   '<section id="customizeLook"><div class="lookIntro"><b>'+ico('tune')+'自由搭配</b>'+
   '<button id="lookReset">'+ico('refresh')+'恢复本款</button></div>'+
   '<div class="finish" id="lookSample" aria-hidden="true"><span class="sampleFrame"><span class="backdropArt"></span>'+
   '<span class="liveKeys"><span class="keySample selectedKey">'+ico('office')+'办公室</span><span class="keySample">'+ico('list')+'任务列表</span><span class="keySample">'+ico('tray')+'交付记录</span></span></span></div>'+
   '<div class="lookSelects">'+field('lookKeys','按键样式',2)+field('lookBack','背景与配色',3)+'</div>'+
   slider('lookStrength','背景强度',125,5)+slider('lookDepth','按键立体感',140,10)+'</section>'+
   '<p id="classicNote" hidden>保留原来的深蓝界面。点选上方任一款可重新搭配。</p>'+
   '<div class="lookExtras"><button data-look="classic" id="lookClassic">原版外观</button><button id="lookDefault">恢复默认 · 机甲座舱</button></div></section>');
  edgePicker.mount();
  $('dialogTitle').insertAdjacentHTML('afterbegin',ico('palette'));
  peek(false);update();
  for(const b of qa('#body [data-look]')){
   b.onclick=()=>{
    const id=b.dataset.look;
    draft=candidates[id]??=defaults(id);
    update();
   };
  }
  function reset(id){
   draft=defaults(id);candidates[id]=draft;update();
  }
  $('lookDefault').onclick=()=>reset(base);
  $('lookReset').onclick=()=>reset(draft.layout);
  for(const [field,id] of [['keys','lookKeys'],['back','lookBack'],['depth','lookDepth'],['strength','lookStrength']]){
   const input=$(id);
   const change=()=>{
    if(input.type==='range')draft[field]=input.valueAsNumber;
    else if(ids.includes(input.value))draft[field]=input.value;
    update();
   };
   if(input.type==='range')input.oninput=change;else input.onchange=change;
  }
  $('lookPeek').onclick=()=>peek(!$('modal').classList.contains('lookPeek'));
  $('lookCancel').onclick=closeModal;
  $('lookApply').onclick=()=>{
   const edgeChanged=edgePicker.changed();
   const previous=restored();
   if(Object.keys(previous).every(k=>draft[k]===previous[k])&&(edgeChanged||!$('edgePanel').hidden)){
    if(edgeChanged)edgePicker.apply('');
    closeModal();
    return;
   }
   const saved={...memory.saved};
   if(draft.layout!=='classic')saved[draft.layout]={...draft};
   const next={selected:draft.layout,saved};
   let persisted=true;
   try{localStorage.setItem(key,JSON.stringify(next))}catch{persisted=false}
   memory=next;
   const message=(persisted?'已应用 · ':'仅本次生效 · ')+description(restored())+(persisted?'':'，当前无法保存偏好');
   if(edgeChanged)edgePicker.apply(message+'，');
   closeModal();
   if(!edgeChanged)notice(message);
  };
 }
 function dismiss(){
  if(!draft)return;
  if($('modal').classList.contains('lookPeek'))peek(false);
  edgePicker.dismiss();
  $('lookActions').hidden=true;
  draft=null;candidates={};
  paint(restored());
 }
 window.addEventListener('storage',e=>{
  if(e.key!==key&&e.key!==null)return;
  memory=read(e.newValue);
  if(!draft)paint(restored());
  else{
   $('lookStorage').textContent='其他页面更改了外观。取消可载入新设置。';
   $('lookStorage').hidden=false;
  }
 });
 $('personalize').onclick=open;
 paint(restored());
 return {open,dismiss,settingsLink};
})();
