const archiveZipAssets = document.currentScript.src;
// Shared by the static pages and the editor. No network-loaded imagery.
const screens=['desktop','tablet','phone']
const defaults=()=>({type:'solid',color:'#f8f5eb',end:'#a9bcae',angle:135,fit:'cover',scale:100,x:0,y:0,opacity:100,blur:0,mask:'#143f34',tint:0,mode:'fixed',speed:35,motion:'none',distance:18,seconds:5,delay:0,dx:45,dy:-45,start:0,stop:100,hidden:false,cycle:1200,advance:'progress'})
const emptyScene=()=>({space:0,layers:[]})
const limits={cycle:[100,8000],wide:[1,200],tall:[1,200],angle:[0,360],scale:[1,400],x:[-200,200],y:[-200,200],opacity:[0,100],blur:[0,40],tint:[0,100],speed:[0,100],distance:[0,200],seconds:[0.2,60],delay:[0,20],dx:[-300,300],dy:[-300,300],start:[0,99],stop:[1,100]}
function verifyScenes(data,assets){
 const used=new Set()
 for(const [key,devices] of Object.entries(data)){
  if(!/^(all|section-(news|gallery|timeline)|index|news|gallery|timeline|board|GL-\d{4,})$/.test(key))throw Error('背景范围无效')
  for(const [name,scene] of Object.entries(devices)){
   if(!screens.includes(name)||!Number.isFinite(scene.space)||scene.space<0||scene.space>300||!Array.isArray(scene.layers)||scene.layers.length>40)throw Error('背景设备或图层数量无效')
   for(const layer of scene.layers){
    const {type,mode,motion,fit,start,stop,src}=layer
    if(!['solid','gradient','image','sketch'].includes(type)||!['fixed','follow','parallax'].includes(mode)||!['none','float','fade','scroll'].includes(motion)||!['cover','contain','original','custom'].includes(fit)||start>=stop)throw Error('检查背景样式和动画区间')
    for(const k of ['color','end','mask'])if(!/^#[a-f0-9]{6}$/i.test(layer[k]))throw Error('背景颜色无效')
    if(type==='sketch'){
     if(typeof layer.code!=='string'||!layer.code.trim()||layer.code.length>150000||typeof layer.name!=='string'||!Number.isFinite(layer.anchorY)||Math.abs(layer.anchorY)>1000000)throw Error('检查 p5.js 名称、代码或画布位置')
    }
    for(const [k,[min,max]] of Object.entries(limits))if(!(['wide','tall'].includes(k)&&type!=='sketch')&&(!Number.isFinite(layer[k])||layer[k]<min||layer[k]>max))throw Error('背景参数超出范围 '+k)
    if(src){
     if(!/^GL-\d{12,24}\.png$/.test(src)||!assets[src])throw Error('背景图片未登记授权')
     used.add(src)
    }
    if(type==='image'&&!src)throw Error('请选择获授权的本机图片')
   }
  }
 }
 return used
}
function scopes(file,section){
 return [file,...(section?['section-'+section]:[]),'all']
}
function resolve(data,keys,device){
 for(const scope of keys)for(const screen of new Set([device,'desktop'])){
  const scene=data[scope]?.[screen]
  if(scene)return {scope,screen,scene}
 }
 return {scope:'all',screen:'desktop',scene:emptyScene()}
}
// Keep the mouse grid in the viewport, but anchor played stones to the document.
function pinCursorStones(code){
 // Draw rows on the same document grid that is used to snap played stones.
 const aligned=code.replace(
  'Math.floor((cy-radius)/SPACING)*SPACING',
  'Math.floor((cy-radius+window.archiveScrollY)/SPACING)*SPACING-window.archiveScrollY'
 )
 return aligned+`
// The built-in cursor sketch stores stones in canvas coordinates by default.
if(typeof stones!=='undefined'&&typeof SPACING==='number'&&typeof draw==='function'){
 const drawCursorGrid=draw
 window.archivePointerClicked=function(point){
  const x=Math.round(point.x/SPACING)*SPACING
  const y=Math.round((point.y+window.archiveScrollY)/SPACING)*SPACING
  if(stones.some(stone=>stone.x===x&&stone.y===y))return
  stones.push({x,y,colour:nextColour})
  nextColour=255-nextColour
 };
 window.draw=draw=function(){
  const placed=stones
  stones=placed.map(stone=>({...stone,y:stone.y-window.archiveScrollY}))
  try{drawCursorGrid()}finally{stones=placed}
 };
}
`
}
function mount(win,source){
 const doc=win.document,body=doc.body
 const reduce=win.matchMedia('(prefers-reduced-motion: reduce)')
 const root=doc.createElement('div')
 root.id='archive-layers';root.setAttribute('aria-hidden','true')
 Object.assign(root.style,{position:'fixed',inset:'0',overflow:'hidden',pointerEvents:'none',zIndex:'-1'})
 const front=root.cloneNode()
 front.id='archive-front';front.style.zIndex='99999'
 body.prepend(root,front)
 let pointer={x:0,y:0,active:false}
 let distance=0,last=win.scrollY
 const frames=new Map()
 function send(frame,values){frame.contentWindow?.postMessage({channel:'archive-host',...values},'*')}
 win.addEventListener('message',e=>{
  if(e.data?.channel!=='archive-p5'||e.data.state!=='ready')return
  for(const [frame,code] of frames)if(e.source===frame.contentWindow){
   const layer=tracks.find(t=>t.frame===frame)?.layer
   send(frame,{code:layer?.uid==='cursor-go-grid'?pinCursorStones(code):code})
   schedule()
  }
 })
 let tracks=[],forced=null,raf=0,active=null,device,paused=false
 const currentDevice=()=>win.innerWidth<=600?'phone':win.innerWidth<=960?'tablet':'desktop'
 function paint(){
  raf=0
  const height=win.innerHeight,width=win.innerWidth
  const max=Math.max(0,doc.documentElement.scrollHeight-height)
  const progress=forced??(max?Math.min(1,Math.max(0,win.scrollY/max)):0)
  for(const {el,layer:l,frame} of tracks){
   const factor=l.mode==='follow'?1:!reduce.matches&&l.mode==='parallax'?l.speed/100:0
   const travel=max*factor
   const phase=forced??(l.advance==='distance'?(distance%l.cycle)/l.cycle:progress)
   const u=reduce.matches||l.motion!=='scroll'?0:Math.max(0,Math.min(1,(phase*100-l.start)/(l.stop-l.start)))
   const x=(l.x+l.dx*u)*width/100,y=(l.y+l.dy*u)*height/100-travel*progress
   if(frame){
    const top=l.mode==='follow'?l.anchorY:0
    el.style.width=l.wide+'%'
    el.style.height=l.tall+'%'
    el.style.transform=`translate3d(${x}px,${top+y}px,0)`
    const rect=frame.getBoundingClientRect()
    send(frame,{progress:phase,scroll:l.uid==='cursor-go-grid'?win.scrollY:progress*max,freeze:paused||reduce.matches,pointer:{x:pointer.x-rect.left,y:pointer.y-rect.top,active:pointer.active}})
    continue
   }
   const full=l.type!=='image'||l.fit==='cover'
   el.style.height=height+(full?travel:0)+'px'
   el.style.transform=`translate3d(${x}px,${y}px,0)`
  }
 }
 function schedule(){if(!raf)raf=win.requestAnimationFrame(paint)}
 function show(scene,images={},freshPage=false){
  active={scene,images};device=currentDevice()
  const prior=tracks
  tracks=[]
  body.style.isolation=scene.layers.length?'isolate':''
  body.style.marginBottom=scene.space?scene.space+'vh':''
  for(const l of scene.layers){
   // Touch scrolling should not share a full-screen mouse-effect iframe.
   if(l.hidden||(l.uid==="cursor-go-grid"&&win.matchMedia("(hover: none) and (pointer: coarse)").matches))continue
   const target=l.type==='sketch'&&l.front?front:root
   const cached=l.type==='sketch'&&!(freshPage&&l.uid==='cursor-go-grid')&&prior.find(t=>t.frame&&t.el.parentNode===target&&t.layer.uid===l.uid&&frames.get(t.frame)===l.code&&!tracks.some(n=>n.el===t.el))
   const el=cached?.el||doc.createElement('div'),plane=cached?.plane||doc.createElement('div'),mask=doc.createElement('div')
   let frame=cached?.frame
   if(cached){
    for(const a of plane.getAnimations())a.cancel()
    for(const child of [...plane.children])if(child!==frame)child.remove()
   }
   el.style.zIndex=tracks.length+1
   Object.assign(el.style,{position:'absolute',top:'0',left:'0',width:'100%',opacity:l.opacity/100})
   Object.assign(plane.style,{position:'absolute',inset:'0',filter:l.blur?'blur('+l.blur+'px)':'none'})
   if(l.type==='sketch'){
    if(!frame){
     frame=doc.createElement('iframe')
     frame.setAttribute('sandbox','allow-scripts')
     frame.src=new URL('player.html',archiveZipAssets).href;frame.title=l.name
     frames.set(frame,l.code)
     plane.append(frame)
    }
    Object.assign(frame.style,{display:'block',border:'0',width:'100%',height:'100%',background:'transparent',pointerEvents:l.interactive&&!api.editing?'auto':'none'})
   }else if(l.type==='image'){
    const img=doc.createElement('img')
    img.alt='';img.draggable=false;img.src=images[l.src]?.data||new URL('../images/'+l.src,archiveZipAssets).href
    Object.assign(img.style,{position:'absolute',left:'50%',top:'50%',transform:'translate(-50%,-50%)',maxWidth:'none',maxHeight:'none',width:l.fit==='original'?'auto':l.fit==='custom'?l.scale+'%':'100%',height:['original','custom'].includes(l.fit)?'auto':'100%',objectFit:l.fit==='contain'?'contain':'cover'})
    plane.append(img)
   }else plane.style.background=l.type==='gradient'?`linear-gradient(${l.angle}deg,${l.color},${l.end})`:l.color
   if(l.tint){
    Object.assign(mask.style,{position:'absolute',inset:'0',backgroundColor:l.mask,opacity:l.tint/100})
    plane.append(mask)
   }
   if(!cached){el.append(plane);target.append(el)}
   tracks.push({el,layer:l,plane,frame})
   if(!reduce.matches&&['float','fade'].includes(l.motion)){
    const float=l.motion==='float'
    const anim=plane.animate(float?[{transform:'translateY(0)'},{transform:`translateY(-${l.distance}px)`},{transform:'translateY(0)'}]:[{opacity:0},{opacity:1}],{duration:l.seconds*1000,delay:l.delay*1000,iterations:float?Infinity:1,easing:'ease-in-out',fill:'both'})
    if(paused)anim.pause()
   }
  }
  for(const old of prior)if(!tracks.some(t=>t.el===old.el)){old.el.remove();frames.delete(old.frame)}
  paint()
 }
 const load=()=>show(resolve(source,scopes(body.dataset.file,body.dataset.section),currentDevice()).scene)
 win.addEventListener('click',e=>{
  if(!pointer.active||api.editing||e.detail===0)return
  const navigating=e.composedPath().some(el=>el.matches?.('a[href],button,input,select,textarea,label,summary,[role="button"],[role="link"]'))
  for(const {frame,layer} of tracks)if(frame&&!(navigating&&layer.uid==='cursor-go-grid')){const r=frame.getBoundingClientRect();send(frame,{...(layer.uid==='cursor-go-grid'?{scroll:win.scrollY}:{}),click:{x:e.clientX-r.left,y:e.clientY-r.top}})}
 },{passive:true})
 win.addEventListener('pointermove',e=>{pointer={x:e.clientX,y:e.clientY,active:e.pointerType==='mouse'};schedule()},{passive:true})
 doc.documentElement.addEventListener('pointerleave',()=>{pointer.active=false;schedule()})
 win.addEventListener('blur',()=>{pointer.active=false;schedule()})
 // A fresh document starts empty; a history restore can reuse the old frame.
 win.addEventListener('pageshow',e=>{
  if(e.persisted&&active){pointer.active=false;show(active.scene,active.images,true)}
 })
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden){pointer.active=false;schedule()}})
 win.addEventListener('scroll',()=>{distance+=Math.abs(win.scrollY-last);last=win.scrollY;schedule()},{passive:true})
 win.addEventListener('resize',()=>{if(currentDevice()!==device&&!api.preview)load();else schedule()})
 reduce.addEventListener('change',()=>show(active.scene,active.images))
 new win.ResizeObserver(schedule).observe(body)
 const api={show,preview:false,seek(v){forced=v;paint()},pause(v){paused=v;for(const stage of [root,front])for(const a of stage.getAnimations({subtree:true}))v?a.pause():a.play();schedule()}}
 load();return api
}
if(typeof window!=='undefined'&&document.body?.dataset.file){
 window.archiveLayers=mount(window,JSON.parse(document.body.dataset.scenes||'{}'))
}
