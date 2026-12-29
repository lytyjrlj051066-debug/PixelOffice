'use strict';
// Needs an existing Playwright library and a locally installed Chromium browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const {BROWSER_EXE, OFFICE_HTML, OFFICE_PREVIEW} = process.env;
const file = OFFICE_HTML || path.join(root, 'dist', '像素办公室.html');
const local = pathToFileURL(file).href;
const exe = BROWSER_EXE || chromium.executablePath();
(async () => {
  const browser = await chromium.launch({
    executablePath: exe, headless: true,
    args:['--disable-background-networking','--disable-sync','--no-first-run','--disable-extensions']
  });
  try {
    const context = await browser.newContext({offline:true, locale:'zh-CN'});
    const pg = await context.newPage();
    const failures=[], requests=[];
    pg.on('pageerror', e=>failures.push(String(e)));
    pg.on('console', m=>{if(m.type()==='error')failures.push(m.text().slice(0,200))});
    pg.on('request', r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
    pg.setDefaultTimeout(7000);
    const count = sel=>pg.locator(sel).count();
    const text = sel=>pg.locator(sel).innerText();
    const click = sel=>pg.locator(sel).first().click();
    const shoot = async name=>{
      if(OFFICE_PREVIEW)await pg.screenshot({path:path.resolve(OFFICE_PREVIEW,name+'.png'),fullPage:true,animations:'disabled'});
    };
    const upload = async data=>pg.setInputFiles('#logFiles',{
      name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    });
    await pg.goto(local);
    await pg.evaluate(()=>{localStorage.setItem('pixelRoom:preferences:1','{broken')});
    await pg.reload();
    assert.equal(await count('.regularSeat .hit'),4);
    assert.equal(await count('.leadSeat .hit'),1);
    assert.equal(await count('.leadSeat .occupant'),0);
    assert.equal(await count('.speech,.occupant'),0);
    assert.equal(await pg.locator('#room').evaluate(e=>e.naturalWidth),1536);
    for(const [w,h] of [[320,690],[360,750],[390,844],[600,820],[768,980],[851,690],[960,660],[1024,768],[1366,768],[1920,1080],[1440,900]]){
      await pg.setViewportSize({width:w,height:h});
      await pg.waitForTimeout(70);
      assert(await pg.evaluate(()=>document.body.scrollWidth<=innerWidth+1),'page overflows '+w);
      if(w===390||w===1440)await shoot('empty-'+w);
    }
    await click('[data-position="3"]');assert.equal(await text('#locate'),'A04');
    await click('#zin');assert.equal(await text('#scale'),'125%');
    await click('#reset');assert.equal(await text('#scale'),'100%');
    await click('#focus');assert(await pg.locator('body.wide').count());
    await pg.keyboard.press('Escape');
    assert.equal(await count('body.wide'),0);
    await click('#settings');await click('[data-option="bubbles"]');await click('[data-option="bubbles"]');await click('#close');
    await click('#help');assert(await text('#body').then(s=>s.includes('Codex')));await click('#close');
    await click('#plug');assert.equal(await count('[data-action=files]'),1);await click('#close');
    await pg.setInputFiles('#logFiles',path.join(root,'examples','office-demo.json'));
    await pg.waitForFunction(()=>document.querySelectorAll('.speech').length===4);
    assert.deepEqual(await pg.locator('.stat strong').allTextContents(),['2','1','1','0']);
    assert((await text('#detail')).includes('制作花店开业页'));
    await shoot('demo-1440');
    await click('#plug');await click('[data-action=disconnect]');
    assert.equal(await count('.speech,.occupant'),0);
    // No jobs are executed: these are in-memory status fields, never shipped with the HTML.
    const tasks=['working','waiting','done','error','unknown','working'].map((status,i)=>({id:String(i+1),status}));
    tasks[0].title='<em>1234</em>';
    tasks[1].parentId='1';
    tasks[2].parentId='2';
    await upload({tasks});
    await pg.waitForFunction(()=>document.querySelectorAll('.speech').length===4);
    assert.deepEqual(await pg.locator('.stat strong').allTextContents(),['2','1','1','1']);
    assert.equal(await count('.speech b em'),0);
    assert.equal(await count('.supervisorPlate'),0,'ordinary task snapshots do not identify a supervisor');
    assert.equal(await count('.runner'),0);
    await click('.openLog');
    await click('[data-group]');
    assert.equal(await count('.speech'),3);
    await click('#unfocusGroup');
    assert.equal(await count('.speech'),4);
    await click('#next');assert.equal(await text('#locate'),'A05');
    await click('#prev');await click('[data-tab=tasks]');
    assert.equal(await count('.job'),6);
    await pg.fill('#find','1234');assert.equal(await count('.job'),1);
    await pg.fill('#find','');await pg.selectOption('#filter','wait');
    assert.equal(await count('.job'),1);
    await click('.job');await click('[data-show]');
    assert.equal(await text('#locate'),'A03');
    await click('[data-tab=deliveries]');assert.equal(await count('.job'),1);
    await click('.job');await click('#close');
    await pg.setViewportSize({width:390,height:844});
    await click('[data-tab=office]');await click('[data-seat="0"]');
    assert(await pg.locator('#modal').isVisible());await click('#close');
    await click('#plug');await click('[data-action=disconnect]');
    assert.equal(await count('.speech,.occupant,.job'),0);
    assert.equal(await pg.evaluate(()=>document.body.textContent.includes('<em>1234</em>')),false);
    await pg.setViewportSize({width:1280,height:800});
    await upload({agents:[{id:'1',state:'completed',history:['001']}]});
    await pg.waitForFunction(()=>document.querySelectorAll('.speech').length===1);
    await click('[data-tab=deliveries]');await click('.job');assert.equal(await text('#replyBody'),'001');await click('#close');
    await click('#plug');await click('[data-action=disconnect]');
    // A mock supplies exactly one in-memory file in place of the native OS picker.
    // No personal folders are selected and no OS dialogs are activated.
    await pg.evaluate(async ()=>{
      let current;
      const handle={kind:'file',getFile:async()=>current};
      const dir={name:'0',async *entries(){yield ['rollout-0.jsonl',handle]}};
      Object.defineProperty(window,'showDirectoryPicker',{configurable:true,value:async()=>dir});
      window.writeStatus=async complete=>{
        const now=new Date().toISOString();
        window.initial??=JSON.stringify({timestamp:now,type:'session_meta',payload:{id:'0'}})+'\n'+
          JSON.stringify({timestamp:now,type:'event_msg',payload:{type:'task_started',turn_id:'0'}})+'\n';
        const end=JSON.stringify({timestamp:now,type:'event_msg',payload:{type:'task_complete',turn_id:'0'}})+'\n';
        current=new File([window.initial+(complete?end:'')],'rollout-0.jsonl');
      };
      await window.writeStatus(false);
    });
    await click('#plug');await click('[data-action=folder]');
    await pg.waitForFunction(()=>document.querySelector('.occupant')!==null);
    assert.equal(await count('.supervisorPlate'),1,'local Codex parent');
    assert.equal(await text('#locate'),'M01');
    assert.equal(await count('.regularSeat[data-state="empty"]'),4);
    await pg.evaluate(()=>window.writeStatus(true));
    await pg.waitForFunction(()=>document.querySelector('#badge').textContent==='1',{},{timeout:14000});
    await click('#refresh');
    await pg.waitForTimeout(280);
    assert.equal(await text('#badge'),'1');
    assert.equal(await count('.supervisorPlate'),1,'a finished parent retains its desk sign');
    await click('[data-tab=deliveries]');assert.equal(await count('.job'),1);
    await click('#plug');await click('[data-action=disconnect]');
    await pg.reload();
    assert.equal(await count('.occupant,.speech,.job'),0);
    assert.equal(await count('.leadSeat[data-state="empty"]'),1);
    assert.deepEqual(requests,[]);assert.deepEqual(failures,[]);
    console.log('PASS',browser.version(),'offline, 11 viewport widths, tabs, search, zoom, filters, reconnect, simulated folder polling, delivery, disconnect');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
