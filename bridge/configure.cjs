'use strict';
// Local setup only. Never copy the generated files to the source tree or source archive.
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {identityOf}=require('./logs.cjs');
const {HOST,PORT}=require('./http.cjs');

function landing(secret,port=PORT) {
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="referrer" content="no-referrer">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>像素办公室</title>'+
    '<style>body{background:#101b2e;color:#dce9f8;display:grid;place-items:center;margin:0;height:100svh;font:16px system-ui;text-align:center}strong{color:#76eac6;font-size:22px}</style>'+
    '<main><strong>像素办公室</strong><p id="hint">正在连接本机 Codex…</p></main><script>'+
    '(async()=>{if(location.protocol!=="file:"||window.top!==window.self)throw Error();'+
    'const hex=b=>Array.from(new Uint8Array(b),i=>i.toString(16).padStart(2,"0")).join("");'+
    'const key=await crypto.subtle.importKey("raw",Uint8Array.from("'+secret+'".match(/../g),s=>parseInt(s,16)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);'+
    'const data=Date.now()+"."+hex(crypto.getRandomValues(new Uint8Array(16)));'+
    'const signed=hex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("pair:"+data)));'+
    'location.replace("http://'+HOST+':'+port+'/#link="+data+"."+signed)})().catch(()=>{document.getElementById("hint").textContent="请先启动本机连接，再用新版 Chrome 或 Edge 打开原始 open.html。"})'+
    '</script></html>';
}
function prepare(base,source) {
  const date=path.dirname(source).split(path.sep).slice(-3).join('/');
  if(!/^20\d\d\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(date)||
     !/^rollout-[0-9T-]+-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.jsonl$/i.test(path.basename(source)))
    throw Error('请选择 sessions 年、月、日子目录中的主会话 rollout 文件。');
  const stat=fs.lstatSync(source);
  if(!stat.isFile()||stat.nlink!==1)throw Error('请选择原始的本地会话文件。');
  const id=identityOf(source);
  if(!source.toLowerCase().endsWith('-'+String(id.home).toLowerCase()+'.jsonl'))
    throw Error('会话文件名和记录中的标识不匹配。');
  const root=path.resolve(source,'..','..','..','..');
  const config={root,...id,boundAt:Date.now(),secret:crypto.randomBytes(32).toString('hex')};
  const cfg=path.join(base,'office.local.json'),entry=path.join(base,'open.html');
  if(fs.existsSync(cfg)||fs.existsSync(entry))throw Error('本机配置已经存在，未覆盖。');
  fs.writeFileSync(cfg,JSON.stringify(config),{flag:'wx',mode:0o600});
  try{fs.writeFileSync(entry,landing(config.secret),{flag:'wx',mode:0o600})}
  catch(e){fs.unlinkSync(cfg);throw e}
}
if(require.main===module) {
  const [base,source]=process.argv.slice(2);
  try{
    if(!base||!source)throw Error('请指定受保护的应用目录和一条本地用户会话记录。');
    prepare(path.resolve(base),path.resolve(source));
    console.log('已生成 office.local.json 和 open.html。请勿分享这两个私人文件。');
  }catch(e){
    console.error(e.code?'无法读取会话或写入配置。请检查文件、权限和可用空间。':e.message);
    process.exitCode=1;
  }
}
module.exports={landing,prepare};

