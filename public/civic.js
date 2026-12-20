// 镇图、寻路和人物路线共用原始坐标，保留集市的灰瓦配色。
function townLayer(image){
  const layer=document.createElement('canvas');
  layer.width=image.naturalWidth;
  layer.height=image.naturalHeight;
  const a=layer.getContext('2d');
  a.scale(layer.width/1200,layer.height/800);
  a.drawImage(image,0,0,1200,800);
  a.clip(new Path2D('M493 299L539 248L641 264L704 320L622 351Z'));
  a.filter='saturate(0.28) brightness(0.64)';
  a.drawImage(image,0,0,1200,800);
  return layer;
}
const streetFree=streets();
const innDoor=[874,376],rearDoor=[834,318];
const civicActors={
 '知县':'judge','典史':'record','周先生':'lesson','小砚':'child','年轻捕快':'patrol','邢捕头':'patrol','藏书先生':'library'
};
districts.town.people.push(['年轻捕快','#305179',[220,382,'跟巡'],[429,378,'查铺面']],['小砚','#b05539',[510,174,'温书'],[566,174,'放纸鸢']]);
districts.town.points.push(['百货行',575,383,'goods']);
for(const pt of districts.town.points){
  if(pt[3]==='inn')[pt[1],pt[2]]=innDoor;
  if(pt[3]==='alley')[pt[1],pt[2]]=rearDoor;
  if(pt[3]==='court'){pt[0]='县衙';pt.push(300,252)}
  if(pt[3]==='school')pt.push(300,252);
}
for(const [key,title,points,people] of [
 ['school','白马书院',[['出书院',300,254,'town',480,164],['听讲',299,143,'lesson'],['藏书架',488,159,'library'],['算筹',170,171,'math']],
 [['周先生','#39444d',[260,136,'授课'],[325,136,'出题']],['藏书先生','#495c49',[478,153,'理书'],[504,186,'核对借册']],['小砚','#be5332',[201,172,'摆算筹'],[318,214,'找同窗']]]],
 ['court','县衙 · 公堂',[['出县衙',300,254,'town',959,170],['见知县',299,143,'judge'],['看榜',486,151,'record'],['鸣鼓',105,150,'drum']],
 [['知县','#7c2831',[297,128,'审签'],[331,128,'听禀']],['典史','#494652',[442,158,'录案'],[491,158,'张榜']],['差役','#294664',[111,168,'值守'],[207,168,'巡视']]]]
]){
  districts[key]={title,art:0,area:[72,125,528,265],blocks:[],points,people};
}
function civic(key){
  const back=['告辞',lobby];
  const tell=(who,line,...options)=>say(who,line,[...options,back]);
  const doIt=(title,action,fn)=>[title,async()=>{if(await act(action))fn()}];
  const fixed=state.reportDay&&state.day>state.reportDay;
  const report=state.reportDay?(fixed?'西桥已修好，桥头的围绳撤了。':'木匠已接了差事，明早再去瞧瞧。'):'西桥有人说踏板松了，暂请车马绕行东桥。';
  const fee=state.day%2===1?3:2;
  const right=fee===3?'余三文':'余四文';
  switch(key){
    case 'lesson':return tell('周先生',state.lessonDay===state.day?'今天的题你已算对，去挑本书吧。':'今儿讲市算。手里有十二文，买三个两文的菜包，再付'+fee+'文车钱。还余几文？',
      ['拿算筹试试',()=>civic('math')],['想借本书',()=>civic('library')]);
    case 'math':return state.lessonDay===state.day?tell('周先生','今日已修习过。算学 '+state.study+' 点。'):
      tell('算筹','十二文，扣去三份两文，再扣车钱'+fee+'文。',
      doIt(right,'study',()=>tell('周先生','正是。先算总价，再扣车钱。算学 +1。',['去借书',()=>civic('library')])),
      ['余六文',()=>tell('周先生','买完包子确实剩六文，车钱呢？',['再算一次',()=>civic('math')])]);
    case 'library':return state.book?tell('藏书先生','上回你借走的《桥工小记》可还在？',['翻阅',()=>civic('read')],doIt('归还书册','giveBack',()=>tell('藏书先生','好，已从借册上划掉了。'))):
      tell('藏书先生','这卷《桥工小记》讲木桥修护。带走慢慢看？',doIt('登记借书','borrow',()=>civic('read')));
    case 'read':return tell('《桥工小记》','雨后木板易松。若见钉头翘起，可记下方位报官，切勿自行踩踏。');
    case 'child':if(fixed)return tell('小砚','桥板不响了！我和同窗刚从那边走过来。');return tell('小砚','西桥那边有块板总响，去看看吧。',['问今天的课',()=>civic('lesson')]);

    case 'west':return state.reportDay?tell('西桥',fixed?'靠北岸那块旧板已经换成新杉木。':'桥头拦着草绳，木匠正在量尺寸。'):
      tell('西桥',state.inspected?'北岸第三块板的钉子松了。去县衙就能说明白。':state.book?'照着书上写的，你看见桥北有一枚钉头翘起。':'北头一块桥板翘了边。',doIt('从岸边查看','inspect',()=>tell('桥北','记下了，北岸第三块踏板松动。可向知县或巡街捕快报告。')));
    case 'patrol':case 'judge':case 'drum':case 'record':{
      const who=key==='judge'?'知县':key==='record'?'县衙告示':key==='drum'?'值堂差役':'巡街捕快';
      const options=[['问车马行',()=>tell(who,'沿灯市街往东，过了绸缎庄就到了。')]];
      if(state.inspected&&!state.reportDay)options.unshift(doIt('报西桥踏板松动','report',()=>tell(who,'北岸第三块，记下了。今日张榜，明早换板。')));
      return tell(who,report,...options);
    }
    case 'goods':return tell('百货行','店里正收鲜菜，西头的菜摊代收。',['问收菜价',()=>encounter('sell')]);
  }
}

function courtyard(court,town){
  const layer=document.createElement('canvas');
  layer.width=1500;layer.height=750;
  const g=layer.getContext('2d');g.scale(2.5,2.5);
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  const brown='#552d1e',accent=court?'#8c2e1b':'#35534b';
  for(let row=0;row<20;row++)for(let i=-1;i<16;i++){
    const u=i*41+(row%2)*20;
    rect(u,row*16,41,16,'#a68a63');
    rect(u+1,row*16+1,40,15,['#d6be93','#d4ba8e','#e3cb9e','#d7c39e'][(i*13+row*7+20)%4]);
    rect(u+2,row*16+2,38,1,'#f6dfae');
  }
  let seed=79;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<38000;i++){
    rect(rand()*600,124+rand()*160,rand()*3,.6,rand()<.5?'#68442728':'#fff4c62b');
  }
  for(const u of [70,530]){
    const shade=g.createRadialGradient(u,159,3,u,159,132);
    shade.addColorStop(0,'#40362077');shade.addColorStop(1,'#58331100');
    rect(u-130,126,260,150,shade);
    for(let i=0;i<280;i++){
      const a=u+(rand()-.5)*122,b=135+rand()*128;
      g.fillStyle=i%4?'#32281415':'#f9d89288';g.beginPath();g.ellipse(a,b,rand()*7,rand()*3,rand()*3,0,7);g.fill();
    }
  }
  if(court){
    rect(263,125,74,141,'#882820c0');
    for(const a of [266,332])rect(a,125,2,141,'#d6aa60');
    g.strokeStyle='#deb975';g.lineWidth=1;
    for(const r of [22,25]){g.beginPath();g.arc(300,198,r,0,7);g.stroke()}
    for(let i=0;i<8;i++){g.save();g.translate(300,198);g.rotate(i*Math.PI/4);g.beginPath();g.ellipse(0,9,4,9,0,0,7);g.stroke();g.restore()}
  }
  // The two public courtyards borrow their roof silhouettes from their own town facades.
  const crop=(u,v,w,h,x,y,a,b)=>g.drawImage(town,u*1.28,v*1.28,w*1.28,h*1.28,x,y,a,b);
  crop(court?815:327,0,court?287:307,92,0,-32,600,158);
  const light=g.createLinearGradient(0,116,0,169);
  light.addColorStop(0,'#38210d88');light.addColorStop(1,'#49331b00');rect(0,125,600,44,light);
  for(const u of [0,536]){
    crop(court?824:341,30,28,117,u,43,64,236);
    rect(u,277,64,4,brown);
  }
  for(const u of [58,183,411,535]){
    rect(u,30,8,99,brown);rect(u+2,30,4,97,accent);rect(u-3,124,14,7,'#71604e');
  }
  rect(258,33,84,21,brown);rect(260,35,80,17,accent);
  g.fillStyle='#ffe1a4';g.font='bold 12px serif';g.textAlign='center';g.fillText(court?'明 镜 高 悬':'白 马 书 院',300,48);
  for(const u of court?[254]:[120,239,358]){
    rect(u,105,92,17,brown);rect(u-3,101,98,7,'#ab6536');
    for(let i=0;i<4;i++)rect(u+4+22*i,109,17,10,accent);
    rect(u+12,100,19,4,'#fcdfa5');rect(u+41,99,17,5,'#2d373a');
  }
  rect(451,92,71,39,brown);rect(454,96,65,31,accent);
  for(let i=0;i<6;i++){
    rect(457+i*10,100,7,23,'#ead199');
    for(let j=0;j<6;j++)rect(459+i*10,102+j*3,3,2,brown);
  }
  if(court){
    rect(90,109,5,29,brown);rect(116,109,5,29,brown);
    for(const [r,col] of [[19,brown],[17,accent],[14,'#e2b875']]){
      g.fillStyle=col;g.beginPath();g.arc(106,105,r,0,Math.PI*2);g.fill();
    }
    for(let i=0;i<18;i++){
      g.beginPath();g.arc(106+16*Math.cos(i*.349),105+16*Math.sin(i*.349),.9,0,7);
      g.fillStyle='#ffd265';g.fill();
    }
  }else crop(346,80,64,63,60,90,60,52);
  for(const u of [0,364])crop(court?840:363,137,81,17,u,267,237,37);
  return detail(layer);
}


// Cache a bounded local-contrast texture before scaling to the camera.
function detail(layer){
  const g=layer.getContext('2d'),w=layer.width,h=layer.height;
  const pixels=g.getImageData(0,0,w,h),out=pixels.data,src=out.slice(),row=w*4;
  for(let i=row+4;i<out.length-row-4;i+=4){
    for(let j=i;j<i+3;j++){
      const blur=(src[j-4]+src[j+4]+src[j-row]+src[j+row])*.25;
      out[j]+=Math.max(-18,Math.min(18,(src[j]-blur)*.92));
    }
  }
  g.putImageData(pixels,0,0);return layer;
}
function farmLayer(image){
  const layer=document.createElement('canvas');
  layer.width=1720;layer.height=860;
  const g=layer.getContext('2d');
  g.imageSmoothingQuality='high';
  g.drawImage(image,0,0,image.width,image.height/2,0,0,layer.width,layer.height);
  return detail(layer);
}
