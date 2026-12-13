import {directionRows,titles} from './forms.js?v=3.2';
import {Duel} from './engine.js?v=3.2.1';
import {AudioDirector} from './sound.js';
import {layout,Controls} from './controls.js?v=3.2';
import {Painter} from './paint.js?v=3.2';
import {prepareFighters} from './fighters.js?v=3.2';

const $=selector=>document.querySelector(selector);
const stage=$('#stage'), canvas=$('#world');
const kickPractice=['moves','kicks'].includes(new URLSearchParams(location.search).get('practice'));
const heroes=[
  {name:'绯翎',style:'迅捷',fire:'双燕回',rise:'凤起',unique:'穿云三叠',effect:'前冲连击',super:'流火千羽',color:'#ff8a68'},
  {name:'沧澜',style:'均衡',fire:'潮生掌',rise:'涌泉',unique:'回澜式',effect:'架招反击',super:'沧海龙吟',color:'#74e8d4'},
  {name:'惊雪',style:'刚猛',fire:'霜华印',rise:'破云',unique:'霜裂',effect:'踏地震击',super:'雪落九霄',color:'#e7bcff'}
];
heroes.forEach((hero,id)=>Object.assign(hero,titles,{rise:hero.rise,heavy:['倒挂金钩','旋风后蹬','双飞燕'][id],
  spin:'回风连环腿',chase:'追星落',dive:'坠云击'}));
const scenes=[['落霞渡','wharf'],['月照台','moon'],['雪梅峰','snow']];
const position=id=>'--pos:'+id*50+'%;--tone:'+heroes[id].color;
const audio=new AudioDirector();
const painter=new Painter(canvas);
let view, duel=null, practice=false, popup='', phase='menu';
let order=[0,1,2], rivals=[1,2,0], count=[0,0], clock=0, scene=0, trainingScene=0;
let streak=0, topCombo=0, enabled=true, totalWins=0, series=0, sparring=false;
let slow=false;
const inKickLab=()=>kickPractice&&practice&&!sparring;
try{enabled=localStorage.getItem('lantern.audio')!=='off';totalWins=Number(localStorage.getItem('lantern.wins'))||0;}catch{}
let touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
let last=performance.now(),debt=0,toastId;
function resize(){
  view=layout(stage,canvas);
  stage.classList.toggle('touch',touch);
}
resize();
const control=new Controls(()=>view,()=>!!duel&&!popup&&phase!=='ko');
window.addEventListener('resize',()=>{control.clear();resize();});
document.addEventListener('contextmenu',e=>e.preventDefault());
for(const name of ['pointerdown','keydown'])document.addEventListener(name,()=>audio.unlock(),{capture:true});
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&!touch){touch=true;stage.classList.add('touch');}
},{once:true});
function notify(text){
  clearTimeout(toastId);$('#toast').textContent=text;$('#toast').classList.add('show');
  toastId=setTimeout(()=>$('#toast').classList.remove('show'),1450);
}
function syncAudio(){
  audio.setEnabled(enabled);
  $('#audio use').setAttribute('href',enabled?'#sound':'#mute');
  $('#audio').setAttribute('aria-label',enabled?'关闭声音':'开启声音');
  if($('#soundOpt'))$('#soundOpt').textContent=enabled?'声音开':'声音关';
}
function toggleAudio(){
  enabled=!enabled;
  try{localStorage.setItem('lantern.audio',enabled?'on':'off');}catch{}
  syncAudio();audio.play('tap');
}
syncAudio();$('#audio').onclick=toggleAudio;
const fs=()=>document.fullscreenElement||document.webkitFullscreenElement;
if(!document.documentElement.requestFullscreen&&!document.documentElement.webkitRequestFullscreen)$('#expand').hidden=true;
$('#expand').onclick=async()=>{
  try{
    if(fs())await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
    else{
      const html=document.documentElement;
      await (html.requestFullscreen||html.webkitRequestFullscreen).call(html);
      try{await screen.orientation.lock('landscape');}catch{}
    }
  }catch{notify('此浏览器不支持全屏');}
};
for(const e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,()=>{
  $('#expand use').setAttribute('href',fs()?'#small':'#full');
  $('#expand').setAttribute('aria-label',fs()?'退出全屏':'全屏');
  resize();
});

const rank=['先锋','次锋','压阵'];
$('#cards').innerHTML=heroes.map((h,i)=>
  '<button class="hero" style="'+position(i)+'"><div class="face"><i></i></div><span class="banner"></span><strong>'+h.name+'</strong><small><b>'+h.style+'</b>'+h.super+'</small></button>'
).join('');
const cards=[...document.querySelectorAll('.hero')];
function showOrder(){
  cards.forEach((el,id)=>{
    const at=order.indexOf(id);
    el.querySelector('.banner').textContent=rank[at];
    el.classList.toggle('first',at===0);el.setAttribute('aria-pressed',at===0);
  });
}
function choose(id){
  if(phase!=='menu'||popup)return;
  if(order[0]===id)[order[1],order[2]]=[order[2],order[1]];
  else order=[id,...order.filter(i=>i!==id)];
  $('#tip').textContent=order.map(i=>heroes[i].name).join('   ›   ')+'　·　点击调整顺序';
  showOrder();audio.play('pick',1,(id-1)*.6);
}
cards.forEach((card,id)=>card.onclick=()=>choose(id));showOrder();
function background(i){
  scene=i;
  $('#backdrop').style.backgroundImage='url(assets/'+scenes[i][1]+'.webp)';
}
function close(){
  popup='';$('#veil').hidden=true;control.clear();
  debt=0;last=performance.now();
}
function menu(){
  close();phase='menu';duel=null;clock=0;
  stage.classList.add('menu');$('#arena').hidden=true;$('#lobby').hidden=false;$('#tools').hidden=false;
  $('#toast').classList.remove('show');background(0);audio.scene('menu');
}
function start(train){
  if(!ready){
    if(loading)return;
    loading=true;
    $('#boot').hidden=false;
    const label=$('#boot');
    label.style.font="600 30px system-ui";
    label.textContent='正在载入人物动作…';
    const attempt=loadingAssets||preload();
    attempt.then(ok=>{
      label.hidden=true;loading=false;
      if(ok)start(train);
      else notify('人物未能载入，请再次点击重试');
    });
    return;
  }
  close();practice=train;phase='intro';count=[0,0];series=0;streak=0;topCombo=0;
  rivals=[order[1],order[2],order[0]];
  stage.classList.remove('menu');$('#arena').hidden=false;$('#lobby').hidden=true;$('#tools').hidden=true;
  $('#reset').hidden=!train;
  audio.scene('fight');audio.play('start');round();
}
function message(words,sub=''){
  $('#message').innerHTML=words?'<b>'+words+'</b>'+(sub?'<span>'+sub+'</span>':''):'';
}
function round(previous=null) {
  control.clear();painter.reset();clock=0;debt=0;
  phase=practice?'fight':'intro';
  background(practice?trainingScene:Math.max(...count));
  const was=previous?.winner, prior=previous?.fighters[was];
  const hp=prior?Math.min(100,Math.max(1,prior.hp)+12):100;
  duel=new Duel({player:order[count[0]],cpu:rivals[count[1]],level:count[1]+1,practice,
    hp:was===0?hp:100,energy:was===0?prior.energy:0});
  if(was===1){duel.fighters[1].hp=hp;duel.fighters[1].energy=prior.energy;}
  if(practice){
    duel.fighters[0].x=570;duel.fighters[1].x=710;
    if(inKickLab())duel.think=function(){
      // Walk the target back into reach between attempts, never during a hit.
      const [a,b]=this.fighters;
      if(b.action==='hit'||a.action!=='idle'||a.hitTimer<0||this.shots.length)return {};
      if(Math.abs(b.x-a.x)>165)return b.x>a.x?{left:true}:{right:true};
      return {};
    };
    else if(sparring)duel.think=function(){
      const [a,b]=this.fighters;
      if(Math.abs(b.x-a.x)>169)return b.x>a.x?{left:true}:{right:true};
      return {heavy:(this.clock%1.75)<.09};
    };
    message('');
  }else{
    duel.fighters[1].alt=duel.fighters[0].id===duel.fighters[1].id;
    message('第'+('一二三四五'[count[0]+count[1]])+'战',scenes[scene][0]);audio.play('round');
  }
  $('#lesson').hidden=!practice||sparring||kickPractice;
  $('#kickLab').hidden=!inKickLab();
  $('#toast').classList.remove('show');
  buildBars();updateBars();
}
$('#train').onclick=()=>start(true);
$('#play').onclick=()=>start(false);
$('#reset').onclick=()=>{if(!popup&&practice){audio.play('tap');round();}};
$('#swap').onclick=()=>{
  if(popup||!inKickLab())return;
  order.push(order.shift());rivals=[order[1],order[2],order[0]];
  $('#tip').textContent=order.map(i=>heroes[i].name).join('   ›   ')+'　·　点击调整顺序';
  showOrder();audio.play('pick');round();
};
$('#slow').onclick=()=>{
  slow=!slow;
  $('#slow').textContent=slow?'原速':'慢放';
  $('#slow').setAttribute('aria-pressed',String(slow));
  audio.play('tap');
};
const sides=[$('#p0'),$('#p1')];
let meters=[];
function buildBars(){
  meters=sides.map((el,i)=>{
    const f=duel.fighters[i];
    const roster=(i?rivals:order).map((id,j)=>j===count[i]?'':'<i class="portrait '+(j<count[i]?'out':'')+'" style="'+position(id)+'"></i>').join('');
    el.innerHTML='<div class="portrait" style="'+position(f.id)+'"></div>'+
      '<div class="info"><strong>'+heroes[f.id].name+'</strong><span class="tag">'+(i?(practice?(sparring?'陪练':'木人'):'对手'):'我方')+'</span>'+
      '<div class="reserve">'+(practice?'':roster)+'</div></div>'+
      '<div class="hp"><div class="track"><i></i><b></b></div></div><div class="energy"><div class="track"><b></b></div></div><small>气满</small>';
    return {hp:el.querySelector('.hp b'),delay:el.querySelector('.hp i'),energy:el.querySelector('.energy b')};
  });
  $('#timer span').textContent=inKickLab()?'练招 3.2':practice?'练习场':scenes[scene][0];
}
function updateBars(){
  const text=practice?'∞':String(Math.ceil(duel.time)).padStart(2,'0');
  if($('#timer b').textContent!==text)$('#timer b').textContent=text;
  for(const f of duel.fighters){
    const m=meters[f.i],full=f.energy>=100;
    if(m.health!==f.hp){
      m.hp.style.transform=m.delay.style.transform='scaleX('+f.hp/100+')';m.health=f.hp;
    }
    if(m.qi!==f.energy){
      m.energy.style.transform='scaleX('+f.energy/100+')';m.qi=f.energy;
      sides[f.i].classList.toggle('full',full);
      if(!f.i)$('[data-key=super]').classList.toggle('lit',full);
    }
  }
}
function modal(type,title,body,buttons){
  popup=type;control.clear();
  $('#heading').textContent=title;
  $('#sheet').className=type;
  $('#paper').innerHTML=body;
  $('#options').replaceChildren();
  for(const [id,label,fn,red] of buttons){
    const b=document.createElement('button');
    b.id=id;b.textContent=label;b.className='btn'+(red?' red':'');
    b.onclick=()=>{audio.play('tap');fn();};
    $('#options').append(b);
  }
  $('#veil').hidden=false;
}
function resume(){close();audio.scene('fight');}
function pause(){
  if(!duel||popup==='end')return;
  audio.scene('pause');
  modal('paused','暂停',
    '<div class="settings"><button class="quiet" id="helpOpt">出招表</button><button class="quiet" id="soundOpt"></button>'+
    (practice?'<button class="quiet" id="switchMap">更换场景</button><button class="quiet" id="dummy">'+(sparring?'切换木人':'陪练还手')+'</button>':'')+'</div>',
    [['home','返回选人',menu],['restart','重新开始',()=>start(practice)],['resume','继续',resume,true]]);
  $('#helpOpt').onclick=guide;$('#soundOpt').onclick=toggleAudio;syncAudio();
  if(practice)$('#switchMap').onclick=()=>{trainingScene=(trainingScene+1)%3;resume();background(trainingScene);if(!inKickLab())$('#timer span').textContent=scenes[trainingScene][0];};
  if(practice)$('#dummy').onclick=()=>{sparring=!sparring;resume();round();};
}
function guide(){
  const returnToPause=popup==='paused';
  const id=duel?duel.fighters[0].id:order[0],h=heroes[id];
  const moves=[
    ['移动 / 跳跃','摇杆或 W A S D'],['轻拳 / 重脚','拳 J　脚 K'],
    ['三连拳','近身连按三次拳'],['冲刺','快速连推两次方向'],
    [h.chase,'三连拳或对空命中后按脚'],[h.spin,'→ ＋ 脚 或 脚连按两次'],
    [h.dive,'空中按技'],['技能 / 满气绝招','键盘 U / I'],
    [h.heavy+' / 飞踢','单按脚 / 空中按脚'],['防御 / 招架','按后 / 命中瞬间按后'],
    [h.fire,'↓ → 拳　或　技'],[h.rise,'↓ ← 拳　或　↓ 技'],
    [h.unique+' · '+h.effect,'↓ → 脚 / → 技'],[h.super,'↓ → ↓ → 拳　或　绝']
  ];
  const basics=
    '<div class="moves">'+moves.map(([k,v])=>'<div><b>'+k+'</b><span>'+v+'</span></div>').join('')+'</div>'+
    '<p class="note">面向左侧时左右相反。后＋脚高踢。第一脚命中再按脚接横扫。按住下＋脚蓄气。</p>'+
    '<p class="note">三人轮流上场，胜者回复 12 点体力并保留气力。先击败对方三人即胜。</p>';
  const nameOf=label=>label==='腾空踢'?h.heavy:label==='升龙'?h.rise:label;
  // Use the same arrow at every angle. Some mobile fonts shrink diagonal arrows.
  function directionIcon(dir){
    const turn='→↘↓↙←↖↑↗'.indexOf(dir);
    if(turn<0)return dir;
    const label=['前','前下','下','后下','后','后上','上','前上'][turn];
    return '<svg viewBox="0 0 24 24" role="img" aria-label="'+label+'"><title>'+dir+'</title>'+
      '<path transform="rotate('+turn*45+' 12 12)" d="M3 12h18m-7-7 7 7-7 7"/></svg>';
  }
  const directions=
    '<table class="directions"><caption>面向右侧出招，换边后左右相反</caption>'+
    '<thead><tr><th scope="col">方向</th><th scope="col">拳 <kbd>J</kbd></th>'+
    '<th scope="col">脚 <kbd>K</kbd></th><th scope="col">拳脚 <kbd>L</kbd></th></tr></thead><tbody>'+
    directionRows.map(([dir,...labels])=>
      '<tr><th scope="row">'+directionIcon(dir)+'</th>'+
      labels.map(label=>'<td>'+nameOf(label)+'</td>').join('')+'</tr>'
    ).join('')+'</tbody></table>'+
    '<p class="note">按「拳脚」或 L 合击，也可同时按拳和脚。按住 ↓ ＋ 脚蓄气。</p>';
  function show(byDirection){
    const keepFocus=$('#switchGuide')?.matches(':focus-visible');
    modal('guide',h.name+' · '+(byDirection?'方向出招表':'基础与连招'),byDirection?directions:basics,
      [['switchGuide',byDirection?'基础与连招':'方向出招表',()=>show(!byDirection)],
       ['dismiss','返回',returnToPause?pause:close,true]]);
    if(keepFocus)$('#switchGuide').focus();
  }
  show(true);
}
$('#openMoves').onclick=$('#manual').onclick=()=>{audio.play('tap');guide();};
$('#pauseBtn').onclick=pause;
function finish(won){
  phase='end';audio.scene('end');audio.play(won?'win':'lose');
  if(won){totalWins++;try{localStorage.setItem('lantern.wins',String(totalWins));}catch{}}
  modal('end',won?'夺魁':'惜败',
    '<div class="winrow">我方 <b>'+count[1]+' ∶ '+count[0]+'</b> 对手</div>'+
    '<p>最高连击 '+topCombo+'　·　最多连胜 '+streak+'　·　累计夺魁 '+totalWins+'</p>',
    [['home','返回选人',menu],['again','再战一场',()=>start(false),true]]);
}
function escape(){
  if(popup==='end')return menu();
  if(popup==='guide')return $('#dismiss').click();
  if(popup==='paused')return resume();
  if(duel)pause();
}
window.addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(e.code==='Escape'||(duel&&e.code==='KeyP')){e.preventDefault();escape();return;}
  if(e.code==='Enter'&&document.activeElement?.matches('button:focus-visible'))return;
  if(popup){
    if(e.code==='Enter')$('#options .red')?.click();
    return;
  }
  if(duel){if(practice&&e.code==='KeyR')round();return;}
  if(e.code==='Enter'||e.code==='Space'){e.preventDefault();start(false);}
  if(e.code==='KeyT')start(true);
  if(e.code==='ArrowLeft'||e.code==='ArrowRight')choose((order[0]+(e.code==='ArrowLeft'?2:1))%3);
  if(/^Digit[123]$/.test(e.code))choose(+e.key-1);
});
function suspend(){
  control.clear();
  if(duel&&!popup)pause();
}
window.addEventListener('blur',suspend);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){suspend();audio.scene('pause');}
  else if(!duel)audio.scene('menu');
});


function simulate(dt){
  clock+=dt;
  if(phase==='intro'){
    if(clock>=.92){
      phase='fight';clock=0;message('开战');audio.play('swing',2);
    }
    return;
  }
  if(phase==='fight'&&!practice&&clock>.42&&$('#message').firstChild)message('');
  duel.step(dt,phase==='fight'?control.sample():{});
  for(const e of duel.events.splice(0)){
    if(e.type==='empty'){notify('气力不足，按住 ↓ 和脚蓄气');continue;}
    painter.emit(e,duel,heroes);
    if(practice&&e.i===0&&e.type==='skill'&&e.move==='chase')$('#lesson').hidden=true;
    audio.play(e.type==='stomp'?'land':e.type,e.power,(e.x-640)/950);
  }
  topCombo=Math.max(topCombo,duel.fighters[0].hits);
  if(phase==='fight'&&duel.winner>=0){
    phase='ko';clock=0;control.clear();
    message(duel.time<=0?'时尽':'击倒',heroes[duel.fighters[duel.winner].id].name+'胜');
  }
  if(phase==='ko'&&clock>1.38){
    const loser=1-duel.winner;
    count[loser]++;
    series=loser===0?0:series+1;
    streak=Math.max(streak,series);
    if(count[loser]===3){message('');finish(loser===1);}
    else round(duel);
  }
}
function render(now){
  const delta=Math.min(.067,Math.max(0,(now-last)/1000))*(slow && duel && inKickLab() ? .5 : 1);last=now;
  if(!popup){
    if(duel){
      debt+=delta;
      while(debt>=1/60&&!popup){debt-=1/60;painter.capture(duel);simulate(1/60);}
      updateBars();
    }
    painter.draw(delta,view.span,duel,scene,debt*60);
  }
  requestAnimationFrame(render);
}
let ready=false,loading=false,loadingAssets=null;
function preload(){
  loadingAssets=prepareFighters((n,total)=>{
    if(loading)$('#boot').textContent='正在载入人物动作　'+n+' / '+total;
  }).then(()=>ready=true).catch(()=>false).finally(()=>{loadingAssets=null;});
  return loadingAssets;
}
preload();
$('#boot').style.pointerEvents='auto';
$('#boot').hidden=true;
if(kickPractice)start(true);
requestAnimationFrame(render);
for(const [,file] of scenes.slice(1)){
  const img=new Image();img.fetchPriority='low';img.src='assets/'+file+'.webp';
}
