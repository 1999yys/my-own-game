// Outdoor coordinates are in world pixels. Walkable cells are 20 pixels apart.
const outdoors = (() => {
  const canvas = $('#field canvas'), ctx = canvas.getContext('2d');
  const W=2600,H=1800, cols=W/20;
  const terrain=document.createElement('canvas');
  terrain.width=W; terrain.height=H;
  let c=terrain.getContext('2d'), seed=47;
  const random=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n);
  const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)};
  const wood='#60392b', gold='#ffda81', red='#b13b28';
  const spots=[
    ['home','郊外家园',420,1380],['river','西凉河',900,1220],
    ['inn','同福客栈',1480,760],['market','灯市街',1940,1060],
    ['school','白马书院',1940,380],['smith','铁匠铺',2260,760]
  ];
  const blocks=[], layers=[];
  function block(x,y,w,h){blocks.push([x-14,y-10,x+w+14,y+h+10])}
  function free(x,y){
    return x>=20&&y>=20&&x<W-20&&y<H-20&&!blocks.some(([l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b);
  }
  function label(x,y,s,bg='#452e22'){
    c.font='bold 16px Microsoft YaHei';c.textAlign='center';
    const w=Math.ceil(c.measureText(s).width)+24;
    box(x-w/2,y-20,w,28,bg);box(x-w/2,y+7,w,2,'#d49b48');
    c.fillStyle='#fff1c4';c.fillText(s,x,y);
  }
  box(0,0,W,H,'#a5b965');
  for(let i=0;i<3800;i++)box(random(W),random(H),random(55)+6,random(22)+3,['#98b461','#afbf69','#a2b563'][i%3]);
  function road(x,y,w,h){
    box(x-6,y-6,w+12,h+12,'#c2b365');box(x,y,w,h,'#e3c584');
    for(let i=0;i<w*h/490;i++)box(x+random(w),y+random(h),random(13)+3,3,i%2?'#cfac70':'#efd59b');
  }
  road(300,1320,1240,120);road(1420,340,120,1050);
  for(const y of [340,710,1010])road(1210,y,1200,110);
  road(1880,320,120,805);road(2200,360,120,740);
  for(let i=0;i<3500;i++){
    const x=random(W),y=random(H);
    if(c.getImageData(x,y,1,1).data[0]>190)continue;
    box(x,y,3,6,'#719847');box(x+4,y+2,3,4,'#789945');
    if(i%6===0)box(x,y-2,5,4,i%12?'#fff3a9':'#f49f75');
  }
  for(const x of [100,640]){
    box(x,880,240,235,'#895731');block(x,880,240,235);
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const a=x+14+i*29,b=898+j*28;
      box(a-8,b,20,8,'#70482e');box(a-7,b-7,15,10,'#52833d');box(a,b-11,10,9,'#bbd65e');
    }
  }
  box(950,0,240,H,'#d9c77e');box(970,0,200,H,'#79c5b1');box(992,0,156,H,'#489c99');
  block(960,0,220,1310);block(960,1450,220,360);
  for(let i=0;i<500;i++)box(980+random(155),random(H),random(28)+5,3,'#95d9c0');
  for(let x=925;x<1210;x+=19){
    box(x,1318,18,124,'#976439');box(x,1322,16,114,'#c88c54');
    for(const y of [1316,1436])box(x,y,20,8,wood);
  }
  for(let x=932;x<1220;x+=55)for(const y of [1310,1432]){
    box(x,y,12,19,wood);box(x,y,12,5,gold);
  }
  function lamp(x,y){
    box(x-2,y,4,47,wood);box(x-10,y+6,20,24,red);box(x-6,y+8,7,18,'#ef6533');
    box(x-9,y+28,18,4,gold);box(x-2,y+32,4,10,'#e59437');
  }
  function house(x,y,name,style=0){
    const roof=['#3e5051','#a16032','#773b30'][style], tile=['#718684','#e6ac50','#b55838'][style];
    block(x-132,y-168,264,168);
    layers.push({y,draw(){
      box(x-150,y-12,300,24,'#82603e60');
      box(x-130,y-115,260,114,wood);box(x-121,y-102,242,90,'#f3d496');
      for(const dx of [-102,55]){
        box(x+dx,y-78,47,48,wood);
        for(let i=0;i<3;i++)for(let j=0;j<3;j++)box(x+dx+5+i*13,y-73+j*13,10,10,'#ffbe60');
      }
      box(x-38,y-80,76,80,wood);box(x-26,y-69,52,69,'#392827');
      for(let i=0;i<3;i++)box(x-42-i*5,y-9+i*6,84+i*10,5,'#b69872');
      for(let i=0;i<9;i++){
        const w=100+i*7;
        box(x-w,y-185+i*10,2*w,12,roof);
        for(let j=-w;j<w-8;j+=13)box(x+j,y-185+i*10,9,7,tile);
      }
      for(const d of [-1,1]){
        box(x+d*148-8,y-122,16,25,roof);
        if(name)lamp(x+43*d,y-99);
      }
      if(name)label(x,y-96,name);
    }});
  }
  for(const [key,name,x,y] of spots)if(key!=='river')house(x,y-40,name,key==='home'?1:key==='inn'?2:0);
  for(const x of [1480,2260])for(const y of [340,1020])house(x,y,'');
  for(const x of [320,650,1590,1930,2300])house(x,1710,'',1);
  for(const x of [1680,2120]){
    block(x-65,957,130,62);
    box(x-65,950,130,66,wood);
    for(let i=0;i<10;i++){
      box(x-65+i*13,931,13,36,i%2?'#f7da94':red);
      box(x-61+i*13,981,10,11,i%3?'#f49333':'#92b447');
    }
  }
  for(const x of [1270,1690]){
    box(x-6,1125,12,107,wood);lamp(x-18,1130);lamp(x+18,1130);
    block(x-6,1210,12,20);
  }
  box(1250,1116,460,16,wood);label(1480,1132,'七 侠 镇');
  for(let i=0;i<530;i++){
    const x=random(W),y=random(H);
    if((x>900&&x<1220)||(y>1270&&y<1530)||(x>1170&&x<2430&&y<1270)||!free(x,y)||Math.hypot(x-900,y-1220)<110)continue;
    block(x-10,y-8,20,14);
    const pink=i%7===0;
    layers.push({y,draw(){
      box(x-29,y-4,68,11,'#495e3844');box(x-7,y-60,14,60,wood);
      for(const [dx,dy,w,h,col] of [[-38,-75,76,53,pink?'#b85e56':'#386644'],[-28,-100,56,64,pink?'#e78b79':'#578638'],[-39,-81,42,34,pink?'#ffb493':'#80a438'],[-20,-107,33,33,pink?'#ffd2a7':'#99ba47']])box(x+dx,y+dy,w,h,col);
    }});
  }
  label(887,1178,'西凉河');
  c=ctx;
  let x=420,y=1380,cx=0,cy=0,path=[],mounted=false,face=1,near;
  const keys=new Set(), active=()=>$('#town').classList.contains('active');
  let timer;
  function notice(s){
    $('#notice').textContent=s;
    clearTimeout(timer);timer=setTimeout(()=>$('#notice').textContent='',3800);
  }
  function go(tx,ty){
    path=[];
    const cell=(a,b)=>Math.round(b/20)*cols+Math.round(a/20);
    let start=cell(x,y);
    const goal=cell(tx,ty);
    // A manual step can stop just outside a wall but round into it.
    const candidates=[start,start+1,start-1,start+cols,start-cols];
    start=candidates.find(n=>free(n%cols*20,Math.floor(n/cols)*20));
    if(start===undefined)return notice('请先走到开阔的地方。');
    const prev=new Map([[start,null]]),queue=[start];
    for(let i=0;i<queue.length&&!prev.has(goal);i++){
      const n=queue[i];
      for(const v of [n+1,n-1,n+cols,n-cols]){
        if(prev.has(v)||!free(v%cols*20,Math.floor(v/cols)*20))continue;
        prev.set(v,n);queue.push(v);
      }
    }
    if(!prev.has(goal))return notice('这里走不通，换块空地试试。');
    for(let n=goal;n!==null;n=prev.get(n))path.push([n%cols*20,Math.floor(n/cols)*20]);
  }
  for(const [,name,a,b] of spots){
    const el=document.createElement('button');
    el.textContent=name;el.onclick=()=>go(a,b);$('#routes').append(el);
  }
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const a=cx+(e.clientX-rect.left)*1040/rect.width,b=cy+(e.clientY-rect.top)*600/rect.height;
    const spot=spots.find(([k,,u,v])=>Math.abs(u-a)<125&&b>v-220&&b<v+20);
    if(spot)go(spot[2],spot[3]);else go(a,b);
  };
  function mount(){
    mounted=!mounted;
    $('#mount').textContent=mounted?'R 下马':'R 骑马';
  }
  function use(){
    if(!near||document.body.inert)return;
    path=[];keys.clear();
    const [key]=near;
    if(key==='inn'||key==='home'){
      if(mounted)mount();
      if(key==='inn')enterInn();else home('你推开院门，燕子正忙着衔泥补窝。');
    }else notice(key==='market'&&state.rumor?'布商摇摇头：“这批还是老价钱。下一船几时到，可说不准。”':places[key][1]);
  }
  $('#use').onclick=use;$('#mount').onclick=mount;
  $('#notes').onclick=()=>notice(state.rumor?'客栈见闻 · 十八里铺布价可能涨了，去灯市街问问。':'尚无见闻。沿路向东过桥，再向北进镇。');
  const directions={w:[0,-1],s:[0,1],a:[-1,0],d:[1,0],arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]};
  window.addEventListener('keydown',e=>{
    if(!active()||e.ctrlKey||e.altKey||e.metaKey||document.body.inert)return;
    const k=e.key.toLowerCase();
    if(Object.hasOwn(directions,k)){e.preventDefault();keys.add(k);path=[]}
    if(!e.repeat&&k==='e')use();
    if(!e.repeat&&k==='r')mount();
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>keys.clear());
  function person(a,b,color,step,horse=false,dir=1,hat=false){
    c.save();c.translate(Math.round(a),Math.round(b));c.scale(dir,1);
    box(-16,-5,32,7,'#3b331e55');
    if(horse){
      for(const dx of [-25,-14,13,23])box(dx,-19,6,17+(dx%2?step:-step),'#513228');
      box(-32,-36,62,23,'#984b2c');box(18,-52,13,28,'#733821');
      box(24,-55,20,17,'#b66837');box(31,-59,5,6,wood);box(34,-52,4,4,'#211b16');
      box(-40,-35,10,23,wood);box(-15,-38,29,22,'#49334b');c.translate(0,-23);
    }
    box(-10,-13,8,12+step,'#372820');box(3,-13,8,12-step,'#372820');
    box(-13,-33,26,23,color);box(-14,-19,28,4,wood);box(-6,-33,5,12,'#f7dda0');
    box(-12,-51,25,21,'#372820');box(-7,-44,21,14,'#f4bc80');box(7,-41,3,5,'#241e19');
    box(-7,-57,11,8,'#352723');if(hat)box(-18,-51,36,7,'#ecc261');
    c.restore();
  }
  let last=0;
  function frame(t){
    requestAnimationFrame(frame);
    const dt=Math.min(.04,(t-last)/1000);last=t;
    if(!active())return;
    let dx=0,dy=0,speed=dt*(mounted?355:183);
    for(const k of keys){dx+=directions[k][0];dy+=directions[k][1]}
    if(path.length){
      const [a,b]=path.at(-1);dx=a-x;dy=b-y;
      if(Math.hypot(dx,dy)<=speed){speed=Math.hypot(dx,dy);path.pop()}
    }
    const dist=Math.hypot(dx,dy);
    if(dist){
      if(dx)face=Math.sign(dx);
      const a=x+dx*speed/dist,b=y+dy*speed/dist;
      const beforeX=x,beforeY=y; if(free(a,y))x=a;
      if(free(x,b))y=b; if(x===beforeX&&y===beforeY)path=[];
    }
    cx=Math.round(Math.max(0,Math.min(W-1040,x-520)));
    cy=Math.round(Math.max(0,Math.min(H-600,y-300)));
    c.setTransform(1,0,0,1,-cx,-cy);c.drawImage(terrain,cx,cy,1040,600,cx,cy,1040,600);
    for(let i=0;i<40;i++){
      const v=(i*67+t/36)%H;
      if(v<1310||v>1450)box(997+i*37%125,v,18,3,'#c4eac8');
    }
    for(const [a,b] of path)box(a-3,b-3,6,6,'#fff8ca');
    const step=Math.sin(t/95)>0?3:-3;
    const visible=layers.filter(p=>p.y>cy-30&&p.y<cy+810);
    for(let i=0;i<9;i++){
      const b=[400,780,1080][i%3],phase=t/4800+i*4;
      visible.push({y:b,draw:()=>person(1810+Math.sin(phase)*490,b,['#ab4a39','#4b7577','#876484'][Math.floor(i/3)],step,false,Math.sign(Math.cos(phase)),i%2)});
    }
    visible.push({y,draw:()=>person(x,y,state.avatar.includes('👧')?'#b13c3e':'#206674',dist?step:0,mounted,face,state.avatar.includes('🌾'))});
    visible.sort((a,b)=>a.y-b.y).forEach(p=>p.draw());
    label(x,y-(mounted?97:74),state.name,'#28463e');
    const spot=spots.find(([,,a,b])=>Math.hypot(a-x,b-y)<82);
    if(spot!==near||near===undefined){
      near=spot;$('#use').hidden=!near;
      if(near)$('#use').textContent='E · '+near[1];
    }
    const region=(x<960?'镇郊':x<1180?'西凉河':y>1160?'南门外':'七侠镇')+'　·　'+(mounted?'骑行':'步行');
    if($('#region').textContent!==region)$('#region').textContent=region;
    c.resetTransform();
    box(871,14,158,110,'#312b20ca');
    box(930,17,12,104,'#64b8ae');box(928,95,16,4,gold);
    for(const [,,a,b] of spots)box(874+a*.058,15+b*.058,5,5,gold);
    box(873+x*.058,14+y*.058,7,7,'white');
  }
  requestAnimationFrame(frame);
  return {spawn(inn){x=inn?1480:420;y=inn?760:1380}};
})();

