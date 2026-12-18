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
  outdoors.spawn(loaded && state.meal!=="none");

  const title = state.avatar + ' ' + state.name;
  $('#identity').textContent = title;

  all('.hero, .yard .npc').forEach(el => {
    el.querySelector('.face').textContent = state.avatar;
    el.querySelector('.tag').textContent = state.name;
  });
  if(loaded && state.meal!=='none'){show('inn');return lobby()}
  if(loaded)return home('你回到了自家小院。');
  home('鸡叫了三遍，你才从被窝里钻出来。灶上还冒着热气，篱笆外已经有人挑着菜进镇了。');
};
function home(text) {
  $('#morning').textContent = text;
  show('home');
}
$('#breakfast').onclick = async () => {
  const ate=state.ate;
  if(!ate && !await act('breakfast'))return;
  home(ate ? '锅洗得干干净净，晾在灶旁。' : '一碗小米粥，半碟腌萝卜。你吃饱了，顺手把锅洗了。');

};
$('#rest').onclick = () => home('你坐在门槛上晒太阳。一只麻雀蹦过来，歪着脑袋瞧你。');
$('#chest').onclick = () => home('你把旧布衫叠好，收在木箱里。箱底还压着一只去年春天扎的纸鸢。');
all('[data-back]').forEach(el => el.onclick = () => show('town'));


const places = {
  school:['白马书院','隔墙传来朗朗书声。一个迟到的学生提着鞋，踮脚溜进了院门。'],
  market:['灯市街','糖人摊边挤满了孩子。布庄门前，伙计正把一匹蓝布展开给客人看。'],
  river:['西凉河','柳枝拂过水面，船家撑篙离岸。船头一只白鹅，叫得比船家还响。'],
  smith:['铁匠铺','风箱一响，炉火窜得老高。门边排着几把等人来取的新锄头。']
};
function say(who, line, choices) {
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
  say('大堂 · 点击人物交谈','窗边有张空桌。邻桌两位客商压低了嗓门，正说着什么。',[listen,mealSteps[state.meal],['离开客栈',leave]]);
}
async function leave() {
  if(!await act('leave'))return;
  show('town');
}
$('#inn [data-back]').onclick = leave;
async function enterInn() {
  if(!await act('visit'))return;
  show('inn');
  const greeting = state.paid ? '又来了，今儿还吃葱花炒蛋吗？' :
    state.visits > 1 ? '又见面了！窗边那桌空着呢。' : '客官，里面请！吃点什么，还是歇歇脚？';
  say('白展堂', greeting, [['我先看看',lobby],mealSteps.none,listen,['打听住店',()=>say('白展堂','楼上是客房，今儿暂不接客。',[['回到大堂',lobby]])]]);
}
const talks = {
  白展堂:['客官，有什么事儿？','哪儿坐着清静？','窗边吧。就是别挨着那笼画眉，它比我还能说。'],
  佟湘玉:['额滴神呀，客官里面请！','今儿生意如何？','门口来来回回十几趟，额还当来了个商队。仔细一看，是个卖糖人的绕圈圈。'],
  郭芙蓉:['忙着呢！你先坐会儿，茶水马上就来。','在忙什么？','刚扫完地，一阵风全吹回来了。你说这风是不是专挑我值日的时候来？'],
  李大嘴:['想吃点啥？今儿厨房里有新鲜的菜。','炒蛋有什么诀窍？','葱花先别急着下。等蛋快熟了再撒，那香味儿才留得住。']
};
all('[data-npc]').forEach(el => {
  const name = el.dataset.npc;
  const [intro, question, answer] = talks[name];
  el.onclick = () => say(name,intro,[
    [question,()=>say(name,answer,[['结束交谈',lobby]])],['改天再聊',lobby]
  ]);
});



