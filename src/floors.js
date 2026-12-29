// Indices point into the single session list. Empty positions are allocated after it.
// One supervisor can be visible on multiple floors without duplicating that session.
const FLOOR_SIZE=4;
function planDesks(rows,isLead,rootOf,reserve=false){
 const floors=[],seats=[],teams=new Map();
 let vacancy=rows.length,leadNumber=0;
 const key=(prefix,number)=>prefix+String(number).padStart(2,'0');
 rows.forEach((t,index)=>{
  if(isLead(t))teams.set(t.id,{boss:index,staff:[]});
 });
 const unassigned={boss:null,staff:[]};
 rows.forEach((t,index)=>{
  if(teams.has(t.id))return;
  (teams.get(rootOf(t))||unassigned).staff.push(index);
 });
 const ordered=[...teams.values()];
 if(!ordered.length||unassigned.staff.length)ordered.push(unassigned);
 for(const team of ordered){
  // Keep currently working or waiting children ahead of old records.
  const live=i=>['work','wait'].includes(rows[i].kind);
  const staff=team.staff.sort((a,b)=>Number(live(b))-Number(live(a)));
  const boss=team.boss??(reserve?vacancy++:null);
  if(boss!==null)seats[boss]={floor:floors.length,slot:-1,code:key('M',++leadNumber)};
  for(let first=0;first<Math.max(1,staff.length);first+=FLOOR_SIZE){
   const floor=floors.length;
   const desks=Array.from({length:FLOOR_SIZE},(_,slot)=>{
    const i=staff[first+slot]??vacancy++;
    seats[i]={floor,slot,code:key('A',floor*FLOOR_SIZE+slot+1)};
    return i;
   });
   floors.push({boss,desks});
  }
 }
 return {floors,seats};
}
function deskFloor(plan,index,current){
 return plan.floors[current]?.boss===index?current:plan.seats[index]?.floor??0;
}
function deskStep(plan,index,page,key){
 const row=plan.floors[page],item=plan.seats[index];
 if(!item||!row)return index;
 const slot=item.slot;
 if(slot===-1)return key==='ArrowDown'||key==='ArrowLeft'?row.desks[0]:key==='ArrowRight'?row.desks[1]:index;
 if(key==='ArrowUp'&&slot<2&&row.boss!==null)return row.boss;
 const step={ArrowLeft:-1,ArrowRight:1,ArrowDown:2,ArrowUp:-2}[key];
 const to=page*FLOOR_SIZE+slot+step;
 return plan.floors[Math.floor(to/FLOOR_SIZE)]?.desks[to%FLOOR_SIZE]??index;
}
if(typeof module!=='undefined'&&module.exports)module.exports={planDesks,deskStep,deskFloor};
