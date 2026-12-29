'use strict';
// Only generated fixtures, one hidden Edge tab, no connection to an actual Codex session.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const project=path.resolve(__dirname,'..');
const t=require(path.join(project,'tests/fixture.cjs'))(),d=require(path.join(project,'tests/routes.cjs'))(t);
const {createTicket}=require(path.join(project,'bridge/http.cjs'));
const out=process.env.OFFICE_PREVIEW;
(async()=>{
 let browser;
 try{
 const addSub=(n,name,message)=>{
 const sub=t.add(t.fresh(),{thread_source:'subagent',source:{subagent:{thread_spawn:{parent_thread_id:t.config.home,agent_path:'/root/worker'+n,agent_nickname:'子智能体 '+n}}}});
 fs.appendFileSync(sub,t.event('task_started',{turn_id:t.fresh()})+t.user(name)+t.progress(message));
 return sub;
 };
 fs.appendFileSync(t.main,t.user('汇总项目进展')+t.progress('正在汇总子智能体的工作进展。'));
 addSub(1,'核对数据','正在核对统计结果。');addSub(2,'整理图片','正在整理配图。');addSub(3,'校对文稿','正在校对文稿。');
 d.chat(t.config.home);
 const base=await t.start();
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run','--disable-extensions','--disable-breakpad','--disable-component-update']});
 const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:402,height:812},reducedMotion:'reduce'});
 assert.equal(ctx.pages().length,0);
 const page=await ctx.newPage(),issues=[];
 page.setDefaultTimeout(6100);
 page.on('pageerror',e=>issues.push(e.name));
 await page.route('**/*',route=> route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await page.exposeFunction('getDemoTicket',()=>createTicket(t.config.secret));
 await page.addInitScript(()=>{
  if(location.hash!=='#dock')return;
  window.chrome=window.chrome||{};
  const port=new EventTarget();
  port.postMessage=async msg=>{if(msg==='ticket')port.dispatchEvent(new MessageEvent('message',{data:'ticket '+await window.getDemoTicket()}))};
  window.chrome.webview=port;
 });
 const shot=async name=>out&&page.screenshot({path:path.join(out,'supervisor-'+name+'.png'),animations:'disabled'});
 const plate=page.locator('.supervisorPlate');
 const toggle=async k=>{
  await page.click('#settings');
  await page.click('[data-option="'+k+'"]');
  await page.click('#close');
 };
 const checkRow=async expect=>{
  const codes=await page.locator('.regularSeat .hit').evaluateAll(nodes=>nodes.map(b=>b.getAttribute('aria-label').split(' · ')[0]));
  assert.deepEqual(codes,expect);
 };
 const A=['A01','A02','A03','A04'],B=['A05','A06','A07','A08'];
 const parent=page.locator('.leadSeat button.hit');
 const progress=async note=>page.locator('#detail').getByText(note,{exact:true}).waitFor({state:'attached'});
 await page.goto(base+'/#dock');
 await page.locator('.occupant').nth(3).waitFor();
 assert(await page.locator('#pages').isHidden());
 assert.equal(await plate.count(),1);
 assert.equal(await plate.innerText(),'主管工位');
 assert.equal(await page.innerText('#stationTitle'),'主管工位');
 assert.match(await parent.getAttribute('aria-label'),/^M01 · 主管工位/);
 assert.equal(await page.innerText('#locate'),'M01');
 assert.equal(await page.locator('.regularSeat[data-state="empty"]').count(),1);
 const sub4=addSub(4,'检查排版','正在检查窄屏下的文字与图片位置。');
 await page.locator('.regularSeat .occupant').nth(3).waitFor();
 assert.equal(await page.locator('.occupant').count(),5);
 assert.equal(await page.locator('.hit').count(),5);
 assert(await page.locator('#pages').isHidden());
 assert.equal(await page.innerText('#level'),'1 / 1 层');
 await checkRow(A);
 const checkFit=async width=>{
  const bad=await page.evaluate(()=>{
   const box=el=>el.getBoundingClientRect(), vp=box(document.querySelector('#viewport'));
   const hits=[...document.querySelectorAll('.hit')],problems=[];
   const badOverlap=(a,b)=>a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5;
   const visible=r=>r.width>0&&r.left>=vp.left-.5&&r.right<=vp.right+.5&&r.top>=vp.top-.5&&r.bottom<=vp.bottom+.5;
   for(const h of hits){
    const b=box(h),actual=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
    if(!visible(b)||actual?.closest('.hit')!==h)problems.push('hit-'+h.dataset.position);
   }
   const labels=[...document.querySelectorAll('.speech,.supervisorPlate,.time,#focus')];
   for(const [i,label] of labels.entries()){
    const rect=box(label);
    if(!visible(rect))problems.push('cutoff-'+label.className);
    if(labels.slice(i+1).some(other=>badOverlap(rect,box(other))))problems.push('overlap-'+label.className);
   }
   const sign=box(document.querySelector('.supervisorPlate'));
   for(const el of document.querySelectorAll('.regularSeat .hit,.occupant,.monitor')){
    if(badOverlap(sign,box(el)))problems.push('plate-'+el.className);
   }
   if(document.documentElement.scrollWidth>innerWidth+1)problems.push('horizontal overflow');
   return problems;
  });
  assert.deepEqual(bad,[],'geometry at '+width+' '+JSON.stringify(bad));
 };
 const sizes=[[1440,900],[980,740],[850,926],[610,760],[494,900],[404,970],[320,560],[340,620],[360,640],[385,760],[390,690],[402,812]];
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});await checkFit(width);
  if([320,385,390,1440].includes(width))await shot('demo-'+width);
 }
 await shot('first');
 await page.locator('#studio').screenshot(out?{path:path.join(out,'map.png'),animations:'disabled'}:{animations:'disabled'});
 await plate.click();
 assert.equal(await page.innerText('#dialogTitle'),'M01 · 主管工位');
 await page.click('#close');
 await page.locator('[data-position="3"]').click();
 assert.equal(await page.innerText('#dialogTitle'),'A04 · 会话详情');
 assert.match(await page.innerText('#body'),/检查排版/);
 await page.click('#close');
 await parent.press('ArrowDown');
 assert.equal(await page.innerText('#locate'),'A01');
 await page.locator('[data-position="0"]').press('ArrowUp');
 assert.equal(await page.innerText('#locate'),'M01');
 await toggle('bubbles');
 assert.equal(await page.locator('.speech').count(),0);
 assert.equal(await plate.count(),1);
 await page.click('#locate');assert.equal(await page.innerText('#scale'),'175%');
 await plate.click();assert.match(await page.innerText('#dialogTitle'),/主管工位/);
 await page.click('#close');await page.click('#scale');await toggle('bubbles');
 await toggle('children');await checkRow(A);
 assert.equal(await plate.count(),0);
 assert.equal(await page.locator('.occupant').count(),4);
 assert.equal(await page.innerText('#stationTitle'),'工位详情');
 await shot('children');
 await page.click('[data-tab="tasks"]');assert.equal(await page.locator('button.job').count(),4);
 await page.click('[data-tab="office"]');await toggle('children');
 assert.equal(await plate.count(),1);
 await page.click('[data-tab="tasks"]');assert.equal(await page.locator('button.job').count(),5);
 await page.fill('#find','主管工位');
 assert.deepEqual(await page.locator('.job .seatCode').allInnerTexts(),['M01']);
 await page.click('.job');await page.click('[data-show]');assert.equal(await page.innerText('#locate'),'M01');
 console.log('PASS · 1+4 on one floor, distinct chair and click targets, 12 viewports, filters, keyboard, search and zoom');
 // The extra fixture represents one more saved session, not a change in the Codex runtime limit.
 const extra=addSub(5,'第五条普通记录','另一层的公开进展。');
 await page.locator('#pages').waitFor();
 assert.equal(await page.innerText('#level'),'1 / 2 层');
 await page.click('#next');await checkRow(B);
 assert.equal(await page.innerText('#level'),'2 / 2 层');
 assert.equal(await page.innerText('#locate'),'A05');
 assert.equal(await page.locator('.regularSeat .occupant').count(),1);
 assert.equal(await page.locator('.leadSeat .occupant').count(),1);
 assert.equal(await page.locator('#counts .stat[data-state="work"] strong').innerText(),'6');
 assert.match(await page.innerText('#detail'),/另一层的公开进展/);
 await shot('second');
 await plate.click();
 assert.equal(await page.innerText('#dialogTitle'),'M01 · 主管工位');
 assert.equal(await page.innerText('#level'),'2 / 2 层');
 await page.click('#close');
 await page.locator('[data-position="0"]').click();
 assert.match(await page.innerText('#dialogTitle'),/A05/);
 fs.appendFileSync(extra,t.progress('第五条记录的新进展。'));
 await page.locator('#body').getByText('第五条记录的新进展。').first().waitFor();
 await page.click('#close');await page.click('#prev');
 await page.click('[data-tab="tasks"]');
 assert.equal(await page.locator('button.job').count(),6);
 await page.fill('#find','A05');
 await page.click('button.job');
 await page.click('[data-show]');
 assert.equal(await page.innerText('#level'),'2 / 2 层');
 await page.click('#prev');
 await plate.click();await page.click('#close');
 fs.appendFileSync(sub4,t.event('task_complete',{last_agent_message:'第四条任务已完成'}));
 await page.waitForFunction(()=>document.querySelector('#counts .stat[data-state="done"] strong')?.textContent==='1');
 assert.equal(await page.locator('.regularSeat[data-state="work"]').count(),4);
 assert.equal(await page.innerText('#level'),'1 / 2 层');
 await page.click('#next');assert.equal(await page.locator('.regularSeat[data-state="done"]').count(),1);
 assert.equal(await page.innerText('#locate'),'A05');
 await page.click('#prev');
 console.log('PASS · fifth ordinary session on second floor, supervisor remains selectable, history yields to active workers, correct totals');
 const other=t.fresh(),task=t.add(other);
 fs.appendFileSync(task,t.event('task_started',{turn_id:t.fresh()})+t.user('另一个窗口的测试任务')+t.progress('新的主会话进展。'));
 d.chat(other);await progress('新的主会话进展。');
 assert.equal(await plate.count(),1);assert.equal(await page.locator('.occupant').count(),1);
 assert.equal(await page.locator('.regularSeat[data-state="empty"]').count(),4);
 await shot('solo');
 d.route('/new');await page.locator('#detail').getByText('等待本地聊天').first().waitFor();
 assert.equal(await page.locator('.occupant').count(),0);
 assert.equal(await page.locator('.leadSeat[data-state="empty"]').count(),1);
 d.chat(t.config.home);await page.locator('.leadSeat .occupant').waitFor();
 fs.appendFileSync(t.main,t.progress('主会话更新。'));await progress('主会话更新。');
 await page.click('#switchGroup');await page.click('[data-scope=active]');
 await page.locator('#switchGroup').getByText('全部活跃').waitFor();
 assert.equal(await page.innerText('#level'),'1 / 2 层');
 assert.equal(await plate.count(),1);assert.match(await parent.getAttribute('aria-label'),/^M01/);
 await page.click('#next');assert.equal(await plate.count(),1);
 assert.match(await parent.getAttribute('aria-label'),/^M02/);
 await plate.click();assert.match(await page.innerText('#dialogTitle'),/^M02/);await page.click('#close');
 console.log('PASS · solo manager + four open desks, empty chat, route change, every active team has a dedicated lead');
 assert.deepEqual(issues,[]);
 } finally {await browser?.close();d.close();await t.clean()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
