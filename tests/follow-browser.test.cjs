'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createTicket}=require('../bridge/http.cjs');
const t=require('./fixture.cjs')(),d=require('./routes.cjs')(t);
(async()=>{
 let browser;
 try{
  const second=t.fresh(),a=t.add(second);
  fs.appendFileSync(a,t.user('审核另一项任务')+t.progress('进度来自第二条对话'));
  fs.appendFileSync(t.main,t.user('查阅最近的任务变化。'.repeat(13))+t.progress('最新公开消息已显示在工位中。'.repeat(14)));
  d.chat(t.config.home);
  const base=await t.start();
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run','--disable-extensions']});
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:402,height:812}});
  const page=await ctx.newPage(),issues=[];
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>issues.push(e.name));
  page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(base+'/'))issues.push('unexpected')});
  await page.exposeFunction('getDemoTicket',()=>createTicket(t.config.secret));
  await page.addInitScript(()=>{
    if(location.hash!=='#dock')return;
    window.chrome=window.chrome||{};
    const port=new EventTarget();
    port.postMessage=async msg=>{if(msg==='ticket')port.dispatchEvent(new MessageEvent('message',{data:'ticket '+await window.getDemoTicket()}))};
    window.chrome.webview=port;
  });
  const check=text=>page.locator('#detail').getByText(text,{exact:false}).first().waitFor();
  const next=async()=>{const start=Date.now();d.chat(second);await check('进度来自第二条对话');
   assert(!(await page.locator('body').innerText()).includes('最新公开消息'));
   return Date.now()-start};
  const shot=async name=>{if(process.env.OFFICE_PREVIEW)await page.screenshot({path:path.join(process.env.OFFICE_PREVIEW,name+'.png'),animations:'disabled'})};
  await page.goto(base+'/#dock');
  await check('最新公开消息');
  assert.equal(await page.locator('#switchGroup span').innerText(),'跟随聊天');
  for(const [width,height] of [[320,560],[340,620],[360,640],[390,690],[402,742],[402,812],[402,970],[494,740],[494,900]]){
   await page.setViewportSize({width,height});
   const [right,top,room]=await page.evaluate(()=>{
    const b=s=>document.querySelector(s).getBoundingClientRect();
    return [document.documentElement.scrollWidth-innerWidth,b('.flow .excerpt').top,b('#studio').width];
   });
   if(width===402&&height===812||width===360&&height===640||top>height-20)await shot('dock-'+width+'-'+height);
   assert(right<2,'overflow '+width+' '+right);
   assert(top<=height-20,'progress '+width+'x'+height+' top '+top);
   assert(room>=280,'small room');
  }
  for(const [width,height] of [[324,262],[373,430],[484,310],[812,420],[900,320],[1368,470]]){
   await page.setViewportSize({width,height});
   const report=await page.evaluate(()=>{
    const root=document.scrollingElement;
    const content=document.querySelector('.flow .excerpt');
    content.scrollIntoView({block:'center',behavior:'instant'});
    const b=content.getBoundingClientRect();
    return {x:root.scrollWidth-innerWidth,visible:b.top<innerHeight&&b.bottom>0};
   });
   assert(report.x<2,'floating horizontal overflow '+width+'x'+height+': '+report.x);
   assert(report.visible,'cannot scroll to current task at '+width+'x'+height);
   await page.evaluate(()=>window.scrollTo(0,0));
   if(width===324||width===900)await shot('float-content-'+width+'-'+height);
  }
  await page.setViewportSize({width:494,height:900});
  console.log('PASS · six short floating sizes, narrowest 324x262, current task reachable');
  const latency=await next();
  await page.locator('.openLog').click();
  d.route('/new');await check('等待本地聊天');
  assert.equal(await page.locator('dialog').isVisible(),false);
  assert.equal(await page.locator('.workspot[data-state=work]').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('pixelRoom:browser:1')),null);
  d.chat(t.config.home);await check('最新公开消息');
  await page.goto(base+'/#link='+createTicket(t.config.secret));
  await check('最新公开消息');
  await next();
  await page.locator('#switchGroup').click();
  await page.locator('[data-scope=active]').click();
  assert.equal(await page.locator('#switchGroup span').innerText(),'全部活跃');
  await page.locator('#switchGroup').click();
  await page.locator('[data-scope=desktop]').click();
  await check('进度来自第二条对话');
  await page.reload();await check('进度来自第二条对话');
  await testNoOldText();
  async function testNoOldText(){
   await t.stop();await page.getByText('暂未同步',{exact:true}).waitFor();
   assert(!(await page.locator('body').innerText()).includes('进度来自第二条对话'));
   d.chat(t.config.home);await t.start();await check('最新公开消息');
  }
  assert.deepEqual(issues,[]);
  console.log('PASS ·',browser.version(),'9 dock sizes, delivery context clear, empty chat, follow while idle, toggle, reload, no stale content after loss or recovery, latency',latency,'ms');
 }finally{await browser?.close();await t.stop();d.close();await t.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});
