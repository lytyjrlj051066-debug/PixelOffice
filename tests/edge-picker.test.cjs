'use strict';
// Exercise the real editor against a local fixture and a simulated native host.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {createTicket}=require('../bridge/http.cjs');
const t=require('./fixture.cjs')(),d=require('./routes.cjs')(t);
const designs=[
 ['peek','探头小终端',48],['bay','机甲停靠舱',44],['moon','半月舷窗',40],['cat','像素猫爪',48],
 ['rail','金色拉环',24],['arcade','掌上街机',42],['shelf','迷你工位',64],['rocket','火箭信使',62]
];
(async()=>{
 let browser;
 try{
  fs.appendFileSync(t.main,t.user('检查设计稿')+t.progress('正在检查布局。'));
  d.chat(t.config.home);
  const base=await t.start(),out=process.env.OFFICE_PREVIEW;
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,headless:true,
   args:['--disable-extensions','--disable-background-networking','--disable-sync','--no-first-run']});
  const page=await browser.newPage({viewport:{width:385,height:890},locale:'zh-CN',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base+'/'))errors.push('non-local request')});
  page.setDefaultTimeout(5000);
  await page.exposeFunction('demoTicket',()=>createTicket(t.config.secret));
  await page.addInitScript(()=>{
   const port=new EventTarget();
   window.edgeHost={messages:[],ack:0,result:'saved',value:'1 right bay',
    reply(data){port.dispatchEvent(new MessageEvent('message',{data}))},
    drag(value){this.value=value;this.reply('edge current '+value)}};
   port.postMessage=async message=>{
    const host=window.edgeHost;
    if(message==='ticket')host.reply('ticket '+await window.demoTicket());
    if(!message.startsWith('edge '))return;
    host.messages.push(message);
    if(message==='edge get')host.reply('edge current '+host.value);
    if(message.startsWith('edge set ')){
     host.value=message.slice(9);
     const response='edge '+host.result+' '+host.value;
     if(host.result!=='timeout')setTimeout(()=>{host.reply(response);host.ack++},30);
    }
   };
   window.chrome=window.chrome||{};window.chrome.webview=port;
  });
  const click=s=>page.locator(s).click();
  const open=async()=>{await click('#personalize');await click('#edgeTab')};
  const shot=async name=>{if(out)await page.screenshot({path:path.join(out,'edge-'+name+'.png'),animations:'disabled'})};
  const selected=()=>page.locator('#edgeBoard').getAttribute('data-value');
  const writes=()=>page.evaluate(()=>window.edgeHost.messages.filter(s=>s!=='edge get'));
  const theme=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pixelRoom:appearance:1')));
  const drag=value=>page.evaluate(arg=>window.edgeHost.drag(arg),value);
  const choose=key=>click('[data-edge="'+key+'"]');
  await page.goto(base+'/#dock');
  await page.locator('#detail .excerpt').filter({hasText:'正在检查布局'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.edgeHost.messages),['edge get']);
  await open();
  assert.equal(await selected(),'1 right bay');
  assert.equal(await page.locator('#edgeGrid button').count(),8);
  await shot('default');
  for(const [width,height] of [[320,560],[324,262],[385,765],[404,827],[496,610],[850,580],[1440,920]]){
   await page.setViewportSize({width,height});
   await shot('width-'+width);
   const bad=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect(),bad=[];
    if(rect('#lookActions').bottom>innerHeight+1||rect('#modal').left<0||rect('#modal').right>innerWidth+1||
       rect('#body').height<55||rect('#body').bottom>rect('#lookActions').top+1)bad.push('modal');
    for(const e of document.querySelectorAll('#modal,#body,#lookTabs,#edgePanel,#edgeControls,#edgeGrid,.edgeTile,.edgeInfo,#lookActions,#lookActions button')){
     if(e.scrollWidth>e.clientWidth+2)bad.push(e.id||e.className);
    }
    if(Math.abs(rect('#edgeArt svg').width-44)>0.5||Math.abs(rect('#edgeBoard').right-rect('#edgeArt').right-1)>0.5)bad.push('alignment');
    return bad;
   });
   assert.deepEqual(bad,[],'layout '+width+' '+bad.join(','));
  }
  await page.setViewportSize({width:324,height:262});
  await choose('rocket');await click('[data-side=left]');
  assert.equal(await selected(),'1 left rocket');
  await click('#lookCancel');await open();
  await page.setViewportSize({width:385,height:850});
  for(const [key,name,width] of designs){
   await choose(key);
   assert.equal(await page.locator('#edgeName').innerText(),name+' · '+width+' px');
   assert.equal(await page.locator('#edgeArt svg').getAttribute('width'),String(width));
   assert.equal(await page.locator('#edgeGrid [aria-pressed=true]').getAttribute('data-edge'),key);
  }
  await click('[data-side=left]');await shot('left');
  assert.equal(await selected(),'1 left rocket');
  assert.equal(await page.evaluate(()=>Math.round(document.getElementById('edgeArt').getBoundingClientRect().left-
   document.getElementById('edgeBoard').getBoundingClientRect().left)),1);
  await page.locator('#edgeTab').press('Home');assert(await page.locator('#lookPanel').isVisible());
  await page.locator('#lookTab').press('ArrowRight');assert.equal(await selected(),'1 left rocket');
  await click('#lookCancel');await open();assert.equal(await selected(),'1 right bay');
  await choose('cat');await page.keyboard.press('Escape');
  await open();assert.equal(await selected(),'1 right bay');
  await click('#edgeEnabled');await shot('round');
  assert(await page.locator('#edgeGrid').isHidden());
  assert.equal(await page.locator('#edgeArt svg').getAttribute('width'),'60');
  await click('#edgeDefault');await click('#lookApply');
  assert.deepEqual(await writes(),[]);assert.equal(await theme(),null);
  await open();
  await page.evaluate(()=>{
   for(const s of [null,{},'edge current 1 left injected','edge current 0 right cat x','edge current 1 up bay','edge saved 2 left bay'])window.edgeHost.reply(s);
  });
  assert.equal(await selected(),'1 right bay');
  await choose('moon');await drag('1 left bay');
  assert.equal(await selected(),'1 left moon');
  await click('#lookApply');
  await page.locator('#notice').filter({hasText:'悬浮球设置已保存'}).waitFor();
  assert.deepEqual(await writes(),['edge set 1 left moon']);assert.equal(await theme(),null);
  await open();assert.equal(await selected(),'1 left moon');
  await click('#edgeEnabled');await click('#lookApply');
  await page.waitForFunction(()=>window.edgeHost.ack===2);
  assert.equal((await writes()).at(-1),'edge set 0 left moon');
  await drag('1 right shelf');
  await click('#settings');await click('[data-action=appearance]');await click('[data-look=mint]');await click('#edgeTab');
  assert.equal(await selected(),'1 right shelf');await shot('mint');
  await page.evaluate(()=>window.edgeHost.result='volatile');
  await click('#edgeDefault');await click('#lookTab');await click('#lookApply');
  assert.equal((await theme()).selected,'mint');
  await page.locator('#notice').filter({hasText:'悬浮球仅本次生效'}).waitFor();
  assert.match(await page.locator('#notice').innerText(),/悬浮球仅本次生效/);
  assert.deepEqual(await writes(),['edge set 1 left moon','edge set 0 left moon','edge set 1 right bay']);
  await page.evaluate(()=>window.edgeHost.result='timeout');
  await open();await choose('cat');await click('#lookApply');
  await page.locator('#notice').filter({hasText:'未能确认悬浮球设置'}).waitFor();
  await page.setViewportSize({width:320,height:560});
  await open();
  for(const key of ['aurora','orbit','arcade','blueprint','alloy','mint','neon','amber','classic']){
   await click('#lookTab');await click('[data-look="'+key+'"]');await click('#edgeTab');
   assert.equal(await selected(),'1 right cat');
   const fits=await page.evaluate(()=>Array.from(document.querySelectorAll(
    '#lookTabs,#body,#edgeGrid,.edgeTile,.edgeInfo,#lookActions')).every(el=>el.scrollWidth<=el.clientWidth+2));
   assert(fits,'narrow '+key);
  }
  await click('#lookCancel');
  await page.setViewportSize({width:385,height:850});
  await page.goto(pathToFileURL(path.join(__dirname,'../dist/像素办公室.html')).href);
  await open();await choose('cat');await shot('browser');
  assert(await page.locator('#edgePreviewOnly').isVisible());assert(await page.locator('#lookApply').isDisabled());
  await click('#lookTab');assert(await page.locator('#lookApply').isEnabled());await click('#lookCancel');
  assert.deepEqual(await page.evaluate(()=>window.edgeHost.messages),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS · 8 dock styles, both sides, 7 window sizes, draft, drag, Escape, round, reset, host messages, failed saves, browser preview');
 }finally{await browser?.close();await t.stop();d.close();await t.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});
