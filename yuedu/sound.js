const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const names=['wind','water','bell0','bell1','whale','fluke',...Array.from({length:8},(_,i)=>(i<4?'walk':'wood')+(i%4))]
export class Sound {
 constructor(){
  this.enabled=true;this.started=false;this.samples={};this.voices=new Set();this.events={};this.errors=[]
  this.bell=1;this.call=1;this.tail=1;this.step=0;this.foot=0;this.prev=null
 }
 async start(){
  if(!this.enabled)return
  if(!this.ctx){
   const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)()
   this.main=ctx.createGain();this.main.gain.value=.84
   this.meter=ctx.createAnalyser();this.meter.fftSize=512
   this.main.connect(ctx.createDynamicsCompressor()).connect(this.meter).connect(ctx.destination)
   for(const k of names)this.load(k)
  }
  await this.ctx.resume()
  this.started=true
 }
 async load(k){
  try{
   const r=await fetch('./data/'+k+'.wav')
   if(!r.ok)throw Error(k)
   this.samples[k]=await this.ctx.decodeAudioData(await r.arrayBuffer())
   if(k==='wind'||k==='water'){
    const node=this.ctx.createBufferSource();node.buffer=this.samples[k];node.loop=true
    const gain=this.ctx.createGain();gain.gain.value=0
    node.connect(gain).connect(this.main);node.start();this[k]=gain.gain
   }
  }catch(e){this.errors.push(k);console.warn('未载入音效',k)}
 }
 stop(){
  this.started=false;this.ctx?.suspend()
 }
 clear(){
  this.prev=null;this.step=0;this.bell=.7;this.call=.7;this.tail=1
  for(const v of this.voices)v.stop()
  this.voices.clear()
 }
 play(k,gain,pan=0,speed=1){
  const ctx=this.ctx
  if(!this.samples[k]||gain<.012||this.voices.size>14)return
  const source=ctx.createBufferSource(),v=ctx.createGain(),p=ctx.createStereoPanner()
  source.buffer=this.samples[k];source.playbackRate.value=speed*(.965+Math.random()*.07)
  v.gain.value=gain;p.pan.value=clamp(pan,-1,1)
  source.connect(v).connect(p).connect(this.main);this.voices.add(source)
  source.onended=()=>{this.voices.delete(source);source.disconnect();v.disconnect();p.disconnect()}
  source.start();this.events[k]=(this.events[k]||0)+1
 }
 update(dt,p,bones,dist,land){
  if(!this.started||!this.enabled)return
  const t=this.ctx.currentTime,[x,y,z]=p.eye,offset=Math.abs(y+497)
  const shop=x>32&&x<130&&offset>7.44&&offset<16&&z<18
  const atten=(r,s)=>1/(1+(r/s)**2)
  const sea=clamp((y+365)/108)*(.075+.925*atten(Math.max(0,z-4),26))
  const pond=atten(Math.hypot(clamp(x,36,75)-x,clamp(y,-308,-284)-y,z-.32),12)*clamp((y+360)/40)
  this.water?.setTargetAtTime(Math.max(.82*pond,.52*sea),t,.15)
  this.wind?.setTargetAtTime(shop?.13:p.fly?.47+.27*clamp(Math.hypot(...p.v)/35):.369,t,.17)
  if(!p.fly){
   const wood=shop||y>-351
   this.step+=dist
   if(land||this.step>(dist/dt>5?1.85:1.31)){
    this.step=0;this.foot++
    this.play((wood?'wood':'walk')+(this.foot%4),wood?.74:.89,this.foot%2?.13:-.13,land?.86:1)
   }
  }
  function at(dx,dy,dz){
   let d=Math.hypot(dx-x,dy-y,dz-z)
   return [d,((dx-x)*Math.sin(p.yaw)-(dy-y)*Math.cos(p.yaw))/Math.max(1,d)]
  }
  const bx=clamp(41+16*Math.round((x-41)/16),41,121)
  const [d,pan]=y>-380?at(x<44?33:52,x<44?-300:-311,5.1):at(bx+(x<bx?-5.9:5.9),-497+(y>=-497?7.15:-7.15),15.3)
  this.call-=dt;this.tail-=dt;this.bell-=dt
  if(this.bell<=0&&d<28&&this.samples.bell1){this.play('bell'+(Math.random()<.5?0:1),.95*atten(d,11),pan);this.bell=4+Math.random()*5}
  const [w,a]=at(bones[0],bones[1],bones[2])
  if(this.call<=0&&w<168&&this.samples.whale){this.play('whale',atten(w,108),a,.92);this.call=12+Math.random()*8}
  const [u,b]=at(bones[708],bones[709],bones[710]),height=bones[710]-bones[218]
  const rate=this.prev==null?0:(height-this.prev)/dt
  if(this.tail<=0&&u<148&&rate<=-5.2&&this.speed>-5.2){this.play('fluke',atten(u,91),b,.94);this.tail=1.75}
  this.speed=rate;this.prev=height
 }
}
