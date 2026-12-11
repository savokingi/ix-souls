import './campaign-shell.js?v=0.6.0';
import {clamp,damp,lerp,random,smooth} from './math.js';
import {STAGES,createStage} from './campaign.js?v=0.6.0';
import {Adventure} from './adventure.js';
import {drawAdventure,drawAdventureBackground} from './adventure-art.js?v=0.6.0';
import {CampaignRenderer} from './campaign-world.js';
import {createPlayer,stepPlayer} from './physics.js?v=0.6.0';
import {updateStaminaMeter} from './stamina.js';
import {drawCat,updateCatRig} from './cat.js?v=0.6.0';
import {AudioEngine} from './audio.js';
import {wakePose,homePose,WAKE_DURATION,HOME_DURATION} from './cinematics.js';
import {emptyProgress,readProgress,writeProgress,CAMPAIGN_STORAGE} from './campaign-save.js?v=0.6.0';

const $=id=>document.getElementById(id),canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:false});
const audio=new AudioEngine(),world=new CampaignRenderer(),coarse=matchMedia('(pointer:coarse)').matches;
let storage;try{storage=window.localStorage;}catch{storage=null;}
let progress=readProgress(storage,STAGES.length),stage=createStage(0),adventure=new Adventure(stage);
const state={mode:'menu',menu:true,level:stage,adventure,player:createPlayer(180,552),switches:adventure.switches,
  collected:new Set(),checkpoint:stage.checkpoints[0],particles:[],elapsed:0,respawn:0,maxX:0,
  cinemaTime:0,cinemaStartX:0,homeDepth:0,catOpacity:1,chapterTimer:0,noticeTimer:0,screenFade:0};
const view={w:1280,h:760,camera:{x:0,y:0},time:0,zoom:1.9};
const input={left:false,right:false,jump:false,jumpPressed:false,run:false,slow:false,down:false,interact:false,action:false};
if(coarse)document.querySelector('.pause-help').innerHTML='Стрелки слева — идти · Двойная стрелка — бег<br>Кнопка тихого шага — красться и прятаться<br>↑ — прыжок / подтянуться · ↓ — отпустить край<br>Кнопка с котом — действие; удерживать и идти — тянуть';
const heldKeys=new Set(),pointers=new Map();
let last=0,accumulator=0,muted=false,menuCameraX=0,wakeTarget=0,mapReturn='menu',mapFocus=null;
let transition=null,saveTimer=0,storageWarned=false,noticeText='',lastObjective='';

function safeSave(){
  if(!state.menu&&!['complete','homecoming','ending','map'].includes(state.mode)){
    const old=progress.levels[stage.index]||{};
    progress.levels[stage.index]={...old,memories:old.completed?[...new Set([...(old.memories||[]),...state.collected])]:[...state.collected],checkpoint:Math.max(0,stage.checkpoints.indexOf(state.checkpoint)),adventure:adventure.serialize()};
    progress.current=stage.index;
  }
  const saved=writeProgress(storage,progress);
  if(!saved&&!storageWarned){storageWarned=true;notice('Браузер не сохраняет прогресс. Путь останется доступен до закрытия вкладки.',6);}
  $('continue').hidden=!Object.keys(progress.levels).length;
}
function resize(){
  const rect=canvas.getBoundingClientRect();
  const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(4_000_000/Math.max(1,rect.width*rect.height)));
  canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);
  view.w=Math.max(500,760*rect.width/Math.max(1,rect.height));view.h=760;
  if(state.menu){menuCameraX=180-view.w*.67;view.camera.x=menuCameraX;}
}
window.addEventListener('resize',resize);resize();
function clearInput(){
  heldKeys.clear();pointers.clear();for(const key of Object.keys(input))input[key]=false;
  for(const button of document.querySelectorAll('[data-control]')){button.classList.remove('active');if(['run','slow'].includes(button.dataset.control))button.setAttribute('aria-pressed','false');}
}
function notice(text,duration=4){
  if(!text)return;
  noticeText=text;$('notice').textContent=text;$('notice').classList.add('visible');state.noticeTimer=duration;
}
function burst(x,y,color='#e7d2a0',count=12){
  const r=random(Math.floor(view.time*8107)+count);
  for(let i=0;i<count;i++){const life=.5+r()*.7;state.particles.push({x,y,vx:(r()-.5)*65,vy:-15-r()*35,size:1+r()*1.3,life,max:life,color});}
  if(state.particles.length>150)state.particles.splice(0,state.particles.length-150);
}
function hud(){
  $('chapter').textContent=stage.title;
  $('stage-number').textContent=`${String(stage.index+1).padStart(2,'0')} / ${STAGES.length}`;
  $('memories').textContent=`${state.collected.size} / ${stage.memories.length}`;
  $('route-fill').style.width=`${((stage.index+clamp(state.maxX/stage.end,0,1))/STAGES.length)*100}%`;
  const pending=stage.exit.requires.filter(flag=>!adventure.isOpen(flag));
  let needed=adventure.entities.find(entity=>pending.includes(entity.controls??entity.id)||pending.includes(entity.requires));
  if(needed?.type==='guardian'&&!adventure.isOpen(needed.requires))needed=adventure.entities.find(entity=>entity.controls===needed.requires)||needed;
  const goals={rope:'Натяни трос, чтобы открыть следующий переход.',bell:'Позвони в колокол и открой дальний переход.',lantern:'Зажги фонарь, чтобы хранитель открыл тропу.',guardian:'Подойди к хранителю у зажжённого фонаря.',kitten:needed?.active?'Проводи котёнка до выхода. Он ждёт у закрытых переходов.':'Найди котёнка и позови его кнопкой действия.'};
  const extended=stage.checkpoints.some(cp=>cp.x>3000&&state.player.x>=cp.x);
  const objective=needed&&extended?goals[needed.type]||stage.goal:extended?'Продолжай путь к дальнему фонарю. Верхние тропы скрывают воспоминания.':adventure.objective||stage.goal;
  if(objective!==lastObjective){$('objective-text').textContent=objective;lastObjective=objective;}
}
function showStage(){
  $('chapter-card').hidden=false;
  $('chapter-number').textContent=`УРОВЕНЬ ${String(stage.index+1).padStart(2,'0')} ИЗ ${STAGES.length}`;
  $('chapter-title').textContent=stage.title;$('chapter-description').textContent=stage.description;
  $('chapter-card').classList.add('show');state.chapterTimer=4.5;
}
function setPlayUI(){
  $('notice').hidden=false;
  for(const id of ['intro','intro-footer','ending','pause-panel','level-complete','stage-map'])$(id).hidden=true;
  for(const id of ['journey','pause','map-button','route','objective','hint'])$(id).hidden=false;
  $('touch').hidden=!coarse;document.body.classList.add('playing');document.body.classList.remove('departing');
}
function loadStage(index,restore=true){
  clearInput();stage=createStage(index);
  const saved=restore?progress.levels[index]:null;
  adventure=new Adventure(stage,saved?.adventure);
  state.level=stage;state.adventure=adventure;state.switches=adventure.switches;
  state.collected=new Set(saved?.memories||[]);
  state.checkpoint=stage.checkpoints[Math.min(saved?.checkpoint||0,stage.checkpoints.length-1)]||stage.spawn;
  const spawn=restore&&saved?state.checkpoint:stage.spawn;
  state.player=createPlayer(spawn.x,spawn.y);state.player.platform=null;
  state.mode='playing';state.menu=false;state.elapsed=0;state.maxX=spawn.x;
  state.particles=[];state.respawn=0;state.cinemaTime=0;state.homeDepth=0;state.catOpacity=1;
  state.noticeTimer=0;$('notice').classList.remove('visible');
  lastObjective='';view.zoom=1;view.camera.x=Math.max(0,spawn.x-view.w*.36);view.camera.y=spawn.y-540;
  progress.current=index;setPlayUI();showStage();hud();safeSave();
  $('scene').focus({preventScroll:true});
}
function begin(continuing=false){
  if(state.mode==='awakening')return;
  audio.unlock();audio.setMuted(muted);clearInput();document.activeElement?.blur();
  wakeTarget=continuing?progress.current:0;
  if(state.mode==='menu'){
    state.mode='awakening';state.cinemaTime=0;state.player=createPlayer(180,552);
    document.body.classList.add('departing');
  }else loadStage(wakeTarget,continuing);
}
function fadeToStage(index,restore=true){
  clearInput();$('stage-map').hidden=true;$('level-complete').hidden=true;
  state.mode='transition';transition={elapsed:0,index,restore,loaded:false};
  $('touch').hidden=true;$('hint').hidden=true;audio.setMuted(muted);
}
function pause(){
  if(state.mode!=='playing')return;
  state.mode='paused';clearInput();safeSave();$('pause-panel').hidden=false;$('touch').hidden=true;$('hint').hidden=true;
  $('chapter-card').hidden=true;
  audio.setMuted(true);$('resume').focus();
}
function resume(){
  if(state.mode!=='paused')return;
  state.mode='playing';clearInput();$('pause-panel').hidden=true;$('touch').hidden=!coarse;$('hint').hidden=false;
  $('chapter-card').hidden=false;
  audio.setMuted(muted);last=performance.now();$('scene').focus({preventScroll:true});
}
function menu(){
  if(!state.menu)safeSave();clearInput();state.mode='menu';state.menu=true;state.player=createPlayer(180,552);
  state.cinemaTime=0;state.homeDepth=0;state.catOpacity=1;state.screenFade=0;view.zoom=1.9;
  menuCameraX=180-view.w*.67;view.camera.x=menuCameraX;view.camera.y=0;
  for(const id of ['pause-panel','ending','journey','pause','map-button','route','hint','touch','level-complete','stage-map','objective'])$(id).hidden=true;
  $('intro').hidden=false;$('intro-footer').hidden=false;
  document.body.classList.remove('playing','departing');$('chapter-card').classList.remove('show');$('notice').classList.remove('visible');
  $('continue').hidden=!Object.keys(progress.levels).length;audio.setMuted(muted);$('start').focus();
}
function respawn(message='Фонарь рядом. Попробуем другой путь.'){
  const cp=adventure.checkpoint;
  if(cp&&stage.checkpoints.includes(cp)&&cp.x>state.checkpoint.x)state.checkpoint=cp;
  adventure.reset();state.switches=adventure.switches;
  state.player=createPlayer(state.checkpoint.x,state.checkpoint.y);state.respawn=.7;
  view.camera.x=Math.max(0,state.player.x-view.w*.36);view.camera.y=state.player.y-540;
  clearInput();notice(message,3);safeSave();
}
function completeStage(){
  clearInput();safeSave();
  const saved=progress.levels[stage.index];saved.completed=true;
  saved.bestTime=saved.bestTime===null||saved.bestTime===undefined?state.elapsed:Math.min(saved.bestTime,state.elapsed);
  saved.checkpoint=0;saved.adventure=null;
  progress.unlocked=Math.max(progress.unlocked,Math.min(STAGES.length-1,stage.index+1));
  progress.current=Math.min(STAGES.length-1,stage.index+1);
  writeProgress(storage,progress);audio.collect();
  $('chapter-card').classList.remove('show');$('touch').hidden=true;$('hint').hidden=true;
  if(stage.index===STAGES.length-1){
    state.mode='homecoming';state.cinemaTime=0;state.cinemaStartX=state.player.x;
    for(const entity of adventure.entities)if(entity.type==='kitten')entity.homeStartX=entity.x;
    for(const id of ['pause','objective','notice'])$(id).hidden=true;
    return;
  }
  state.mode='complete';$('level-complete').hidden=false;$('completed-name').textContent=stage.title;
  $('completed-copy').textContent=`${state.collected.size} из ${stage.memories.length} воспоминаний · ${Math.floor(state.elapsed/60)}:${String(Math.floor(state.elapsed%60)).padStart(2,'0')}`;
  $('next-stage-title').textContent=STAGES[stage.index+1].title;$('next-stage').focus();
}
function finish(){
  state.mode='ending';clearInput();audio.finish();$('ending').hidden=false;
  for(const id of ['touch','objective','hint','journey','map-button','route','chapter-card','notice'])$(id).hidden=true;
  const completed=Object.values(progress.levels).filter(v=>v.completed).length;
  const memories=Object.values(progress.levels).reduce((n,v)=>n+v.memories.length,0);
  $('ending-copy').textContent=`Ты прошёл ${completed} из ${STAGES.length} уровней и сохранил ${memories} из ${STAGES.length*3} воспоминаний. Дома нашлось место ещё для одной пары лап.`;
  $('again').textContent='Вернуться к карте';$('again').focus();
}
const regionNames={city:'Городские крыши',bridge:'Арки и мосты',forest:'Лесные хранители',canal:'Река и отражения',garden:'Забытые сады',cave:'Подземный свет',observatory:'Ближе к звёздам',home:'Дорога домой'};
function buildMap(){
  const groups=$('map-stages');groups.replaceChildren();
  for(let group=0;group<5;group++){
    const section=document.createElement('section'),heading=document.createElement('h3');
    heading.textContent=`${String(group*6+1).padStart(2,'0')}—${String(group*6+6).padStart(2,'0')}`;section.append(heading);
    for(let i=group*6;i<group*6+6;i++){
      const meta=STAGES[i],saved=progress.levels[i],button=document.createElement('button');
      button.className='stage-node'+(saved?.completed?' completed':'')+(i===progress.current?' current':'');
      button.dataset.stage=String(i);button.disabled=i>progress.unlocked;
      button.setAttribute('aria-label',`${i+1}. ${meta.title}${button.disabled?', ещё не открыт':saved?.completed?', пройден':''}`);
      const number=document.createElement('span');number.className='stage-index';number.textContent=String(i+1).padStart(2,'0');
      const text=document.createElement('span');text.className='stage-node-title';text.textContent=meta.title;
      button.append(number,text);button.addEventListener('click',()=>{audio.unlock();fadeToStage(i,!saved?.completed);});
      const describe=()=>{$('map-description').textContent=`${regionNames[meta.region]} · ${meta.goal}`;};button.addEventListener('focus',describe);button.addEventListener('pointerenter',describe);
      section.append(button);
    }
    groups.append(section);
  }
  const count=Object.values(progress.levels).filter(v=>v.completed).length;$('map-progress').textContent=`${count} / ${STAGES.length} уровней пройдено`;
  $('map-description').textContent=STAGES[progress.current].goal;
}
function openMap(){
  if(['awakening','homecoming','transition'].includes(state.mode))return;
  mapFocus=document.activeElement;mapReturn=state.mode;if(!state.menu)safeSave();
  clearInput();state.mode='map';buildMap();$('stage-map').hidden=false;$('touch').hidden=true;$('hint').hidden=true;audio.setMuted(true);$('close-map').focus();
  $('chapter-card').hidden=true;
}
function closeMap(){
  $('stage-map').hidden=true;state.mode=mapReturn;
  $('chapter-card').hidden=state.mode==='paused';
  if(state.mode==='playing'){$('touch').hidden=!coarse;$('hint').hidden=false;}
  audio.setMuted(muted||state.mode==='paused');if(mapFocus?.isConnected)mapFocus.focus();last=performance.now();
}
function sound(){muted=!muted;audio.unlock();audio.setMuted(muted||['paused','map'].includes(state.mode));$('sound').classList.toggle('sound-on',!muted);$('sound').setAttribute('aria-label',muted?'Включить звук':'Выключить звук');$('sound').setAttribute('aria-pressed',String(!muted));}
async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else{await $('game').requestFullscreen();if(coarse&&screen.orientation?.lock)await screen.orientation.lock('landscape').catch(()=>{});}}catch{notice('Полноэкранный режим доступен через меню браузера.');}}

$('start').onclick=()=>begin(false);$('continue').onclick=()=>begin(true);$('pause').onclick=pause;$('resume').onclick=resume;
$('to-menu').onclick=menu;$('restart-checkpoint').onclick=()=>{resume();respawn();};$('sound').onclick=sound;$('fullscreen').onclick=fullscreen;
$('map-button').onclick=openMap;$('menu-map').onclick=openMap;$('pause-map').onclick=openMap;$('complete-map').onclick=openMap;$('close-map').onclick=closeMap;
$('next-stage').onclick=()=>fadeToStage(stage.index+1,false);$('replay-stage').onclick=()=>fadeToStage(stage.index,false);$('again').onclick=openMap;
$('legacy-walk').onclick=()=>{safeSave();location.href='./?legacy=1';};
$('scene').tabIndex=-1;$('sound').classList.add('sound-on');$('sound').setAttribute('aria-pressed','true');$('sound').setAttribute('aria-label','Выключить звук');
$('continue').hidden=!Object.keys(progress.levels).length;
const keymap={KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyW:'jump',ArrowUp:'jump',Space:'jump',ShiftLeft:'run',ShiftRight:'run',ControlLeft:'slow',ControlRight:'slow',KeyC:'slow',KeyS:'down',ArrowDown:'down',KeyE:'interact'};
window.addEventListener('keydown',e=>{
  if(state.mode==='map'){
    if(e.code==='Escape'){e.preventDefault();closeMap();return;}
    if(e.code==='Tab'){
      const nodes=[...$('stage-map').querySelectorAll('button:not(:disabled)')];const first=nodes[0],last=nodes.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
    return;
  }
  if(!e.repeat&&e.code==='Escape'){if(state.mode==='playing')pause();else if(state.mode==='paused')resume();return;}
  if(!e.repeat&&e.code==='KeyM'){sound();return;}
  if(!e.repeat&&e.code==='KeyF'){fullscreen();return;}
  if(!e.repeat&&e.code==='Tab'&&state.mode==='playing'){e.preventDefault();openMap();return;}
  if(state.mode==='menu'&&e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();begin(false);return;}
  if(state.mode!=='playing')return;
  const control=keymap[e.code];if(!control)return;e.preventDefault();heldKeys.add(e.code);
  if(control==='jump'&&!input.jump&&!e.repeat)input.jumpPressed=true;
  if(control==='interact'&&!input.interact&&!e.repeat)input.action=true;
  input[control]=true;
});
window.addEventListener('keyup',e=>{heldKeys.delete(e.code);const control=keymap[e.code];if(control)input[control]=[...heldKeys].some(k=>keymap[k]===control)||[...pointers.values()].includes(control);});
for(const button of document.querySelectorAll('[data-control]')){
  const control=button.dataset.control;
  button.addEventListener('pointerdown',e=>{
    if(state.mode!=='playing')return;e.preventDefault();audio.unlock();button.setPointerCapture(e.pointerId);
    if(control==='run'||control==='slow'){input[control]=!input[control];button.classList.toggle('active',input[control]);button.setAttribute('aria-pressed',String(input[control]));return;}
    pointers.set(e.pointerId,control);button.classList.add('active');if(control==='jump')input.jumpPressed=true;if(control==='interact')input.action=true;input[control]=true;
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,e=>{
    if(control==='run'||control==='slow')return;pointers.delete(e.pointerId);
    input[control]=[...pointers.values()].includes(control)||[...heldKeys].some(k=>keymap[k]===control);if(!input[control])button.classList.remove('active');
  });
}
window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
document.addEventListener('contextmenu',e=>{if(e.target.closest('#touch'))e.preventDefault();});

function update(dt){
  if(transition){
    transition.elapsed+=dt;state.screenFade=Math.sin(Math.PI*clamp(transition.elapsed/.9,0,1));
    if(transition.elapsed>=.45&&!transition.loaded){transition.loaded=true;loadStage(transition.index,transition.restore);state.mode='transition';}
    if(transition.elapsed>=.9){transition=null;state.screenFade=0;state.mode='playing';$('touch').hidden=!coarse;$('hint').hidden=false;}
    return;
  }
  if(state.mode==='menu'){state.player.idle+=dt;updateCatRig(state.player,dt,{sleep:1});return;}
  if(state.mode==='awakening'){
    state.cinemaTime+=dt;const pose=wakePose(state.cinemaTime),p=state.player,old=p.x;p.x=180+pose.walk;p.vx=(p.x-old)/dt;
    updateCatRig(p,dt,{sleep:pose.sleep,stretch:pose.stretch});view.camera.x=lerp(menuCameraX,0,pose.camera);view.zoom=pose.zoom;
    state.screenFade=smooth(3.12,3.55,state.cinemaTime);
    if(state.cinemaTime>=WAKE_DURATION)loadStage(wakeTarget,wakeTarget===progress.current&&Object.hasOwn(progress.levels,wakeTarget));return;
  }
  if(state.mode==='homecoming'){
    state.cinemaTime+=dt;adventure.time+=dt;
    const pose=homePose(state.cinemaTime,state.cinemaStartX,stage.exit),p=state.player;
    const oldX=p.x,oldY=p.y;p.x=pose.x;p.y=pose.y;p.vx=(p.x-oldX)/dt;p.vy=(p.y-oldY)/dt;p.dir=pose.dir;p.motion=pose.motion;p.grounded=pose.motion==='ground';p.sit=pose.anticipation;
    state.homeDepth=pose.depth;state.catOpacity=pose.opacity;updateCatRig(p,dt);
    for(const kitten of adventure.entities.filter(entity=>entity.type==='kitten')){
      const small=homePose(Math.max(0,state.cinemaTime-.4),kitten.homeStartX,stage.exit);
      kitten.x=small.x;kitten.y=small.y;kitten.dir=small.dir;kitten.jump=small.motion==='air'?{}:null;
      kitten.homeDepth=small.depth;kitten.opacity=small.opacity;kitten.waiting=false;
    }
    view.camera.x=damp(view.camera.x,stage.exit.x-view.w*.64,2,dt);view.zoom=damp(view.zoom,1.18,1.3,dt);
    if(state.cinemaTime>=HOME_DURATION+.4)finish();return;
  }
  if(state.mode!=='playing')return;
  state.screenFade=Math.max(0,state.screenFade-dt*2.7);
  state.elapsed+=dt;state.respawn=Math.max(0,state.respawn-dt);const p=state.player;
  p.crouch=damp(p.crouch||0,input.slow||input.down&&p.grounded?1:0,13,dt);
  if(state.respawn<=.34){
    const events=adventure.update(p,{...input,slow:input.slow||input.down&&p.grounded},dt)||{};
    p.tug=adventure.tug||(adventure.grab?.entity?.type==='crate' ? .4 : 0);
    if(events.notice)notice(events.notice);
    if(events.meowed){audio.meow();p.action=.7;burst(p.x+p.dir*26,p.y-40,'#bcd3ec',4);}
    if(events.interacted){audio.interact();burst(p.x+p.dir*34,p.y-25);saveTimer=2;}
    if(events.reset){respawn(events.notice||'Постой в укрытии и попробуй снова.');return;}
    const result=stepPlayer(p,{...input,slow:input.slow||input.down&&p.grounded},dt,stage.platforms,adventure.switches);
    updateCatRig(p,dt,{input,events:result,platforms:stage.platforms,switches:adventure.switches});
    if(result.jumped)audio.jump();if(result.landed)audio.land(result.landed/1000);if(result.grabbed||result.climbed)audio.land(.15);
    input.jumpPressed=false;input.action=false;
    if(events.completed||adventure.completed){completeStage();return;}
  }
  if(p.y>1040){respawn();return;}
  p.x=Math.min(p.x,stage.end);state.maxX=Math.max(state.maxX,p.x);
  for(const cp of stage.checkpoints)if(cp.x>state.checkpoint.x&&p.x>cp.x-12&&p.grounded&&Math.abs(p.y-cp.y)<30){state.checkpoint=cp;audio.checkpoint();burst(cp.x,cp.y-16,'#e2cb92',5);safeSave();}
  for(const memory of stage.memories)if(!state.collected.has(memory.id)&&Math.hypot(p.x-memory.x,p.y-25-memory.y)<40){state.collected.add(memory.id);audio.collect();burst(memory.x,memory.y,'#eee0a6',15);notice(memory.text);safeSave();}
  state.chapterTimer=Math.max(0,state.chapterTimer-dt);if(state.chapterTimer===0)$('chapter-card').classList.remove('show');
  state.noticeTimer=Math.max(0,state.noticeTimer-dt);if(state.noticeTimer===0)$('notice').classList.remove('visible');
  const prompt=adventure.activePrompt(p);
  const hint=p.motion==='hang'?'Пробел — подтянуться · S — отпустить край':prompt||(state.elapsed<14?(coarse?'Удерживай ↑ для высокого прыжка':'A / D — идти · Пробел — прыгать · E — действие · C — красться'):'');
  $('hint').textContent=coarse?hint.replace(/Пробел/g,'↑').replace(/S — отпустить/g,'↓ — отпустить').replace(/Удерживай (?:Ctrl|S),?/g,'Включи тихий шаг,').replace(/E/g,'кнопку с котом'):hint;
  document.querySelector('[data-control="down"]').hidden=p.motion!=='hang';
  for(const part of state.particles){part.life-=dt;part.x+=part.vx*dt;part.y+=part.vy*dt;part.vy+=35*dt;}state.particles=state.particles.filter(part=>part.life>0);
  view.camera.x=damp(view.camera.x,clamp(p.x-view.w*.36+p.vx*.12,0,Math.max(0,stage.end-view.w+90)),3.8,dt);
  view.camera.y=damp(view.camera.y,clamp(p.y-540,-200,110),2.1,dt);
  audio.update(dt,{footfalls:p.rig?.touchdowns||[],biome:['forest','garden'].includes(stage.region)?'forest':'roofs',speed:p.vx,grounded:p.grounded});
  saveTimer+=dt;if(saveTimer>=2){saveTimer=0;safeSave();}hud();
}
function render(){
  updateStaminaMeter(state.player,state.mode);
  ctx.setTransform(canvas.width/view.w,0,0,canvas.height/view.h,0,0);ctx.save();
  if(view.zoom!==1){const anchorX=view.w*.67;ctx.translate(anchorX,552);ctx.scale(view.zoom,view.zoom);ctx.translate(-anchorX,-552);}
  world.draw(ctx,view,state);
  if(!state.menu){drawAdventureBackground(ctx,view,state);drawAdventure(ctx,view,state);}
  ctx.save();ctx.translate(-view.camera.x,-view.camera.y);
  if(state.homeDepth>0){const home=stage.exit,fromRight=state.cinemaStartX>home.x,left=view.camera.x-500;ctx.beginPath();ctx.rect(fromRight?home.x-24:left,view.camera.y-500,fromRight?view.camera.x+view.w+500-(home.x-24):home.x+24-left,view.h+1000);ctx.clip();ctx.translate(state.player.x,state.player.y);ctx.scale(1-state.homeDepth*.72,1-state.homeDepth*.08);ctx.translate(-state.player.x,-state.player.y);}
  const waking=state.mode==='awakening'?wakePose(state.cinemaTime):null;
  drawCat(ctx,state.player,view.time,{sleep:state.mode==='menu'||state.mode==='map'&&state.menu?1:waking?.sleep||0,stretch:waking?.stretch||0,opacity:state.catOpacity});ctx.restore();
  if(state.mode==='homecoming'||state.mode==='ending')world.homeForeground(ctx,view,state);
  world.foreground(ctx,view,state);ctx.restore();
  if(state.respawn>0){ctx.fillStyle=`rgba(3,8,24,${Math.sin(clamp(state.respawn/.7,0,1)*Math.PI)*.82})`;ctx.fillRect(0,0,view.w,view.h);}
  if(state.screenFade>0){ctx.fillStyle=`rgba(3,8,24,${state.screenFade})`;ctx.fillRect(0,0,view.w,view.h);}
}
function frame(now){
  const dt=Math.min((now-(last||now))/1000,.05);last=now;
  if(!['paused','map','complete','ending'].includes(state.mode)){view.time+=dt;accumulator+=dt;while(accumulator>=1/120){update(1/120);accumulator-=1/120;}}
  render();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if('serviceWorker'in navigator&&!['localhost','127.0.0.1'].includes(location.hostname))navigator.serviceWorker.register('./sw.js').catch(()=>{});
window.ixSouls={get state(){return {mode:state.mode,x:state.player.x,y:state.player.y,vx:state.player.vx,vy:state.player.vy,accel:state.player.accel,stamina:state.player.stamina,fatigue:state.player.fatigue,exhausted:state.player.exhausted,grounded:state.player.grounded,platform:state.player.platform,motion:state.player.motion,ledge:state.player.ledge?{...state.player.ledge}:null,climbT:state.player.climbT,stage:stage.index,stageTitle:stage.title,totalStages:STAGES.length,chapter:stage.index,memories:state.collected.size,switches:[...adventure.switches],checkpoint:state.checkpoint.x,elapsed:state.elapsed,camera:{...view.camera},width:view.w,height:view.h,touch:coarse,cinemaTime:state.cinemaTime,zoom:view.zoom,adventure:adventure.snapshot(),unlocked:progress.unlocked};}};
