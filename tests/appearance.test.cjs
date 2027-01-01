'use strict';
// Isolated task data and a captured, one-way WebView-style message port.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createTicket}=require('../bridge/http.cjs');
const t=require('./fixture.cjs')(),d=require('./routes.cjs')(t);
const ids=['aurora','orbit','arcade','blueprint','alloy','mint','neon','amber'];
const key='pixelRoom:appearance:1';
(async()=>{
 let browser;
 try{
  fs.appendFileSync(t.main,t.user('汇总项目进展')+t.progress('图片已整理完成，正在核对数据和排版。'));
  for(const [i,task] of ['校对文稿','整理图片','核对数据','检查排版'].entries()){
   const sub=t.add(t.fresh(),{thread_source:'subagent',source:{subagent:{thread_spawn:{
    parent_thread_id:t.config.home,agent_path:'/root/worker'+i,agent_nickname:'子智能体 '+(i+1)
   }}}});
   const turn=t.fresh();
   fs.appendFileSync(sub,t.event('task_started',{turn_id:turn})+t.user(task)+
    (i===1?t.event('task_complete',{turn_id:turn,last_agent_message:'已整理图片。'}):t.progress('正在'+task+'。')));
  }
  d.chat(t.config.home);
  const base=await t.start();
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,headless:true,
    args:['--disable-extensions','--disable-background-networking','--disable-sync','--no-first-run']});
  const page=await browser.newPage({viewport:{width:385,height:890},locale:'zh-CN',reducedMotion:'reduce'});
  const errors=[],out=process.env.OFFICE_PREVIEW;
  page.setDefaultTimeout(4800);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base+'/'))errors.push('non-local request')});
  await page.exposeFunction('demoTicket',()=>createTicket(t.config.secret));
  await page.addInitScript(()=>{
   const port=new EventTarget();
   window.lookMessages=[];
   port.postMessage=async msg=>{
    if(msg==='ticket')port.dispatchEvent(new MessageEvent('message',{data:'ticket '+await window.demoTicket()}));
    if(msg.startsWith('appearance '))window.lookMessages.push(msg);
   };
   window.chrome=window.chrome||{};window.chrome.webview=port;
  });
  const click=s=>page.locator(s).first().click();
  const choose=id=>click('[data-look="'+id+'"]');
  const shot=async name=>{if(out)await page.screenshot({path:path.join(out,'look-'+name+'.png'),animations:'disabled'})};
  const state=()=>page.evaluate(()=>[document.documentElement.dataset.layout,window.lookMessages.at(-1)]);
  const storage=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const resize=(width,height)=>page.setViewportSize({width,height});
  const first=async()=>{await page.locator('#detail .excerpt').filter({hasText:'正在核对数据和排版'}).waitFor()};
  const normal=['alloy','appearance alloy alloy 100 100'];
  await page.goto(base+'/#dock');await first();
  assert.deepEqual(await state(),normal);
  await shot('main');
  await click('#personalize');await shot('editor');
  assert.equal(await page.locator('#body .lookTile').count(),8);
  assert.equal(await page.locator('#lookLabel').innerText(),'机甲座舱');
  await click('#lookPeek');await shot('peek');await click('#lookPeek');
  for(const [w,h] of [[320,560],[324,262],[385,765],[404,827],[496,610],[850,580],[1440,920]]){
   await resize(w,h);
   if(w===320||w===324||w===1440)await shot('picker-'+w);
   const bad=await page.evaluate(()=>{
    const q=s=>document.querySelector(s),rect=s=>q(s).getBoundingClientRect();
    const a=rect('#lookActions'),m=rect('#modal'),bad=[];
    if(a.top<0||a.bottom>innerHeight+1||m.left<0||m.right>innerWidth+1)bad.push('pane');
    for(const e of document.querySelectorAll('#modal,#body,.lookGrid,.lookTile,.choice,.lookSelects,.keySample,#lookActions,#lookActions button')){
     if(e.scrollWidth-e.clientWidth>2)bad.push(e.id||e.className);
    }
    return bad;
   });
   assert.deepEqual(bad,[],'picker at '+w+' '+bad.join(','));
  }
  await resize(385,850);
  for(const id of ids){
   await choose(id);assert.deepEqual(await state(),[id,'appearance '+id+' '+id+' 100 100']);
   assert.equal(await page.locator('#lookKeys').inputValue(),id);
   assert.equal(await page.locator('#lookBack').inputValue(),id);
   const variant=await page.evaluate(()=>({
    art:document.querySelector('#officeArt use').getAttribute('href'),
    loaded:document.querySelector('#officeArt svg').getBBox().width>0
   }));
   assert.equal(variant.art,'#pg-'+id);assert(variant.loaded);
   await click('#lookPeek');
   const order=await page.evaluate(()=>{
    const b=s=>document.querySelector(s).getBoundingClientRect().top;
    return ['nav','#counts','#studio','#station'].sort((a,c)=>b(a)-b(c));
   });
   if(id==='alloy')assert.deepEqual(order,['#counts','nav','#studio','#station']);
   if(id==='blueprint')assert.deepEqual(order,['#studio','#counts','#station','nav']);
   if(id==='orbit'||id==='mint')assert.deepEqual(order,['#studio','nav','#counts','#station']);
   await shot('preview-'+id);
   await click('#lookPeek');
  }
  await choose('classic');await click('#lookPeek');await shot('classic');
  await page.keyboard.press('Escape');assert.deepEqual(await state(),normal);assert.equal(await storage(),null);
  await click('#settings');await click('[data-action=appearance]');await choose('alloy');
  await page.selectOption('#lookBack','orbit');await page.selectOption('#lookKeys','arcade');
  await page.locator('#lookStrength').press('ArrowLeft');await page.locator('#lookDepth').press('ArrowRight');
  const mixed=['alloy','appearance arcade orbit 110 95'];
  assert.deepEqual(await state(),mixed);
  await shot('custom');await click('#lookCancel');assert.deepEqual(await state(),normal);
  assert.equal(await storage(),null);
  await click('#personalize');await choose('mint');
  await click('#close');assert.deepEqual(await state(),normal);
  await click('#personalize');await choose('amber');await page.mouse.click(2,2);
  assert.deepEqual(await state(),normal);
  await click('#personalize');
  await page.selectOption('#lookBack','orbit');await page.selectOption('#lookKeys','arcade');
  await page.locator('#lookStrength').press('ArrowLeft');await page.locator('#lookDepth').press('ArrowRight');
  await click('#lookApply');
  assert.deepEqual(await state(),mixed);
  assert.deepEqual(await storage(),{selected:'alloy',saved:{alloy:{layout:'alloy',keys:'arcade',back:'orbit',depth:110,strength:95}}});
  await page.reload();await first();assert.deepEqual(await state(),mixed);
  await click('#personalize');await choose('neon');await click('#lookApply');
  await click('#personalize');await choose('alloy');assert.deepEqual(await state(),mixed);
  await page.selectOption('#lookBack','mint');await click('#lookCancel');
  await click('#personalize');await choose('alloy');assert.deepEqual(await state(),mixed);
  await page.selectOption('#lookKeys','amber');await choose('mint');await click('#lookApply');
  assert.equal((await storage()).saved.alloy.keys,'arcade');
  await click('#personalize');await choose('neon');await click('#lookApply');
  await click('#personalize');await choose('alloy');assert.deepEqual(await state(),mixed);
  await click('#lookReset');assert.deepEqual(await state(),normal);await click('#lookCancel');
  assert.equal((await state())[0],'neon');
  await click('#personalize');await choose('classic');await click('#lookApply');
  await page.reload();await first();assert.deepEqual(await state(),['classic','appearance classic classic 100 100']);
  await click('#personalize');await click('#lookDefault');await click('#lookPeek');await click('#lookApply');
  assert.deepEqual(await state(),normal);
  await click('#personalize');await choose('blueprint');
  fs.appendFileSync(t.main,t.progress('预览时后台同步仍在运行。'));
  await page.locator('#detail .excerpt').filter({hasText:'后台同步'}).waitFor({state:'attached'});
  assert.equal(await page.locator('#lookLabel').innerText(),'冰川蓝图');
  await click('#lookCancel');assert.deepEqual(await state(),normal);
  for(const raw of ['{broken','{"selected":"__proto__"}','{"selected":"alloy","saved":{"alloy":{"back":"mint","keys":"red","strength":-5}}}']){
   await page.evaluate(([k,r])=>localStorage.setItem(k,r),[key,raw]);
   await page.reload();await page.locator('#detail .excerpt').waitFor();assert.deepEqual(await state(),normal);
  }
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Denied','QuotaExceededError')}});
  await click('#personalize');await choose('mint');await click('#lookApply');
  assert.match(await page.locator('#notice').innerText(),/仅本次生效/);
  assert.equal((await state())[0],'mint');
  assert.deepEqual(errors,[]);
  console.log('PASS · 8 layouts, native messages, settings entry, 7 picker sizes, preview, cancel, classic, restore, save/reload, mixed presets, live updates, invalid or blocked storage');
 }finally{await browser?.close();await t.stop();d.close();await t.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});
