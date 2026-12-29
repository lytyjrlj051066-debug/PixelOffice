'use strict';
const assert=require('node:assert/strict');
const {planDesks,deskFloor,deskStep}=require('../src/floors.js');
const main={id:'main',kind:'work'},makeChild=(n,parent='main')=>({id:'worker'+n,parent,kind:'work'});
const layout=(rows,show=true)=>planDesks(rows,t=>!t.parent,t=>t.parent,show);
for(const n of [0,1,3,4,5,8,9,12,39]){
 const rows=[main,...Array.from({length:n},(_,i)=>makeChild(i))];
 const plan=layout(rows);
 assert.equal(plan.floors.length,Math.max(1,Math.ceil(n/4)));
 assert.equal(plan.seats[0].code,'M01');
 const seen=new Set();
 plan.floors.forEach(({boss,desks},k)=>{
  assert.equal(boss,0);assert.equal(desks.length,4);
  assert.equal(deskFloor(plan,0,k),k);
  assert.equal(deskStep(plan,boss,k,'ArrowDown'),desks[0]);
  assert.equal(deskStep(plan,desks[0],k,'ArrowUp'),0);
  desks.forEach((i,j)=>{
   assert(!seen.has(i)&&i!==boss);
   seen.add(i);
   assert.equal(plan.seats[i].code,'A'+String(4*k+j+1).padStart(2,'0'));
   assert.equal(deskFloor(plan,i,0),k);
  });
 });
 assert.equal([...seen].filter(i=>i<rows.length).length,n);
}
const former={...makeChild(0),kind:'done'},pending={...makeChild(4),kind:'wait'};
const active=layout([main,former,makeChild(1),makeChild(2),makeChild(3),pending]);
assert.deepEqual(active.floors[0].desks,[2,3,4,5]);
assert.equal(active.floors[1].desks[0],1);
assert.equal(deskStep(active,5,0,'ArrowRight'),1);
assert.equal(deskStep(active,1,1,'ArrowLeft'),5);
const mixed=layout([makeChild(1,'other'),main,{id:'other'},makeChild(2)]);
assert.deepEqual(mixed.floors.map(f=>[f.boss,f.desks[0]]),[[1,3],[2,0]]);
assert.equal(mixed.seats[2].code,'M02');
const kids=layout([makeChild(7),makeChild(8)],false);
assert.equal(kids.floors[0].boss,null);assert.equal(kids.seats[0].code,'A01');
const blank=layout([]);
assert.equal(blank.floors.length,1);assert.equal(blank.seats.length,5);
console.log('PASS · reserved desk, separate numbering, overflow to 10 floors, active-first, grouping, keyboard navigation, empty and children-only');
