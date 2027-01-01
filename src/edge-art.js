// Local previews for desktop compact windows. Only named designs and bounded numbers.
const edgeArt=(()=>{
const models=[
 {key:'peek',name:'探头小终端',width:48,height:72,accent:'#61f6d4',note:'小手扒住屏幕，探头看进度'},
 {key:'bay',name:'机甲停靠舱',width:44,height:78,accent:'#ffba4b',note:'切角护甲与机甲座舱呼应'},
 {key:'moon',name:'半月舷窗',width:40,height:58,accent:'#82eeff',note:'青色光环嵌入屏幕边缘'},
 {key:'cat',name:'像素猫爪',width:48,height:74,accent:'#ffa6bc',note:'猫耳、肉垫和会变的表情'},
 {key:'rail',name:'金色拉环',width:24,height:70,accent:'#ffca57',note:'只露出人数和任务状态'},
 {key:'arcade',name:'掌上街机',width:42,height:76,accent:'#c8abff',note:'透明紫外壳与像素方向键'},
 {key:'shelf',name:'迷你工位',width:64,height:60,accent:'#ffb779',note:'把办公室的一角搬到屏幕边'},
 {key:'rocket',name:'火箭信使',width:62,height:56,accent:'#ff918a',note:'船舷显示人数，尾焰标记状态'}
];
const modes=[
 {name:'进行中',ink:'#5bf3d5',deep:'#0a4144'},
 {name:'待确认',ink:'#ffcf62',deep:'#5b3204'},
 {name:'已完成',ink:'#94c6ff',deep:'#122b61'},
 {name:'已中断',ink:'#ff858c',deep:'#591734'},
 {name:'空闲',ink:'#c9d8e7',deep:'#273b50'}
];
const frameArt=(k,side,n,s=0,variant=false)=>{
 k=Number.isInteger(k)&&models[k]?k:1;s=Number.isInteger(s)&&modes[s]?s:0;n=Number.isInteger(n)?Math.max(0,Math.min(n,99)):0;
 const obj=models[k], W=variant?60:obj.width,H=variant?60:obj.height,left=side==='left';
 const c=modes[s],key='ed'+(++artSeq),K='#08152c',D='#173554',B='#306388',T='#55eed1',A='#a6fff0',L='#eefffc',Y='#ffbf43',O='#bf602c',P='#ff8a91';
 const parts=[],add=v=>parts.push(v);
 function group(x=0,y=0,scale=1,rot=0){add('<g transform="translate('+x+' '+y+') scale('+scale+') rotate('+rot+')">')}
 function end(){add('</g>')}
 function reverse(mid){add('<g'+(left?' transform="translate('+(mid*2)+' 0) scale(-1 1)"':'')+'>')}
 function box(x,y,w,h,color,r=0){add('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+color+'"/>')}
 function path(color,d){add('<path fill="'+color+'" d="'+d+'"/>')}
 function circle(x,y,r,color,outline,sw=1){add('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"'+(outline?' stroke="'+outline+'" stroke-width="'+sw+'"':'')+'/>')}
 function poly(color,data){add('<polygon fill="'+color+'" points="'+data+'"/>')}
 function line(color,sw,data){add('<path d="'+data+'" stroke="'+color+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round" fill="none"/>')}
 function grad(id,cols,x=0,y=1){
  add('<defs><linearGradient id="'+key+id+'" x2="'+x+'" y2="'+y+'">'+cols.map((col,i)=>'<stop offset="'+(i/(cols.length-1))+'" stop-color="'+col+'"/>').join('')+'</linearGradient></defs>');
  return 'url(#'+key+id+')';
 }
 const gold=grad('g',['#fff6b5','#ffd260','#ffac29']),sky=grad('s',['#a0fff5','#54d8d1','#27719b'],.35,1),slate=grad('d',['#355273','#1b304d','#101f36']),jade=grad('j',['#cbfff0','#64ecc6','#249eaa']);
 function crew(x,y,scale=1,color='#512e0c'){
  group(x,y,scale);
  path(color,'M2 1H7V2H8V6H7V7H2V6H1V2H2ZM2 8H7V9H9V13H0V9H2ZM10 2H14V3H15V6H14V7H10V6H9V3H10ZM10 8H14V9H16V13H11V10H10Z');
  end();
 }
 function digit(x,y,size,val,color='#452400'){
  add('<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+color+'" font-family="Segoe UI,Arial,sans-serif" font-size="'+size+'" font-weight="900" letter-spacing="-.5">'+val+'</text>');
 }
 function badge(x,y,w=34,h=19,metal=false){
  group(x,y);reverse(w/2);
  if(metal){
   poly(K,'3,0 '+w+',0 '+w+','+(h-3)+' '+(w-3)+','+h+' 0,'+h+' 0,3');
   poly(gold,'4,2 '+(w-2)+',2 '+(w-2)+','+(h-4)+' '+(w-4)+','+(h-2)+' 2,'+(h-2)+' 2,4');box(5,2,w-8,1.5,'#fff5ba');
  }else{
   box(0,0,w,h,K,h/2);box(1.8,1.8,w-3.6,h-3.6,gold,h/2);
   box(6,2.5,w-12,1,'#fff8cf',.5);
  }
  const scale=n<10?Math.min(.83,(w-18)/16):Math.min(.7,(w-20)/16);
  crew(4,(h-13*scale)/2-.3,scale);
  const start=4+16*scale-.2;
  digit((start+w-2)/2,h*.5+(n>9?4.2:4.7),n>9?12.2:14,n);
  end();end();
 }
 function glyph(x,y,r,disc=true){
  group(x,y);reverse(0);
  if(disc)circle(0,0,r,c.ink,K,1.8);
  group(0,0,(r-1)/8);
  let fg=disc?c.deep:c.ink;
  if(s===0){
   for(let i=0;i<4;i++){const h=[5,10,13,6][i];box(-5.9+i*3.3,-h/2,2.2,h,fg,1)}
  }else if(s===1){line(fg,3,'M0 -5v6');circle(0,4.8,1.6,fg)}
  else if(s===2)line(fg,2.5,'M-5 0l3.4 3.4L5 -4');
  else if(s===3)line(fg,2.6,'M-4 -4L4 4M4 -4L-4 4');
  else {circle(-4,0,1.4,fg);circle(0,0,1.4,fg);circle(4,0,1.4,fg)}
  end();end();end();
 }
 function face(x,y,scale=1,eye=c.ink){
  group(x,y,scale);
  box(0,0,27,21,K);box(1,1,25,18,'#072639');box(1,1,25,3,'#114256');
  box(2,2,14,1,'#25596b');box(18,2,4,1,'#25596b');
  add('<g class="ee-eyes">');
  for(let a of [5,18]){
   if(s===2)path(eye,'M'+(a-1)+' 13v-4h2v-2h3v2h2v4h-2v-2h-3v2Z');
   else if(s===3)line(eye,2,'M'+a+' 8l4 5m-4 0l4 -5');
   else if(s===4)box(a-1,11,6,2,eye);
   else {box(a,7,4,6,eye);box(a,7,2,2,L)}
  }
  end();
  box(3,14,5,2,P);box(19,14,5,2,P);
  if(s===1){box(12,14,3,4,eye)}
  else if(s===3){box(10,16,7,2,eye);box(12,14,3,2,eye)}
  else if(s===4)box(12,16,4,1,eye);
  else path(eye,'M10 14h2v2h3v-2h2v3h-2v1h-3v-1h-2z');
  end();
 }
 function pc(x,y,z=1,shell=sky){
  group(x,y,z);
  path(K,'M5 0H34V2H37V5H39V27H37V30H34V32H5V30H2V28H0V4H2V2H5Z');
  path(shell,'M5 2H33V4H36V6H37V26H35V29H4V27H2V5H5Z');
  box(5,2,25,2,'#eefff5');box(2,6,2,16,A);box(34,6,2,20,'#248b9d');
  box(4,27,30,2,'#2facc0');box(7,27,14,1,A);
  face(6,5);
  end();
 }
 function glove(x,y,cat=false,mirror=false){
  add('<g transform="translate('+x+' '+y+')'+(mirror?' translate(14 0) scale(-1 1)':'')+'">');
  path(K,'M4 0H12V2H15V4H16V13H14V16H3V14H1V12H0V5H2V2H4Z');
  path(cat?'#ffc6b5':'#89b7cc','M4 2H12V4H14V12H12V14H4V12H2V5H4Z');
  path(cat?'#fff0d9':L,'M4 2H11V4H13V10H4V9H2V5H4Z');
  if(cat){box(4,5,2,2,P);box(7,4,2,3,P);box(10,5,2,2,P);box(6,8,5,4,P,1)}
  else{box(6,3,2,4,'#7dbdcd');box(10,3,1.5,4,'#7dbdcd');box(4,11,7,1,A)}
  end();
 }
 function screw(x,y){
  circle(x,y,2.2,K);circle(x,y,1.3,'#acbecd');line('#475b7a',.8,'M'+(x-.7)+' '+(y+.7)+'l1.4 -1.4');
 }
 function ball(){
  circle(30,29,27.5,sky,K,2);circle(30,29,24.8,slate,K,1.3);
  line('#e3fffc',1.6,'M9 15A26 26 0 0 1 31 3');
  group(13,12,.85);box(13,29,14,6,K);box(14,30,11,4,'#639ab8');box(3,34,35,5,K);box(5,34,31,2,A);box(27,34,5,2,Y);pc(0,0);end();
  path(L,'M9 17h2v2h2v2h-2v2H9v-2H7v-2h2zm34-9h2v3h3v2h-3v3h-2v-3h-3v-2h3z');
  badge(0,41,n>=10?34:31);glyph(50,50,8.5);
 }
 if(left)add('<g transform="translate('+W+' 0) scale(-1 1)">');
 if(variant){ball()}
 else if(k===0){
  // A terminal leaning out, one glove above the screen, one underneath.
  path(K,'M47 13H33V17H29V50H25V57H31V62H48V13Z');
  box(34,17,14,37,'#3598ac');box(40,17,8,35,'#295273');
  box(36,28,8,20,'#8bf6d9');box(34,25,5,24,K);
  path(K,'M11 42H38V57H10V47H8V44Z');box(14,45,20,10,'#226083');box(15,48,8,5,'#4fa6b9');
  box(30,7,18,10,K);box(34,10,14,5,'#39839b');box(32,49,16,11,K);
  line(K,4,'M14 21L11 11');line('#9fdada',1.6,'M14 20L11 11');
  circle(10.5,9,4.5,Y,K,1.9);box(8,7,3,2,'#fff8be');
  add('<g transform="rotate(-9 23 34)">');pc(3,17,1);
  box(1,28,5,11,K,1);box(2.5,29,3,7,'#4cc3bb');end();
  glove(31,3);glove(32,47);
  badge(0,51,35,20);glyph(38.7,42,8.3);
  path(L,'M1 15h2v2h2v2H3v2H1v-2H0v-2h1Z');
 }else if(k===1){
  const m=grad('m',['#b8d4e1','#587594','#2b4665']),v=grad('v',['#fff7b1','#ffb53a','#d46b26']);
  poly(K,'44,0 19,0 10,9 10,15 4,15 0,20 0,56 6,62 10,62 10,69 19,78 44,78');
  poly(m,'44,2 20,2 12,10 12,18 6,18 2,22 2,54 7,59 12,59 12,68 20,76 44,76');
  poly(K,'44,10 19,10 16,13 16,21 6,21 6,55 16,55 16,66 20,69 44,69');
  poly(v,'43,4 21,4 16,9 16,14 20,14 25,9 43,9');
  poly(v,'43,74 21,74 16,69 16,65 21,65 25,69 43,69');
  for(let i=0;i<3;i++){const x=27+5*i;poly(K,x+',5 '+(x+2.7)+',5 '+(x-.3)+',9 '+(x-3)+',9');poly(K,x+',73 '+(x+2.7)+',73 '+(x-.3)+',69 '+(x-3)+',69')}
  poly('#121f34','43,12 30,12 26,16 19,16 13,22 9,22 9,46 43,46');
  box(3,25,4,24,K);box(3,26,2,18,c.ink);box(3,28,1,9,L);
  face(10,21,1.06);box(12,18,12,1.6,'#8daab9');
  box(40,17,4,38,'#66849a');box(42,18,2,37,'#384e6a');
  screw(9,19);screw(9,57);screw(16,11);screw(16,66);
  badge(5,45,36,19,true);glyph(34,14,7.8);
 }else if(k===2){
  circle(31,29,29,sky,K,2.2);circle(31,29,25.8,slate,'#205675',1.1);
  circle(31,29,21.8,'#0b263e','#4e8096',1.3);
  line('#d2fffe',1.5,'M7 17A27 27 0 0 1 30 2');
  line(c.ink,2,'M5.4 23A26 26 0 0 0 6 37');
  face(11,15,.98);box(13,36,22,1.5,'#5e96ac');
  path(L,'M11 10h1.8v2h2v2h-2v2H11v-2H9v-2h2Z');
  badge(0,38,35,20);glyph(32,9,7.8);
 }else if(k===3){
  const cat=grad('f',['#fff1df','#ffc5bc','#eb8495']);
  path(K,'M4 24V7H6V3H10V5H13V8H16V10H26V8H29V5H32V3H37V7H39V23H44V42H40V53H48V65H34V59H13V54H6V48H2V43H0V26H2V24Z');
  path(cat,'M6 27V7H9V9H12V12H16V13H27V11H30V8H33V6H35V9H37V25H40V40H38V48H33V52H12V48H7V44H4V27Z');
  path('#e87796','M8 11H10V14H13V17H8ZM34 10V17H29V14H32V10Z');
  box(15,14,12,2,'#fff3df');box(16,17,2,3,'#f28c83');box(20,16,2,4,'#f28c83');box(24,17,2,3,'#f28c83');
  box(5,21,33,25,K,5);face(8,23);box(5,35,4,1,L);box(3,39,6,1,L);box(34,35,7,1,L);box(34,39,7,1,L);
  glove(32,12,true);glove(32,47,true);glyph(11,48,8);
  badge(11,55,35,19);
 }else if(k===4){
  const dark=grad('rail',['#3e5874','#102039','#244767']);
  path(K,'M24 0H16V2H10V4H6V7H4V12H2V20H0V51H2V58H4V63H6V66H10V68H16V70H24Z');
  path(dark,'M24 2H16V4H10V6H8V9H6V18H4V53H6V61H9V64H12V66H16V68H24Z');
  box(17,3,5,64,'#111e33');box(20,5,2,60,'#52728e');
  box(0,14,23,39,K,10);box(2,16,19,35,gold,8);
  box(4,24,1.2,17,'#fff6b1',1);reverse(11.5);crew(5.3,19.5,.78);digit(11.5,45,n>9?13.5:16,n);end();
  box(9,9,9,1.6,'#83a5b9');box(11,6,7,1.6,'#83a5b9');
  glyph(13,59,8.4);
 }else if(k===5){
  const violet=grad('v',['#ebe1ff','#ad97f3','#7668bc']);
  path(K,'M42 1H10V3H5V5H2V9H0V65H2V69H6V72H13V75H42Z');
  path(violet,'M42 3H10V5H6V7H4V11H2V62H4V67H7V70H15V73H42Z');
  box(4,8,2,52,'#eadfff');box(39,4,3,68,'#6854a5');
  box(7,7,33,28,'#39285f',3);face(10,10);
  box(11,32,13,1,'#a496cf');box(31,32,5,1.4,c.ink);
  path(K,'M10 37h5v5h5v5h-5v5h-5v-5H5v-5h5Z');box(11,38,3,5,'#6475a9');box(6,43,12,1.5,'#7a88bf');
  circle(24,49,3.5,'#ff6d9c',K,1.6);box(22,47,3,1,'#ffd5e5');
  glyph(32,42,8.4);
  badge(4,53,35,19);
 }else if(k===6){
  // Plant, miniature terminal, keyboard, and a wooden shelf holding the team plate.
  const board=grad('b',['#ffd795','#c76533','#763a29']);
  box(48,0,16,60,K);box(51,0,13,60,'#824c36');box(51,0,3,60,'#f6b367');
  box(57,2,2,29,'#572e28');box(60,8,2,16,'#a66136');
  box(21,27,16,7,K);box(25,28,9,5,'#86d1dd');
  pc(12,3,.84);
  path(K,'M4 32V25H1V22H0V14H6V10H12V16H17V23H15V34Z');
  path('#45b87e','M7 24H4V20H2V16H7V21H9V13H11V20H13V18H16V22H12V25H7Z');
  box(2,16,4,2,'#aff76f');box(9,12,2,4,'#c9fa72');box(4,25,11,2,'#ffe4b9');box(5,27,9,6,'#de715b');
  box(45,25,13,9,K);box(47,25,8,7,L);box(47,26,8,2,'#a4603b');box(55,27,2,3,Y);
  box(0,32,64,11,K);box(2,34,62,7,board);box(4,34,60,2,'#ffdb90');box(12,38,18,1,'#975033');
  box(14,42,47,14,K);box(17,42,41,11,'#a75a39');box(19,43,37,3,'#dd8d4d');
  box(6,42,6,10,K);box(7,42,3,7,'#d18d57');
  glyph(51,15,9);badge(16,40,36,20,true);
 }else{
  const enamel=grad('e',['#fffedc','#b4d7eb','#5d92ae']);
  poly(K,'62,19 48,19 43,10 36,5 24,5 26,14 13,17 8,21 2,25 0,30 4,35 12,40 23,42 16,51 25,54 38,50 45,44 51,39 62,39');
  poly('#ec5f50','60,21 45,22 40,12 34,8 27,8 30,18 24,39 20,49 26,51 37,46 46,37 61,37');
  poly('#ffb470','28,8 34,8 40,12 42,19 37,17 33,11 29,11');
  poly(enamel,'3,30 10,23 20,18 35,16 49,22 50,34 38,40 24,41 12,38');
  poly('#fb7a68','3,30 11,22 16,21 13,29 16,37 10,36');
  box(7,28,5,2,'#fff0c7');box(48,17,8,22,K,2);box(50,19,4,17,'#668da5');box(51,20,3,6,L);
  circle(29,26,14.7,sky,K,2);circle(29,26,11.7,'#0b2238','#24618a',1);
  face(20,18.5,.685);
  path(c.ink,'M56 22H62V25H59V28H62V34H56Z');
  glyph(49,11,8);badge(21,36,36,20);
 }
 if(left)end();
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" fill="none" aria-hidden="true" focusable="false">'+parts.join('')+'</svg>';
};
let artSeq=0;
return {models,frameArt};
})();
