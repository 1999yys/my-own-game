// Shared walking, rendering and interaction for the town and its interiors.
const outdoors=(()=>{
  const canvas=$('#field canvas'),c=canvas.getContext('2d');
  const townScale=2.6;
  let scale=1376/600,vw=1376,vh=688;
  function resize(){
    const ratio=canvas.clientWidth/canvas.clientHeight;
    if(!Number.isFinite(ratio)||!ratio)return;
    const width=room===districts.town?Math.min(vw,Math.max(1120,canvas.clientWidth)):vw;
    canvas.width=Math.min(width,Math.floor(Math.min(vh,Math.max(980,canvas.clientHeight))*ratio));
    canvas.height=Math.round(canvas.width/ratio);
  }
  new ResizeObserver(resize).observe(canvas);
  const m=document.createElement('canvas').getContext('2d');
  const free=(a,b)=>hallFree(a,b);
  function clear(ax,ay,bx,by){
    const n=Math.ceil(Math.hypot(bx-ax,by-ay)/0.75);
    for(let i=1;i<=n;i++)if(!free(ax+(bx-ax)*i/n,ay+(by-ay)*i/n))return false;
    return true;
  }
  let x=314,y=182,cx=0,cy=0,path=[],mounted=false,face=1,near,timer;
  const keys=new Set(),active=()=>$('#town').classList.contains('active');
  function notice(s){
    $('#notice').textContent=s;
    clearTimeout(timer);timer=setTimeout(()=>$('#notice').textContent='',3500);
  }
  // Snap to a nearby walkable cell, then remove unnecessary turns.
  const grid=8,cols=640;
  const point=n=>[n%cols*grid,Math.floor(n/cols)*grid];
  function snap(a,b,r){
    let best,bestDistance=r;
    for(let i=Math.floor((a-r)/grid);i*grid<=a+r;i++)
      for(let j=Math.floor((b-r)/grid);j*grid<=b+r;j++){
        const u=i*grid,v=j*grid,d=Math.hypot(a-u,b-v);
        if(d<=bestDistance&&free(u,v)&&(!free(a,b)||clear(a,b,u,v))){best=i+j*cols;bestDistance=d}
      }
    return best;
  }
  function go(a,b){
    path=[];
    const start=snap(x,y,18),goal=snap(a,b,28);
    if(start==null||goal==null)return notice('这里走不通，试试旁边的路。');
    const prev=new Map([[start,null]]),queue=[start];
    for(let i=0;i<queue.length&&!prev.has(goal);i++){
      const n=queue[i],p=point(n);
      for(const d of [1,-1,cols,-cols,cols+1,cols-1,1-cols,-1-cols]){
        const v=n+d,q=point(v);
        if(!prev.has(v)&&free(...q)&&clear(...p,...q)){prev.set(v,n);queue.push(v)}
      }
    }
    if(!prev.has(goal))return notice('这段路还没通。');
    const raw=[];
    for(let n=goal;n!==null;n=prev.get(n))raw.push(point(n));
    let p=[x,y];
    while(raw.length){
      const i=raw.findIndex(q=>clear(...p,...q));
      if(i<0){path=[];return}
      p=raw[i];path.unshift(p);raw.length=i;
    }
  }
  const images=['atlas0.png','atlas1.png','atlas2.png','post.png','town.png'].map(src=>{
    const image=new Image();image.src=src;return image;
  });
  let room,staff=[],partner,follow,focus,extraUntil=0;
  const paused=()=>!$('#talk').hidden;
  const contains=([l,t,r,d],u,v)=>u>=l&&u<=r&&v>=t&&v<=d;
  for(const district of Object.values(districts)){
    district.mask=district.paths?.map(d=>new Path2D(d));
    district.cast=district.people.map(([name,color,...route],i)=>({
      name,color,route,x:route[0][0]*(district===districts.town?townScale:scale),y:route[0][1]*(district===districts.town?townScale:scale),index:1,
      job:route[0][2],wait:i*.4,cycle:0,dir:1,heading:0
    }));
  }
  function hallFree(a,b){
    const u=a/scale,v=b/scale;
    if(room===districts.town)return streetFree(u,v);
    return contains(room.area,u,v)&&!room.blocks.some(rect=>contains(rect,u,v))&&
      (!room.mask||room.mask.some(shape=>m.isPointInPath(shape,u,v)));
  }
  const distance=p=>Math.hypot(p.x-x,p.y-y);
  const gap=point=>Math.hypot(point[1]*scale-x,point[2]*scale-y);
  function nearby(){
    const point=room.points.filter(p=>gap(p)<70).sort((a,b)=>gap(a)-gap(b))[0];
    if(staff.includes(focus)&&distance(focus)<104&&clear(x,y,focus.x,focus.y))return ['chat','与'+focus.name+'交谈',focus];
    const npc=staff.filter(n=>distance(n)<105&&clear(x,y,n.x,n.y)).sort((a,b)=>distance(a)-distance(b))[0];
    if(focus&&room.points.includes(focus)&&gap(focus)<70)return ['point',focus[0],focus];
    if(npc&&(!point||focus===npc||distance(npc)<gap(point)+10))return ['chat','与'+npc.name+'交谈',npc];
    if(point)return ['point',point[0],point];
    if(room===districts.hall&&room.blocks.slice(0,5).some(([l,t,r,d])=>contains([l-22,t-18,r+22,d+18],x/scale,y/scale)))return ['table','坐下 · 点餐或旁听'];
  }
  function travel(key,a,b){
    lobby();keys.clear();path=[];follow=partner=near=focus=null;amount=0;heading=1;mounted=false;
    $('#notice').textContent='';$('#use').hidden=true;
    room=districts[key];staff=room.cast;
    const city=key==='town';
    scale=city?townScale:1376/600;vw=city?1200*scale:1376;vh=city?800*scale:688;
    setGuide(false);
    $('#town').classList.remove('overview');
    $('#mount span').textContent='骑马';
    $('#mount').setAttribute('aria-pressed','false');
    x=a*scale;y=b*scale;overview=false;mapButton.hidden=!city;$('#atlas span').textContent='镇图';
    $('#town').classList.toggle('inside',!city);
    $('#routes').hidden=true;
    const bar=$('#inside');bar.replaceChildren();
    for(const point of room.points){
      if(city&&!['同福客栈','灯市街','白马书院','县衙','西凉河渡口','车马行','出镇 · 郊外'].includes(point[0]))continue;
      const el=document.createElement('button');el.textContent=point[0];
      el.onclick=()=>{setGuide(false);if(overview)toggleMap();lead(point)};bar.append(el);
    }
    resize();
  }
  function enter(greeting){
    travel('hall',307,259);heading=-1;notice('白展堂 · '+greeting);
  }
  function exit(){travel('town',...innDoor)}
  function lead(point){
    if(paused())lobby();
    follow=null;focus=point;go(point[1]*scale,point[2]*scale);
  }
  function floorClick(a,b){
    if(paused())return;
    const aim=n=>Math.hypot(n.x-a,n.y-20-b);
    const p=staff.filter(n=>Math.abs(n.x-a)<38&&b<n.y+10&&b>n.y-90).sort((p,q)=>aim(p)-aim(q))[0];
    if(p){follow=focus=p;path=[];return}
    const target=room.points.find(pt=>Math.hypot(pt[1]*scale-a,pt[2]*scale-b)<54);
    if(target)return lead(target);
    if(room===districts.hall&&!hallFree(a,b)){
      const rect=room.blocks.slice(0,5).find(r=>contains(r,a/scale,b/scale));
      if(rect){follow=focus=null;go((rect[2]<200?rect[2]+12:rect[0]-12)*scale,(rect[1]+rect[3])*scale/2);return}
    }
    follow=focus=null;go(a,b);
  }
  function visitPoint([label,a,b,key,u,v]){
    if(key==='inn')return enterInn();
    if(key==='meal')return atTable();
    if(key==='home')return home('你把鞋底的泥蹭干净，推开了自家屋门。');
    if(key==='town'&&room===districts.hall)return leave();
    if(key==='town'&&room===districts.yard&&state.meal!=='none'){
      return say('后门','离店会取消本桌餐单。',[['离店',async()=>{if(await act('leave'))travel(key,u,v)}],['留下',lobby]]);
    }
    if(key==='town'||districts[key])return travel(key,u,v);
    encounter(key);
  }
  function work(p,dt){
    p.walk=0;
    if(partner===p||p===focus&&distance(p)<86&&clear(x,y,p.x,p.y))return;
    if(distance(p)<42)return;
    if(p.name==='年轻捕快'){
      const captain=staff.find(n=>n.name==='邢捕头');
      const dx=captain.x-p.x,dy=captain.y-p.y,d=Math.hypot(dx,dy);
      if(d<62){p.job='候命';return}
      const step=Math.min(d-60,dt*125);
      p.x+=dx*step/d;p.y+=dy*step/d;p.walk=1;p.cycle+=step/10;p.dir=Math.sign(dx)||1;p.heading=dy/d;p.job='跟巡';return;
    }
    if(p.name==='邢捕头'&&(partner?.name==='年轻捕快'||focus?.name==='年轻捕快'))return;
    if(p.wait>0){p.wait-=dt;return}
    const [a,b,task]=p.route[p.index];
    const dx=a*scale-p.x,dy=b*scale-p.y;
    const d=Math.hypot(dx,dy),step=Math.min(dt*112,d);
    if(d<1){
      p.job=task;p.wait=1.8;p.index=(p.index+1)%p.route.length;
      return;
    }
    if(dx)p.dir=Math.sign(dx);
    p.heading=dy/d;p.walk=1;p.cycle+=step/10;p.job='去'+task;
    p.x+=dx*step/d;p.y+=dy*step/d;
  }
  function moveToPerson(){
    if(!follow)return;
    if(distance(follow)<77&&clear(x,y,follow.x,follow.y)){
      path=[];follow=null;
    }else if(!path.length||Math.hypot(path[0][0]-follow.x,path[0][1]-follow.y)>48)go(follow.x,follow.y);
  }
  function props(p){
    if(p===partner)return;
    c.save();c.translate(p.x,p.y);c.scale(p.dir,1);
    if(p.name==='邢捕头'||p.name==='年轻捕快'){
      shape('M-13 -28L-21 -7',null,'#2a2322',4);
      shape('M-15 -25L-10 -32M-18 -28L-10 -24',null,'#deb96a',2);
    }
    if(p.job.includes('扫地')){
      c.rotate(.26*Math.sin(p.cycle+5*p.wait));
      shape('M7 -39L23 -5',null,'#6c4120',3);
      shape('M18 -12L25 -15L36 -4L16 1Z','#d2a34d');
    }else if(/端菜|送热汤|上菜|接菜|取菜|收空碗/.test(p.job)&&p.job!=='去取菜'){
      shape('M4 -22H32L30 -19H5Z','#99552c');
      shape('M9 -30H28Q26 -21 18 -22Q11 -22 9 -30Z','#f5eacb');
      oval(18,-30,9,2,'#c17732',ink);
    }else if(p.name==='佟湘玉'&&!p.walk){
      shape('M-8 -29L3 -26L14 -30V-20L3 -17L-8 -19Z','#ffe5a9');
      shape('M3 -26V-18',null,ink);
    }
    c.restore();
  }
  function hallFrame(dt){
    cx=Math.max(0,Math.min(vw-canvas.width,x-canvas.width/2));
    cy=Math.max(0,Math.min(vh-canvas.height,y-canvas.height/2));
    c.setTransform(1,0,0,1,-Math.round(cx),-Math.round(cy));
    const art=room.art,image=images[Math.floor(art/2)],h=image.height/(art>=6?1:2);
    if(room===districts.town||room===districts.school||room===districts.court){
      if(!images[4].naturalWidth)return;
      room.layer??=room===districts.town?townLayer(images[4]):courtyard(room===districts.court,images[4]);
      c.drawImage(room.layer,0,0,vw,vh);
    }else if(room===districts.farm){
      room.layer??=farmLayer(image);
      c.drawImage(room.layer,0,0,vw,vh);
    }else c.drawImage(image,0,(art%2)*h,image.width,h,0,0,vw,vh);
    const now=performance.now();
    if(room===districts.town){
      // 河道中的小篷船沿两桥之间的水面行驶。
      const u=613+397*Math.sin(now/30000);
      const v=637-0.00029*(u-612)**2;
      c.save();c.translate(u*scale,v*scale);c.scale(Math.cos(now/30000)<0?-1:1,1);
      oval(0,5,47,7,'#183f3966');
      shape('M-76 5L-33 2M-68 10L-27 7M-58 -2L-33 0',null,'#fef5bc99',2);
      shape('M-48 -12 Q0 -4 49 -14 L36 2 Q0 9 -36 3Z','#85502c');
      shape('M-27 -10 Q-22 -43 13 -30 Q23 -26 24 -9Z','#d2a260');
      shape('M-12 -10Q-13 -26 0 -31M8 -10Q7 -23 15 -28M-37 -5L37 -6',null,'#75431e');
      c.restore();
    }
    if(room===districts.yard){
      for(let i=0;i<3;i++){
        const t=now/900+i*4,a=(334+34*Math.cos(t)+i*10)*scale,b=(187+i*22+7*Math.sin(t))*scale;
        const d=Math.sin(t)>0?-1:1;
        oval(a,b,11,3,'#39220f55');
        oval(a,b-9,9,6,i===1?'#b4753d':'#fff2d1',ink);
        const h=b-13+Math.max(0,Math.sin(t*4))*9;
        oval(a+8*d,h,4,4,'#ecd4a2',ink);oval(a+8*d,h-5,3,2,'#b63426');
      }
    }
    if(room===districts.town||room===districts.farm){
      for(let i=0;i<4;i++){
        const a=(room===districts.town?116:115)*scale+Math.sin(now/640+i)*6;
        oval(a,scale*(room===districts.town?350:47)-(now/60+i*14)%56,5+i,9,'#fffcdd55');
      }
    }
    if(room===districts.town&&state.reportDay){
      const [a,b]=[103,557];
      c.save();c.translate(a*scale,b*scale);c.rotate(.62);
      if(state.day===state.reportDay){
        shape('M-28 -16V6M28 -16V6M-28 -10Q0 6 28 -10',null,'#7d341b',3);
      }else shape('M-25 -3H25V4H-25Z','#f6c579','#7f5429');
      c.restore();
    }
    const actors=staff.map(p=>{
      work(p,dt);
      return [p.x,p.y+(!p.walk&&p!==partner?1.8*Math.sin(5*p.wait):0),p.cycle,p.dir,p.color,p.heading,p.walk,false,false,p.name];
    });
    actors.push([x,y,phase,face,state.avatar.includes('👧')?'#b43d35':'#157478',heading,amount,true,mounted]);
    actors.sort((a,b)=>a[1]-b[1]).forEach(args=>person(...args));
    for(const p of staff){
      props(p);
      if(p.name==='卖艺人'){
        const count=now<extraUntil?5:3;
        for(let i=0;i<count;i++){
          const angle=now/285+i*Math.PI*2/count;
          oval(p.x+34*Math.cos(angle),p.y-32-48*Math.abs(Math.sin(angle)),5,5,['#ed6332','#fbd455','#49999e'][i%3],ink);
        }
      }
    }
    c.textAlign='center';c.font='bold 16px Microsoft YaHei';c.lineWidth=4;c.strokeStyle='#362014';
    function tag(text,a,b,color){
      c.fillStyle=color;c.strokeText(text,a,b);c.fillText(text,a,b);
    }
    for(const p of room.points){
      const a=p[1]*scale,b=p[2]*scale;
      if(room===districts.town){
        if(gap(p)<70||gap(p)>420)continue;
        if(b-cy>canvas.height-45)continue;
        const w=c.measureText(p[0]).width+18;
        c.fillStyle='#41281de0';c.fillRect(a-w/2,b+10,w,23);
        c.fillStyle='#f4c372';c.fillRect(a-w/2,b+32,w,1);
        tag(p[0],a,b+27,'#ffdfa3');
      }else if(gap(p)>=70&&!staff.some(n=>Math.hypot(n.x-a,n.y-b)<88))tag(p[0],a,b+19,'#ffdfa3');
    }
    const labels=[];
    for(const p of staff){
      if(distance(p)<88||distance(p)>290||p.y-cy<96)continue;
      if(room===districts.town){
        let top=p.y-72;
        const width=c.measureText(p.name).width/2+6;
        while(labels.some(([u,v,w])=>Math.abs(p.x-u)<width+w&&Math.abs(top-v)<21))top-=22;
        if(top<cy+18||top<p.y-118)continue;
        labels.push([p.x,top,width]);
        tag(p.name,p.x,top,'#ffe6ae');
        continue;
      }
      tag(p.name,p.x,p.y-87,'#ffe6ae');
      if(p!==partner)tag(p.job,p.x,p.y-67,'#fff7e3');
    }
    tag(state.name,x,Math.max(cy+22,y-(mounted?96:69)),'#cdfff1');

    near=nearby();
    updateHud();
  }
  const mapButton=$('#atlas'),guide=$('#guide'),menu=$('#inside');
  function setGuide(open){
    menu.hidden=!open;
    guide.setAttribute('aria-expanded',String(open));
  }
  guide.onclick=()=>setGuide(menu.hidden);
  document.addEventListener('pointerdown',e=>{
    if(!menu.hidden&&!menu.contains(e.target)&&!guide.contains(e.target))setGuide(false);
  });
  const hud = Object.fromEntries(['heroName','portrait','cash','study','gain','region','calendar','use','town'].map(id=>[id,$('#'+id)]));
  let previous,gainTimer;
  function write(node,text){
    if(node.textContent!==text)node.textContent=text;
  }
  const calendarText=()=> '成化年间 · 早春 · 第'+state.day+'天';
  function refreshHud(){
    const {name,avatar,coins,study,day}=state;
    write(hud.heroName,name);
    hud.portrait.setAttribute('class',avatar.includes('🌾')?'farmer':avatar.includes('👧')?'girl':'boy');
    write(hud.cash,coins+' 文');
    write(hud.study,'算学 '+study);
    write(hud.calendar,calendarText());
    if(previous){
      const updates=[];
      for(const [key,label] of [['coins','铜钱'],['study','算学'],['buns','包子']]){
        const d=state[key]-previous[key];
        if(d)updates.push(label+' '+(d>0?'+':'')+d);
      }
      if(updates.length){
        hud.gain.textContent=updates.join('　');
        clearTimeout(gainTimer);
        gainTimer=setTimeout(()=>hud.gain.textContent='',2400);
      }
    }
    previous={coins,study,day,buns:state.buns};
  }
  function updateHud(){
    if(!previous||previous.coins!==state.coins||previous.study!==state.study||previous.buns!==state.buns||previous.day!==state.day){
      refreshHud();
    }
    write(hud.region,room===districts.town?quarter(x/scale,y/scale):room.title);
    hud.use.hidden=!near||paused();
    if(near)write(hud.use.querySelector('span'),near[1]);
    hud.town.classList.toggle('atEdge',y-cy>canvas.height*.85);
    hud.town.classList.toggle('eastEdge',x-cx>canvas.width*.66);
    hud.town.classList.toggle('low',y-cy>canvas.height*.68);
  }
  let overview=false;
  function toggleMap(){
    if(room!==districts.town||paused())return;
    overview=!overview;
    keys.clear();path=[];follow=focus=null;
    setGuide(false);
    hud.town.classList.toggle('overview',overview);
    $('#help').hidden=overview;
    $('#calendar').textContent=overview?'点选去处自动行走':calendarText();
    $('#atlas span').textContent=overview?'收起':'镇图';
    $('#use').hidden=true;
  }
  mapButton.onclick=toggleMap;
  function townMap(){
    const k=Math.min(canvas.width/1200,canvas.height/800);
    c.resetTransform();c.fillStyle='#251e18';c.fillRect(0,0,canvas.width,canvas.height);
    c.setTransform(k,0,0,k,(canvas.width-1200*k)/2,(canvas.height-800*k)/2);
    c.drawImage(room.layer||images[4],0,0,1200,800);
    c.textAlign='center';c.font='bold 19px Microsoft YaHei';
    for(const [name,a,b] of room.points){
      const w=c.measureText(name).width+14;
      c.fillStyle='#372318ec';c.fillRect(a-w/2,b-17,w,26);
      c.fillStyle='#ffdf96';c.fillText(name,a,b+3);
    }
    oval(x/scale,y/scale-21,8,8,'#27ffd2','#192421');
    write(hud.region,'七侠镇全图');
  }
  function mapClick(a,b){
    const k=Math.min(canvas.width/1200,canvas.height/800);
    const u=(a-canvas.width/2)/k+600,v=(b-canvas.height/2)/k+400;
    const target=room.points.find(([name,x,y])=>Math.abs(u-x)<name.length*10+8&&Math.abs(v-y)<19);
    toggleMap();
    if(target)lead(target);else go(u*scale,v*scale);
  }
  canvas.onclick=e=>{
    if(paused())return;
    const rect=canvas.getBoundingClientRect();
    const a=cx+(e.clientX-rect.left)*canvas.width/rect.width,b=cy+(e.clientY-rect.top)*canvas.height/rect.height;
    if(overview)return mapClick(a-cx,b-cy);
    floorClick(a,b);
  };
  function mount(){
    if(room!==districts.town||overview||paused())return;
    mounted=!mounted;
    $('#mount span').textContent=mounted?'下马':'骑马';
    $('#mount').setAttribute('aria-pressed',String(mounted));
  }
  function use(){
    if(overview)return;
    near=nearby();
    if(paused()||!near||document.body.inert)return;
    path=[];keys.clear();
    const [key]=near;
    {
      follow=null;$('#notice').textContent='';
      if(key==='point')return visitPoint(near[2]);
      if(key==='table')return atTable();
      partner=near[2];return chat(partner.name);
    }
  }
  $('#use').onclick=use;$('#mount').onclick=mount;
  $('#travel').addEventListener('click',e=>{if(!guide.contains(e.target))setGuide(false)});
  $('#notes').onclick=()=>{if(paused())return;keys.clear();path=[];follow=null;encounter('bag')};
  const directions={w:[0,-1],s:[0,1],a:[-1,0],d:[1,0],arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]};
  window.addEventListener('keydown',e=>{
    if(!active()||e.ctrlKey||e.altKey||e.metaKey||document.body.inert)return;
    const k=e.key.toLowerCase();
    if(!menu.hidden&&(k==='escape'||k==='g'||k==='b'||k==='r'||k==='e'||Object.hasOwn(directions,k))){
      setGuide(false);
      if(k==='escape'||k==='g')return;
    }
    if(k==='m'&&!e.repeat){toggleMap();return}
    if(overview){if(k==='escape')toggleMap();return}
    if(paused()){
      if(k==='escape')lobby();
      return;
    }
    if(!e.repeat&&k==='g'){guide.click();menu.firstElementChild?.focus()}
    if(!e.repeat&&k==='b')$('#notes').click();
    if(Object.hasOwn(directions,k)){focus=follow=null;e.preventDefault();keys.add(k);path=[]}
    if(!e.repeat&&k==='e')use();
    if(!e.repeat&&k==='r')mount();
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>keys.clear());

  const ink='#33231e';
  function shape(d,fill,line=ink,w=1.4){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke(p)}
  }
  function oval(x,y,w,h,color,line){
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);
    c.fillStyle=color;c.fill();
    if(line){c.lineWidth=1.2;c.strokeStyle=line;c.stroke()}
  }
  function horse(s){
    shape('M-23 -35Q-48 -41 -45 -14Q-37 -15 -32 -25L-17 -28','#38241d');
    for(const i of [-22,-13,14,23]){
      c.save();c.translate(i,-24);c.rotate((i%2?1:-1)*s*.37);
      shape('M-5 -5L4 0L1 12L3 20L6 23H-2L-4 12Z','#844529');
      c.restore();
    }
    shape('M-28 -18Q-42 -46 -10 -39Q14 -35 21 -53L30 -61L34 -55L41 -59L39 -50L51 -36Q50 -27 41 -31L32 -36Q28 -8 8 -16L-15 -18Z','#a4572c');
    shape('M6 -38Q13 -57 29 -56L22 -47L19 -39L11 -33','#40291f');
    shape('M-19 -39L11 -39L8 -21H-15Z','#7b2922','#efb55f');
    oval(36,-45,2,2,ink);oval(47,-35,2,1,ink);
    shape('M39 -31L46 -39M30 -40Q24 -15 6 -40',null,'#482820');
  }
  const actorScale=.88;
  function person(a,b,cycle,dir,coat,heading,amount,hero=false,ride=false,name=''){
    const old=/周先生|郎中|渔婆|朝奉|艄公|藏书先生/.test(name);
    const child=/小砚|莫小贝/.test(name);
    const officer=/邢捕头|年轻捕快|差役/.test(name);
    const beard=/知县|邢捕头|打铁师傅|周先生|朝奉|郎中/.test(name);
    const cheerful=/包子娘|卖艺人|小砚|莫小贝|掌柜娘子|茶博士|卖糖人/.test(name);
    const stern=officer||name==='知县';
    const s=Math.sin(cycle)*amount;
    const back=heading<-.45;
    // Mirror X with the sprite. Project the stride onto the ground plane.
    const forward=ride?1:Math.sqrt(Math.max(0,1-heading*heading));
    const depth=ride?0:heading;
    c.save();c.translate(a,b);c.scale(dir*actorScale,actorScale);
    c.lineJoin='round';c.lineCap='round';
    oval(0,-2,ride?34:16,5,'#39220f55');
    if(ride){horse(s);c.translate(-3,-25)}
    const skin=/艄公|脚夫|邢捕头|车夫|打铁/.test(name)?'#dca16a':old?'#e3b888':'#ffce91';
    const hair=old?'#bcb5a3':'#302321';
    const girl=hero?state.avatar.includes('👧'):/郭芙蓉|佟湘玉|小贝|娘|渔婆|花农/.test(name);
    const size=child?.75:old?.94:1;
    c.scale(size*(beard?1.12:1),size);
    function sleeve(side){
      // The arm travels opposite the leg on the same side.
      const swing=ride?0:-side*s;
      const dx=ride?12:forward*(swing*7+1);
      const dy=ride?7:15+depth*swing*4-2*swing*swing;
      const elbow=dx*.46-forward*1.7;
      c.save();
      c.translate(side*(10-forward*4),-34-side*forward);
      oval(dx,dy,2.8,3,skin,ink);
      shape(`M-4 0Q0 -4 4 0L${elbow+4} 6L${dx+4} ${dy-2}h-8L${elbow-4} 7Z`,side===1&&forward>.6?'#443938':coat);
      shape(`M${dx-3} ${dy-4}h6`,null,'#eac489');
      c.restore();
    }
    for(const side of [1,-1]){
      const reach=side*s;
      const lift=ride?0:Math.max(0,side*Math.cos(cycle))*amount*3;
      c.save();c.translate(side*(5-(ride?3:4.6)*forward),-17);
      c.rotate(ride?-.3:-reach*.55*forward);
      c.scale(1,1+(reach*depth*4-lift)/16);
      if(forward<.45)shape('M-4 0H4V12Q6 16 3 16H-4Z','#463934');
      else shape('M-4 0L4 0L3 12Q10 14 6 16H-4Z','#463934');
      shape(forward<.45?'M-3 15H3':'M-3 15H6',null,'#dab78a',1);c.restore();
    }
    c.translate(0,-(Math.cos(cycle)**2)*amount*1.3);
    sleeve(1);
    if(girl)shape('M-12 -51Q-12 -30 -20 -26Q-9 -22 -3 -39Z',hair);
    shape('M-9 -36Q0 -42 9 -36L8 -25L14 -13Q0 -8 -14 -13L-9 -26Z',coat);
    shape('M-10 -14L-4 -22L-5 -13M4 -24L9 -14H5Z','#15212c66',null);
    if(girl){
      shape('M-8 -23Q-10 -17 -16 -8Q0 -4 16 -8L8 -23Z',coat);
      shape('M-13 -10Q0 -7 13 -10',null,'#ffda97',1.4);
    }
    if(!back)shape('M-7 -36L1 -28L8 -36M1 -28L-4 -23',null,'#ffe3ad',2.5);
    shape('M-9 -25L9 -25V-21H-9Z','#633328');
    oval(2,-23,2,2,'#ffc458');
    sleeve(-1);
    oval(0,-48,14,14,hair,ink);
    oval(-3,-63,7,6,hair,ink);
    shape('M-10 -59L3 -60M-8 -60Q-17 -51 -20 -55',null,'#c44629',2.4);
    shape('M-8 -64Q-5 -69 0 -65M-11 -53Q-10 -58 -4 -58',null,'#785648');
    if(!back){
      oval(2,-46,12,child?10:11,skin,ink);
      oval(-10,-45,3,4,skin,ink);
      shape('M-12 -48Q-15 -61 0 -61Q15 -61 15 -49L8 -55L10 -51L1 -55Q-5 -48 -7 -47L-8 -42Z',hair);
      for(const i of [-2,9]){
        if(cheerful||old)shape('M'+(i-2)+' -44q2 -3 4 0',null,ink,1.6);
        else {oval(i,-45,1.6,stern?1.6:2.6,ink);oval(i+.4,-46,.6,.8,'white');}
        oval(i-1,-41,2.4,1,'#ef996e');
        shape('M'+(i-2)+' -49l4 '+(stern?(i<0?2:-2):-.5),null,ink,stern?2:1);
      }
      shape(cheerful?'M0 -41Q4 -34 8 -41Z':stern?'M1 -39L7 -39':'M3 -39Q5 -38 6 -40',cheerful?'#a34635':null,'#8b472f',1);
      if(beard){
        shape('M4 -42Q0 -44 -4 -39L4 -41L12 -39Q8 -44 4 -42',hair);
        shape('M-1 -37Q5 -39 9 -37L4 '+(old?-25:-32)+'Z',hair);
      }
    }
    if(girl){
      oval(-11,-55,6,6,hair,ink);oval(-13,-56,3,3,'#ffc1af');
      if(child)oval(10,-56,5,5,hair,ink);
    }
    if(officer||name==='知县'){
      shape('M-16 -54L-11 -65Q0 -70 11 -65L16 -54Z','#202a38');
      shape('M-15 -55L15 -55',null,officer?'#b02e21':'#dca345',3);
      oval(1,-56,2,2,'#f8d082');
      if(!officer)shape('M-25 -58H-12M12 -58H25',null,ink,4);
    }else if(old){
      shape('M-13 -51Q-6 -63 11 -55',null,'#ddd3b9',3);
    }
    if(hero&&state.avatar.includes('🌾')){
      shape('M-19 -52Q-7 -62 -3 -64Q4 -64 20 -53Q1 -48 -19 -52Z','#c38638');
      shape('M-15 -52L-2 -62L11 -53M-5 -52L-2 -61L4 -52',null,'#f6d483');
    }
    c.restore();
  }
  let last=0,phase=0,heading=1,amount=0;
  function frame(t){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,(t-last)/1000);last=t;
    if(!active()||!room)return;
    {
      if(!images[Math.floor(room.art/2)].naturalWidth)return;
      if(overview)return townMap();
      moveToPerson();
    }
    let dx=0,dy=0,budget=dt*(mounted?478:274);
    for(const k of keys){dx+=directions[k][0];dy+=directions[k][1]}
    const ox=x,oy=y;
    while(budget>.001&&(path.length||dx||dy)){
      if(path.length){const p=path.at(-1);dx=p[0]-x;dy=p[1]-y}
      const dist=Math.hypot(dx,dy),step=Math.min(2,budget,path.length?dist:Infinity);
      if(dist){
        const a=x+dx*step/dist,b=y+dy*step/dist;
        if(path.length||free(a,b)){x=a;y=b}

        else if(free(a,y))x=a;
        else if(free(x,b))y=b;
      }
      budget-=step;
      if(path.length&&dist<=step+.001){[x,y]=path.pop();dx=dy=0}
    }
    const moved=Math.hypot(x-ox,y-oy);
    if(moved){
      if(Math.abs(x-ox)>.01)face=Math.sign(x-ox);
      heading=(y-oy)/moved;
      phase+=mounted?moved/26:Math.min(moved/8,dt*12);
    }
    amount+=Math.max(-dt*9,Math.min(dt*9,(moved?1:0)-amount));
    hallFrame(dt);
  }
  requestAnimationFrame(frame);
  return {enter,exit,travel,location:()=>Object.keys(districts).find(k=>districts[k]===room),encore(){extraUntil=performance.now()+12000},resume(){partner=focus=null}};
})();
