'use strict';
// Synthetic records only. Never use the production port or open the default browser.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {prepare}=require('../bridge/configure.cjs');
const {sameInstance,marker}=require('../bridge/http.cjs');
const test=require('./fixture.cjs')();
const pkg=require('../package.json');
const app=path.join(test.tmp,'空格 测试');
const cfg=path.join(app,'office.local.json');
const landing=path.join(app,'open.html');
const script=path.join(app,'bridge','http.cjs');
async function run(){
  fs.mkdirSync(app);
  fs.mkdirSync(path.join(app,'bridge'));
  fs.mkdirSync(path.join(app,'src'));
  for(const file of ['bridge/http.cjs','bridge/logs.cjs','src/reader.js'])
    fs.copyFileSync(path.resolve(__dirname,'..',file),path.join(app,file));
  const invoke=()=>spawnSync(process.execPath,[script,'--serve','--no-dock'],
    {encoding:'utf8',windowsHide:true,timeout:3000,cwd:app});
  const missing=invoke();
  assert.equal(missing.status,1);
  assert.match(missing.stderr,/configure\.cjs/);
  assert(!missing.stderr.includes(test.tmp));
  assert.throws(()=>prepare(app,test.file),/rollout/);
  assert.throws(()=>prepare(app,test.add(test.fresh(),{thread_source:'subagent'})),/标识/);
  assert.throws(()=>prepare(app,test.add(test.fresh(),{id:test.fresh()})),/不匹配/);
  assert(!fs.existsSync(cfg)&&!fs.existsSync(landing));
  prepare(app,test.main);
  const saved=fs.readFileSync(cfg,'utf8');
  const data=JSON.parse(saved);
  assert.equal(data.root,test.config.root);
  assert.equal(data.home,test.config.home);
  assert.equal(data.account,test.config.account);
  assert(!saved.includes(test.account.creator_user_id));
  assert(!saved.includes(test.account.creator_account_id));
  assert(!saved.includes('检查本机连接'));
  assert(fs.readFileSync(landing,'utf8').includes(data.secret));
  assert.throws(()=>prepare(app,test.main),/未覆盖/);
  assert.equal(fs.readFileSync(cfg,'utf8'),saved);
  for(const value of ['{broken','{}',JSON.stringify({...data,root:'relative'})]){
    fs.writeFileSync(cfg,value);
    const failed=invoke();
    assert.equal(failed.status,1);
    assert.match(failed.stderr,/配置/);
    assert(!failed.stderr.includes(data.secret));
    assert(!failed.stderr.includes(test.tmp));
    assert.equal(fs.readFileSync(cfg,'utf8'),value);
  }
  const base=await test.start(),port=Number(new URL(base).port);
  assert.equal(await sameInstance(test.config.secret,port),true);
  assert.equal(await sameInstance(data.secret,port),false);
  assert.deepEqual(await (await fetch(base+'/health')).json(),{app:marker});
  assert.equal(marker,'pixel-office-live/'+pkg.version);
  const html=fs.readFileSync(path.resolve(__dirname,'../dist/像素办公室.html'),'utf8');
  assert(html.includes('<meta name="version" content="'+pkg.version+'">'));
  assert(!html.includes(data.secret)&&!html.includes(test.config.secret));
  console.log('PASS · portable setup, matching local instance, invalid path, private binding, no overwrite, malformed config, consistent version');
}
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{
  for(const f of [cfg,landing,script,path.join(app,'bridge/logs.cjs'),path.join(app,'src/reader.js')])
    if(fs.existsSync(f))fs.unlinkSync(f);
  for(const d of [path.join(app,'bridge'),path.join(app,'src'),app])
    if(fs.existsSync(d))fs.rmdirSync(d);
  await test.clean();
});
