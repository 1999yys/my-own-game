const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const state = {name:'', avatar:$('.selected').dataset.avatar, ate:false, meal:'none', paid:false, visits:0, rumor:false};

function show(id) {
  all('.screen').forEach(el => el.classList.toggle('active', el.id === id));
  window.scrollTo(0,0);
}
all('.avatar').forEach(button => button.onclick = () => {
  $('.selected').classList.remove('selected');
  button.classList.add('selected');
  state.avatar = button.dataset.avatar;
});
const saves = document.createElement('div');
$('#enter').after(saves);
fetch('/api/saves').then(r=>r.json()).then(rows=>{
  for(const row of rows){
    const b=document.createElement('button');
    b.className='choice';
    b.textContent='继续 · '+row.name+' #'+row.id;
    b.onclick=async()=>{if(await act('load',{id:row.id})) begin(true)};
    saves.append(b);
  }
}).catch(()=>saves.textContent='请运行 start.cmd 并打开 http://127.0.0.1:3210');
async function act(action,extra={}){
  document.body.inert=true;
  try{
    const r=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:state.id,version:state.version,action,...extra})});
    if(!r.ok) throw Error(String(r.status));
    Object.assign(state,await r.json());
    return true;
  }catch(e){
    alert(e.message==='409'?'存档已变化，请刷新后继续。':'操作未保存，请检查本地服务。');
    return false;
  }finally{document.body.inert=false}
}
$('#enter').onclick = async () => {
  state.name = $('#playerName').value.trim() || '小满';
  if(await act('create',{name:state.name,avatar:state.avatar})) begin(false);
};
function begin(loaded){


  const title = state.avatar + ' ' + state.name;
  $('#identity').textContent = title;

  show('town');
  if(loaded && state.meal!=='none')return outdoors.enter('饭桌还给你留着。');
  if(state.away)return outdoors.travel('post',197,174);
  outdoors.travel('farm',136,144);
  if(!loaded)home('一声鸡鸣把你叫醒。灶上还温着粥，院外有人挑着菜往镇里赶。');
}
function home(text){
  say('郊外茅屋 · 第'+state.day+'天',text,[
    ['揭开锅盖',async()=>{
      if(state.ate)return home('锅洗得干干净净，晾在灶旁。');
      if(await act('breakfast'))home('喝完一碗小米粥，你把锅洗了。');
    }],
    ['整理家当',()=>home('旧布衫下压着一只去年的纸鸢。'+purse())],
    ['坐一会儿',()=>home('麻雀蹦上门槛，歪着脑袋瞧你。')],
    ['睡到明早',async()=>{
      if(await act('sleep'))home('天亮了。远处飘来几声牛铃，菜畦里挂着露水。');
    }],
    ['走到院外',lobby]
  ]);
}
const places = {
  school:['白马书院','隔墙传来朗朗书声。一个迟到的学生提着鞋，踮脚溜进了院门。'],
  market:['灯市街','糖人摊边挤满了孩子。布庄门前，伙计正把一匹蓝布展开给客人看。'],
  river:['西凉河','柳枝拂过水面，船家撑篙离岸。船头一只白鹅，叫得比船家还响。'],
  smith:['铁匠铺','风箱一响，炉火窜得老高。门边排着几把等人来取的新锄头。']
};
function say(who, line, choices) {
  document.querySelector('#talk').hidden=false;
  $('#closeTalk').textContent=who.endsWith('行囊')?'收起行囊 Esc':'关闭 Esc';
  $('#speaker').textContent = who;
  $('#dialogue').textContent = line;
  $('#choices').replaceChildren();
  for (const [label, action] of choices) {
    const button = document.createElement('button');
    button.className = 'choice';
    button.textContent = label;
    button.onclick = action;
    $('#choices').append(button);
  }
}
const listen = ['旁听邻桌', async () => {
  if(!await act('listen'))return;

  say('邻桌客商','听说十八里铺的布涨价了。咱们镇上的布庄，可还有存货？', [['收回心思',lobby]]);
}];
const mealSteps = {
  none:['点一份家常菜', async () => {
    if(!await act('order'))return;
    say('郭芙蓉','茶给你沏好了。菜还得等一会儿，先坐坐。', [[ '坐回桌边', lobby ],listen]);
  }],
  ordered:['等菜上桌，吃饭', async () => {
    if(!await act('eat'))return;
    say('桌边','一盘葱花炒蛋，一碗白饭。你连最后一粒米也扒干净了。', [mealSteps.served,['再坐坐',lobby]]);
  }],
  served:['结账（八文）', async () => {
    if(!await act('pay'))return;
    say('白展堂','八文，收好啦。茶还热着呢，慢慢喝。', [['留在大堂',lobby]]);
  }]
};
function lobby() {
  document.querySelector('#talk').hidden=true;
  outdoors.resume();
}
document.querySelector('#closeTalk').onclick=lobby;
async function leave() {
  if(await act('leave'))outdoors.exit();
}
async function enterInn() {
  if(!await act('visit'))return;
  const greeting = state.paid ? '又来了，今儿还吃葱花炒蛋吗？' :
    state.visits > 1 ? '又见面了！窗边那桌空着呢。' : '客官，里面请！吃点什么，还是歇歇脚？';
  outdoors.enter(greeting);
}
const talks = {
  白展堂:['客官，有什么事儿？','哪儿坐着清静？','窗边吧。就是别挨着那笼画眉，它比我还能说。'],
  佟湘玉:['额滴神呀，客官里面请！','今儿生意如何？','门口来来回回十几趟，额还当来了个商队。仔细一看，是个卖糖人的绕圈圈。'],
  郭芙蓉:['忙着呢！你先坐会儿，茶水马上就来。','在忙什么？','刚扫完地，一阵风全吹回来了。你说这风是不是专挑我值日的时候来？'],
  李大嘴:['想吃点啥？今儿厨房里有新鲜的菜。','炒蛋有什么诀窍？','葱花先别急着下。等蛋快熟了再撒，那香味儿才留得住。']
};
function chat(name){
  if(civicActors[name])return civic(civicActors[name]);
  if(townJobs[name])return encounter(townJobs[name]);
  const action={'摊主':'sell','包子娘':'bun','卖艺人':'show','布商':'cloth','货栈伙计':'warehouse','车夫':outdoors.location()==='post'?'returnCart':'cart'}[name];
  if(action)return encounter(action);
  const lines={
    吕秀才:['这笔账总差两文……你可见有人赊了包子？','借本书看看？','先借你这本。翻页别蘸茶水，上次的书还带着茶香。'],
    莫小贝:['你帮我瞧着点，先生来没来？','找什么呢？','毽子飞过井台了。等我踢满十个就去背书！'],
    邢捕头:['街上人多，钱袋收好。','马车在哪儿？','沿着灯笼往东走，布庄门外就能瞧见车。'],
    挑菜人:['你家的菜也该摘了。','往哪儿卖？','灯市街南边有个小摊，给的价钱公道。'],
    过路客:['好香！','闻到什么？','街西头的菜包刚出笼。'],
    脚夫:['这捆布要送七侠镇。','路上顺利吗？','昨天耽搁了半日，今早才过桥。']
  };
  if(lines[name]){const [intro,q,a]=lines[name];return say(name,intro,[[q,()=>say(name,a,[['告辞',lobby]])]])}
  const [intro,question,answer]=talks[name];
  const options=[[question,()=>say(name,answer,[['结束交谈',lobby]])]];
  if(name==='白展堂'){
    options.push(mealSteps[state.meal],['打听住店',()=>say(name,'楼上是客房，今儿暂不接客。',[['回到大堂',lobby]])]);
  }
  say(name,intro,options);
}
function atTable(){
  say('窗边的桌子','邻桌两位客商压低了嗓门，正说着什么。',[listen,mealSteps[state.meal]]);
}
