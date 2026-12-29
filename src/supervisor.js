// New furniture uses the same pixel grid as the avatars. The original four desks
// stay in the room bitmap. This station is an independent interactive foreground.
const supervisorChair=art(100,78,(b,p)=>{
 const edge='#291c2c';
 // Pedestal, walnut arms, backrest and gold piping.
 b(44,43,12,30,edge);b(47,44,6,27,'#684335');
 p('M29 73h12v-2h19v2h11v3H29z',edge);
 p('M31 38V12h2V8h3V6h4V4h20v2h4v2h3v4h2v26z',edge);
 p('M33 36V13h2V9h3V8h4V6h16v2h4v1h3v4h2v23z','#c48745');
 p('M35 36V14h2v-3h4V9h18v2h4v3h2v22z','#803c39');
 b(40,10,20,23,'#ad5741');b(43,11,12,11,'#ca7351');
 b(37,14,2,15,'#f2a568');b(61,14,2,14,'#6e3441');
 b(28,28,8,8,edge);b(64,28,8,8,edge);b(29,29,6,2,'#ffb857');b(65,29,6,2,'#ef9952');
});
// Stagger the two ends behind the front desks so the perspective stays legible.
const supervisorTable=art(100,78,(b,p)=>{
 const edge='#301e2b';
 p('M25 66h49v8h-3v2H28v-2h-3z','#45263855');
 for(const x of [23,69]){
  b(x,46,8,27,edge);b(x+1,47,6,25,'#874028');b(x+2,50,3,19,'#bf6937');b(x+1,68,6,2,'#ffbc58');
 }
 b(9,39,82,19,edge);b(10,41,80,16,'#a84e2c');
 b(24,48,52,19,edge);b(25,49,50,17,'#9d4c31');b(27,51,46,13,'#c36c3b');
 b(27,51,46,1,'#f5914c');b(28,63,44,1,'#8d422a');
 b(29,53,42,9,'#8f442c');b(30,54,40,7,'#a15030');
 for(const x of [10,77]){
  b(x,45,13,10,'#783929');b(x+1,46,11,8,'#ce733e');b(x+1,46,11,1,'#ffc365');
  b(x+4,49,6,2,edge);b(x+4,49,5,1,'#ffda82');
 }
 p('M8 27h84v3h1v3h1v3h1v3h1v6H4v-6h1v-3h1v-3h1v-3h1z',edge);
 p('M9 28h82v3h1v3h1v3h1v3H6v-3h1v-3h1v-3h1z','#f6ae5e');
 b(10,28,80,1,'#fff3bc');b(8,33,84,1,'#e79951');b(7,37,86,1,'#ef9b4d');
 p('M18 29h9L16 39H7zM32 29h5L26 39h-5zM71 29h13L73 39H60z','#ffdc8b');
 b(5,40,90,4,'#ae512d');b(5,40,90,1,'#ffe28a');b(6,41,88,2,'#e88944');
 b(9,41,16,1,'#ffb753');b(71,41,8,1,'#ffb75a');b(24,45,52,2,'#6e3228');
 // Desk mat, notes, pen and an open laptop.
 p('M33 30h34l3 9H30z','#87432b');p('M34 30h32l2 8H32z','#33616a');
 b(35,32,18,5,'#d0d9ce');b(36,32,16,1,'#ffffff');b(37,34,12,1,'#6e8a93');
 b(58,32,12,5,'#faeac3');b(59,32,8,1,'#fffdef');b(60,34,7,1,'#91aaba');
 p('M61 36l8-5h2l-8 5z','#3e4164');
 b(14,36,22,2,'#a3613d');b(15,21,21,15,edge);b(16,22,19,13,'#50607b');
 b(16,22,19,1,'#9baac0');b(17,23,1,11,'#71879f');
 b(14,35,24,2,edge);b(15,35,22,1,'#ccd1dc');
 b(23,27,5,3,'#a2f9df');b(24,26,3,1,'#8de1d7');b(24,28,3,1,'#397174');
 // Terracotta planter and leaves.
 b(76,35,11,2,'#b16e3d');b(77,29,9,7,edge);b(78,31,7,4,'#df7340');b(78,31,2,4,'#ffb05e');
 b(76,28,11,3,edge);b(77,29,9,1,'#ffd378');
 p('M79 29v-2h-3v-2h-2v-4h4v1h2v-5h4v6h2v-3h4v5h-3v2h-3v2z','#16503f');
 p('M80 28v-3h-3v-2h2v1h2v-6h2v7h2v-2h3v2h-3v2h-2v1z','#6daf39');
 b(81,18,2,3,'#d9ef61');b(86,21,3,2,'#aad957');b(75,22,3,1,'#cee86a');
});
