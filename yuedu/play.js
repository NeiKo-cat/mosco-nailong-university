import {openWorld} from './render.js?v=18-yaeko2'
import {concert} from './concert.js?v=3'
import {Sound} from './sound.js'
const $=s=>document.querySelector(s),body=document.body,canvas=$('#ocean'),dlg=$('dialog')
const touch=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<=1024&&matchMedia('(hover:none)').matches
const small=touch||Math.min(innerWidth,innerHeight)<530
const sound=new Sound()
let live,game,p,ready=false,playing=false,played=false,origin,level=touch?3:0,clock=3.3,hintTimer,held=null,joy=null,boost=false
let previous=0,menuTime=0,startedAt=0,checks=0,quality=1,dirty=true
const keys=new Set(),stick=[0,0],buttons=new Map()
let sensitivity=135,slowWindows=0
const notes=[
 '自动高清 · 根据流畅度调整分辨率，稳定后恢复细节。',
 '低 · 保留材质和倒影，关闭体积雾采样和屏幕空间遮蔽。',
 '中 · 精细阴影与局部体积雾，手机上限 194 万像素。',
 '高 · 细腻软影与反射，手机上限 301 万像素，持续卡顿时自动回调。'
]
function saveTouch(){
 if(!touch)return
 try{localStorage.setItem('tsukuyomi.touch',JSON.stringify({level,sensitivity}))}catch{}
}
function showSensitivity(){
 $('#sensitivity').value=sensitivity
 $('#senseValue').textContent=sensitivity+'%'
 $('#sensitivity').setAttribute('aria-valuetext',sensitivity+'%')
}
if(touch){
 try{
  const prefs=JSON.parse(localStorage.getItem('tsukuyomi.touch'))
  if(Number.isInteger(prefs?.level)&&prefs.level>=0&&prefs.level<4)level=prefs.level
  if(Number.isInteger(prefs?.sensitivity)&&prefs.sensitivity>=50&&prefs.sensitivity<=240)sensitivity=prefs.sensitivity
 }catch{}
 $('#levels button').textContent='自动高清'
 showSensitivity()
 $('#sensitivity').oninput=e=>{sensitivity=+e.target.value;showSensitivity();saveTouch()}
}
if(touch){body.classList.add('mobile');$('#tip').textContent='左侧移动 · 右侧环视'}
const paths={
 wave:'M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4',
 play:'M7 4l13 8-13 8z',again:'M4 5v6h6 M4 11a8 8 0 1 1 2 7',
 cam:'M3 6h12v12H3z M15 10l6-3v10l-6-3z',back:'M20 12H4l7-7M4 12l7 7',
 sound:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q6 7 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
 full:'M9 4H4v5M15 4h5v5M4 15v5h5m11-5v5h-5',
 shrink:'M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5',
 tune:'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9M6 6a2 2 0 1 0 4 0a2 2 0 0 0-4 0M14 12a2 2 0 1 0 4 0a2 2 0 0 0-4 0M8 18a2 2 0 1 0 4 0a2 2 0 0 0-4 0',
 pause:'M8 5v14m8-14v14',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
 close:'M5 5l14 14M5 19L19 5',boost:'M5 12l7-7 7 7M5 19l7-7 7 7',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 keys:'M2 5h20v14H2zM5 9h.2m3.1 0h.2m3.1 0h.2m3.1 0h.2m3.1 0h.2M5 12h.2m3.1 0h.2m3.1 0h.2m3.1 0h.2m3.1 0h.2M8 15h8',
 wing:'M3 19l6-10 13-6-4 7-6 1 4 1-3 4-5-1 2 2z',
 sail:'M2 15l20-3-5 7H7z M11 3v9l-7 1z M14 5l5 5-5 1zM3 21q4-2 9 0t9 0',
 arrow:'M1 11h34L26 4M35 11l-5 4'}
function icon(i,name){
 i.innerHTML='<svg viewBox="'+(name==='arrow'?'0 0 36 20':'0 0 24 24')+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(name==='pause'?3:1.55)+'"><path d="'+paths[name]+'"/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(i=>icon(i,i.dataset.icon))
function toast(s){const hint=$('#hint');hint.textContent=s;hint.classList.add('show');clearTimeout(hintTimer);hintTimer=setTimeout(()=>hint.classList.remove('show'),3000)}
function fault(e){if(live?.active)live.exit();window.fault=String(e);ready=false;console.error(e);$('#error p').textContent=String(e).slice(0,250);$('#error').hidden=false;document.exitPointerLock?.();sound.stop()}
function report(n,txt){$('#progress').textContent=txt;$('#percent').textContent=n+'%';$('progress').value=n}
function reset(){
 keys.clear();buttons.clear();held=null;joy=null;boost=false;stick.fill(0);$('#stick b').style.transform=''
 document.querySelectorAll('#touch .active').forEach(a=>a.classList.remove('active'))
 if(p)p.v=[0,0,0]
}
function hud(){
 body.classList.toggle('flying',p.fly);$('#fly span').textContent=p.fly?'落地':'飞行'
 if($('#zone span').textContent!==p.zone)$('#zone span').textContent=p.zone
}
function fly(){if(!playing)return
 const good=p.toggle();hud();toast(!good?'下方是水面，已返回上次步行处':p.fly?(touch?'自由飞行':'自由飞行　Q 下降 · E 上升'):'已落地')
}
function locate(i){
 origin=i;p.visit(i);reset();sound.clear();hud();dirty=true
 $('#places span').textContent=i===15?'千灯坂':p.ports[i][0]
}
function mouse(){
 if(live?.active||touch||!playing||dlg.open||document.pointerLockElement||!canvas.requestPointerLock)return
 try{canvas.requestPointerLock()?.catch(()=>{})}catch{}
}
function enter(){
 if(!ready||dlg.open)return
 if(!played)locate(origin)
 playing=played=true;body.classList.remove('menu');body.classList.add('playing')
 $('#start span').textContent='继续漫游'
 previous=0;hud();mouse()
 sound.start().then(()=>{if(sound.main)sound.main.gain.value=+$('#volume').value/100}).catch(()=>toast('浏览器音频未开启，请点击声音按钮重试'))
 toast(touch?'左侧摇杆移动 · 右侧滑动环视':'WASD 移动　·　F 飞行　·　Esc 暂停')
}
function launchLive(){
 if(!ready||dlg.open||live.active)return
 if(!played)locate(origin)
 playing=played=true;previous=0
 body.classList.remove('menu');body.classList.add('playing')
 $('#start span').textContent='继续漫游'
 $('#hint').classList.remove('show')
 live.start()
}
function returnTown(){
 previous=0;hud();dirty=true
 toast(touch?'已返回漫游':'已返回漫游 · 点击画面继续环视')
}
$('#concert').onclick=$('#showNow').onclick=launchLive
// A pointerlockchange event can outlive the pause menu. Only an
// unrequested loss of capture (for example Escape) pauses the player.
function releaseMouse(){
 canvas.locked=false
 document.exitPointerLock?.()
}
function pause(){
 if(!playing)return
 playing=false;reset();sound.stop();releaseMouse()
 body.classList.remove('playing');body.classList.add('menu')
 $('#hint').classList.remove('show');$('#places span').textContent=p.zone
}
const postcards=["沿发光石纹穿过东市","掀开暖帘挑一碟和果子","仰望鲸影掠过重檐","从第十九级走向灯街","听风铃响过水池与垂樱","临窗坐看月光落进茶盏","沿桥灯一路走向海上","在朱红梁下看月升","飞越千家暖窗与星海","跟随蓝鲸绕过鸟居","穿过灯笼去看天文钟","逛过团子摊和刨冰屋","在格窗下看双鲤与梅枝","从垂樱走到彩伞下","登上高台俯瞰层层屋瓦"]
function popup(id,title){
 checks=startedAt=slowWindows=0
 if(dlg.open)return
 if(live?.active)live.interrupt()
 reset();releaseMouse()
 const album=id==='list'
 dlg.classList.toggle('atlas',album)
 $('h2').textContent=album?'夜游图鉴':title
 $('#hillJump').hidden=$('#festivalJump').hidden=!album
 for(const k of ['list','guide','preferences'])$('#'+k).hidden=id!==k
 if(id==='list'){
  const list=$('#list');list.replaceChildren()
  for(let i=0;i<p.ports.length;i++){
   const a=document.createElement('button');a.classList.toggle('active',i===origin)
   const title=p.ports[i][0],no=String(i+1).padStart(2,'0')
   a.style.setProperty('--frame',(i%3)*50+'% '+Math.floor(i/3)*25+'%')
   a.setAttribute('aria-label',no+' '+title+'，'+postcards[i])
   a.setAttribute('aria-current',i===origin?'location':'false')
   a.innerHTML='<small>'+no+'</small>'+(i>10?'<em>宵月祭</em>':'')+'<strong>'+title+'</strong><span>'+postcards[i]+'</span>'
   a.onclick=()=>{locate(i);dlg.close();if(playing){mouse();toast(p.ports[i][0])}else if(played)enter()}
   list.appendChild(a)
  }
 }
 dlg.showModal()
 dlg.scrollTop=0
}
$('#hillJump').onclick=()=>{locate(15);dlg.close();if(playing){mouse();toast('千灯坂')}else enter()}
$('#festivalJump').onclick=()=>$('#list button:nth-child(12)').click()
$('#guide').innerHTML=(touch?[
 ['左侧摇杆','前进、后退与横移'],['右侧滑动','转动视角'],['双箭头','按住加速，滑动同时转向'],['飞行 / 落地','切换漫游方式'],['上 / 下箭头','跳跃或升降'],['左上角地名','切换地点'],['演唱会','点击声波图标进入 · 底部可切视角']
]:[['W A S D','前进、后退与横移'],['鼠标 / 拖动','转动视角'],['Shift / 空格','加速 / 跳跃'],['F 或 Tab','飞行、落地'],['Q / E','下降 / 上升'],['1 – 9 / 0','切换地点 / 随鲸巡游'],['J / K','月影横丁 / 祭典摊街'],['M / Esc','开关声音 / 暂停'],['F9','进入或退出演唱会'],['演出中','空格暂停 · 左右快进退 · C 换机位 · F 飞行']]).map(([a,b])=>'<p><b>'+a+'</b>'+b+'</p>').join('')
$('#start').onclick=enter;$('#pause').onclick=pause
$('#places').onclick=$('#zone').onclick=()=>popup('list','选择地点')
$('#help').onclick=()=>popup('guide','操作指南')
const settings=$('#settings')
let settingsTap,settingsFallback
settings.onclick=()=>{clearTimeout(settingsFallback);popup('preferences','画面与声音')}
// A touch browser may suppress the first synthesized click after panning
// the 3D canvas. Honour a stationary tap on this button, once only.
if(touch){
 settings.onpointerdown=e=>{
  if(e.pointerType==='touch'&&e.isPrimary)settingsTap={id:e.pointerId,x:e.clientX,y:e.clientY}
 }
 settings.onpointermove=e=>{
  if(settingsTap?.id===e.pointerId&&Math.hypot(e.clientX-settingsTap.x,e.clientY-settingsTap.y)>10)settingsTap=null
 }
 settings.onpointercancel=e=>{if(settingsTap?.id===e.pointerId)settingsTap=null}
 settings.onpointerup=e=>{
  if(settingsTap?.id!==e.pointerId)return
  const tap=settingsTap;settingsTap=null
  if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10||!settings.contains(document.elementFromPoint(e.clientX,e.clientY)))return
  clearTimeout(settingsFallback)
  settingsFallback=setTimeout(()=>{if(!dlg.open&&!document.hidden)settings.click()},65)
 }
}
$('#close').onclick=()=>dlg.close()
dlg.addEventListener('click',e=>{if(e.target===dlg&&e.target===document.elementFromPoint(e.clientX,e.clientY)){
 const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dlg.close()
}})
dlg.onclose=()=>{if(live?.active){live.resume();return}if(playing&&!touch)toast('点击画面继续环视')}
$('#mute').onclick=()=>{
 sound.enabled=!sound.enabled
 icon($('#mute i'),sound.enabled?'sound':'mute')
 $('#mute').title=$('#mute').ariaLabel=sound.enabled?'关闭声音':'打开声音'
 if(!sound.enabled){if(!live?.active)sound.stop()}
 else if(playing)sound.start().catch(()=>{}).then(()=>live?.volume())
 live?.volume()
}
$('#volume').oninput=e=>{const v=+e.target.value;$('#volumeValue').textContent=v+'%';if(live)live.volume()}
if(!document.fullscreenEnabled)$('#full').hidden=true
$('#full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('当前浏览器不支持全屏')}}
document.onfullscreenchange=()=>{icon($('#full i'),document.fullscreenElement?'shrink':'full');$('#full').title=$('#full').ariaLabel=document.fullscreenElement?'退出全屏':'全屏'}
function screenSize(){
 if(touch)$('#pixels').textContent=canvas.width+' × '+canvas.height
}
function setQuality(v){
 level=v;quality=!touch&&v===1?.63:!touch&&v===2?.868:1
 document.querySelectorAll('#levels button').forEach((b,i)=>{
  b.classList.toggle('active',v===i);b.setAttribute('aria-pressed',String(v===i))
 })
 if(touch)$('#qualityNote').textContent=notes[level]
 game?.quality(quality,touch?level:null,level);screenSize();checks=startedAt=slowWindows=0;dirty=true
}
document.querySelectorAll('#levels button').forEach((b,i)=>b.onclick=()=>{setQuality(i);saveTouch()});setQuality(level)
function jump(){if(!p.fly&&p.jump===0)p.vz=5.35}
addEventListener('keydown',e=>{
 if(dlg.open||!ready||e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.code
 if(k==='F9'){e.preventDefault();if(!e.repeat){if(live.active)live.exit();else launchLive()}return}
 if(k==='Enter'&&e.target.closest('button,select'))return
 if(live.active){
  if(e.target===document.querySelector('#camera')&&k!=='Escape')return
  if(k==='KeyM'){if(!e.repeat)$('#mute').click();return}
  if(!e.repeat&&live.key(k)){e.preventDefault();return}
  if(!live.free||!['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){
   if(k!=='Enter')e.preventDefault()
   return
  }
 }
 if(k==='Enter'&&!playing){e.preventDefault();enter();return}
 if(!playing)return
 if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault()
 if(e.repeat)return
 keys.add(k)
 if(k==='Escape'||k==='KeyP')pause()
 if(k==='KeyF'||k==='Tab')fly()
 if(k==='Space')jump()
 if(k==='KeyM')$('#mute').click()
 if(k==='Home')locate(p.spawnId)
 if(k==='KeyN'){locate(15);toast('千灯坂');return}
 if(k==='KeyK'&&p.ports.length>11){locate(11);toast(p.ports[11][0]);return}
 if(k==='KeyJ'&&p.ports.length>10){locate(10);toast(p.ports[10][0]);return}
 if(/^Digit/.test(k)){locate((Number(k.slice(-1))+9)%10);toast(p.ports[origin][0])}
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',reset)
document.addEventListener('visibilitychange',()=>{checks=startedAt=slowWindows=0;if(document.hidden){if(live?.active){$('#film').pause();reset()}else pause()}previous=0})
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement===canvas)canvas.locked=true
 else if(canvas.locked){canvas.locked=false;if(playing&&!live?.active&&!dlg.open&&!document.hidden)pause()}
})
canvas.onpointerdown=e=>{
 if(live?.active&&!live.free||!playing||dlg.open||held||document.pointerLockElement)return
 if(e.pointerType==='mouse')mouse()
 if(!document.pointerLockElement){
  held={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)
 }
}
function look(e){
 if(!playing||dlg.open)return
 if(held?.id===e.pointerId&&!document.pointerLockElement){
  const rate=e.pointerType==='mouse'?.004:2.44*(sensitivity/100)/Math.min(innerWidth,innerHeight)
  p.turn((e.clientX-held.x)*rate,(e.clientY-held.y)*rate);held.x=e.clientX;held.y=e.clientY
 }
}
canvas.onpointermove=look
document.addEventListener('mousemove',e=>{
 if(playing&&!dlg.open&&document.pointerLockElement===canvas)p.turn(e.movementX*.00218,e.movementY*.00218)
})
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(held?.id===e.pointerId)held=null}
$('#fly').onclick=fly
for(const id of ['up','down','boost']){
 const a=$('#'+id),key={up:'KeyE',down:'KeyQ',boost:'ShiftLeft'}[id]
 a.onpointerdown=e=>{
  if(buttons.has(id))return
  buttons.set(id,e.pointerId);a.setPointerCapture(e.pointerId);a.classList.add('active');keys.add(key)
  if(id==='up')jump()
  // Let a second thumb steer while holding boost, without stealing an existing drag.
  if(id==='boost'&&!held&&e.pointerType==='touch')held={id:e.pointerId,x:e.clientX,y:e.clientY}
 }
 if(id==='boost')a.onpointermove=look
 a.onpointercancel=a.onlostpointercapture=a.onpointerup=e=>{
  if(buttons.get(id)!==e.pointerId)return
  if(held?.id===e.pointerId)held=null
  buttons.delete(id);keys.delete(key);a.classList.remove('active')
 }
}
const pad=$('#stick')
pad.onpointerdown=e=>{
 if(joy!==null)return
 joy=e.pointerId;pad.setPointerCapture(joy);pad.classList.add('active');pad.onpointermove(e)
}
pad.onpointermove=e=>{
 if(e.pointerId!==joy)return
 const r=pad.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2
 const distance=Math.hypot(dx,dy),radius=r.width*.315,dead=radius*.12
 const amount=Math.min(1,Math.max(0,(distance-dead)/(radius-dead)))
 const gain=amount*(.66+.34*amount)/Math.max(1,distance)
 stick[0]=dx*gain;stick[1]=-dy*gain
 $('#stick b').style.transform='translate('+stick[0]*36+'px,'+(-stick[1]*36)+'px)'
}
pad.onpointerup=pad.onlostpointercapture=pad.onpointercancel=e=>{
 if(joy!==e.pointerId)return
 joy=null;stick.fill(0);$('#stick b').style.transform='';pad.classList.remove('active')
}
const key=(...ks)=>ks.some(k=>keys.has(k))?1:0
function advance(dt){
 const f=stick[1]+key('KeyW','ArrowUp')-key('KeyS','ArrowDown'),r=stick[0]+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
 const air=key('KeyE','Space')-key('KeyQ'),fast=!!key('ShiftLeft','ShiftRight'),old=p.jump
 let dist=0
 const steps=Math.ceil(dt*90)
 for(let i=0;i<steps;i++)dist+=p.move(dt/steps,f,r,air,fast)
 return [dist,old>0&&p.jump===0]
}
function loadDetails(){
 // All 38 treads are in the base mesh. On phones, keep the first menu light
 // and fetch the street only after entry or an explicit change of place.
 if(!touch||played||p.id!==p.spawnId)game.details()
}
function tick(now){
 if(!ready)return
 try{
  if(!document.hidden&&!dlg.open&&(playing||dirty||!played&&now-menuTime>45)){
   let dt=Math.max(.001,Math.min(.09,(now-previous)*.001||.016))
   if(!previous)dt=.016
   previous=menuTime=now
   let stride
   if(live.active){
    clock+=dt;stride=live.free?advance(dt):[0,false];live.frame()
   }else if(playing){clock+=dt;stride=advance(dt);hud()}
   else if(!played)clock+=dt
   game.render(clock,live.ready?live:null);loadDetails();dirty=false
   if(playing) sound.update(dt,p,game.bones,...stride)
   if((level===0||touch&&level>1)&&playing&&!live.active){
    if(!startedAt)startedAt=now
    checks++
    if(now-startedAt>3200){
     const fps=checks*1000/(now-startedAt)
     let next=quality
     if(touch){
      slowWindows=fps<(level===0?27:23)?slowWindows+1:0
      if(slowWindows>=2){next=Math.max(level===3?.743:.65,quality-.125);slowWindows=0}
      if(fps>39)next=Math.min(1,quality+.09)
     }else{
      if(fps<26)next=Math.max(.55,quality-.15)
      if(fps>52)next=Math.min(1,quality+.075)
     }
     if(Math.abs(quality-next)>.01){game.quality(quality=next,touch?level:null,level);screenSize()}
     checks=startedAt=0
    }
   }
  }
  requestAnimationFrame(tick)
 }catch(e){fault(e)}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fault('显卡暂时不可用，请重新载入页面。')})
addEventListener('resize',()=>{if(game){game.resize();screenSize();checks=startedAt=slowWindows=0;dirty=true}})
try{
 game=await openWorld(canvas,small,report,touch?level:null);p=game.player
 live=concert(game,sound,icon,reset,returnTown,toast)
 if(location.hash==='#qa')window.app={game,p,sound,live,get playing(){return playing},get clock(){return clock}}
 const startId=Number(new URLSearchParams(location.search).get('place'))
 locate(Number.isInteger(startId)&&startId>=1&&startId<=16?startId-1:p.spawnId)
 setQuality(level);game.render(clock);loadDetails();report(100,'月海已就绪')
 ready=true;body.classList.remove('waiting');$('#concert').disabled=$('#start').disabled=false
 requestAnimationFrame(tick)
}catch(e){fault(e)}
