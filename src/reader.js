'use strict';
// Only extract displayable messages. Raw lines, tool parameters and reasoning stay out of the view model.
const clean=(v,n=500)=> typeof v==='string'?v.trim().replace(/\u0000/g,'').slice(0,n):'';
const stamp=v=>typeof v==='number'&&Number.isFinite(v)?(v<1e11?v*1000:v):Date.parse(v)||0;
function message(o){
 if(!o)return '';
 if(typeof o==='string')return clean(o,5000);
 if(typeof o.text==='string'||typeof o.message==='string')return clean(o.text||o.message,5000);
 return Array.isArray(o.content)?o.content.filter(k=>['text','input_text','output_text','Text'].includes(k?.type)).map(k=>clean(k.text||k.output_text,5000)).join('\n').slice(0,5000):'';
}
function promptText(s){
 if(!s||/^(# AGENTS\.md instructions|<environment_context>|<permissions |<system|<turn_aborted|<subagent_notification|<send_user_message_question_reply|<user_input|<app-context>|<developer_instructions>|<multi_agent|<notification|<review|<local-command|<hook_|<context_window|<skills_instructions>|<collaboration_mode>|<image |<INSTRUCTIONS>)/i.test(s))return '';
 const t=s.split(/# (?:My request|我的请求)(?: for Codex)?[:：]/i).pop().split(/<image name=|<environment_context>|<ide_opened_file>/i)[0];
 return clean(t.replace(/\s+/g,' '),420);
}
const internalMessage=s=>/^(?:Message Type\s*:\s*[A-Z_]+|<subagent_notification|<send_user_message_question_reply|<collaboration_mode|<agent_message|<environment_context>|# AGENTS\.md instructions|<developer_instructions>|<turn_aborted|<permissions )/i.test(s.trim());
function record(id){
 return {id,name:'',title:'',sub:false,kind:'unknown',created:0,at:0,step:'',turn:'',progress:[],history:[],reply:'',active:false};
}
function add(q,s,at){
 s=clean(s,3200);if(!s||internalMessage(s)||s===q.progress.at(-1)?.msg)return;
 q.progress.push({msg:s,at});if(q.progress.length>20)q.progress.shift()
}
function finish(q,at,reply){
 q.kind='done';q.active=false;q.at=at||q.at;
 q.reply=clean(clean(reply)&&!internalMessage(reply)?reply:q.progress.at(-1)?.msg,8000);
 const key=q.id+'::'+(q.turn||String(q.at||0));
 const entry={key,id:q.id,at:q.at,title:q.title||q.name,reply:q.reply};
 if(q.history.at(-1)?.key===key)q.history.pop();
 q.history.push(entry);if(q.history.length>16)q.history.shift();
}
// Session history is per turn. Guard against forked threads replaying parent metadata.
function start(q,id,tm){
 q.at=tm;q.started=tm;q.kind='work';q.active=true;q.turn=id||String(tm);q.reply='';q.step='';q.progress=[];q.title='';
}
const waitSet=new Set(['request_permissions','request_user_input','request_user_input_async','exec_approval_request','apply_patch_approval_request','mcp_elicitation_request']);
const norm=k=>String(k||'').replace(/([a-z])([A-Z])/g,'$1_$2').toLowerCase();
function consume(s,r){
 if(!r?.payload||typeof r.payload!=='object')return;
 const p=r.payload,d=stamp(r.timestamp);
 if(r.type==='session_meta'){
  if(s.meta){if(s.q?.sub)s.inherit=true;return}
  s.meta=true;
  const src=p.source?.subagent, spawn=src?.thread_spawn;
  if(p.thread_source==='guardian_review'||(src&&!spawn&&p.thread_source!=='subagent')){s.skip=true;return}
  const q=s.q=record(clean(p.id||p.session_id,200));if(!q.id){s.skip=true;return}
  q.sub=!!spawn||p.thread_source==='subagent';q.created=stamp(p.timestamp)||d;
  q.name=clean(spawn?.agent_nickname||spawn?.agent_path?.split('/').pop()||p.title,100);
  q.parent=clean(spawn?.parent_thread_id,200);
  q.agentPath=clean(spawn?.agent_path,180);q.project=clean(p.cwd,1200).split(/[\\/]/).pop();
  q.at=q.created;s.inherit=false;return;
 }
 const q=s.q;
 if(!q||s.skip)return;
 const type=p.type;
 if(r.type==='turn_context'&&s.inherit){
  if(stamp(p.started_at)>=q.created-200||d>q.created+1200)s.inherit=false;
  return;
 }
 if(s.inherit){
  if(type!=='task_started'&&type!=='turn_started')return;
  const started=stamp(p.started_at);
  if((started&&started<q.created-1200)||!started&&d<q.created+500)return;
  s.inherit=false;
 }
 if(type==='task_started'||type==='turn_started'){
  if(q.sub&&p.started_at&&stamp(p.started_at)<q.created-1200){s.inherit=true;return}
  if(!q.active||!p.turn_id||p.turn_id!==q.turn)start(q,clean(p.turn_id,150),d);
  return;
 }
 if(r.type==='event_msg'&&['task_complete','task_completed','turn_completed'].includes(type)){
  if(q.sub&&p.started_at&&stamp(p.started_at)<q.created-1200)return;
  if(p.turn_id&&q.turn&&q.turn!==p.turn_id&&q.active)return;
  if(q.kind==='stop'&&(!p.turn_id||q.turn===p.turn_id))return;
  q.turn=clean(p.turn_id,150)||q.turn;finish(q,d,p.last_agent_message);return;
 }
 if(r.type==='event_msg'&&['turn_aborted','task_aborted','task_cancelled','error','turn_failed'].includes(type)){
  if(type==='turn_aborted'&&q.kind==='done'&&(!p.turn_id||p.turn_id===q.turn))return;
  q.active=false;q.kind='stop';q.at=d;q.step=type==='error'?'记录中出现错误':'本轮已中断';return
 }
 const it=['item_completed','item_started'].includes(type)?p.item:p;
 if(!it)return;
 const k=norm(it.type),role=it.role;
 if(k==='user_message'||(k==='message'&&role==='user')){
  const content=message(it);
  if(/^<send_user_message_question_reply>/i.test(content)){
   if(q.active){q.kind='work';q.at=d;q.step='已收到回复'}return
  }
  const t=promptText(content);if(!t||internalMessage(t))return;
  if(!q.active)start(q,'',d);
  q.title=t;q.at=d;q.requested=d;q.kind='work';return;
 }
 if(k==='agent_message'||(k==='message'&&role==='assistant')){
  if(type==='item_started'||(it.phase&&!['commentary','final_answer','final'].includes(it.phase)))return;
  const t=message(it);if(!t||internalMessage(t))return;
  add(q,t,d);
  if(q.active){q.at=d;if(q.kind!=='wait')q.kind='work';q.step='更新进展'}
  return
 }
 if(!q.active)return;
 if(waitSet.has(k)||(k==='function_call'&&waitSet.has(p.name))){q.kind='wait';q.step='等待确认';q.at=d;return}
 if(k==='user_input_response'||k==='approval_response'||(k==='function_call_output'&&q.kind!=='wait')){
  q.kind='work';q.at=d;q.step='处理结果'
 }
 if(k==='function_call'||k==='custom_tool_call'){
  const hints={exec:'调用工具',exec_command:'执行命令',apply_patch:'更新文件',wait:'等待工具返回',wait_agent:'等待协作结果',
   send_message:'协同处理',spawn_agent:'协同处理',followup_task:'协同处理',write_stdin:'检查执行结果',web_search:'检索资料'};
  let label=Object.hasOwn(hints,it.name)?hints[it.name]:'调用工具';
  if(it.name==='exec'&&typeof it.input==='string'){
   // Classify only the interface being called. No arguments or command text enter the view.
   const key=/\btools\.(\w+)\s*\(/.exec(it.input.slice(0,1200))?.[1];
   if(key){
    const operation={apply_patch:'更新文件',view_image:'查看图片',exec_command:'执行命令',write_stdin:'检查执行结果',web__run:'检索资料',image_gen__imagegen:'生成图片'};
    if(Object.hasOwn(operation,key))label=operation[key];
   }
  }
  if(q.kind!=='wait')q.step=label;
  q.at=d;return;
 }
 const action={command_execution:'执行命令',file_change:'更新文件',web_search:'检索资料',mcp_tool_call:'调用工具',sub_agent_activity:'协同处理',image_generation:'生成图片',function_call:'处理任务',custom_tool_call:'处理任务'};
 if(Object.hasOwn(action,k)){q.at=d;if(q.kind!=='wait')q.step=action[k]}
 if(k==='token_count'&&q.kind==='work')q.at=d;
}
// Never persist raw logs. Retain only an incomplete tail and bounded public progress per file.
function parseLine(s,line){
 if(s.skip||line.length>8800000||!line.trim())return;
 const prefix=line.slice(0,290);
 if(/"type"\s*:\s*"(?:token_usage_record|world_state|reasoning|custom_tool_call_output|raw_response_completed|inter_agent_communication_metadata)"/.test(prefix))return;
 try{consume(s,JSON.parse(line));}catch{if(!s.meta)s.bad=true}
}
const cache=new Map();
async function log(f,key,live){
 let s=cache.get(key);
 if(live&&s?.size&&s.size<f.size&&s.prefix!==await f.slice(0,s.head).text())s=null;
 if(!live||!s||s.size>f.size||(s.size===f.size&&s.mod!==f.lastModified)){
  const head=live?Math.min(384,f.size):0;
  s={size:0,rest:'',skip:false,mod:0,meta:false,head,prefix:head?await f.slice(0,head).text():''};cache.set(key,s);
 }
 if(s.skip)return null;
 if(s.size===f.size&&s.mod===f.lastModified)return s.q;
 const reader=f.slice(s.size).stream().getReader(),decoder=s.decoder||new TextDecoder();
 s.decoder=decoder;
 let buff=s.rest,skipLong=!!s.skipLong;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   buff+=decoder.decode(value,{stream:true});let i=0,e;
   while((e=buff.indexOf('\n',i))>=0){
    if(!skipLong)parseLine(s,buff.slice(i,e));skipLong=false;i=e+1;
    if(s.skip){await reader.cancel();return null}
   }
   buff=buff.slice(i);
   if(buff.length>8800000){buff='';skipLong=true}
  }
 }catch(e){cache.delete(key);throw e}
 if(!live)buff+=decoder.decode();
 if(!skipLong&&buff.trim()){
  if(!live){parseLine(s,buff);buff=''}
  else if(buff.trim().endsWith('}')){try{const v=JSON.parse(buff);consume(s,v);buff=''}catch{}}
 }
 s.skipLong=skipLong;
 s.rest=buff;s.size=f.size;s.mod=f.lastModified;
 return s.q;
}
function snapshot(a,src,i){
 if(!a||typeof a!=='object'||(!a.id&&!a.taskId&&!a.name&&!a.title&&!a.task))return null;
 const q=record(clean(String(a.id||a.taskId||a.threadId||src+'#'+i),200));
 q.name=clean(a.name||a.agentName||a.nickname,100);q.title=clean(a.title||a.task||a.prompt,420);
 q.sub=!!(a.parentId||a.parentThreadId||a.subagent||a.isSubagent||a.agentPath||a.state);
 q.parent=clean(a.parentId||a.parentThreadId,200);q.project=clean(a.projectName||a.project,120);q.turn=clean(a.turnId,150);
 for(const item of (Array.isArray(a.history)?a.history:[]).slice(-20))add(q,message(item),stamp(item?.at||item?.time));
 add(q,a.text||a.lastMessage,stamp(a.updatedAt));
 q.at=stamp(a.updatedAt||a.at)||q.progress.at(-1)?.at||0;
 let raw=norm(a.state||a.status);
 q.kind=['working','running','active','spawning','recalled','in_progress'].includes(raw)?'work':
 ['waiting','blocked','needs_input','waiting_for_input','awaiting_approval'].includes(raw)?'wait':
 ['completed','done','resting','delivering','complete','success'].includes(raw)?'done':
 ['failed','idle','error','failed_idle','cancelled','aborted','stopped','interrupted'].includes(raw)?'stop':'unknown';
 if(q.kind==='done')finish(q,q.at,a.reply||a.result||a.text);
 return q
}
if(typeof module!=='undefined'&&module.exports){module.exports={parseLine,consume,stamp}}else self.onmessage=async e=>{
 const {files,live}=e.data;const byId=new Map(),keep=new Set();let failed=0,excluded=0;
 const insert=q=>{if(!q)return;const old=byId.get(q.id);if(!old||old.at<=q.at)byId.set(q.id,q)};
 for(const file of files){
  const key=file.webkitRelativePath||file.name;keep.add(key);
  try{
   if(file.name.toLowerCase().endsWith('.json')){
    if(file.size>25000000)throw Error();
    const src=JSON.parse(await file.text());
    const data=Array.isArray(src)?src:src.tasks||src.agents;
    if(!Array.isArray(data))throw Error();
    for(let i=0;i<Math.min(250,data.length);i++){
     const item=snapshot(data[i],file.name,i);if(item)insert(item);else failed++;
    }
    if(data.length>250)failed+=data.length-250;
   }else{
    const q=await log(file,key,live);
    if(!q){if(cache.get(key)?.skip)excluded++;else failed++}else insert(q)
   }
  }catch{failed++}
 }
 for(const key of cache.keys())if(!keep.has(key))cache.delete(key);
 const now=Date.now();const list=[...byId.values()].slice(0,250).map(q=>q.kind==='work'&&q.at&&now-q.at>900000?{...q,kind:'unknown',step:'超过 15 分钟没有新活动'}:q);
 self.postMessage({list,failed,excluded,limited:byId.size>250});
};
