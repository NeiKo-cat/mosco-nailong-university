import {END,rig,view} from './director.js?v=3'
const $=s=>document.querySelector(s),body=document.body
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const song=t=>t<14?'云海序幕':t<112.25?'世界第一公主殿下':t<121.44?'幕间':t<225.36?'Ex-Otogibanashi':''
const payload=async name=>{
 const r=await fetch('./data/'+name)
 if(!r.ok)throw Error(name+' '+r.status)
 return name.endsWith('json')?r.json():new Uint8Array(await r.arrayBuffer())
}
export function concert(game,sound,icon,reset,restore,toast){
 const p=game.player,video=$('#film'),slider=$('#timeline'),lens=$('#camera')
 const state={active:false,ready:false,video,time:0,pulse:.21,lens:.616,mode:'follow'}
 let before,data,beats,preparing,serial=0,restorePlay=false,drag=false,resumeDrag=false
 let status='',lastIcon='',lastTitle='',lastStamp='',mix=-1,timer,amp
 function wake(){
  if(!state.active)return
  body.classList.remove('quiet');clearTimeout(timer)
  if(video.paused||status||drag||state.free||$('dialog').open)return
  timer=setTimeout(()=>{
   if(state.active&&!video.paused&&!status&&!drag&&!state.free&&!$('dialog').open&&!$('#livebar').matches(':focus-within'))body.classList.add('quiet')
  },3500)
 }
 function message(msg=''){
  status=msg;$('#liveStatus').textContent=msg;$('#liveStatus').hidden=!msg;wake()
 }
 function transport(){
  const k=video.ended?'again':video.paused?'play':'pause'
  if(k===lastIcon)return
  lastIcon=k
  icon($('#transport i'),k)
  $('#transport').title=$('#transport').ariaLabel=k==='again'?'重新播放':k==='play'?'播放':'暂停'
 }
 function volume(){
  const v=sound.enabled?+$('#volume').value/100:0
  if(!state.active){
   if(sound.main)sound.main.gain.value=v
   return
  }
  // A separate gain avoids mixing the stereo recording into the environmental compressor.
  if(!amp&&sound.ctx){
   try{
    const ctx=sound.ctx,g=ctx.createGain(),meter=ctx.createAnalyser()
    ctx.createMediaElementSource(video).connect(g).connect(meter).connect(ctx.destination)
    amp=g;state.meter=meter;video.volume=1
   }catch{}
  }
  if(amp)amp.gain.value=v
  else video.volume=v
  video.muted=v===0
  const t=state.time,next=v*(video.paused?0:t<14?.5:t<225?.065:.32)
  if(sound.main&&next!==mix){
   sound.main.gain.setTargetAtTime(next,sound.ctx.currentTime,.05);mix=next
  }
 }
 function frame(){
  if(!state.ready)return
  // Use the HTML media clock even while buffering or seeking. No independent timers.
  const t=state.time=Math.min(END,video.currentTime),i=Math.floor((t-14)*30)
  const pose=view(data,t,state.mode)
  state.rig=rig(data,t);state.pulse=i<0||i>=beats.length?.21:beats[i]/255
  state.cut=pose.cut;state.grade=data.grade[pose.cut];state.lens=state.free?.616:pose.lens
  if(!state.free){
   ;[p.x,p.y,p.z]=pose.eye;p.yaw=pose.yaw;p.pitch=pose.pitch
  }
  if(!drag)slider.value=t
  const display=drag?+slider.value:t
  $('#scrub').style.setProperty('--position',display*100/END+'%')
  const label=song(display)||(video.ended?'演出结束':'终幕 · 月海')
  if(label!==lastTitle)$('#act>span').textContent=lastTitle=label
  const sec=stamp(display>=END-.001?235:display)
  if(lastStamp!==sec){
   $('#elapsed').textContent=lastStamp=sec
   slider.setAttribute('aria-valuetext',sec+' / 3:55')
  }
  transport();volume()
 }
 function camera(mode){
  reset();state.mode=lens.value=mode;state.free=mode==='free'
  body.classList.toggle('free',state.free)
  if(state.free)toast(body.classList.contains('mobile')?'摇杆移动 · 滑动环视':'拖动环视 · WASD 移动 · Q / E 升降 · F 返回跟拍')
  frame();wake()
 }
 function seek(t){
  if(!Number.isFinite(video.duration))return
  video.currentTime=Math.max(0,Math.min(END,t));wake()
 }
 function play(){
  if(video.ended)seek(0)
  const id=serial
  video.play().catch(e=>{
   if(id!==serial||e.name==='AbortError')return
   message(video.error?'视频加载失败，点播放重试':'点下方播放按钮继续')
   transport()
  })
 }
 function toggle(){
  if(video.error||state.failed){start();return}
  if(video.paused||video.ended)play();else video.pause()
  wake()
 }
 function load(){
  if(!preparing)preparing=Promise.all([payload('arena.json'),payload('pulse.bin')]).then(([d,b])=>{
   if(b.length!==6342)throw Error('灯光数据不完整')
   game.prepareConcert(d);data=d;beats=b
  }).catch(e=>{preparing=null;throw e})
  return preparing
 }
 function start(){
  const id=++serial
  if(!state.active)before={...p,v:p.v.slice(),safe:p.safe.slice()}
  Object.assign(state,{active:true,ready:false,failed:false,time:0,mode:'follow',free:false})
  drag=restorePlay=resumeDrag=false;mix=-1
  lens.value='follow';slider.value=0;$('#scrub').style.setProperty('--position','0%')
  $('#elapsed').textContent=lastStamp='0:00';$('#act>span').textContent=lastTitle='云海序幕'
  body.classList.add('concert','flying');body.classList.remove('free')
  document.exitPointerLock?.();reset();sound.clear()
  p.fly=true;p.follow=false;p.reset()
  ;[p.x,p.y,p.z]=[31.5,-497,14];p.yaw=0;p.pitch=.267
  message('正在点亮云端舞台…')
  sound.start().then(volume).catch(()=>{})
  if(!video.hasAttribute('src')||video.error)video.src='./data/live.mp4'
  else video.currentTime=0
  volume();play();transport()
  load().then(()=>{
   if(serial!==id)return
   state.ready=true
   if(video.currentTime>.2)seek(0)
   if(video.readyState>=2&&!video.paused)message()
   frame()
  }).catch(e=>{
   if(serial!==id)return
   console.warn('舞台加载失败',e);state.failed=true;video.pause();transport()
   message('舞台加载失败，点播放重试')
  })
 }
 function exit(){
  if(!state.active)return
  ++serial;clearTimeout(timer);state.active=state.ready=state.free=false;drag=false
  video.pause();video.removeAttribute('src');video.load()
  body.classList.remove('concert','free','quiet');reset();sound.clear()
  Object.assign(p,before);before=null
  if(sound.main)sound.main.gain.cancelScheduledValues(sound.ctx.currentTime)
  volume();if(!sound.enabled)sound.stop()
  restore()
 }
 function key(code){
  if(code==='Escape'||code==='KeyP')exit()
  else if(code==='Space'||code==='KeyK')toggle()
  else if(code==='KeyF'||code==='Tab')camera(state.free?'follow':'free')
  else if(code==='KeyC')camera(lens.options[(lens.selectedIndex+1)%lens.length].value)
  else if(code==='KeyV')camera('follow')
  else if(code==='Home')seek(0)
  else if(!state.free&&code==='ArrowLeft')seek(video.currentTime-5)
  else if(!state.free&&code==='ArrowRight')seek(video.currentTime+5)
  else return false
  return true
 }
 function interrupt(){
  restorePlay=!video.paused;video.pause();wake()
 }
 function resume(){
  if(restorePlay&&state.active&&!document.hidden)play()
  restorePlay=false
 }
 for(const ev of ['pause','play','ended'])video.addEventListener(ev,()=>{if(state.active){transport();wake()}})
 for(const ev of ['playing','seeked','canplay'])video.addEventListener(ev,()=>{
  if(state.ready&&!video.error&&!video.seeking&&video.readyState>=2)message()
 })
 video.onwaiting=()=>{if(state.ready&&!drag&&!video.paused)message('正在缓冲…')}
 video.onerror=()=>{if(state.active){video.pause();message('视频加载失败，点播放重试')}}
 slider.onpointerdown=e=>{
  if(!state.ready)return
  resumeDrag=!video.paused;drag=true;video.pause();slider.setPointerCapture(e.pointerId);wake()
 }
 slider.oninput=()=>{if(!drag)seek(+slider.value)}
 slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=()=>{
  if(!drag)return
  drag=false;seek(+slider.value);slider.blur()
  if(resumeDrag)play()
  wake()
 }
 lens.onchange=()=>{camera(lens.value);lens.blur()}
 $('#transport').onclick=e=>{e.currentTarget.blur();toggle()}
 $('#leaveLive').onclick=exit
 for(const evt of ['pointerdown','pointermove','keydown'])addEventListener(evt,wake,{passive:true})
 return Object.assign(state,{start,exit,frame,key,camera,volume,interrupt,resume})
}
