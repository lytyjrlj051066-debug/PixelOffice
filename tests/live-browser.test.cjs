'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fixture=require('./fixture.cjs');
const {approvePanel}=require('../bridge/http.cjs');
(async()=>{
 const test=fixture(),{main,turn,user,progress,event}=test;
 let browser;
 try{
  const origin=await test.start();
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXE||chromium.executablePath(),headless:true,
   args:['--disable-background-networking','--disable-sync','--no-first-run','--disable-extensions']});
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1440,height:900}});
  const page=await ctx.newPage();
  page.setDefaultTimeout(8500);
  const bad=[],traffic=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))bad.push('unexpected-request')});
  page.on('response',r=>{if(r.url().startsWith(origin+'/bridge/'))traffic.push([new URL(r.url()).pathname,r.status()])});
  page.on('pageerror',e=>bad.push(e.message));
  const check=async text=>page.getByText(text,{exact:true}).filter({visible:true}).first().waitFor();
  const ready=async()=>{await check('Codex 实时');await check('正在核对记录')};
  const tap=async sel=>page.locator(sel).first().click();
  const shot=async label=>{if(process.env.OFFICE_PREVIEW)await page.screenshot({path:path.join(process.env.OFFICE_PREVIEW,label+'.png'),fullPage:true,animations:'disabled'})};
  try{
   await page.goto(origin);await check('连接这台电脑');
   await page.goto(pathToFileURL(test.file).href);
   await check('暂时无法识别聊天');
   await tap('#switchGroup');await tap('[data-scope="recent"]');
   await ready();
   assert.equal(page.url(),origin+'/');
   assert.deepEqual(traffic.slice(0,2),[['/bridge/pair',200],['/bridge/state',200]]);
   assert.equal(await page.locator('.workspot[data-state=work]').count(),1);
   assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('核对记录')),false);
   await shot('test-wide');
   await page.reload();await ready();
   const before=Date.now();
   fs.appendFileSync(main,progress('自动更新已到达'));
   await check('自动更新已到达');
   const latency=Date.now()-before;assert(latency<3800);
   await tap('.openLog');await check('工作进展');
   fs.appendFileSync(main,progress('详情连续同步'));
   await page.locator('#body .progress').getByText('详情连续同步').waitFor();
   await tap('#close');
   await tap('#switchGroup');await tap('[data-scope="active"]');await check('全部活跃');
   await page.reload();await check('全部活跃');await check('详情连续同步');
   await tap('#switchGroup');await tap('.groupOpt[data-scope]:nth-of-type(4)');await check('已锁定');
   await tap('#plug');await check('管理连接');await tap('[data-action="disconnect"]');await check('未接入会话');
   assert(!(await page.locator('body').innerText()).includes('详情连续同步'));
   await tap('#plug');await tap('[data-live=start]');await check('详情连续同步');
   await test.stop();await check('暂未同步');
   await test.start();await check('Codex 实时');await check('详情连续同步');
   fs.appendFileSync(main,user('检查任务在窄屏下的显示。'.repeat(16))+progress('最近进展应当可以直接看到。'.repeat(12)));
   await page.locator('#detail .excerpt').filter({hasText:'最近进展应当可以直接看到'}).waitFor();
   for(const width of [1440,1280,1100,1024,920,851,850,760,540,414,390,360,320]){
    await page.setViewportSize({width,height:width===1280?720:width>1100?860:830});
    const ok=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
      ['#switchGroup','#plug','#detail','.mapTools'].every(s=>{const b=document.querySelector(s).getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1}));
    assert(ok,'layout '+width);
    const visible=await page.evaluate(()=>{
     const ex=document.querySelector('.flow .excerpt').getBoundingClientRect(), area=document.querySelector('.flow').getBoundingClientRect(),btn=document.querySelector('.openLog').getBoundingClientRect();
     // The compact inspector places the detail action beside the avatar.
     // Both arrangements must leave the entire visible excerpt unobstructed.
     const separate=btn.top>=ex.bottom-1||btn.bottom<=area.top+1;
     return [btn.width>0&&btn.height>0&&separate&&ex.height>18&&ex.top>=area.top-1&&ex.bottom<=area.bottom+1,ex.height,area.bottom-ex.top,btn.top-ex.bottom];
    });
    assert(visible[0],'progress '+width+' '+JSON.stringify(visible));
    if(width===390)await shot('test-narrow');
   }
   fs.appendFileSync(main,event('task_complete',{turn_id:turn,last_agent_message:'本轮交付'}));
   await page.locator('.workspot[data-state=done] button.hit').waitFor();
   await tap('[data-tab=deliveries]');await tap('#rows .job');await page.locator('#replyBody').getByText('本轮交付',{exact:true}).or(page.locator('#replyBody').filter({hasText:'本轮交付'})).first().waitFor();await tap('#close');
   await tap('[data-tab=office]');
   fs.appendFileSync(main,event('task_started',{turn_id:test.fresh()})+user('第二轮记录'));
   await check('第二轮记录');
   await tap('#plug');await tap('[data-live=forget]');await check('连接这台电脑');
   await page.reload();await check('连接这台电脑');
   assert.equal(await page.locator('.occupant').count(),0);
   const approve=id=>approvePanel(test.config.secret,id,Number(new URL(origin).port));
   await tap('#detail [data-action=pairPanel]');
   const request=await page.locator('#panelNumber').innerText();
   assert.match(request,/^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/);
   assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('pixelRoom:browser:1')),false);
   assert.equal(await page.evaluate(()=>document.querySelector('#modal').scrollWidth<=document.querySelector('#modal').clientWidth+1),true);
   await shot('panel-narrow');
   const cancel=page.waitForResponse(r=>r.url()===origin+'/bridge/panel/cancel');
   await tap('[data-live=cancelPanel]');await cancel;
   assert.equal(await approve(request),false);
   await tap('#plug');await tap('[data-live=pairPanel]');
   const second=await page.locator('#panelNumber').innerText();assert.notEqual(second,request);
   await page.setViewportSize({width:500,height:850});
   await shot('panel-wide');
   assert.equal(await approve(second),true);
   await check('Codex 实时');assert(!(await page.locator('dialog').isVisible()));
   await tap('#switchGroup');await tap('[data-scope="recent"]');await check('最近任务');
   await page.reload();await check('Codex 实时');assert.equal(page.url(),origin+'/');
   assert.equal(await page.locator('.workspot[data-state=work]').count(),1);
   console.log('PASS · panel activation at 320px, cancellation, renewed ID, approval, reload without re-pairing');
   assert.deepEqual(bad,[]);
   console.log('PASS',browser.version(),'paired local file, clean URL, auto reconnect, main & dialog updates, groups, disconnect, 13 widths + long requests, restart, delivery, second turn, forget, no external traffic, latency',latency,'ms');
  }catch(e){
   console.error('traffic',traffic.slice(-5),'errors',bad.slice(0,3),'footer',await page.locator('footer').innerText({timeout:1000}).catch(()=>'no footer'));
   throw e;
  }
 }finally{await browser?.close();await test.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});

