'use strict';
const $=s=>document.getElementById(s), qa=(s,p=document)=>[...p.querySelectorAll(s)];
const paths={
 palette:'M12 2a10 10 0 1 0 0 20h1a2 2 0 0 0 1.5-3.4l-.3-.4A1.9 1.9 0 0 1 15.6 15H18a4 4 0 0 0 4-4 10 10 0 0 0-10-9ZM7 13h.2M8 8.6h.2M12.5 6.5h.2M17 9.4h.2',
 tick:'m5 12 4 4L19 6',
 eye:'M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 tune:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 office:'M3 21V5h11v16m0-13h7v13M1.5 21h21M6.5 9H7m3 0h.5m-4 4H7m3 0h.5M7 21v-4h3v4m7-9h1m-1 4h1',
 list:'M9 5h12M9 12h12M9 19h12M3 5l1 1 2-2M3 12l1 1 2-2M3 19l1 1 2-2',
 tray:'M3 14 6 4h12l3 10v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5Zm0 0h5l2 3h4l2-3h5M9 8h6m-7 3h8',
 muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
 sound:'M3 9h4l5-4v14l-5-4H3zM15.5 8.5a5 5 0 0 1 0 7M18.5 5a10 10 0 0 1 0 14',
 settings:'M9 4l.8-2h4.4l.8 2 2.3 1.4 2.3-.2 2 3.6-1.3 1.8v2.8l1.3 1.8-2 3.6-2.3-.2L15 20l-.8 2H9.8L9 20l-2.3-1.4-2.3.2-2-3.6 1.3-1.8v-2.8L2.4 8.8l2-3.6 2.3.2ZM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0Z',
 plug:'m15 2-4 4m11 3-4 4M9 5l10 10M10 6l-4 4a5.65 5.65 0 0 0 8 8l4-4M6 18l-4 4',
 expand:'M9 3H3v6m18 0V3h-6M3 15v6h6m6 0h6v-6',
 shrink:'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
 desk:'M2 14h20m-18 0v7m16-7v7M5 3h14v8H5zm7 8v3m3 3h3',
 left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',down:'m6 9 6 6 6-6',
 target:'M12 2v4m10 6h-4m-6 10v-4M2 12h4m14 0a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM11 12h2',
 chart:'M4 19v-5h3v5zm6 0V5h3v14zm6 0V9h3v10z',
 monitor:'M3.5 4h17L22 5.5v10L20.5 17h-17L2 15.5v-10ZM8 21h8m-4-4v4',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 info:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM12 11v5m0-9v.4',
 refresh:'M20.5 10A8.5 8.5 0 1 0 20 16m.5-12v6h-6',
 folder:'M3 5h6l2 2h10v3M2 6v13h17l3-9H5l-3 9',
 file:'M5 2h9l5 5v15H5zm9 0v6h5M9 12h6m-6 4h6',
 x:'m6 6 12 12m0-12L6 18',
 copy:'M8 8h12v13H8ZM15 4V2H3v13h2',
 shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zm-4 9 3 3 5-5',
 arrow:'M3 12h18m-7-7 7 7-7 7',
 focus:'M4 4h16v12H4zM8 20h8m-4-4v4m-4-10 2 2 5-5',
 pin:'M12 21s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12zm2.5-12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z'
};
const ico=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
qa('[data-i]').forEach(i=>i.innerHTML=ico(i.dataset.i));
function art(w,h,paint){
 let data='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" shape-rendering="crispEdges" aria-hidden="true">';
 const box=(x,y,a,b,c)=>{data+='<path fill="'+c+'" d="M'+x+' '+y+'h'+a+'v'+b+'h-'+a+'z"/>'};
 const line=(p,c)=>{data+='<path d="'+p+'" fill="'+c+'"/>'};
 paint(box,line);return data+'</svg>';
}
const computer=art(30,26,(b,p)=>{
 p('M5 1h20v2h2v16H3V3h2z','#8debd4');b(5,1,18,2,'#e7ffeb');b(3,3,2,14,'#caffea');b(25,4,2,15,'#3993a4');b(5,17,20,2,'#4fc1b2');
 b(6,4,18,12,'#0c2842');b(8,5,14,1,'#23526b');b(10,8,2,3,'#71fadb');b(18,8,2,3,'#71fadb');b(13,12,4,1,'#71fadb');
 b(11,19,8,2,'#4587a0');b(3,21,24,3,'#a9ddf6');b(1,23,28,2,'#64a0c5');b(5,22,13,1,'#295578');b(22,22,2,1,'#ffbb69');
});
$('logo').innerHTML=computer;
$('sun').innerHTML=art(22,22,(b,p)=>{
 p('M8 5h6v2h2v2h1v5h-2v2H7v-2H5V8h3z','#ffce54');b(8,7,5,6,'#fff17d');b(7,8,2,3,'#fffec0');
 for(let [x,y,w,h] of [[10,0,2,3],[10,18,2,3],[0,10,3,2],[19,10,3,2],[3,3,2,2],[16,3,2,2],[3,16,2,2],[16,16,2,2]])b(x,y,w,h,'#ffda66')
});
function statusArt(st){return art(24,24,(b,p)=>{
 if(st=='work'){
 p('M3 3h18v2h2v13H1V5h2z','#71e7bd');b(3,5,18,11,'#17445a');b(9,18,6,2,'#55b4ac');b(5,20,14,2,'#8df3cb');b(3,3,16,1,'#d4ffec');
 for(let [x,y] of [[6,7],[8,9],[6,11]])b(x,y,2,2,'#b3ffcc');b(12,12,5,1,'#74e9b6')
 }else if(st=='wait'){
 b(4,1,16,3,'#ffc36b');b(4,20,16,3,'#db8d49');b(4,20,16,1,'#ffdf8d');
 p('M6 4h12v4h-2v2h-2v4h2v2h2v4H6v-4h2v-2h2v-4H8V8H6z','#ffe9b2');b(8,4,8,3,'#795846');b(9,7,6,2,'#ffb336');b(11,9,2,7,'#ed922e');b(9,16,6,2,'#ffbf43');b(8,18,8,2,'#ed9935')
 }else if(st=='done'){
 p('M5 2h14v2h2v2h2v12h-2v2h-2v2H5v-2H3v-2H1V6h2V4h2z','#5897ed');b(5,2,14,2,'#b1dcff');b(3,6,18,11,'#78b7ff');
 p('M5 11h3v2h2v2h1v-2h2v-2h2V9h2V7h3v3h-2v2h-2v2h-2v2h-2v2H9v-2H7v-2H5z','#f3fcff')
 }else{
 p('M7 2h10v2h3v3h2v10h-2v3h-3v2H7v-2H4v-3H2V7h2V4h3z','#d76573');b(5,5,14,14,'#fb8b88');b(7,2,10,2,'#ffbbac');
 b(11,6,3,8,'#612d4c');b(11,16,3,2,'#612d4c')
 }
})}
function idleArt(){return art(118,64,(b,p)=>{
 b(6,56,106,2,'#293f5b');b(12,58,93,1,'#203450');b(17,61,17,1,'#253c58');b(74,61,19,1,'#253c58');
 for(const [x,y,c] of [[10,21,'#5a839d'],[97,12,'#ffcc7e'],[30,10,'#5980a7'],[110,33,'#7399c2'],[21,5,'#3c557a']]){b(x,y,1,5,c);b(x-2,y+2,5,1,c)}
 p('M38 13h37v2h3v2h2v27h-2v3H34V16h2v-1h2z','#0e172c');
 b(36,15,39,30,'#83a9ca');b(38,13,35,2,'#c6d9e8');b(35,17,40,23,'#bdd5e6');b(75,17,3,26,'#507599');b(36,17,1,22,'#edf9ff');
 b(39,17,33,22,'#101f37');b(41,19,29,18,'#25516b');b(42,20,27,16,'#1e415c');b(43,20,13,1,'#437089');
 b(46,27,5,2,'#81edd0');b(60,27,5,2,'#81edd0');b(54,31,3,1,'#81edd0');b(36,40,39,2,'#a1c2db');b(67,42,4,2,'#77ffca');b(49,45,14,5,'#5986ad');b(44,49,24,2,'#9ec4df');
 b(35,52,40,3,'#7c9ebf');b(33,54,44,2,'#426887');for(let i=0;i<9;i++)b(37+4*i,52,3,1,'#dce7f3');
 b(22,34,2,13,'#3d9c88');b(17,28,5,8,'#55c59a');b(19,25,4,8,'#9ce19a');b(21,30,3,6,'#58b77b');b(12,36,8,5,'#489b7c');b(10,34,7,5,'#6fe2b2');b(17,39,5,3,'#489b7c');b(24,34,6,6,'#4b9e71');b(27,31,5,6,'#92d590');b(29,30,4,3,'#c4ec95');
 b(16,45,13,11,'#d88252');b(14,44,17,4,'#f5aa64');b(16,44,13,1,'#ffdf8c');b(17,48,5,6,'#ffaf6d');b(26,48,3,8,'#b5674e');
 b(82,52,18,4,'#4672a9');b(82,52,14,2,'#aec7dd');b(84,49,19,3,'#d68262');b(85,50,15,1,'#ffe2af');
 b(98,40,5,7,'#7797af');b(98,42,3,3,'#183047');b(87,38,12,10,'#a2bdce');b(88,39,7,8,'#f5eded');b(88,38,10,1,'#755243');b(88,48,9,1,'#7490a8');
 p('M80 7h7v2h-2v2h-2v2h4v2h-7v-2h1v-2h2V9h-3zM88 0h5v2h-1v2h-1v1h3v1h-6V4h2V2h-2z','#87c7df');
})}
