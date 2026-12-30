const {sin,cos,hypot,PI,max,min,atan2}=Math
const clamp=(v,a,b)=>max(a,min(b,v)),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
const mul=([x,y,z],s)=>[x*s,y*s,z*s]
const unit=a=>mul(a,1/max(.000001,hypot(...a)))
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
export function axes(y,p,b=0){
 const x=cos(y),z=sin(y),u=cos(p),v=sin(p),c=cos(b),s=sin(b)
 return [x*u,z*u,v,-z*c-x*v*s,x*c-z*v*s,u*s,z*s-x*v*c,-x*s-z*v*c,u*c]
}
// Integral of distance divided by curvature-limited speed. Positions use game metres.
function route([X,Y,r,start,rate,Z,lift,phase,A,B,C,D,axis]){
 const step=2*PI/512,dir=Math.sign(rate),seconds=[0],pace=[]
 A*=r;B*=r;C*=r;D*=r
 function course(u){
  const a=start-axis+dir*u,x=A*cos(a),y=B*sin(a)+C*cos(2*a)+D*sin(3*a),
  dx=-A*sin(a),dy=B*cos(a)-2*C*sin(2*a)+3*D*cos(3*a),
  ddy=-B*sin(a)-4*C*cos(2*a)-9*D*sin(3*a),l=hypot(dx,dy),
  k=dir*(dx*ddy+dy*x)/(l*l*l),v=2.7+(Math.abs(rate)-2.7)*Math.exp(-((k*r/1.4)**2))
  return {x,y,dx:dir*dx,dy:dir*dy,l,k,v}
 }
 for(let j=0;j<=512;j++){
  const p=course(j*step);pace.push(step*p.l/p.v)
  if(j) seconds[j]=seconds[j-1]+.5*(pace[j-1]+pace[j])
 }
 return t=>{
  const wind=.153*t+phase,hour=(t+.14*(sin(wind)-sin(phase)))%seconds[512]
  let i=0,j=512
  while(i+1<j){const m=(i+j)>>1;if(seconds[m]<=hour)i=m;else j=m}
  const dt=seconds[j]-seconds[i],w=(hour-seconds[i])/dt,b=1-w
  const u=step*(i+w*w*(3-2*w)+w*b*(b*dt/pace[i]-w*dt/pace[j]))
  const q=course(u),v=q.v*(1+.14*.153*cos(wind)),angle=start+dir*u+phase,speed=dir*v/q.l
  const tide=.139*t+.83*phase,ripple=.276*t+phase
  const z=lift*(.82*cos(angle)+.13*sin(2*angle-phase))+.38*sin(tide)+.115*sin(ripple)
  const vz=lift*speed*(-.82*sin(angle)+.26*cos(2*angle-phase))+.38*.139*cos(tide)+.115*.276*cos(ripple)
  return [X+cos(axis)*q.x-sin(axis)*q.y,Y+sin(axis)*q.x+cos(axis)*q.y,Z+z,
     ...axes(axis+atan2(q.dy,q.dx),atan2(vz,v),-2.32*Math.atan(v*v*q.k/9.81))]
 }
}
export class Fleet{
 constructor(defs){this.routes=defs.map(route)}
 at(t){return this.routes.map(fn=>fn(t))}
}
function path(i,t){
 if(i===0){let a=t*.136+.053*sin(t*.272);return [50*sin(a),7-32*cos(a),97-11*cos(a)+3.72*sin(2*a-.61)]}
 const b=t*.099-1.18
 return [114+32*sin(b),42-46*cos(b),72+15*sin(b+.44)+6*sin(2*b)]
}
export function whales(t,out){
 for(let id=0;id<2;id++){
  const s=id?.84:1,p=(id?1.55:1.79)*t+.46*sin(.65*t+id)+id*2.7,
   e=.58+.42*smooth(.5+.66*cos(.51*t+1.4*id)),bank=(id?.16:.09)+.15*sin(.276*t+id)+.049*sin(p-.4)
  const dirs=[],spine=[]
  for(let j=0;j<62;j++){
   const h=t-max(0,j-13)*.103,f=unit(add(path(id,h+.08),path(id,h-.08),-1)),y=unit([-f[1],f[0],0]),z=cross(f,y)
   const u=smooth((j-13)*.02564)
   let pitch=.034*sin(p+.37)+e*(.075*u+.48*u*u)*sin(p-.117*(j-14))
   if(j>51)pitch+=.43*e*smooth((j-51)*.24)*sin(p-5.96)
   const d=add(mul(f,cos(pitch)),z,sin(pitch)),roll=bank*(1-.41*u)+.048*sin(.74*t-j*.092+id)
   const side=add(mul(y,cos(roll)),cross(d,y),sin(roll)),k=12*(id*62+j)
   dirs.push(d);out.set(mul(side,s),k+4);out[k+7]=bank;out.set(mul(cross(d,side),s),k+8);out[k+11]=e
  }
  spine[18]=path(id,t)
  for(let j=17;j>=0;j--)spine[j]=add(spine[j+1],unit(add(dirs[j],dirs[j+1])),s)
  for(let j=19;j<62;j++)spine[j]=add(spine[j-1],unit(add(dirs[j],dirs[j-1])),-s)
  for(let j=0;j<62;j++){const k=12*(id*62+j);out.set(spine[j],k);out[k+3]=p}
 }
}
export class Player{
 constructor(world,grid){this.ports=world.ports;this.grid=grid;this.spawnId=3;this.visit(this.spawnId)}
 ground(x,y){const i=Math.round(x*10+550),j=Math.round(y*10+5900)
  return i<0||i>=2200||j>=6300?0:(this.grid[(j<0?6299-j:j)*2200+i]&65535)*.001}
 reset(){this.lastStep=undefined;this.grip=0;this.v=[0,0,0];this.jump=this.vz=this.stride=this.bob=0}
 visit(id){
  const [,x,y,z,yaw,pitch]=id===15?['千灯坂',54,-541.5,0,-Math.PI/2,.251]:this.ports[id]
  this.reset();this.follow=id===9;this.fly=z>0;this.id=id
  this.x=x;this.y=y;this.z=this.g=z||this.ground(x,y);this.yaw=yaw;this.pitch=pitch
  if(!z)this.safe=[x,y,this.g]
 }
 get eye(){return [this.x,this.y,this.z+(this.fly?0:1.66+this.jump+this.bob)]}
 track(t,pose){
  if(!this.follow)return
  const a=atan2(pose[1]-pose[289],pose[0]-pose[288])
  const target=[0,1,2].map(i=>pose[288+i]*.65+(pose[i]+pose[612+i])*.175)
  const d=[sin(a)*43+cos(a)*8.1,-cos(a)*43+sin(a)*8.1,2.75+3.15*sin(t*.225)]
  ;[this.x,this.y,this.z]=add(target,d);this.yaw=atan2(-d[1],-d[0]);this.pitch=atan2(-d[2],hypot(d[0],d[1]))
 }
 toggle(){
  const height=this.eye[2];this.follow=false;this.reset();this.fly=!this.fly
  if(this.fly){this.z=height;return true}
  let z=this.ground(this.x,this.y)
  if(z>0){this.z=this.g=z;return true}
  ;[this.x,this.y,this.z]=this.safe;this.g=this.z;return false
 }
 try(x,y){
  const h=this.ground(x,y)
  if(h<=0||Math.abs(h-this.g)>.445)return false
  this.x=x;this.y=y;this.g=h;return true
 }
 // Resolve only a glancing contact beside a real opening. Do not change
 // yaw, choose a destination, jump a cell, or move while the input is idle.
 edgeSlide(dx,dy){
  const east=Math.abs(dx)>Math.abs(dy),ahead=east?dx:dy,side=east?dy:dx
  if(Math.abs(ahead)<.00001||Math.abs(side)>.46*Math.abs(ahead))return false
  const h=this.g,dir=Math.sign(ahead),speed=Math.abs(ahead)
  const forward=(east?this.x:this.y),across=(east?this.y:this.x)
  const free=(f,t)=>{
   const z=east?this.ground(f,t):this.ground(t,f)
   return z>0&&Math.abs(z-h)<=.445
  }
  let left=true,right=true
  for(let j=1;j<=6&&(left||right);j++){
   for(let sign=-1;sign<=1;sign+=2){
    if(!(sign<0?left:right))continue
    const offset=across+sign*j*.1
    if(!free(forward,offset)||sign*side<-.15*speed){
     if(sign<0)left=false;else right=false
     continue
    }
    if(!free(forward+.1*dir,offset)||!free(forward+.28*dir,offset)||!free(forward+.47*dir,offset))continue
    const d=sign*speed*.73
    return east?this.try(this.x,this.y+d):this.try(this.x+d,this.y)
   }
  }
  return false
 }
 turn(dx,dy){this.follow=false;this.yaw-=dx;this.pitch=clamp(this.pitch-dy,-1.52,1.52)}
 move(dt,forward,right,up,fast){
  if(forward||right||up)this.follow=false
  if(this.follow)return 0
  // The shared boat axes point to port. Screen right is their negative.
  const b=axes(this.yaw,this.fly?this.pitch:0),dir=b.slice(0,3).map((v,i)=>v*forward-b[i+3]*right)
  if(this.fly)dir[2]+=up
  // Ground traction in a sharp turn. Slow only while sprinting and steering.
  // Camera angles remain under the player's control.
  const heading=Math.atan2(dir[1],dir[0]),moving=!!(forward||right)&&!this.fly
  if(moving&&this.lastStep!==undefined){
   const change=Math.abs(Math.atan2(Math.sin(heading-this.lastStep),Math.cos(heading-this.lastStep)))
   if(change>.012)this.grip=Math.max(this.grip||0,clamp((change/dt-.95)/2.1,0,1))
  }
  this.lastStep=moving?heading:undefined
  const grip=this.grip||0
  this.grip=Math.max(0,grip-6.5*dt)
  const scale=(this.fly?(fast?49:13):(fast?8.6-4.65*grip:3.95))/max(hypot(...dir),1)
  const k=1-Math.exp(-dt*(this.fly?8:19+grip*15))
  const [dx,dy,dz]=dir.map((v,i)=>dt*(this.v[i]+=(v*scale-this.v[i])*k))
  if(this.fly){
   this.x=clamp(this.x+dx,-720,720);this.y=clamp(this.y+dy,-1080,385);this.z=clamp(this.z+dz,.65,470);return 0
  }
  const x=this.x,y=this.y,n=1+Math.floor(hypot(dx,dy)/.043)
  for(let i=0;i<n;i++)if(!this.try(this.x+dx/n,this.y+dy/n)){
    const u=dx/n,v=dy/n,horiz=Math.abs(u)>Math.abs(v)
    if(horiz?this.try(this.x+u,this.y):this.try(this.x,this.y+v))continue
    if((forward||right)&&this.edgeSlide(u,v))continue
    if(horiz&&v)this.try(this.x,this.y+v)
    if(!horiz&&u)this.try(this.x+u,this.y)
  }
  const dist=hypot(this.x-x,this.y-y)
  this.z+=(this.g-this.z)*k;this.safe=[this.x,this.y,this.g]
  this.vz-=dt*15;this.jump=max(0,this.jump+this.vz*dt);this.stride+=2.7*dist
  this.bob=.021*sin(this.stride)*min(1,dist/(dt*3+.0001))
  return this.jump?0:dist
 }
 get zone(){
  const {x,y,z}=this
  return this.follow?'随鲸巡游':this.fly&&z>85?'月读上空':y< -690.8&&x>=33&&x<82.6?
   (y< -721.68&&x>=58.3?'登高观景台':x>52.76?'祭典摊街':y> -709.3?'樱花伞庭':'月窗画廊'):
   x>33&&x<136&&(y< -576||y< -525.5&&x<81.86)?
   (y> -590?'千灯坂':y> -622?'星幕广场':y< -676?'灯楼台':x<62.5?'晚樱庭':x>100?'绘卷长廊':'星灯通'):y>-95?'海上鸟居':y>-268?'水上参道':
   x>=99&&y< -316.9&&y> -345.3?'双灯码头':
   (x>83&&y> -317&&y< -270)||(x>66.7&&x<=99&&Math.abs(y+325)<1.85)?'东岸回廊':
   x>5.4&&x<31.7&&Math.abs(y+300.2)<1.82?'风铃渡':
   Math.abs(x-45.9)<1.73&&y< -501.7&&y> -525.6?'樱灯坂':
   Math.abs(x-86)<1.73&&y< -501.7&&y> -517.3?'宵市通':
   x>5.8&&x<39&&Math.abs(y+362.36)<1.91?'水庭支路':
   y>-358&&x>25?(x>45&&x<61&&y<-304&&y>-319?'临水茶寮':'风铃水庭'):y>-359?'渡月长桥':
   y>-405?'献灯石阶':y< -515.8&&y> -576&&x>=72&&x<145?(y< -538&&y> -558?'星汐广场':x<108?'青蓝小路':'月影横丁'):x<17?'五重塔街':y>-490&&x>33&&x<49?'花见甘味':'花纹灯路'
 }
}
