import {axes,Fleet,whales,Player} from './motion.js?v=18'
const get=async f=>{const r=await fetch('./data/'+f+'?v=18-yaeko2');if(!r.ok)throw Error(f+' · '+r.status);return r}
async function binary(name){
 const r=await get(name+'.bin')
 if(!globalThis.DecompressionStream)throw Error('请使用支持解压缩的新版浏览器')
 return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function lengthPad(a,n){
 const b=new a.constructor(Math.ceil(a.length/n)*n)
 b.set(a);return b
}
const width=1024
export async function openWorld(canvas,mobile,report,phonePreset=null){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',depth:false})
 if(!gl)throw Error('未能开启 WebGL 2，请开启硬件加速后重试')
 report(9,'正在展开星图')
 const iblW=mobile?128:512,iblH=iblW*6,detailW=mobile?1024:2048,detailH=detailW/2
 let renderTier=mobile?(phonePreset===3?2:1):2
 const [world,fx,actors,lights,floor,base,ibl,materialMaps]=await Promise.all([
   get('world.json').then(r=>r.json()),get('fx.json').then(r=>r.json()),binary('actors'),binary('lights'),binary('floor'),binary('base'),
   get(mobile?'night-sky-mobile.bin':'night-ibl.bin').then(r=>r.arrayBuffer()),get(mobile?'night-detail-mobile.bin':'night-maps.bin').then(r=>r.arrayBuffer())])
 if(ibl.byteLength!==iblW*iblH*8||materialMaps.byteLength!==detailW*detailH*4)throw Error('环境光或材质包不完整')
 report(53,'正在点亮街巷')
 const player=new Player(world,new Int16Array(floor)),fleet=new Fleet(world.boats)
 const multi=gl.getExtension('WEBGL_multi_draw'),hdr=gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float')
 const T=gl.TEXTURE_2D,F=gl.FRAMEBUFFER,VA=gl.ARRAY_BUFFER,I=gl.ELEMENT_ARRAY_BUFFER
 const keyLoc=['cinema','eyeT','front','across','rise','uBase','resInfo','showData','cue','origin','arena','rig','timing']
 const units={src:0,reflection:0,imageTex:0,bloomTex:1,bufferZ:2,xforms:3,atlas:4,moonZ:5,refs:6,bones:7,liveImage:8,liveTitle:9,townBeforeShow:10,lanternAtlas:11,pavingMirror:12,gateZ:13,probeEnv:14,microAtlas:15,grainTable:16}

 // Link at once and poll the driver without blocking the page's loading animation.
 const ready=gl.getExtension('KHR_parallel_shader_compile')
 let pendingPrograms=[]
 function shader(type,code,label){
  const s=gl.createShader(type)
  gl.shaderSource(s,code);gl.compileShader(s)
  if(!(ready&&pendingPrograms)&&!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(label+' '+gl.getShaderInfoLog(s))
  return s
 }
 function program(v,f,opaque=false,gate=false){
  const p=gl.createProgram()
  let vs=fx[v]
  if(gate&&v==='vertex')vs=vs.replace('#version 300 es','#version 300 es\n#define MOVING_CASTERS')
  else if(gate)vs=vs.replace('#version 300 es','#version 300 es\n#define GATE_DEPTH')
  if(multi&&['vertex','shadow','sails'].includes(v))vs=vs.replace('#version 300 es','#version 300 es\n#extension GL_ANGLE_multi_draw : require\n#define MULTI')
  let fs=fx[f]
  if(mobile&&f==='surface')fs=fs.replace('#version 300 es','#version 300 es\n#define MOBILE_CUPS')
  if(opaque)fs=fs.replace('#version 300 es','#version 300 es\n#define OPAQUE_CITY')
  const a=shader(gl.VERTEX_SHADER,vs,v),b=shader(gl.FRAGMENT_SHADER,fs||'#version 300 es\nprecision highp float;void main(){}',f)
  gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p)
  const loc={p}
  function complete(){
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(f+' '+[gl.getShaderInfoLog(a),gl.getShaderInfoLog(b),gl.getProgramInfoLog(p)].filter(Boolean).join('/'))
   gl.deleteShader(a);gl.deleteShader(b);gl.useProgram(p)
   for(let k of keyLoc)loc[k]=gl.getUniformLocation(p,k)
   for(let k in units){const u=gl.getUniformLocation(p,k);if(u!=null)gl.uniform1i(u,units[k])}
  }
  if(ready&&pendingPrograms)pendingPrograms.push({p,complete})
  else complete()
  return loc
 }
 const motionDepth=mobile?null:program('vertex','none',false,true)
 const solid=program('vertex','surface'),art=program('sails','brocade'),shadow=program('shadow','none'),gateShadow=program('shadow','none',false,true),
 sky=program('quad','sky'),water=program('quad','water'),bloom=program('quad','bloom'),finish=program('quad','final')
 // The main city pass cannot discard fragments. Let the tile renderer
 // reject occluded pixels before doing per-lamp lighting on phones.
 let city=solid
 city=program('vertex','surface',true)
 if(ready){
   let left
   do{
     left=pendingPrograms.filter(m=>!gl.getProgramParameter(m.p,ready.COMPLETION_STATUS_KHR)).length
     report(54+Math.floor(18*(1-left/pendingPrograms.length)),'正在准备光影 · '+(pendingPrograms.length-left)+' / '+pendingPrograms.length)
     if(left)await new Promise(ok=>setTimeout(ok,47))
   }while(left)
   for(let m of pendingPrograms)m.complete()
 }
 pendingPrograms=null
 function bind(i,t){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(T,t)}
 function tex(i,w,h,fmt,type,layout,filter=gl.NEAREST,data=null){
  const t=gl.createTexture();bind(i,t)
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,filter)
  gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(T,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texImage2D(T,0,fmt,w,h,0,layout,type,data);return t
 }
 // A periodic scalar field, bilinearly filtered after the cubic fade.
 // Each tap replaces four procedural lattice hashes. Only used on surfaces.
 const grain=new Uint8Array(512*512)
 let noiseSeed=0x9e371
 for(let i=0;i<grain.length;i++){
   noiseSeed^=noiseSeed<<13;noiseSeed^=noiseSeed>>>17;noiseSeed^=noiseSeed<<5
   grain[i]=noiseSeed>>>24
 }
 tex(16,512,512,gl.R8,gl.UNSIGNED_BYTE,gl.RED,gl.LINEAR,grain)
 gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(T,gl.TEXTURE_WRAP_T,gl.REPEAT)
 tex(14,iblW,iblH,gl.RGBA16F,gl.HALF_FLOAT,gl.RGBA,gl.LINEAR,new Uint16Array(ibl))
 tex(15,detailW,detailH,gl.RGBA8,gl.UNSIGNED_BYTE,gl.RGBA,gl.LINEAR,new Uint8Array(materialMaps))
 gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 const depth=(i,w,h)=>tex(i,w,h,gl.DEPTH_COMPONENT24,gl.UNSIGNED_INT,gl.DEPTH_COMPONENT)
 function frame(w,h,z,depthOnly=false,unit=5){
  const fb=gl.createFramebuffer();gl.bindFramebuffer(F,fb)
  let c,d
  if(!depthOnly){
   c=tex(0,w,h,hdr?gl.RGBA16F:gl.RGBA8,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,gl.RGBA,gl.LINEAR)
   gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,c,0)
  }else{gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
  if(z){d=depth(depthOnly?unit:2,w,h);gl.framebufferTexture2D(F,gl.DEPTH_ATTACHMENT,T,d,0)}
  if(gl.checkFramebufferStatus(F)!==gl.FRAMEBUFFER_COMPLETE)throw Error('显存不足，请关闭其他标签页再重新载入')
  return {c,d,fb,w,h}
 }
 function use(f){gl.bindFramebuffer(F,f?.fb||null);gl.viewport(0,0,f?.w||canvas.width,f?.h||canvas.height)}
 function mip(f,i){bind(i,f.c);gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)}
 const phone=phonePreset!==null
 // A preset changes both render resolution and the detail selected by the camera.
 // Fixed ultra renders at panel density, capped for memory on tablets and foldables.
 const maxSide=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
 let main,reflection,localMirror,light,scale=1,high=false
 function resize(s=scale){
  scale=s
  const pixels=phone?[2000000,700000,1940000,3010000][phonePreset]:mobile?700000:2500000
  const density=phone?(phonePreset===1?1.45:Infinity):mobile?1.45:1.6
  const ratio=Math.min(devicePixelRatio||1,density,Math.sqrt(pixels/(innerWidth*innerHeight)),maxSide/Math.max(innerWidth,innerHeight))*s
  const step=phone?2:8
  const w=Math.max(64,Math.floor(innerWidth*ratio/step)*step),h=Math.max(64,Math.floor(innerHeight*ratio/step)*step)
  const detailed=phone?phonePreset!==1&&scale>=.78:renderTier>0
  if(main?.w===w&&main.h===h&&detailed===high)return
  high=detailed
  for(let f of [main,reflection,localMirror,light])if(f){if(f.city)gl.deleteTexture(f.city);gl.deleteFramebuffer(f.fb);gl.deleteTexture(f.c);if(f.d)gl.deleteTexture(f.d)}
  canvas.width=w;canvas.height=h
  const m=mobile?(renderTier===2?3:4):renderTier===2?2:3
  main=frame(w,h,true);reflection=frame(Math.floor(w/m),Math.floor(h/m),true)
  localMirror=frame(reflection.w,reflection.h,true)
  const stepGlow=mobile?3:2
  light=frame(Math.floor(w/stepGlow),Math.floor(h/stepGlow),false)
 }
 const objects=new Float32Array(actors),matrices=new Float32Array(Math.ceil(world.objects/256)*4096),bones=new Float32Array(1488)
 for(let j=0;j<world.objects;j++)matrices.set(objects.subarray(j*24+8,j*24+24),j*16)
 const transform=tex(3,width,matrices.length/4096,gl.RGBA32F,gl.FLOAT,gl.RGBA,gl.NEAREST,matrices)
 const l=lengthPad(new Float32Array(lights),4096)
 tex(4,width,l.length/4096,gl.RGBA32F,gl.FLOAT,gl.RGBA,gl.NEAREST,l)
 const spine=tex(7,bones.length/4,1,gl.RGBA32F,gl.FLOAT,gl.RGBA)
 const cap=world.meshes*3,refOffset=Math.ceil(cap/width)*width
 const refs=new Uint32Array(Math.ceil((refOffset+world.objects)/width)*width)
 const refTex=tex(6,width,refs.length/width,gl.R32UI,gl.UNSIGNED_INT,gl.RED_INTEGER)
 let moon,gateDepth,lastShade=-1,wasDynamic=false
 function sizeShadows(){
   const size=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),(mobile?[768,1024,1280]:[1536,2048,3072])[renderTier])
   if(size===lastShade)return
   lastShade=size
   for(let f of [moon,gateDepth])if(f){gl.deleteFramebuffer(f.fb);gl.deleteTexture(f.d)}
   moon=frame(size,size,true,true)
   const gateSize=mobile?Math.floor(size*.75):size
   gateDepth=frame(gateSize,gateSize,true,true,13)
 }
 sizeShadows()
 resize()
 const lods=new Array(cap),packs=new Map(),loading=new Set(),failures=new Set()
 let refreshShadow=true
 function ingest(chunk,data){
  const n=new Uint32Array(data,0,1)[0],desc=new Uint32Array(data,4,n*9),floats=new Float32Array(data,4,n*9)
  const points=new Float32Array(chunk.vertices*4),indices=new Uint32Array(chunk.indices)
  const vao=gl.createVertexArray(),batch={vao,name:chunk.name,items:[]}
  let pos=4+n*36,iv=0,ix=0
  for(let a=0;a<n*9;a+=9){
   const key=desc[a],num=desc[a+1],numi=desc[a+2]
   const v=new Uint16Array(data,pos,num*4)
   for(let i=0,j=iv*4;i<num*4;i+=4,j+=4){
    points[j]=floats[a+3]+floats[a+6]*v[i]
    points[j+1]=floats[a+4]+floats[a+7]*v[i+1]
    points[j+2]=floats[a+5]+floats[a+8]*v[i+2]
    points[j+3]=v[i+3]
   }
   pos+=num*8
   const src=num>65535?new Uint32Array(data,pos,numi):new Uint16Array(data,pos,numi)
   for(let j=0;j<numi;j++)indices[ix+j]=iv+src[j]
   pos=(pos+src.byteLength+3)&~3
   lods[key]={first:ix*4,count:numi,key};batch.items.push(lods[key]);iv+=num;ix+=numi
  }
  if(pos!==data.byteLength||iv!==chunk.vertices||ix!==chunk.indices)throw Error('地图数据不完整')
  gl.bindVertexArray(vao);gl.bindBuffer(VA,gl.createBuffer());gl.bufferData(VA,points,gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0)
  gl.bindBuffer(I,gl.createBuffer());gl.bufferData(I,indices,gl.STATIC_DRAW);gl.bindVertexArray(null)
  packs.set(chunk.name,batch);refreshShadow=true
 }
 // The entrance is part of the base mesh. Decode one shared texture after first paint.
 const album=tex(11,1,1,gl.RGBA8,gl.UNSIGNED_BYTE,gl.RGBA,gl.LINEAR,new Uint8Array([28,21,39,255]))
 let galleryPending=false,galleryRetry=0
 function loadGallery(){
  if(stats.gallery||galleryPending||performance.now()<galleryRetry)return
  galleryPending=true
  const small=mobile||gl.getParameter(gl.MAX_TEXTURE_SIZE)<3840
  const poster=new Image()
  poster.decoding='async'
  poster.onerror=()=>{galleryPending=false;galleryRetry=performance.now()+12000;failures.add('gallery')}
  poster.onload=()=>{
   try{
    if(gl.isContextLost())return
    bind(11,album)
    gl.texImage2D(T,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,poster)
    gl.texParameteri(T,gl.TEXTURE_MAX_LEVEL,5)
    gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    stats.gallery=[poster.naturalWidth,poster.naturalHeight]
    failures.delete('gallery')
   }catch(e){poster.onerror();console.warn('映窗',e)}
   finally{poster.onload=poster.onerror=null;galleryPending=false}
  }
  poster.src='./data/'+(small?'lanterns-sm.jpg':'lanterns.jpg')+'?v=18'
 }
 function details(){
  const y=player.y
  const seq=y>-220?['bay','lanterns']:y>-370?['shore','street','bay']:['street','market']
  if(y< -365)loadGallery()
  if(y< -419)seq.unshift('laneway')
  if(y< -510)seq.unshift('yoko')
  else if(y< -405)seq.push('yoko')
  if(y< -498)seq.unshift('hill')
  if(Math.abs(player.x)>155&&y> -465&&y< -248)seq.unshift('wharf','hill')
  if(y< -320||Math.abs(player.x)>148)seq.splice(1,0,'joinery')
  // Phones use individual cupped flowers but never fetch desktop stamens.
  if(!mobile&&y< -270)seq.push('hanami')
  if(mobile&&y< -485){seq.push('joinery')}
  if(mobile&&y> -322&&y< -267&&player.x>23&&player.x<84)seq.unshift('shore','joinery')
  if(loading.size)return
  for(const k of seq){
   if(packs.has(k)||failures.has(k))continue
   if(mobile&&k==='market'&&!high)continue
   loading.add(k)
   binary(k).then(data=>ingest(world.chunks.find(c=>c.name===k),data)).catch(e=>{failures.add(k);console.warn('暂用基础模型',e)}).finally(()=>loading.delete(k))
   break
  }
 }
 ingest(world.chunks[0],base)
 report(85,'铺开月海')
 let t=3,frames=0,faces=0,draws=0,quality=mobile?.69:1
 const cs=new Int32Array(cap),ns=new Int32Array(cap),os=new Int32Array(cap)
 const head=new Int32Array(cap),next=new Int32Array(world.objects),group=new Uint8Array(cap)
 const stats={packs,failures,frames,faces,draws,hdr:!!hdr,multi:!!multi}
 function animate(){
  const boats=fleet.at(t);whales(t,bones);player.track(t,bones)
  bind(7,spine);gl.texSubImage2D(T,0,0,0,bones.length/4,1,gl.RGBA,gl.FLOAT,bones)
  for(let j=0;j<world.movable;j++){
   const q=24*j,k=16*j,b=boats[objects[q+2]]
   for(let r=0;r<3;r++){
    const x=b[r+3],y=b[r+6],z=b[r+9]
    objects[q+4+r]=b[r]+objects[q+11]*x+objects[q+15]*y+objects[q+19]*z
    for(let c=0;c<4;c++)matrices[k+4*r+c]=objects[q+8+c]*x+objects[q+12+c]*y+objects[q+16+c]*z+(c===3?b[r]:0)
   }
  }
  bind(3,transform);gl.texSubImage2D(T,0,0,0,width,Math.ceil(world.movable/256),gl.RGBA,gl.FLOAT,matrices)
  stats.boats=boats;stats.whale=Array.from(bones.slice(0,3))
 }
 function orient(m,cam,view,clip){
  gl.useProgram(m.p)
  if(m.cinema)gl.uniform4f(m.cinema,renderTier,0,mobile?1:0,0)
  if(m.showData)gl.uniform4f(m.showData,show?1:0,show?.time||0,show?.pulse||0,0)
  gl.uniform4f(m.eyeT,cam[0],cam[1],cam[2],t)
  gl.uniform4f(m.front,view[0],view[1],view[2],clip)
  gl.uniform4f(m.across,-view[3],-view[4],-view[5],tx)
  gl.uniform4f(m.rise,view[6],view[7],view[8],ty)
 }
 let tx,ty
 // Cache just the LOD decisions at rest. Transforms, wind, petals, shadows
 // and lighting still advance. The two passes have different eye positions.
 const views=mobile?[0,1].map(()=>({state:[],visible:new Uint8Array(world.objects)})):null
 function choose(cam,b,mirror,cast){
  head.fill(-1)
  const view=mobile&&!cast?views[+mirror]:null
  const state=view?[cam[0],cam[1],cam[2],...b,tx,ty,quality,high,packs.size]:null
  const reuse=view&&state.every((v,k)=>v===view.state[k])
  if(view&&!reuse){view.state=state;view.visible.fill(0)}
  const ax=Math.sqrt(1+tx*tx),ay=Math.sqrt(1+ty*ty),o=objects
  const level=quality*(mirror?.38:1),threshold=(mirror?.003:mobile&&!high?.0021:.0014)/quality
  for(let j=0,i=0;j<world.objects;j++,i+=24){
   const mode=o[i+1],mat=o[i+3],r=o[i+7],k=o[i]*3
   if(reuse&&j>=world.movable&&mode!==4){
    const choice=view.visible[j]
    if(choice){
     const id=k+choice-1
     next[j]=head[id];head[id]=j
     group[id]=!mirror&&mode===9&&(o[i+23]===731||o[i+23]===732)?3:mode===15||mat===372?2:mat>=350?1:0
    }
    continue
   }
   if(!lods[k])continue
   const tag=o[i+23],blossom=mode===9&&(tag===731||tag===732)
   let x=o[i+4],y=o[i+5],z=o[i+6],lod=0
   if(cast){
    if(cast==='gate'){
      if(!(mode===4&&wasDynamic)&&(mode!==0||mat>=350||r<.08||Math.abs(x)>36+r||y+r< -78||y-r>34||z-r>66))continue
    }else if((mode!==0&&mode!==7&&mode!==9&&mode!==11)||r<.16||x+r< -172||x-r>247||y+r< -825||y-r> -176||mat===67)continue
    if(r>.6&&mode===0&&!(tag>=810&&tag<=818))lod=1
   }else{
    if(mode===4){const off=o[i+23]<.5?288:960;x=bones[off];y=bones[off+1];z=bones[off+2]}
    x-=cam[0];y-=cam[1];z-=cam[2]
    const rad=r+(blossom?.39:(mode===0||mode===7)?.12:5.2),depth=x*b[0]+y*b[1]+z*b[2]
    if(depth+rad<0||depth-rad>1930||Math.abs(x*b[3]+y*b[4]+z*b[5])>depth*tx+rad*ax||
       Math.abs(x*b[6]+y*b[7]+z*b[8])>depth*ty+rad*ay)continue
    const d=Math.sqrt(x*x+y*y+z*z),q=r/Math.max(1,d)
    if(mobile&&mode===0){
     if(r<.9&&(mat===122||mat===110||mat===45)&&q<(mirror?.026:high?.0056:.008))continue
     if(mirror&&r<2.5&&d-r>40)continue
    }
    if(mat===337&&d-r>(mirror?28:mobile?42:63)||q<threshold||mode===7&&r<.4&&d>40||mode===3&&d>245||mode===12&&(mobile?(mirror||d>21):d>35)||
       mode===9&&!blossom&&d>(mirror?20:mobile&&!high?34:59)||mode===11&&d>(mirror?35:74)||
       o[i+23]===722&&d>(mirror?16:mobile?25:32)||o[i+23]===711&&d>(mirror?15:38)||mirror&&r<.15&&d>13)continue
    if(q*level>.042&&d-r<173*level||r>32||d<9*level||mode===4||mode===13)lod=1
    if(!mirror&&(q*level>.13&&d-r<68*level||mode===13||mode===4||mode===10||d<9*level))lod=2
    if(!mirror&&d-r<36&&(mat===189||mat===200||mat===204)&&r>48&&Math.abs(o[i+5]+497)<1)lod=2
    // Every tree tier includes branches and a perforated silhouette. No stacked legacy crowns.
    if(blossom){
     const range=d/Math.max(.8,o[i+18])
     const middle=mirror?(mobile?4:7):mobile?(high?17:12):25
     lod=!mobile&&!mirror&&range<9.5?2:range<middle?1:0
    }
    if(tag===710){
     const near=11*(mobile?(high?.91:.57):1)
     const mid=31*(mobile?(high?.85:.66):1)
     lod=!mirror&&d-r<near?2:d-r<mid*(mirror?.45:1)?1:0
    }
    // Repeated eave ornaments dominate the secondary view. Keep close
    // contours in the main image, reuse welded meshes behind the shops.
    if(mobile&&mode===0&&r<30&&(mat===243||mat===96||mat===142||mat===140)){
     const edge=d-r
     lod=Math.min(lod,mirror?(edge<6?1:0):edge<(high?18:12)?2:edge<(high?49:36)?1:0)
    }
    if(mobile&&mirror&&mode===0&&d-r>12&&r<55)lod=0
    if(mobile&&mode===0&&tag===0&&r<21&&d-r>(high?48:27)&&mat!==58&&mat!==119)lod=Math.min(lod,1)
    if(tag>=810&&tag<=818){
      const reach=tag===814?66:tag===815?20:tag===818?48:34
      lod=d-r<(mirror?6:mobile?reach*(high?.65:.4):reach)?1:0
    }
    if(tag>=795&&tag<=799)lod=!mirror&&d-r<(mobile?(high?13:8):22)?1:0
    if(tag===791||tag===792)lod=d-r<(mirror?7:mobile?(high?25:17):41)?1:0
    if(tag>=781&&tag<=786)lod=d-r<(mirror?5:mobile?(high?18:12):39)?1:0
    if(tag>=761&&tag<=766)lod=d-r<(mirror?9:mobile?(high?22:13):44)?1:0
    if(tag>=771&&tag<=779)lod=d-r<(mirror?9:mobile?(high?22:13):42)?1:0
    if(mode===7&&d>32)lod=0
    if(mirror&&(d>135||mode===7))lod=0
   }
   const id=lod===2&&lods[k+2]?k+2:lod&&lods[k+1]?k+1:k
   next[j]=head[id];head[id]=j
   if(view)view.visible[j]=id-k+1
   group[id]=cast?0:!mirror&&blossom?3:mode===15||mat===372?2:mat>=350?1:0
  }
 }
 function draw(kind,p){
  for(const batch of packs.values()){
   let n=0,base=refOffset
   for(const item of batch.items){
    const id=item.key
    if(head[id]===-1||group[id]!==kind)continue
    let start=base
    for(let j=head[id];j>=0;j=next[j])refs[base++]=j
    cs[n]=item.count;ns[n]=base-start;os[n]=item.first;refs[n]=start
    faces+=cs[n]*ns[n]/3;n++
   }
   if(!n)continue
   draws+=n;gl.bindVertexArray(batch.vao);bind(6,refTex)
   if(multi)gl.texSubImage2D(T,0,0,0,width,Math.ceil(n/width),gl.RED_INTEGER,gl.UNSIGNED_INT,refs)
   gl.texSubImage2D(T,0,0,refOffset/width,width,Math.ceil((base-refOffset)/width),gl.RED_INTEGER,gl.UNSIGNED_INT,refs,refOffset)
   if(multi)multi.multiDrawElementsInstancedWEBGL(gl.TRIANGLES,cs,0,gl.UNSIGNED_INT,os,0,ns,0,n)
   else for(let j=0;j<n;j++){
    gl.uniform1i(p.uBase,refs[j])
    gl.drawElementsInstanced(gl.TRIANGLES,cs[j],gl.UNSIGNED_INT,os[j],ns[j])
   }
  }
 }
 function quad(){gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3)}
 let venue,show
 function prepareConcert(data){
  if(venue)return
  Object.assign(fx,data.fx)
  const live=program('stage','led'),mist=program('quad','mist'),graded=program('quad','graded')
  const panel=()=>tex(8,1280,720,gl.RGBA8,gl.UNSIGNED_BYTE,gl.RGBA,gl.LINEAR)
  const title=document.createElement('canvas');title.width=1280;title.height=720
  const g=title.getContext('2d')
  g.fillStyle='#050a16';g.fillRect(0,0,1280,720);g.strokeStyle='#7c705b';g.lineWidth=2
  for(const radius of [290,264,127]){
   g.beginPath()
   if(radius===127)g.arc(640,272,radius,Math.PI*70/180,Math.PI*310/180)
   else g.arc(640,360,radius,0,Math.PI*2)
   g.stroke()
  }
  g.fillStyle='#ffdfb4';g.textAlign='center';g.textBaseline='middle'
  g.font='bold 86px SimSun,serif';g.fillText('超 时 空 辉 夜 姬 ！',640,326)
  g.font='bold 29px "Segoe UI",sans-serif';g.fillText('T S U K U Y O M I      L I V E',640,439)
  const logo=panel();gl.texSubImage2D(T,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,title);mip({c:logo},9)
  const film=panel();mip({c:film},8)
  venue={live,mist,graded,film,last:-1}
 }
 function updateFilm(){
  const video=show.video,frame=Math.floor(video.currentTime*30)
  if(video.readyState>=2&&!video.seeking&&venue.last!==frame){
   bind(8,venue.film)
   gl.texSubImage2D(T,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,video)
   mip({c:venue.film},8)
   venue.last=frame
  }
 }
 function drawVenue(cam,b,mirror,clip){
  const {live,mist}=venue,{time,pulse,rig}=show,concert=time<221.25,target=mirror?reflection:main
  // Keep an HDR copy for the opening haze. Both cameras see the same fog field.
  if(time<6){
   if(!target.city)target.city=tex(10,target.w,target.h,hdr?gl.RGBA16F:gl.RGBA8,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,gl.RGBA)
   bind(10,target.city);gl.copyTexSubImage2D(T,0,0,0,0,0,target.w,target.h)
  }else if(target.city){gl.deleteTexture(target.city);target.city=null}
  gl.bindVertexArray(null);orient(live,cam,b,clip)
  gl.uniform4f(live.arena,178,-497,143,1);gl.uniform4f(live.rig,rig[0],rig[1],0,0)
  const emit=(mode,count)=>{
   gl.uniform4f(live.cue,time,pulse,mode,concert?1:0)
   gl.drawArrays(gl.TRIANGLES,0,6*count);draws++;faces+=count*2
  }
  emit(0,1);emit(1,4);emit(2,1);emit(3,concert?48:12);emit(4,256*5)
  emit(5,320);emit(6,(concert?56:40)*6);emit(7,concert?56:80)
  if(concert)emit(18,28*6);else emit(8,48)
  emit(9,4*77)
  if(!mirror){
   gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
   emit(13,864*64);emit(14,1850);emit(10,concert?72:106);emit(11,concert?56:80);emit(12,3900)
   if(concert){
    emit(15,56);emit(17,40);emit(19,28);emit(20,16);emit(22,256*3)
    if(time>=36&&time<112||time>=141.32&&time<147.17)emit(23,224)
    if(time>=67.2&&time<73.7)emit(21,96)
   }
   if(time>=66&&time<=75)emit(16,3750)
   gl.disable(gl.BLEND);gl.depthMask(true)
  }
  if(time<6){
   gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   orient(mist,cam,b,clip);gl.uniform4f(mist.origin,178,-497,168,time);quad()
   gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST)
  }
 }
 const edge=(v,lo,hi)=>{const x=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return x*x*(3-2*x)}
 let pavingPlane=0
 function scene(cam,b,mirror,clip,local=false){
  use(mirror?(local?localMirror:reflection):main)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  choose(cam,b,mirror,false)
  const first=mirror?solid:city
  orient(first,cam,b,clip)
  if(!mirror&&pavingPlane)gl.uniform4f(first.showData,0,0,0,pavingPlane)
  draw(0,first)
  if(!mirror){orient(solid,cam,b,clip);draw(3,solid)}
  orient(art,cam,b,clip);draw(1,art)
  gl.depthMask(false);orient(sky,cam,b,clip);quad()
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.useProgram(art.p);draw(2,art)
  gl.disable(gl.BLEND);gl.depthMask(true)
  if(show)drawVenue(cam,b,mirror,clip)
 }
 // Reuse the last reflection at rest for at most 1/24 s on phones.
 // Camera, plane, framebuffer or pack changes always refresh it immediately.
 let reflectedView=null
 function render(time,live=null){
  show=live;if(show)updateFilm()
  t=time;faces=draws=0;animate()
  const cam=player.eye,b=axes(player.yaw,player.pitch)
  ty=show?show.lens*Math.max(1,Math.min(2.15,1.47*main.h/main.w)):Math.max(.616,Math.min(.98,.76*main.h/main.w));tx=ty*main.w/main.h
  gl.enable(gl.DEPTH_TEST)
  if(refreshShadow){
   use(moon);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(shadow.p);choose(cam,b,false,true);draw(0,shadow)
  }
  const moving=!!motionDepth&&!show&&renderTier>0&&Math.abs(cam[0])<102&&cam[1]>-147&&cam[1]<124
  if(refreshShadow||moving||wasDynamic){
   wasDynamic=moving
   const pass=moving?motionDepth:gateShadow
   use(gateDepth);gl.clear(gl.DEPTH_BUFFER_BIT);orient(pass,cam,b,0);choose(cam,b,false,'gate');draw(0,pass)
   refreshShadow=false
  }
  const mirrored=b.slice();mirrored[2]*=-1;mirrored[5]*=-1;mirrored[8]*=-1
  const [X,Y,Z]=cam
  const apron=Math.max(-18-X,X-158,-Y-590,Y+401),shore=Math.max(30-X,X-79,-311.5-Y,Y+276)
  pavingPlane=show?0:(1-edge(apron,1,23))*edge(Z,12.25,12.88)*(1-edge(Z,26,53))
  const pond=show?0:(1-edge(shore,19,50))*edge(Z,.32,.76)*(1-edge(Z,20,45))
  const sea=1-pavingPlane*(1-edge(Y,-427,-403))*(1-edge(Z,17,25))
  const reflected=pavingPlane?12.22:pond?.316:0
  bind(12,album);bind(0,album)
  const last=reflectedView
  const refresh=!mobile||show||!last||last.buffer!==reflection||last.plane!==reflected||
    last.count!==packs.size||last.gallery!==stats.gallery||last.quality!==quality||
    t<last.time||t-last.time>=1/24||cam[0]!==last.x||cam[1]!==last.y||cam[2]!==last.z||
    last.yaw!==player.yaw||last.pitch!==player.pitch
  stats.refreshed=!!refresh
  if(refresh){
   if(sea>0)scene([X,Y,-Z],mirrored,true,-.04)
   if(reflected)scene([X,Y,2*reflected-Z],mirrored,true,reflected+(pavingPlane?.079:-.04),true)
   reflectedView=mobile&&!show?{time:t,buffer:reflection,plane:reflected,count:packs.size,gallery:stats.gallery,
    quality,x:cam[0],y:cam[1],z:cam[2],yaw:player.yaw,pitch:player.pitch}:null
  }
  if(reflected){if(refresh)mip(localMirror,12);else bind(12,localMirror.c)}
  scene(cam,b,false,-100)
  orient(water,cam,b,0)
  gl.uniform4f(water.showData,show?1:0,show?.time||0,sea,pond)
  if(sea>0){if(refresh)mip(reflection,0);else bind(0,reflection.c)}else bind(0,album)
  quad()
  if(!frames&&cam[1]<-365)loadGallery()
  gl.disable(gl.DEPTH_TEST)
  use(light);gl.useProgram(bloom.p);bind(0,main.c);quad()
  const finalPass=show?venue.graded:finish
  use(null);orient(finalPass,cam,b,0);mip(light,1);bind(0,main.c);bind(2,main.d)
  if(show)gl.uniform4fv(finalPass.timing,show.grade)
  gl.uniform4f(finalPass.resInfo,1,1,show?.mode==='follow'&&show.time<221.25?1:0,show?.time||0);quad()
  stats.compact=mobile;stats.renderTier=renderTier;stats.shadow=lastShade;stats.hdr=!!hdr;stats.frames=++frames;stats.draws=draws;stats.faces=faces;stats.size=[main.w,main.h]
  if(frames<=3||frames%120===0){const code=gl.getError();if(code)throw Error('WebGL '+code)}
 }
 return {world,player,stats,bones,prepareConcert,render,resize,details,quality(s,preset=phonePreset,option=0){
  const tier=option===0?(mobile||s<.78?1:2):option-1
  if(renderTier!==tier){renderTier=tier;sizeShadows();refreshShadow=true}
  phonePreset=preset
  quality=s*(phone&&preset!==1?(preset===3?1.08:1):mobile?.78:1)
  resize(s)
 }}
}
