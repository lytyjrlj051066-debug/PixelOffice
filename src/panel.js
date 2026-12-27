// First-use authorization for the embedded browser. Only the request ID is displayed.
// The random, per-page proof remains in this closure and never appears in the URL or storage.
let panelRequest=null;
function abandonPanel(){
 const r=panelRequest;
 if(!r)return;
 panelRequest=null;
 clearTimeout(r.timer);
 r.controller.abort();
 if(r.id)liveRequest('panel/cancel',r.proof,{'X-Office-Panel':r.id},AbortSignal.timeout(4000)).catch(()=>{});
}
function pairFailure(r,reason){
 if(r!==panelRequest)return;
 abandonPanel();
 showModal('panelLogin','连接 Codex 面板','<p class="pairHelp">'+esc(reason)+'</p><div class="actionRow"><button class="outline" data-live="cancelPanel">返回</button><button class="primary" data-live="pairPanel">重新请求</button></div>');
}
async function checkPanel(r){
 if(!r||r!==panelRequest||r.busy)return;
 if(Date.now()>=r.expires){pairFailure(r,'请求已过期。请重新生成编号。');return}
 clearTimeout(r.timer);
 r.busy=true;
 try{
  const result=await liveRequest('panel/check',r.proof,{'X-Office-Panel':r.id},AbortSignal.any([r.controller.signal,AbortSignal.timeout(5500)]));
  if(r!==panelRequest)return;
  if(result.status===410){pairFailure(r,'请求已失效或看板已重启。请重新生成编号。');return}
  if(result.status===200){
   const paired=await result.json();
   if(r!==panelRequest)return;
   if(!/^[a-f0-9]{64}$/.test(paired.credential))throw Error();
   clearTimeout(r.timer);panelRequest=null;
   access=paired.credential;memoryWrite(accessKey,access);
   startLive();
   notice('当前面板已连接本机 Codex');
   return;
  }
  if(result.status!==202)throw Error();
  $('panelState').textContent='等待本机确认';
 }catch{
  if(r===panelRequest&&$('panelState'))$('panelState').textContent='正在重连本机看板';
 }finally{
  r.busy=false;
  if(r===panelRequest)r.timer=setTimeout(()=>checkPanel(r),document.hidden?3000:1200);
 }
}
async function pairPanel(){
 if(!localMode||access)return;
 abandonPanel();
 const proof=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
 const r=panelRequest={proof,id:'',controller:new AbortController()};
 showModal('panelLogin','连接 Codex 面板','<p class="pairHelp" role="status">正在向本机看板申请连接…</p>');
 try{
  const answer=await liveRequest('panel/request',proof,{},AbortSignal.any([r.controller.signal,AbortSignal.timeout(7000)]));
  if(r!==panelRequest)return;
  if(answer.status===429){pairFailure(r,'待确认的请求太多。请关闭不再使用的配对对话框，稍后再试。');return}
  if(!answer.ok)throw Error();
  const result=await answer.json();
  if(r!==panelRequest)return;
  if(!/^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(result.id)||!Number.isFinite(result.expires))throw Error();
  r.id=result.id;r.expires=result.expires;
  const expiry=new Date(r.expires).toLocaleTimeString('zh-CN',{hour12:false});
  showModal('panelLogin','连接 Codex 面板',
    '<div class="pairPanel"><span class="pairTitle"><b class="led on"></b><span id="panelState" role="status">等待本机确认</span></span>'+
    '<div class="requestNumber"><small>本次请求编号</small><strong id="panelNumber">'+r.id+'</strong><span>有效至 '+esc(expiry)+'</span></div>'+
    '<p>请按实时连接说明在本机核对并批准这个编号。确认后，工位会自动更新。</p>'+
    '<p class="footnote">只批准自己发起的连接。关闭此窗口会取消请求。验证成功后，这个浏览器会记住本机连接。</p></div>'+
    '<div class="actionRow"><button class="outline" data-live="cancelPanel">取消请求</button></div>');
  checkPanel(r);
 }catch{pairFailure(r,'暂时无法发起连接。请检查本机看板是否运行。')}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&panelRequest?.id)checkPanel(panelRequest)});

