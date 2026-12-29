// Each screen and chair is anchored to the illustrated studio, in image pixels.
const geometry=[
 [453,338,449,457,182,103, 248,354,656,354,666,486,214,486],
 [1056,338,1055,457,182,103, 856,354,1245,354,1281,486,836,486],
 [445,660,440,795,198,116, 204,669,651,669,663,829,165,829],
 [1072,660,1074,795,198,116, 856,669,1300,669,1337,829,837,829]
];
const codes=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001010010010','111101111101111','111101111001111','010101111101101'];
function idArt(n){
 const str=seatName(n);
 return art(str.length*5-2,7,(b,p)=>{
  [...str].forEach((ch,i)=>[...codes[ch==='A'?10:Number(ch)]].forEach((k,j)=>{if(k==='1')b(i*5+j%3,1+Math.floor(j/3),1,1,'currentColor')}));
 })
}
function avatar(id,pose='back'){
 let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))>>>0;
 const [c,light,dark]=[['#ffb435','#ffe08a','#b95c30'],['#598dda','#9ae5ff','#2b4b98'],['#bc8dda','#f7c2e9','#824e95'],['#3ba794','#86e8ca','#17636c'],['#d9694d','#ffc074','#983b43']][h%5];
 const [hair,shine]=[['#382c40','#64516a'],['#713a30','#ae6746'],['#24324a','#414e69'],['#844226','#c58042']][(h>>>3)%4],edge='#161931';
 return art(50,pose==='walk'?58:36,(b,p)=>{
  if(pose==='walk'){
   b(17,35,16,19,edge);b(19,37,5,14,'#405277');b(27,37,4,12,'#405277');
   b(16,51,9,5,edge);b(25,51,12,5,edge);b(18,51,6,3,'#f9f3ec');b(27,51,8,3,'#f9f3ec')
  }
  p('M16 20h18v2h4v3h3v4h2v8H7v-8h2v-4h3v-3h4z',edge);
  b(16,23,18,13,c);b(13,25,5,10,c);b(10,28,6,7,c);b(33,25,5,10,c);b(37,28,3,7,c);b(12,28,3,3,light);b(34,25,3,3,light);
  b(16,26,18,4,dark);b(19,29,12,3,dark);b(18,25,14,3,light);
  p('M17 0h16v2h4v2h2v3h2v13h-3v4h-5v2H17v-2h-5v-4H9V7h2V4h3V2h3z',edge);
  b(17,2,16,22,hair);b(14,4,22,18,hair);b(11,8,28,11,hair);b(13,6,24,15,hair);b(14,7,7,3,shine);b(17,4,10,3,shine);b(28,7,7,2,shine);b(21,9,3,2,shine);
  if(pose!=='back'){
   b(15,12,21,9,'#ffc08c');b(18,21,15,3,'#f1946d');b(17,13,17,9,'#ffce9e');b(17,11,4,4,hair);b(25,10,3,3,hair);b(19,16,2,4,edge);b(30,16,2,4,edge);b(24,21,4,1,edge);b(32,20,3,1,'#ef8778');b(16,20,3,1,'#ef8778');
  }else{
   b(12,19,26,2,hair);b(15,21,4,3,hair);b(33,20,3,4,hair);
   if(h%3===0){b(21,14,9,6,dark);b(22,16,7,11,hair);b(20,19,3,5,hair);b(23,17,3,7,shine)}
  }
  if(pose==='walk'){b(21,28,18,15,edge);b(23,28,14,13,'#fff2c8');b(24,31,10,1,'#8fb0cb');b(24,34,8,1,'#8fb0cb');b(19,34,5,4,'#ffbc81')}
 })
}
function seatName(i){return officePlan.seats[i]?.code||''}
// A filtered list can put a child at A01. Use the session metadata, never the seat index.
function isSupervisor(t){
 return t?.sub===false&&!t.parent&&!!(feed?.live||feed?.codexLogs);
}
const supervisorMark='<svg aria-hidden="true" viewBox="0 0 13 10" shape-rendering="crispEdges"><path fill="currentColor" d="M0 1h2v2h2V2h1V1h1V0h1v1h1v1h1v1h2V1h2v3h-1v3H1V4H0zM1 8h11v2H1z"/><path fill="#fff2a7" d="M6 4h1v2H6z"/></svg>';
const leadCenter=[760,273];
function taskBubble(t,x,y,extra=''){
 if(!t||!prefs.bubbles)return '';
 const on=t.kind==='work'||t.kind==='wait';
 const title=feed?.live&&t.sub&&!t.title?(t.name||shortID(t))+' · '+(on?t.step||words[t.kind]:words[t.kind]):t.title||t.agentPath?.split("/").pop()||t.name||shortID(t);
 return '<span class="speech '+extra+'" style="left:'+x/1536*100+'%;bottom:'+(1-y/1024)*100+'%"><em></em><b>'+esc(title)+'</b></span>';
}
function drawSupervisor(index,t,mode){
 const s=t?.kind||'empty',active=index===selected;
 const label=seatName(index)+' · 主管工位 · '+(t?words[s]+' · '+taskName(t):'空闲');
 const display='<span class="supervisorPlate" aria-hidden="true">'+supervisorMark+'主管工位</span>';
 const sprite=coord(560,126,400,312);
 let visual='<span class="leadFurniture chair" style="'+sprite+'">'+supervisorChair+'</span>';
 if(t&&(s==='work'||s==='wait'||mode==='out')){
  visual+='<span class="occupant '+(mode||'')+'" style="'+coord(680,130,160,115.2)+'">'+avatar(t.id,'face')+'</span>';
 }
 visual+='<span class="leadFurniture front" style="'+sprite+'">'+supervisorTable+'</span>';
 visual+=taskBubble(t,760,112,'leadSpeech');
 if(t&&mode==='out'&&prefs.motion){
  visual+='<span class="runner" style="'+coord(706,330,108,125)+';--dx:0cqw;--dy:32cqw">'+avatar(t.id,'walk')+'</span>';
 }
 return '<div class="workspot leadSeat '+(active?'chosen':'')+'" data-state="'+s+'">'+visual+
  '<button class="hit" data-seat="'+index+'" data-position="supervisor" aria-pressed="'+active+'" aria-label="'+esc(label)+'" style="'+coord(564,122,392,296)+'">'+display+'</button></div>';
}
function coord(x,y,w,h){return 'left:'+100*x/1536+'%;top:'+100*y/1024+'%;width:'+100*w/1536+'%;height:'+100*h/1024+'%'}
function drawDesk(j,index,t,mode,hasLead){
 const [cx,cy,x,y,w,h,...pt]=geometry[j], label=seatName(index),s=t?.kind||'empty',x0=hasLead&&j===1?961:pt[6]-4,y0=cy-h/2-6,bw=(hasLead&&j===0?556:pt[4]+4)-x0,bh=y+101-y0;
 const on=t&&(s==='work'||s==='wait'), active=index===selected;
 let graphic='<span class="monitor" style="'+coord(cx-w/2,cy-h/2,w,h)+'"><span class="digits">'+idArt(index)+'</span></span>';
 if(on||mode==='out'){
  const size=j<2?176:200;
  graphic+='<span class="occupant '+(mode||'')+'" style="'+coord(x-size/2,y-size*.72+2,size,size*.72)+'">'+avatar(t.id)+'</span>';
 }
 const offset=hasLead&&j<2;
 graphic+=taskBubble(t,cx,cy-h/2-12,offset?(j===0?'nearLeft':'nearRight'):'');
 if(t&&mode==='out'&&prefs.motion){
  graphic+='<span class="runner" style="'+coord(x-56,y-40,112,130)+';--dx:'+(j%2?-19:20)+'cqw;--dy:'+(j<2?34:13)+'cqw">'+avatar(t.id,'walk')+'</span>';
 }
 const pts=Array.from({length:4},(_,n)=>pt[2*n]+','+pt[2*n+1]).join(' ');
 graphic+='<svg aria-hidden="true" class="outlineDesk" viewBox="0 0 1536 1024"><polygon points="'+pts+'"/></svg>';
 const title=label+' · '+(t?words[s]+' · '+(t.title||t.name||shortID(t)):'空闲工位');
 return '<div class="workspot regularSeat '+(active?'chosen':'')+'" data-state="'+s+'">'+graphic+
  '<button class="hit" data-seat="'+index+'" data-position="'+j+'" style="'+coord(x0,y0,bw,bh)+'" aria-label="'+esc(title)+'" aria-pressed="'+active+'"></button></div>';
}
function fillSeats(transitions=new Map()){
 const {floors}=officePlan, {boss,desks}=floors[currentFloor];
 const was=document.activeElement?.dataset?.seat;
 const head=boss===null?'':drawSupervisor(boss,mapping[boss],transitions.get(mapping[boss]?.id));
 const staff=desks.map((index,j)=>drawDesk(j,index,mapping[index],transitions.get(mapping[index]?.id),boss!==null));
 $('slots').innerHTML=head+staff.join('');
 $('pages').hidden=floors.length<=1;
 $('prev').disabled=currentFloor===0;
 $('next').disabled=currentFloor+1>=floors.length;
 $('level').textContent=(currentFloor+1)+' / '+floors.length+' 层';
 $('seatsText').innerHTML=mapping.length?'共 <strong>'+mapping.length+'</strong> 个会话':boss===null?'每层 <strong>4</strong> 个普通工位':'<strong>1</strong> 个主管工位 · <strong>4</strong> 个普通工位';
 if(was!=null)document.querySelector('[data-seat="'+was+'"]')?.focus({preventScroll:true});
}
for(let n=0;n<23;n++){
 let i=document.createElement('i');i.style.cssText='left:'+(10+(n*37)%85)+'%;top:'+(12+(n*23)%80)+'%;animation-delay:-'+(n*3.14%8)+'s;animation-duration:'+(5+n%7)+'s';$('sparkles').append(i)
}
