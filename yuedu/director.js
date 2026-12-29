// Camera coordinates and deck height are in town metres, reference cuts at 24 Hz.
export const END=234.56
const clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,u)=>a+(b-a)*u
function ease(x){x=clamp(x);return x*x*(3-2*x)}
const rad=Math.PI/180
export function rig({truss},t){
 let i=0
 while(i+2<truss.length&&truss[i+1][0]<t)i++
 const a=truss[i],b=truss[i+1],s=clamp((t-a[0])/(b[0]-a[0])),u=ease(s)
 return [mix(a[1],b[1],u),mix(a[2],b[2],s*.65+u*.35)*rad]
}
export function view({cuts},t,mode='follow'){
 const tick=t*24
 let cut=0
 while(cut+1<cuts.length&&tick+.0005>=cuts[cut+1][0])cut++
 const c=cuts[cut],s=clamp((tick-c[0])/((cuts[cut+1]?.[0]??5630)-c[0])),u=s*.78+ease(s)*.22
 function pose(x,y,z,tx,ty,tz,lens=.616){
  return {eye:[x,y,z],yaw:Math.atan2(ty-y,tx-x),pitch:Math.atan2(tz-z,Math.hypot(tx-x,ty-y)),lens,cut}
 }
 function orbit(a,r,h,aim,lens,offset=0){
  const sn=Math.sin(a),cs=Math.cos(a)
  return pose(178+r*sn,-497-r*cs,143+h,178+offset*cs,-497+offset*sn,143+aim,lens)
 }
 if(mode==='follow'&&cut>=92)mode=t<231?'top':'stand'
 if(mode==='stand')return orbit(.04*Math.sin((t-5.25)*.147),69,16.6,11.45)
 if(mode==='orbit')return orbit(t*.081+.47,100,65.5+11*Math.sin(t*.15),11)
 if(mode==='top')return orbit(t*.099,24,103,0)
 if(cut===0){
  const next=cuts[1],arc=ease((t-1.1)/4.9),lift=ease(t/4.68),rise=lift*(.38+.62*lift)
  const tail=(t-6)*ease((t-4)/2)*.78*24/(cuts[2][0]-next[0]),velocity=n=>tail*(next[n+5]-next[n])
  const angle=(mix(270,next[3],arc)+velocity(3))*rad
  const radius=mix(146.5,89,ease((t-.98)/1.92))+(next[1]-89)*ease((t-2.9)/3.1)+velocity(1)
  const height=mix(14,143+next[2],rise)+velocity(2),v=ease(s)
  const aim=mix(54,143+next[4],ease(t/2.72))+72*v*(1-v)
  return orbit(angle,radius,height-143,aim-143,mix(.616,next[5],v)+.508*rise*(1-rise)+velocity(5))
 }
 if(cut===7)return pose(mix(21,36,u),-497,mix(54,63,u),178,-497,118,.69)
 if(cut===8)return pose(mix(48,54,u),-497,69,178,-497,134,.48)
 if(cut===9)return pose(mix(34,39,u),-497,15,178,-497,93,.65)
 const move=i=>mix(c[i],c[i+5],u)
 return orbit(move(3)*rad,move(1),move(2),move(4),move(5),mix(c[11],c[12],u))
}
