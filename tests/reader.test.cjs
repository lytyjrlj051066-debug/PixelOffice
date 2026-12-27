'use strict';
// Structural records only. Test data stays in memory and never enters the build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const make = () => {
  let answer;
  const self = {postMessage: data => { answer = structuredClone(data); }};
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/reader.js'), 'utf8'), {
    self, TextDecoder
  });
  return async (files, live = false) => {
    await self.onmessage({data: {files, live}});
    return answer;
  };
};
let mod = 100;
const file = (value, name = 'rollout-1.jsonl') =>
  new File([value], name, {lastModified: mod++});
const now = Date.now();
const line = (type, data = {}, at = now, outer = 'event_msg') =>
  JSON.stringify({timestamp: new Date(at).toISOString(), type: outer, payload: {type, ...data}}) + '\n';
const meta = (id, data = {}) => line('session_meta', {id, ...data}, now, 'session_meta');
const start = (turn_id, at = now) => line('task_started', {turn_id, started_at: at / 1000}, at);
const done = turn_id => line('task_complete', {turn_id, last_agent_message:'OK'});
(async () => {
  const read = make();
  const turn = meta('1') + start('1') + line('item_completed',
    {item:{type:'UserMessage', content:[{type:'Text', text:'001'}]}}) +
    line('item_completed', {item:{type:'Reasoning', raw_content:['NOT_FOR_DISPLAY']}}) +
    line('command_execution', {command:'NOT_FOR_DISPLAY'}) +
    line('agent_message', {message:'进度'});
  const a = await read([file(turn)]);
  assert.equal(a.list[0].kind,'work');
  assert.equal(a.list[0].title,'001');
  assert(!JSON.stringify(a).includes('NOT_FOR_DISPLAY'));
  assert.equal(a.list[0].progress[0].msg, '进度');
  const b = await read([file(turn + line('exec_approval_request'))]);
  assert.equal(b.list[0].kind,'wait');
  const c = await read([file(turn + done('1') + done('1'))]);
  assert.equal(c.list[0].history.length,1);
  assert.equal(c.list[0].kind,'done');
  const d = await read([file(meta('1') + start('2') + line('turn_aborted') + done('2'))]);
  assert.equal(d.list[0].kind,'stop');
  assert.equal(d.list[0].history.length,0);
  const old = await read([file(meta('1') + start('3',now-1000000))]);
  assert.equal(old.list[0].kind,'unknown');
  const inherited = meta('2',{source:{subagent:{thread_spawn:{parent_thread_id:'1'}}}}) +
    meta('1') + start('p',now-90000) + done('p') + start('child') + done('child');
  const fork = await read([file(inherited)]);
  assert.equal(fork.list[0].id,'2');
  assert.equal(fork.list[0].history.length,1);
  const guardian = await read([file(meta('3',{thread_source:'guardian_review'}))]);
  assert.equal(guardian.excluded,1);
  const bad = await read([file('{"who":'),file('!','corrupt.json')]);
  assert.equal(bad.failed,2);
  const pending = make(), bytes = Buffer.from(turn + done('1'));
  const split = bytes.indexOf(Buffer.from('进度')) + 1;
  const half = await pending([file(bytes.subarray(0,split))],true);
  assert.equal(half.list[0].kind,'work');
  const full = await pending([file(bytes)],true);
  assert.equal(full.list[0].progress.at(-1).msg,'进度');
  assert.equal(full.list[0].kind,'done');
  const snapshots = await read([
    file(JSON.stringify({tasks:[{id:'4',status:'working'}]}),'w.json'),
    file(JSON.stringify({agents:[{id:'5',state:'completed',history:['1','2']}]}),'p.json')
  ]);
  assert.equal(snapshots.list.length,2);
  assert.equal(snapshots.list[0].kind,'work');
  assert.equal(snapshots.list[1].history[0].reply,'2');
  const many = Array.from({length:19},(_,i)=>start(String(i))+done(String(i))).join('');
  const existing=await read([file(meta('1')+many)]);
  assert.equal(existing.list[0].history.length,16);
  assert.equal(existing.list[0].history.at(-1).key,'1::18');
  const count = await read([]);
  assert.equal(count.list.length,0);
  console.log('PASS · events, privacy, state transitions, forks, split UTF-8, snapshots and limits');
})().catch(err => {console.error(err);process.exitCode=1});
