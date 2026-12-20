// Each background uses a 600 × 300 logical grid. Doors carry the landing point.
const districts={
 hall:{title:'同福客栈 · 大堂',art:0,area:[48,162,550,273],
 blocks:[[69,172,121,212],[56,231,112,278],[198,155,280,264],[476,171,530,210],[484,226,548,279],[285,154,313,167]],
 points:[['正门',308,269,'town',574,384],['长桌',184,220,'meal'],['楼梯',305,182,'upper',310,211],['蓝帘 · 后院',444,169,'yard',53,90],['靠窗桌',461,231,'meal']],
 people:[
 ['白展堂','#365677',[320,250,'迎客'],[320,218,'收碗'],[442,218,'端菜'],[442,174,'取菜'],[442,218,'上菜'],[320,218,'擦桌']],
 ['佟湘玉','#9c3933',[147,170,'核账'],[173,222,'招呼客人'],[148,193,'看账本']],
 ['吕秀才','#546957',[81,165,'拨算盘'],[130,165,'记账']],
 ['郭芙蓉','#8c5276',[358,183,'扫地'],[373,253,'拧抹布'],[441,251,'擦桌子'],[373,253,'扫地']]]},
 yard:{title:'同福客栈 · 后院',art:1,area:[25,77,574,276],
 blocks:[[83,75,372,114],[367,75,535,124],[108,127,154,161],[184,144,252,213],[20,178,153,279],[410,144,542,251],[461,110,534,151]],
 points:[['回大堂',46,91,'hall',443,183],['厨房',224,125,'kitchen',290,240],['男寝',418,133,'men'],['井边',263,195,'well'],['石磨',158,151,'mill'],['女寝',174,248,'women'],['后门出街',560,209,'town',834,318]],
 people:[['莫小贝','#c94835',[191,241,'踢毽子'],[293,231,'找毽子'],[308,158,'背书'],[293,231,'踢毽子']]]},
 upper:{title:'二楼 · 回廊',art:4,area:[58,151,542,216],blocks:[],
 points:[['下楼',310,213,'hall',309,189],['西客房',105,159,'guest'],['东客房',308,155,'guest'],['掌柜房',492,158,'privateRoom']],people:[]},
 kitchen:{title:'后厨',art:5,area:[90,134,449,248],blocks:[],
 points:[['回后院',286,241,'yard',231,133],['灶台',136,147,'stove'],['案板',437,189,'prep']],
 people:[['李大嘴','#637447',[166,148,'看火候'],[306,175,'备碗'],[424,152,'切菜'],[301,217,'送热汤']]]},
 farm:{title:'七侠镇郊 · 田埂',art:2,area:[0,0,600,300],blocks:[[143,120,174,141]],
 paths:['M106 130L152 111 189 116 187 141 231 161 292 154 388 172 498 146 588 119 588 144 473 180 393 193 284 185 208 197 174 235 151 228 190 181 158 148 115 151Z','M427 179L518 140 557 111 564 124 530 152 462 182Z','M155 219L128 257 52 263 27 288 133 290 174 226Z'],
 points:[['进屋',121,136,'home'],['院门',190,159,'gate'],['溪桥',165,222,'fish'],['菜地',510,152,'harvest'],['进七侠镇',571,139,'town',258,766]],
 people:[['挑菜人','#827234',[259,174,'歇脚'],[381,182,'赶早市'],[462,165,'看菜'],[381,182,'挑菜']]]},
 post:{title:'十八里铺 · 驿道',art:6,area:[15,141,584,193],blocks:[],
 points:[['回七侠镇',169,189,'returnCart'],['货栈',439,143,'warehouse'],['驿亭',90,148,'postTea']],
 people:[['车夫','#734335',[126,187,'喂马'],[177,188,'等客']],['货栈伙计','#4b7158',[392,148,'点货'],[479,148,'验布']],['脚夫','#9e6939',[33,171,'赶路'],[532,172,'送货']]]}
};
const remarks={
 men:'屋里一侧摆着书案，另一侧挂着围裙。先别打扰人家休息。',women:'门边晾着一件短褂，窗下压着半本习字帖。',privateRoom:'红帘后是掌柜的住处，未经允许别进去。',guest:'客房门虚掩着。要住店，得先下楼问过掌柜。',gate:'出院往东是进镇路，沿田埂向南可到溪桥。',fish:'溪水里闪过两道银光，惊起桥下的白鹭。',mill:'磨盘缝里还留着豆渣，今早磨过豆浆。',stove:'小火煨着一锅汤，热气从锅盖边冒出来。',prep:'案板上码着姜丝和葱段，旁边是刚包好的饺子。',postTea:'亭下有免费凉茶。车夫说返程的车会等你。'};
function encounter(key){
  if(key==="west"||key==="goods"||key==="math"||Object.values(civicActors).includes(key))return civic(key);
  const answer=(who,line,options=[])=>say(who,line,[...options,[who.endsWith('行囊')?'继续赶路':'先走了',lobby]]);
  const trade=(label,action,result)=>[label,async()=>{
    if(await act(action))answer('随身行囊',result+'　'+purse());
  }];
  if(remarks[key])return answer('四下看看',remarks[key]);
  switch(key){
    case 'pawn':return answer('通源当铺',state.pledged?'当票在手，随时可赎。今儿不收利钱。':'这枚旧铜扣，可当五文，拿当票来赎。',state.pledged?(state.coins>=5?[trade('赎回铜扣 · 五文','redeem','铜扣已赎。')]:[]):[trade('典当铜扣 · 得五文','pawn','当票收好了。')]);
    case 'rouge':return answer('桃花胭脂铺','今春的桃花胭脂，一盒四文。',state.coins>=4?[trade('买一盒 · 四文','rouge','荷包里多了股花香。')]:[]);
    case 'herb':return answer('百草堂','薄荷包，放在枕边能闻见清香。',state.coins>=1?[trade('买薄荷包 · 一文','mint','收好薄荷包。')]:[]);
    case 'well':return answer('井边',state.water?'水壶还满着。':'井水清凉，绳上系着只木桶。',state.water?[]:[trade('打壶水','water','装满了水壶。')]);
    case 'harvest':return answer('自家菜畦',state.greens?'篮子满了，先把这篮菜送去灯市街吧。':state.picked?'今早这茬菜已经摘完了。':'青菜正嫩，灯市街的摊主会收。',state.picked||state.greens?[]:[trade('摘一篮菜','pick','摘了一篮青菜。')]);
    case 'sell':return answer('菜摊','今儿收鲜菜，一篮六文。',state.greens?[trade('卖掉青菜','sell','收下六文。')]:[]);
    case 'bun':return answer('包子铺','刚出笼的菜包，两文一个。',state.coins>=2?[trade('买一个 · 两文','bun','油纸包好，趁热吃。')]:[]);
    case 'cloth':return answer('布庄',state.checked?'货单我看过了。涨的是细绢，粗布还按老价。':state.rumor?'十八里铺的货还没来。问问那边货栈的伙计吧。':'粗布耐穿，细绢好看。客官想瞧哪种？');
    case 'warehouse':return answer('货栈','今早新到的货单。',state.checked?[]:[trade('核对布价','check','细绢涨了，粗布没涨。')]);
    case 'cart':return answer('车夫','东去十八里铺，三文包往返。',state.coins>=3?[['搭车 · 三文',async()=>{if(await act('ride'))outdoors.travel('post',197,174)}]]:[]);
    case 'returnCart':return answer('车夫','回程不另收钱，坐稳了。',[['回灯市街',async()=>{if(await act('return'))outdoors.travel('town',1146,377)}]]);
    case 'alley':return answer('后巷','这条小巷通同福客栈后院。',[['从后门进去',()=>outdoors.travel('yard',553,195)]]);
    case 'bag':return answer('行囊',purse()+(state.checked?' · 已核实：细绢涨价，粗布未涨。':state.rumor?' · 听说十八里铺布价涨了。':''),[...(state.book?[[ '读《桥工小记》',()=>civic('read')]]:[]),...(state.buns?[trade('吃一个包子','snack','热乎乎的。')]:[])]);
    case 'show':return answer('卖艺人','看好喽！再加一只球，敢不敢猜我接得住？',[['看他加一只球',()=>{lobby();outdoors.encore()}]]);
  }
}
function purse(){return '算学 '+state.study+' · '+state.coins+' 文 · 包子 '+state.buns+(state.greens?' · 青菜一篮':'')+(state.pledged?' · 当票':' · 铜扣')+(state.rouge?' · 胭脂×'+state.rouge:'')+(state.mint?' · 薄荷包×'+state.mint:'')+(state.water?' · 井水一壶':'')}
