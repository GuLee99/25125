// Shared by the static pages and the editor. No network-loaded imagery.
export const screens=['desktop','tablet','phone']
export const defaults=()=>({type:'solid',color:'#f8f5eb',end:'#a9bcae',angle:135,fit:'cover',scale:100,x:0,y:0,opacity:100,blur:0,mask:'#143f34',tint:0,mode:'fixed',speed:35,motion:'none',distance:18,seconds:5,delay:0,dx:45,dy:-45,start:0,stop:100,hidden:false,cycle:1200,advance:'progress'})
export const emptyScene=()=>({space:0,layers:[]})
export const limits={cycle:[100,8000],wide:[1,200],tall:[1,200],angle:[0,360],scale:[1,400],x:[-200,200],y:[-200,200],opacity:[0,100],blur:[0,40],tint:[0,100],speed:[0,100],distance:[0,200],seconds:[0.2,60],delay:[0,20],dx:[-300,300],dy:[-300,300],start:[0,99],stop:[1,100]}
export function verifyScenes(data,assets){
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
export function scopes(file,section){
 return [file,...(section?['section-'+section]:[]),'all']
}
export function resolve(data,keys,device){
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
export function mount(win,source){
 const doc=win.document,body=doc.body
 const reduce=win.matchMedia('(prefers-reduced-motion: reduce)')
 const root=doc.createElement('div')
 root.id='archive-layers';root.setAttribute('aria-hidden','true')
 Object.assign(root.style,{position:'fixed',inset:'0',overflow:'hidden',pointerEvents:'none',zIndex:'-1'})
 const front=root.cloneNode()
 front.id='archive-front';front.style.zIndex='99999'
 body.prepend(root,front)
 let pointer={x:0,y:0,active:false,blocked:false}
 const replaySelector="video,.gallery-video-tile,.paper-options,form,.archive-zoom,.plate,.archive-replay,.match-record,.gloss-term,.gloss-popover,.entry-graph"
 const replayEvent=e=>e.composedPath().some(el=>el.matches?.(replaySelector))
 const replayAt=(x,y)=>Boolean(doc.elementFromPoint(x,y)?.closest?.(replaySelector))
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
  // A native replay is an independent interactive area, not the decorative mouse grid.
  // Hit-test again on scroll/resize so a stationary cursor never exposes the grid over the replay.
  const pointerActive=pointer.active&&!pointer.blocked&&!replayAt(pointer.x,pointer.y)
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
    send(frame,{progress:phase,scroll:l.uid==='cursor-go-grid'?win.scrollY:progress*max,freeze:paused||reduce.matches,pointer:{x:pointer.x-rect.left,y:pointer.y-rect.top,active:pointerActive}})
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
     frame.src='player.html';frame.title=l.name
     frames.set(frame,l.code)
     plane.append(frame)
    }
    Object.assign(frame.style,{display:'block',border:'0',width:'100%',height:'100%',background:'transparent',pointerEvents:l.interactive&&!api.editing?'auto':'none'})
   }else if(l.type==='image'){
    const img=doc.createElement('img')
    img.alt='';img.draggable=false;img.src=images[l.src]?.data||l.src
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
  if(!pointer.active||api.editing||e.detail===0||replayEvent(e)||replayAt(e.clientX,e.clientY))return
  const navigating=e.composedPath().some(el=>el.matches?.('a[href],button,input,select,textarea,label,summary,.archive-replay,[role="button"],[role="link"]'))
  for(const {frame,layer} of tracks)if(frame&&!(navigating&&layer.uid==='cursor-go-grid')){const r=frame.getBoundingClientRect();send(frame,{...(layer.uid==='cursor-go-grid'?{scroll:win.scrollY}:{}),click:{x:e.clientX-r.left,y:e.clientY-r.top}})}
 },{passive:true})
 win.addEventListener('pointermove',e=>{pointer={x:e.clientX,y:e.clientY,active:e.pointerType==='mouse',blocked:replayEvent(e)};schedule()},{passive:true})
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


// Archive dates follow Asia/Shanghai, independent of the reader's device timezone.
const beijingCalendar=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
export function archiveDate(now=new Date()){
 const parts=Object.fromEntries(beijingCalendar.formatToParts(now).map(({type,value})=>[type,value]))
 return parts.year+'-'+parts.month+'-'+parts.day
}
export function updateCurrentArchive(doc,now=new Date()){
 const block=doc.querySelector('[data-current-archive]')
 if(!block)return 0
 const date=archiveDate(now)
 const entries=[...block.querySelectorAll('[data-current-date]')]
 // Calendar days in Beijing: today plus the preceding six dates, inclusive.
 const first=new Date(Date.parse(date+'T00:00:00Z')-6*86400000).toISOString().slice(0,10)
 let count=0
 for(const item of entries){
  item.hidden=item.dataset.currentDate<first||item.dataset.currentDate>date
  if(!item.hidden){
   count++
   const video=item.querySelector?.('video[data-gu-current-autoplay]')
   if(video&&!video.dataset.autoplayTried){
    video.dataset.autoplayTried='1'
    video.play?.()?.catch?.(()=>{})
   }
  }else{
   const video=item.querySelector?.('video[data-gu-current-autoplay]')
   if(video&&!video.paused)video.pause?.()
  }
 }
 block.hidden=!count
 return count
}
// Keep the highest-ranked historical entries, then choose a deterministic
// daily sample of the supplemental entries. The current Beijing date is the
// seed, so repeated rendering and language changes do not shuffle the list.
export function chooseTodayEvents(events,seed,max=3){
 const priority=e=>['1','2','3'].includes(String(e.dataset.todayPriority))?Number(e.dataset.todayPriority):3
 const hash=text=>{let h=2166136261;for(const ch of text)h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0}
 const ranked=events.map((event,index)=>({event,index,priority:priority(event),score:hash(seed+'|'+(event.dataset.todayId||index))}))
 ranked.sort((a,b)=>a.priority-b.priority||(a.priority===3?a.score-b.score:0)||a.index-b.index)
 return new Set(ranked.slice(0,max).map(x=>x.event))
}
export function updateTodayArchive(doc,now=new Date()){
 updateCurrentArchive(doc,now)
 const block=doc.querySelector('[data-today-archive]')
 if(!block)return 0
 const items=[...block.querySelectorAll('[data-today-date]')]
 const date=archiveDate(now),md=date.slice(5)
 // Use a leap-year calendar so the annual sequence includes February 29.
 const day=key=>Date.UTC(2000,Number(key.slice(0,2))-1,Number(key.slice(3)))/86400000
 const current=day(md)
 const offsets=items.map(item=>({item,d:(day(item.dataset.todayDate)-current+366)%366}))
 const today=offsets.find(x=>x.d===0)
 const other=offsets.filter(x=>x.d>0).sort((a,b)=>a.d-b.d)
 let before=other.at(-1),after=other[0]
 if(before===after){
  if(before&&before.d>183)after=undefined
  else before=undefined
 }
 const visible=new Map([[before?.item,'before'],[today?.item,'today'],[after?.item,'after']].filter(([item])=>item))
 for(const item of items){
  const state=visible.get(item)||''
  item.hidden=!state
  if(item.dataset.todayState!==state)item.dataset.todayState=state
  if(state){
   const entries=[...item.querySelectorAll('.today-events > li')]
   const limit=doc.defaultView?.matchMedia?.('(max-width:600px)').matches?1:3
   const selected=chooseTodayEvents(entries,date+'|'+item.dataset.todayDate,limit)
   for(const entry of entries)entry.hidden=!selected.has(entry)
  }
  if(state==='today')item.setAttribute('aria-current','date')
  else item.removeAttribute('aria-current')
 }
 const empty=block.querySelector?.('[data-today-empty]')
 if(empty){
  empty.hidden=!!today
  if(!today){
   empty.setAttribute('aria-current','date')
   const [month,dayNumber]=md.split('-').map(Number)
   empty.querySelector('time').dateTime=archiveDate(now)
   empty.querySelector('[data-interface="zh"]').textContent=month+'月'+dayNumber+'日'
   empty.querySelector('[data-interface="ko"]').textContent=month+'월 '+dayNumber+'일'
  }else empty.removeAttribute('aria-current')
 }
 block.hidden=!items.length
 return today?[...today.item.querySelectorAll('.today-events > li')].filter(e=>!e.hidden).length:0
}
if(typeof window!=='undefined'&&document.querySelector('[data-today-archive],[data-current-archive]')){
 const refreshToday=()=>updateTodayArchive(document)
 refreshToday()
 window.addEventListener('pageshow',refreshToday)
 window.matchMedia('(max-width:600px)').addEventListener('change',refreshToday)
 document.addEventListener('visibilitychange',refreshToday)
 window.setInterval(refreshToday,60000)
}


// Independent Go replay engine. The source only supplies factual move coordinates.
export function buildReplayFrames(record){
 const size=19,N=size*size
 if(!Array.isArray(record.moves)||record.moves.length<1||record.moves.length>2000)throw Error('无效棋步')
 const board=new Uint8Array(N)
 const parse=point=>{
  if(point===''||point==='tt'||point==='pass')return -1
  if(typeof point!=='string'||!(/^[a-s]{2}$/).test(point))throw Error('棋步坐标无效')
  return (point.charCodeAt(1)-97)*size+point.charCodeAt(0)-97
 }
 function neighbors(i){
  const out=[];const x=i%size,y=Math.floor(i/size)
  if(x>0)out.push(i-1);if(x<size-1)out.push(i+1);if(y>0)out.push(i-size);if(y<size-1)out.push(i+size)
  return out
 }
 function group(i){
  const stones=[],seen=new Set([i]);let liberty=false
  const queue=[i],color=board[i]
  while(queue.length){
   const p=queue.pop();stones.push(p)
   for(const q of neighbors(p)){
    if(board[q]===0)liberty=true
    else if(board[q]===color&&!seen.has(q)){seen.add(q);queue.push(q)}
   }
  }
  return {stones,liberty}
 }
 for(const [color,coords] of [[1,record.setup?.[0]||[]],[2,record.setup?.[1]||[]]]){
  if(!Array.isArray(coords))throw Error('初始棋盘无效')
  for(const coord of coords){const i=parse(coord);if(i<0||board[i])throw Error('初始棋子无效');board[i]=color}
 }
 const frames=[{board:board.slice(),last:-1,blackCaptured:0,whiteCaptured:0,color:0}]
 let blackCaptured=0,whiteCaptured=0
 for(let n=0;n<record.moves.length;n++){
  const point=parse(record.moves[n]),color=(n%2===0)===(record.blackFirst!==false)?1:2
  if(point>=0){
   if(board[point])throw Error('第'+(n+1)+'手重复占位')
   board[point]=color
   for(const q of neighbors(point))if(board[q]&&board[q]!==color){
    const g=group(q)
    if(!g.liberty){for(const p of g.stones)board[p]=0;if(color===1)blackCaptured+=g.stones.length;else whiteCaptured+=g.stones.length}
   }
   if(!group(point).liberty)throw Error('第'+(n+1)+'手无气')
  }
  frames.push({board:board.slice(),last:point,blackCaptured,whiteCaptured,color})
 }
 return frames
}
// A move can disappear and its intersection be used again within one folio.
export function folioMarks(frames,from,to){
 const live=new Map(),notes=[]
 for(let n=from;n<=to;n++){
  const {last,board}=frames[n]
  for(const [point,num] of live)if(!board[point]){
   notes.push(num+' · '+'ABCDEFGHJKLMNOPQRST'[point%19]+(19-Math.floor(point/19)))
   live.delete(point)
  }
  if(last<0)notes.push(n+' · pass')
  else live.set(last,n)
 }
 notes.sort((a,b)=>parseInt(a,10)-parseInt(b,10))
 return {live,notes}
}
let boardSerial=0
function mountReplay(host,preview=false){
 const record=JSON.parse(host.dataset.plate||host.dataset.replay),doc=host.ownerDocument,win=doc.defaultView,frames=buildReplayFrames(record),end=frames.length-1
 const size=19,ns='http://www.w3.org/2000/svg'
 function svg(tag,attrs={}){
  const el=doc.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v))
  return el
 }
 const board=svg('svg',{viewBox:'0 0 420 420',role:'img','aria-label':'围棋棋盘'})
 board.classList.add('replay-board')
 board.append(svg('rect',{width:420,height:420,rx:8,fill:'#f2f1ed'}))
 const gap=20,start=30
 for(let i=0;i<19;i++){
  const v=start+gap*i
  board.append(svg('line',{x1:start,y1:v,x2:390,y2:v,stroke:'#393939','stroke-width':.8}),svg('line',{x1:v,y1:start,x2:v,y2:390,stroke:'#393939','stroke-width':.8}))
  const x=svg('text',{x:v,y:16,'text-anchor':'middle',fill:'#444','font-size':9})
  x.textContent='ABCDEFGHJKLMNOPQRST'[i];board.append(x)
  const y=svg('text',{x:15,y:v+3,'text-anchor':'middle',fill:'#444','font-size':9});y.textContent=String(19-i);board.append(y)
 }
 for(const x of [3,9,15])for(const y of [3,9,15])board.append(svg('circle',{cx:start+gap*x,cy:start+gap*y,r:2.7,fill:'#393939'}))
 // Object-bounding-box gradients follow each stone. Only two light sources
 // and a shadow plane need updating, even when the entire board is occupied.
 const uid='ink-'+(++boardSerial)
 const defs=svg('defs')
 function gradient(name,stops){
  const g=svg('radialGradient',{id:uid+name,cx:'.44',cy:'.40',r:'.62',fx:'.32',fy:'.22'})
  for(const [offset,colour,opacity=1] of stops)g.append(svg('stop',{offset,'stop-color':colour,'stop-opacity':opacity}))
  defs.append(g);return g
 }
 const black=gradient('b',[[0,'#828282'],[.1,'#494a4a'],[.32,'#242525'],[.65,'#101111'],[.87,'#060606'],[1,'#393938']])
 const white=gradient('w',[[0,'#fff'],[.25,'#fffefa'],[.58,'#f5f4ef'],[.85,'#dddcd6'],[1,'#b0afa9']])
 gradient('s',[[0,'#111',.56],[.65,'#111',.36],[1,'#111',0]])
 const shadows=svg('g',{class:'stone-shadow','aria-hidden':true}),stones=svg('g',{class:'stone-faces'})
 board.append(defs,shadows,stones)
 board.setLight=(x,y)=>{
  for(const g of [black,white]){
   g.setAttribute('fx',(.32+.18*x).toFixed(3))
   g.setAttribute('fy',(.22+.14*y).toFixed(3))
  }
  shadows.style.transform='translate('+(.65-x*1.3)+'px,'+(1.55-y*1.1)+'px)'
  stones.style.setProperty('--rim-x',(-.36*x).toFixed(2)+'px')
  stones.style.setProperty('--rim-y',(.85-.33*y).toFixed(2)+'px')
 }
 board.setLight(0,0)

 host.querySelector('.replay-board-host').append(board)
 let reading=true,move=end,running=false,visible=false,timer=null,rate=1
 if(preview){
  paintStones(frames[move],folioMarks(frames,1,move).live)
  const title=host.querySelector('.plate-title'),zh=title.dataset.captionZh||title.textContent
  const ko=host.closest('.row').querySelector('h2[data-ko],h2 a[data-ko]')?.dataset.ko
  const caption=()=>{
   const kr=doc.documentElement.lang==='ko'
   title.textContent=(kr&&ko?ko:zh)+'  ·  1–'+move+(kr?'수':' 手')
   board.setAttribute('aria-label',kr?'전체 기보':'全谱')
  }
  caption();doc.addEventListener('archive-language',caption)
  return
 }
 const toolbar=host.querySelector('.replay-toolbar'),counter=host.querySelector('.replay-count')
 const players=doc.createElement('div');players.className='replay-players';players.textContent='● '+record.black+'　 ○ '+record.white
 const bilingual=!!doc.body.querySelector('[data-ko]')
 const koreanName=name=>({'古力':'구리','李世石':'이세돌'}[name]||name)
 const playerZh=players.textContent
 if(bilingual)players.dataset.playerKo='● '+koreanName(record.black)+'　 ○ '+koreanName(record.white)
 host.prepend(players)
 const buttons=doc.createElement('div');buttons.className='replay-buttons'
 function button(label,title,fn){
  const b=doc.createElement('button');b.type='button';b.textContent=label;b.dataset.zhTitle=title;b.setAttribute('aria-label',title);b.title=title+(bilingual?' / '+({'第一手':'첫 수','上一手':'이전 수','播放或暂停':'재생 또는 일시 정지','下一手':'다음 수','最后一手':'마지막 수'}[title]||''):'');b.addEventListener('click',fn);buttons.append(b);return b
 }
 const tabs=doc.createElement('div'),note=doc.createElement('div')
 tabs.className='folio-tabs';note.className='folio-notes'
 function control(parent,fn){
  const el=doc.createElement('button');el.type='button';el.onclick=fn;parent.append(el);return el
 }
 const all=control(tabs,()=>{reading=true;seek(end,false)})
 const replay=control(tabs,()=>{if(reading){reading=false;seek(0,false)}})
 host.prepend(tabs);toolbar.after(note)
 const first=button('|‹','第一手',()=>seek(0,false))
 const previous=button('‹','上一手',()=>seek(move-1,false))
 const toggle=button('播放','播放或暂停',()=>seek(move===end?0:move,move===end||!running))
 const next=button('›','下一手',()=>seek(move+1,false))
 const last=button('›|','最后一手',()=>seek(end,false))
 const speed=doc.createElement('select');speed.setAttribute('aria-label','播放速度')
 for(const n of [.5,1,2,4,8,16]){const opt=doc.createElement('option');opt.value=String(n);opt.textContent=n+'×';speed.append(opt)}
 speed.value='1';speed.addEventListener('change',()=>{rate=Number(speed.value)||1;schedule()})
 buttons.append(speed)
 const slider=doc.createElement('input');slider.type='range';slider.min='0';slider.max=String(end);slider.value='0';slider.setAttribute('aria-label','棋谱进度');slider.addEventListener('input',()=>seek(Number(slider.value),false))
 toolbar.append(slider,buttons)
 function paintStones(frame,marks){
  const shade=doc.createDocumentFragment()
  const fragment=doc.createDocumentFragment()
  for(let i=0;i<frame.board.length;i++){
   const c=frame.board[i];if(!c)continue
   const cx=start+gap*(i%size),cy=start+gap*Math.floor(i/size)
   shade.append(svg('ellipse',{cx,cy,rx:10.9,ry:10.4,fill:'url(#'+uid+'s)'}))
   fragment.append(svg('circle',{class:'stone-rim',cx,cy,r:9.45,fill:c===1?'#050505':'#85847e'}),
    svg('circle',{class:'stone-face',cx,cy,r:9.35,fill:'url(#'+uid+(c===1?'b':'w')+')',stroke:c===1?'#090909':'#97978f','stroke-width':.5}))
   if(marks?.has(i)){
    const num=marks.get(i),label=svg('text',{x:cx,y:cy+.4,'font-family':'Georgia,serif','font-size':num>99?9:11,'font-weight':600,'text-anchor':'middle','dominant-baseline':'central',fill:c===1?'white':'#151716'})
    label.textContent=num;fragment.append(label)
   }else if(!marks&&i===frame.last)fragment.append(svg('circle',{cx,cy,r:3.2,fill:'#b34b35',stroke:'#fff7e6','stroke-width':.75}))
  }
  shadows.replaceChildren(shade);stones.replaceChildren(fragment)
 }
 function draw(){
  const frame=frames[move],marks=reading?folioMarks(frames,1,move):null
  paintStones(frame,marks?.live)
  const ko=doc.documentElement.lang==='ko'
  replay.textContent=ko?'한 수씩 복기':'逐手回放'
  all.textContent=ko?'전체 기보':'全谱'
  all.setAttribute('aria-pressed',reading);replay.setAttribute('aria-pressed',!reading)
  toolbar.hidden=reading;note.hidden=!reading||!marks?.notes.length
  note.textContent=marks?.notes.length?(ko?'잡힌 돌과 한 수 쉼　':'被提或停着　')+marks.notes.map(item=>item.replace(' · ',' · ').replace('pass',ko?'한 수 쉼':'停着')).join(' / '):''
  slider.value=String(move)
  counter.textContent=(move===0?'开局':('第 '+move+' / '+end+' 手'))+'　·　黑提 '+frame.blackCaptured+'　白提 '+frame.whiteCaptured+(move>0&&frame.last<0?'　·　停一手':'')
  board.setAttribute('aria-label','围棋棋盘，'+counter.textContent)
  first.disabled=previous.disabled=move===0;next.disabled=last.disabled=move===end
  if(move===end)running=false
  toggle.textContent=running?'暂停':move===end?'重播':'播放'
  const korean=doc.documentElement.lang==='ko'
  players.textContent=korean&&players.dataset.playerKo?players.dataset.playerKo:playerZh
  if(korean){
   toggle.textContent=running?'일시 정지':move===end?'다시 재생':'재생'
   counter.textContent=(move===0?'대국 시작':move+'수 / 총 '+end+'수')+'　·　따낸 돌　흑 '+frame.blackCaptured+'개　백 '+frame.whiteCaptured+'개'+(move>0&&frame.last<0?'　·　한 수 쉼':'')
   board.setAttribute('aria-label','바둑판, '+counter.textContent)
  }
  speed.setAttribute('aria-label',korean?'재생 속도':'播放速度')
  slider.setAttribute('aria-label',korean?'수순 선택':'选择手数')
  for(const b of buttons.querySelectorAll('button')){
   const t=b.dataset.zhTitle
   b.title=korean?({'第一手':'첫 수','上一手':'이전 수','播放或暂停':toggle.textContent,'下一手':'다음 수','最后一手':'마지막 수'}[t]||t):t
   b.setAttribute('aria-label',b.title)
  }
 }
 function schedule(){
  if(timer!==null){win.clearTimeout(timer);timer=null}
  if(!running||!visible||doc.hidden||move>=end||!host.isConnected)return
  timer=win.setTimeout(()=>{move++;draw();schedule()},520/rate)
 }
 function seek(n,play){move=Math.max(0,Math.min(end,n));running=play;draw();schedule()}
 doc.addEventListener('archive-language',draw)
 draw()
 const observer=new win.IntersectionObserver(entries=>{
  visible=entries[0]?.isIntersecting&&entries[0].intersectionRatio>=.3;schedule()
 },{threshold:[0,.3]})
 observer.observe(board)
 doc.addEventListener('visibilitychange',schedule)
 win.addEventListener('pagehide',()=>{if(timer!==null)win.clearTimeout(timer);timer=null})
 win.addEventListener('pageshow',schedule)
}
if(typeof window!=='undefined'){
 const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){
   observer.unobserve(target)
   if(target.dataset.plate)mountReplay(target,true)
   else target.classList.add('in-view')
  }
 })
 for(const el of document.querySelectorAll('[data-plate],.row[data-axis-priority="1"]'))observer.observe(el)
 for(const img of document.querySelectorAll('.r1 img,.axis-photo img,.local-gallery-image img')){
  const hide=()=>{const box=img.closest('.r1 .row,.axis-photo,.local-gallery-image');if(box)box.style.setProperty('display','none','important')}
  img.addEventListener('load',()=>img.closest('.r1 .row,.axis-photo,.local-gallery-image')?.style.removeProperty('display'))
  img.addEventListener('error',hide)
  if(img.complete&&!img.naturalWidth)hide()
 }
}
if(typeof window!=='undefined')for(const node of document.querySelectorAll('[data-replay]')){
 const details=node.closest('details')
 if(details&&!details.open){
  const lazy=()=>{if(details.open){details.removeEventListener('toggle',lazy);mountReplay(node)}}
  details.addEventListener('toggle',lazy)
  continue
 }
 try{mountReplay(node)}catch(error){const msg=document.createElement('p');msg.textContent='此局棋步暂不能本地复盘，请打开 101 围棋原棋谱。';msg.dataset.ko='이 대국은 여기서 복기할 수 없습니다. 101바둑에서 원본 기보를 열어 주세요.';node.replaceChildren(msg)}
}

// A detail reached from a filtered list returns to that exact list, including
// timeline entries for news and gallery records. Only allow local list routes.
if(typeof document!=='undefined'){
 const raw=new URLSearchParams(location.search).get('returnTo')
 const back=document.querySelector('.archive-back')
 if(back&&raw&&/^(news|gallery|timeline)\.html(?:\?[^#]*)?(?:#scroll-\d+)?$/.test(raw)){
  const target=new URL(raw,location.href)
  if(target.origin===location.origin){
   const names={news:['新闻','뉴스'],gallery:['画廊','갤러리'],timeline:['时间线','연표']}
   const page=target.pathname.split('/').pop().replace(/\.html$/,'')
   const old=new URL(back.href,location.href).pathname.split('/').pop().replace(/\.html$/,'')
   back.href=target.href
   // Keep the originating list intact across sequential reading.
   for(const a of document.querySelectorAll('.entry-page-link')){
    const next=new URL(a.href,location.href)
    if(next.origin===location.origin&&/\/GL-\d+\.html$/.test(next.pathname)){
     next.searchParams.set('returnTo',raw);a.href=next.href
    }
   }
   if(page!==old){
    back.textContent='← 返回'+names[page][0]
    back.dataset.ko='← '+names[page][1]+'로 돌아가기'
   }
  }
 }
}

// The reader's interface preference never changes the archival text or editable HTML.
if(typeof document!=='undefined' && document.querySelector('.language-choice')){
 if(!document.querySelector('link[rel=icon]')){
  const icon=document.createElement('link')
  icon.rel='icon'
  icon.href='data:image/svg+xml,'+encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 32 32\"><defs><clipPath id=\"b\"><rect width=\"32\" height=\"32\" rx=\"3\"/></clipPath></defs><g clip-path=\"url(#b)\"><rect width=\"32\" height=\"32\" fill=\"#ebe5d5\"/><path d=\"M0 1H32M0 11H32M0 21H32M0 31H32M1 0V32M11 0V32M21 0V32M31 0V32\" fill=\"none\" stroke=\"#625b4d\" stroke-width=\".8\"/><circle cx=\"11\" cy=\"11\" r=\"4.6\" fill=\"#171715\"/><circle cx=\"21\" cy=\"21\" r=\"4.15\" stroke=\"#222\" stroke-width=\".9\" fill=\"#faf8ee\"/><path d=\"M8.4 9.6Q9.6 7.7 11 8\" fill=\"none\" stroke=\"#74736c\" stroke-width=\".65\" stroke-linecap=\"round\"/></g></svg>")
  document.head.append(icon)
 }
 const key='guli-interface-language'
 const controls=document.querySelector('.language-choice')
 const choices=controls.querySelectorAll('button')
 // Localise individual source links without replacing the clickable anchors.
 const sites={'日本棋院':'일본기원','日本棋院存档':'일본기원 자료실','韩联社':'연합뉴스','LG杯官网':'LG배 공식 홈페이지','Hangame 围棋':'한게임 바둑','新京报':'신징바오','邵天祥网站':'샤오톈샹 웹사이트','新浪图片':'시나 포토','围甲新闻中心·新浪':'시나 갑조리그 뉴스센터','韩国棋院':'한국기원','野狐围棋':'폭스바둑','101 围棋':'101바둑','弈秋棋谱库':'이추 기보 데이터베이스','弘通围棋':'훙퉁바둑','腾讯围棋':'텐센트 바둑','新浪体育':'시나 스포츠','搜狐体育':'소후 스포츠','央视体育':'CCTV 스포츠','哔哩哔哩':'빌리빌리','抖音':'더우인','微博':'웨이보'}
 for(const group of document.querySelectorAll('.record-source,.bare-source')){
  group.removeAttribute('data-ko')
  const prefix=group.firstChild
  if(prefix?.nodeType===3&&prefix.data==='棋谱来源：'){
   const label=document.createElement('span');label.textContent=prefix.data;label.dataset.ko='기보 출처 · ';prefix.replaceWith(label)
  }
  for(const a of group.querySelectorAll('a')){
   const name=a.textContent.split('（')[0]
   if(sites[name])a.dataset.ko=a.textContent.replace(name,sites[name])
  }
 }
 for(const p of document.querySelectorAll('[data-write] p:has(>a)')){
  const a=p.querySelector('a')
  if(!/^来源[：:]/.test(p.textContent)||p.querySelectorAll('a').length!==1)continue
  const label=sites[a.textContent]||(!/[一-龥]/.test(a.textContent)?a.textContent.replace('（X）',' (X)'):p.dataset.ko?.replace(/^출처:\s*/,'').replace(/\.$/,''))
  if(!label)continue
  delete p.dataset.ko
  a.dataset.ko=label
  if(p.firstChild.nodeType===3){
   const prefix=document.createElement('span')
   prefix.dataset.ko='출처: ';prefix.textContent=p.firstChild.textContent;p.firstChild.replaceWith(prefix)
  }
 }
 for(const item of document.querySelectorAll('[data-write] p,[data-local-embed]')){
  if(item.matches('[data-local-embed]')&&item.textContent.includes('附件未找到'))item.dataset.ko='첨부 파일을 찾을 수 없거나 지원하지 않는 형식입니다.'
  const names={'·郑弘。':' · 정훙.','·杨三洲。':' · 양싼저우.','·小白羽。':' · 샤오바이위.','·周游。':' · 저우유.','·范遥。':' · 판야오.','／韩国棋院。':' / 한국기원.','古力预告与李世石第36次交手。':'구리가 이세돌과의 36번째 맞대결을 예고했다.'}
  for(const node of [...item.childNodes]){
   if(node.nodeType!==3||!names[node.data.trim()])continue
   const span=document.createElement('span');span.dataset.ko=names[node.data.trim()];node.replaceWith(span);span.append(node)
  }
 }
 const article=document.body.dataset.section==='news'&&document.body.dataset.page!=='news'
 const pairs=[]
 const page=document.body.dataset.file
 const regions=['[data-b=feedback]','header','.menu','footer','.archive-back','[data-b="filters"]']
 if(['index','news','gallery','timeline','board'].includes(page))regions.push('.hero','.portal','[data-b="heading"]','[data-b="summary"]')
 if(page==='board')regions.push('[data-b="intro"]','[data-b="write"]','[data-b="history"]')
 for(const n of document.querySelectorAll('[data-ko]')){
  if(!n.closest(regions.join(','))||n.closest('[data-write],.archive-today,.language-choice,[data-interface]'))continue
  const translated=document.createElement('span')
  translated.lang='ko';translated.className='interface-ko';translated.textContent=n.dataset.ko
  n.classList.add('interface-original')
  if(n.hasAttribute('data-copy')){
   n.after(translated);pairs.push([n,translated])
  }else{
   const original=document.createElement('span');original.className='interface-zh'
   original.append(...n.childNodes);n.append(original,translated);pairs.push([original,translated])
  }
 }
 // Preserve the original Markdown nodes, including links, captions and media.
 for(const parent of document.querySelectorAll('[data-ko]:not(.interface-original)')){
  const a=parent.querySelector(':scope > a:only-child')
  if(!a||parent.textContent.trim()!==a.textContent.trim()||a.querySelector('img'))continue
  a.dataset.ko=parent.dataset.ko;delete parent.dataset.ko
 }
 for(const n of document.querySelectorAll('[data-ko]:not(.interface-original)')){
  if(n.closest('.archive-replay,.language-choice')||n.parentElement.closest('[data-ko]:not(.interface-original)'))continue
  n.classList.add('ko-single')
  for(const child of [...n.childNodes]){
   if(child.nodeType!==3||!child.textContent.trim())continue
   const span=document.createElement('span');span.className='source-word';child.replaceWith(span);span.append(child)
  }
 }
 const originalBlock=document.querySelector('[data-b=original]')
 const translationBlock=document.querySelector('[data-b=translation]:has(>[lang=ko])')
 if(originalBlock&&translationBlock){
  const order=()=>translationBlock.style.setProperty('--ko-order',String(Number(getComputedStyle(originalBlock).order)-1))
  order();window.addEventListener('resize',order)
 }
 // Standalone translations and paragraph-level translations are separate formats.
 if(article){
  const blocks=[...document.querySelectorAll('[data-part]')]
  const korean=blocks.some(el=>el.lang==='ko'&&el.matches('[data-part=translation],[data-part=original]')&&el.querySelector('p,li,blockquote'))
  for(const el of blocks){
   if(el.lang==='ja'||el.lang==='ko')continue
   if(el.dataset.part==='translation'&&blocks.some(x=>x.lang==='ko'&&x.dataset.part==='original')){el.classList.add('other-edition');continue}
   if(el.dataset.part==='original'&&korean){el.classList.add('other-edition');continue}
   const missing=[...el.querySelectorAll('p,li,figcaption')].filter(n=>
    !n.closest('[data-ko],[lang=ko]')&&!n.querySelector('[data-ko],li,a[href*="GL-"]')&&/[一-龥]/u.test(n.textContent))
   if(!missing.length)continue
   const box=document.createElement('div'),button=document.createElement('button')
   box.className='translation-gap'
   button.type='button';button.textContent='중국어 원문 보기'
   button.onclick=()=>controls.querySelector('[data-language=zh]').click()
   box.append('아직 한국어 번역이 없습니다. ',button)
   el.before(box)
   for(const node of missing)node.classList.add('other-edition')
  }
 }
 let language='zh'
 function updateOptions(){
  for(const o of document.querySelectorAll('form option[data-zh-option]')){
   o.dataset.koOption??=o.textContent.slice(o.dataset.zhOption.length+3)
   o.textContent=language==='ko'&&o.dataset.koOption?o.dataset.koOption:o.dataset.zhOption
  }
  for(const counter of document.querySelectorAll('[data-zh-count]'))counter.textContent=language==='ko'?counter.dataset.koCount:counter.dataset.zhCount
 }
 function applyLanguage(value){
  language=value==='ko'?'ko':'zh'
  document.documentElement.lang=language==='ko'?'ko':'zh-Hans'
  for(const [zh,ko] of pairs){zh.hidden=language==='ko';ko.hidden=language!=='ko'}
  for(const n of document.querySelectorAll('[data-interface]'))n.hidden=n.dataset.interface!==language
  const zhButton=controls.querySelector('[data-language=zh]')
  zhButton.textContent=language==='ko'?'중국어':'中文'
  zhButton.lang=language==='ko'?'ko':'zh-Hans'
  delete zhButton.dataset.ko
  controls.querySelector('[data-language=ko]').textContent=language==='ko'?'한국어':'KR'
  for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.language===language))
  for(const title of document.querySelectorAll('.plate-title[data-caption-ko]')){
   if(title.parentNode.querySelector('svg'))continue
   title.dataset.captionZh??=title.textContent
   title.textContent=language==='ko'&&title.dataset.captionKo?title.dataset.captionKo:title.dataset.captionZh
  }
  updateOptions()
  document.dispatchEvent(new Event('archive-language'))
 }
 for(const button of choices)button.addEventListener('click',()=>{
  applyLanguage(button.dataset.language)
  try{localStorage.setItem(key,language)}catch{}
 })
 document.addEventListener('archive-options',updateOptions)
 window.addEventListener('storage',e=>{if(e.key===key)applyLanguage(e.newValue)})
 try{language=localStorage.getItem(key)}catch{}
 applyLanguage(language)
}

// Obsidian's note blocks remain the only source of the explanation text.
// Recognize bold terms in blockquotes following a notes heading, and match
// identical terms (including simplified/traditional variants) in the prose.
export function glossPattern(title){
 const clean=title.trim()
 const match=clean.match(/^(.+?)[(（]([^()（）]+)[)）]$/u)
 const aliases=match?[clean,match[1].trim(),match[2].trim(),match[2].trim()+'('+match[1].trim()+')',match[2].trim()+'（'+match[1].trim()+'）']:clean.split(/\s*[／/]\s*/u)
 // Common character variants in classical Chinese vocabulary; no invented
 // semantic matches. A new annotation can list alternate spellings in brackets.
 const variants=['场場','点點','纹紋','对對','后後','国國','会會','发發','战戰','军軍','书書','棋碁','观觀','将將','归歸','为為','无無','处處','时時']
 const variant=new Map(variants.flatMap(v=>[...v].map(c=>[c,'['+v+']'])))
 const escape=c=>/[\\^$.*+?()[\]{}|]/.test(c)?'\\'+c:c
 return [...new Set(aliases)].filter(v=>v.length>=2).sort((a,b)=>b.length-a.length).map(v=>[...v].map(c=>variant.get(c)||(c==='('||c==='（'?'[（(]':c===')'||c==='）'?'[）)]':escape(c))).join('')).join('|')
}
export function mountGlosses(doc,win=doc.defaultView){
 const roots=[...doc.querySelectorAll('[data-write]')],glosses=[]
 const marker=/^(?:주석|注释|註釋|词语注释|詞語註釋|编者注|編者注|각주)(?:[：:])?$/u
 for(const root of roots){
  let notes=root.dataset.part==='notes'||root.dataset.write==='notes'
  for(const block of root.children){
   const title=block.textContent.trim()
   if((/^H[1-6]$/.test(block.tagName)||block.matches('p:has(>strong:only-child)'))&&marker.test(title)){notes=true;continue}
   if(/^H[1-6]$/.test(block.tagName)){notes=false;continue}
   if(!notes||block.tagName!=='BLOCKQUOTE')continue
   const heading=block.querySelector(':scope > p:first-child > strong:only-child')
   const explanation=[...block.children].slice(1).map(n=>n.textContent.trim()).filter(Boolean)
   if(!heading||!explanation.length)continue
   const pattern=glossPattern(heading.textContent)
   if(pattern)glosses.push({heading:heading.textContent.trim(),explanation,pattern,root,source:block,lang:root.lang||'zh-Hans'})
  }
 }
 if(!glosses.length)return
 let active=null,pinned=false,closeTimer=null
 const card=doc.createElement('aside');card.className='gloss-popover';card.id='archive-gloss-popover';card.hidden=true;card.setAttribute('role','tooltip')
 const name=doc.createElement('strong');name.className='gloss-heading'
 const content=doc.createElement('div');content.className='gloss-content'
 card.append(name,content);doc.body.append(card)
 const cancelClose=()=>{if(closeTimer!==null){win.clearTimeout(closeTimer);closeTimer=null}}
 function hide(){
  cancelClose()
  if(active){active.setAttribute('aria-expanded','false');active.removeAttribute('aria-describedby')}
  active=null;pinned=false;card.hidden=true
 }
 function position(){
  if(!active||card.hidden)return
  const r=active.getBoundingClientRect(),edge=12
  if(r.bottom<0||r.top>win.innerHeight||r.right<0||r.left>win.innerWidth){hide();return}
  const w=card.offsetWidth,h=card.offsetHeight
  const x=Math.min(Math.max(edge,r.left),Math.max(edge,win.innerWidth-w-edge))
  const y=r.bottom+10+h<=win.innerHeight-edge?r.bottom+10:Math.max(edge,r.top-h-10)
  card.style.left=x+'px';card.style.top=y+'px'
 }
 function show(term,gloss,lock=false){
  cancelClose()
  if(active!==term&&active){active.setAttribute('aria-expanded','false');active.removeAttribute('aria-describedby')}
  active=term;pinned=lock;term.setAttribute('aria-expanded','true');term.setAttribute('aria-describedby',card.id)
  card.lang=gloss.lang;name.textContent=gloss.heading
  content.replaceChildren(...gloss.explanation.map(text=>{const p=doc.createElement('p');p.textContent=text;return p}))
  card.hidden=false;position()
 }
 function delayedHide(){cancelClose();if(!pinned)closeTimer=win.setTimeout(hide,160)}
 card.addEventListener('pointerenter',cancelClose);card.addEventListener('pointerleave',delayedHide)
 doc.addEventListener('pointerdown',e=>{if(active&&!card.contains(e.target)&&!e.target.closest?.('.gloss-term'))hide()},true)
 doc.addEventListener('keydown',e=>{if(e.key==='Escape')hide()})
 win.addEventListener('resize',position);win.addEventListener('scroll',position,{passive:true})
 const small=win.matchMedia('(max-width:720px)'),reduce=win.matchMedia('(prefers-reduced-motion:reduce)')
 const footReturn=doc.createElement('button');footReturn.type='button';footReturn.className='gloss-return';footReturn.hidden=true;doc.body.append(footReturn)
 let returnTerm=null
 const longNote=g=>small.matches&&g.explanation.join(' ').length>=160
 const scrollTo=(el,block)=>el.scrollIntoView({block,behavior:reduce.matches?'instant':'smooth'})
 const clearReturn=()=>{returnTerm=null;footReturn.hidden=true}
 footReturn.addEventListener('pointerdown',e=>e.stopPropagation())
 footReturn.addEventListener('click',e=>{e.stopPropagation();const target=returnTerm;clearReturn();if(!target||!target.isConnected||!target.getClientRects().length)return;target.focus({preventScroll:true});scrollTo(target,'center')})
 const jump=(term,gloss)=>{hide();returnTerm=term;footReturn.lang=gloss.lang;footReturn.textContent=gloss.lang==='ko'?'본문으로 돌아가기':'返回正文';footReturn.hidden=false;scrollTo(gloss.source,'start')}
 small.addEventListener('change',()=>{if(!small.matches)clearReturn()})
 doc.addEventListener('click',e=>{if(e.target.closest?.('[data-language]'))clearReturn()})
 function activate(term,gloss){if(longNote(gloss)){jump(term,gloss);return}if(active===term&&pinned)hide();else show(term,gloss,true)}
 const matcher=new RegExp(glosses.map(g=>'('+g.pattern+')').join('|'),'gu')
 for(const root of roots){
  const walker=doc.createTreeWalker(root,4)
  const nodes=[];let n
  while(n=walker.nextNode()){
   const owner=n.parentElement
   if(!owner||owner.closest('blockquote,a,code,pre,button,script,style,[data-ko].ko-single,.gloss-term')||marker.test(n.data.trim())||!owner.closest('p,li,td,figcaption'))continue
   if(glosses.some(g=>g.source.contains(n)))continue
   nodes.push(n)
  }
  for(const node of nodes){
   const text=node.data;matcher.lastIndex=0
   const matches=[...text.matchAll(matcher)];if(!matches.length)continue
   const frag=doc.createDocumentFragment();let from=0
   for(const m of matches){
    const idx=m.slice(1).findIndex(Boolean),gloss=glosses[idx]
    if(!gloss)continue
    frag.append(doc.createTextNode(text.slice(from,m.index)))
    const term=doc.createElement('span');term.className='gloss-term';term.dataset.glossTerm='';term.textContent=m[0]
    term.setAttribute('role','button');term.tabIndex=0;term.setAttribute('aria-expanded','false')
    const editable=()=>!!term.closest('[contenteditable=true]')
    term.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'&&!editable()&&!pinned&&!longNote(gloss))show(term,gloss)})
    term.addEventListener('pointerleave',delayedHide)
    term.addEventListener('focus',()=>{if(!editable()&&!pinned&&!longNote(gloss))show(term,gloss)})
    term.addEventListener('blur',delayedHide)
    term.addEventListener('pointerdown',e=>{if(!editable())e.stopPropagation()})
    term.addEventListener('click',e=>{if(editable())return;e.preventDefault();e.stopPropagation();activate(term,gloss)})
    term.addEventListener('keydown',e=>{if(editable())return;if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();activate(term,gloss)}})
    frag.append(term);from=m.index+m[0].length
   }
   frag.append(doc.createTextNode(text.slice(from)));node.replaceWith(frag)
  }
 }
}
if(typeof document!=='undefined')mountGlosses(document)

// Keep short endings together in generated links. Never change editable notes.
if(typeof document!=='undefined'){
 for(const a of document.querySelectorAll('.row h2 a, .today-events a, .match-record a, .event-matches a')){
  if(a.closest('[data-write],[data-copy],[data-title]'))continue
  const node=[...a.childNodes].reverse().find(x=>x.nodeType===3&&x.data.trim())
  if(!node||node.data.trim().length<5)continue
  const tail=node.data.match(/\S{3}\s*$/u)
  if(!tail)continue
  const end=document.createElement('span')
  end.className='unbroken-end'
  end.append(node.splitText(tail.index));a.append(end)
 }
}

// Songti's Latin numerals have a different optical centre from Han characters.
// Wrap numbers in generated metadata only; never touch the editable notes,
// form controls, or the hand-chosen Huiwen headline.
if(typeof document!=='undefined'){
 const scopes='.row > label,.row > span,.axis-date,.axis-meta,.axis-round-title,.today-monthday,[data-b=meta] dd'
 const wrapNumbers=root=>{
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode)
  for(const n of nodes){
   if(n.parentElement.closest('.numeric-centre,[contenteditable=true],[data-write],[data-copy]'))continue
   const re=/[0-9]+(?:[-:./][0-9]+)*/g
   if(!re.test(n.data))continue
   re.lastIndex=0;let last=0;const fragment=document.createDocumentFragment()
   for(const m of n.data.matchAll(re)){
    fragment.append(document.createTextNode(n.data.slice(last,m.index)))
    const span=document.createElement('span');span.className='numeric-centre'
    for(const part of m[0].split(/(-)/)){
     if(part==='-'){const dash=document.createElement('span');dash.className='numeric-dash';dash.textContent=part;span.append(dash)}
     else span.append(document.createTextNode(part))
    }
    fragment.append(span);last=m.index+m[0].length
   }
   fragment.append(document.createTextNode(n.data.slice(last)));n.replaceWith(fragment)
  }
 }
 for(const root of document.querySelectorAll(scopes)){
  if(root.closest('[data-write],[data-copy],[contenteditable=true]'))continue
  if(root.matches('.row > label,.row > span')&&root.classList.contains('ko-single')&&root.dataset.ko){
   const translation=document.createElement('span')
   translation.lang='ko';translation.className='numeric-ko-meta';translation.textContent=root.dataset.ko
   root.classList.add('numeric-bilingual-meta');root.append(translation)
  }
  wrapNumbers(root)
 }
}

// Backward-compatible names for byte-identical images in older exports.
export const archiveImageAliases={
 "attachment-03d5ba55f4c5969b1f5a866d9cd5aec7.png": "local-GL-5002-0.png",
 "attachment-04544bff2600cc637163bfceb7286712.png": "local-GL-5002-2.png",
 "attachment-057b5c1a4a120d571c640f3599926b2d.png": "local-GL-5003-30.png",
 "attachment-0a4aae4f5237c8b42046e0142c10ded3.png": "local-GL-5003-23.png",
 "attachment-0ad7c79b0e71eed56fcd4e4514e96c14.gif": "local-GL-5003-27.gif",
 "attachment-1d65aba1d208cea8697e2c9a069bc7e9.png": "local-GL-5003-11.png",
 "attachment-26ee507cd71db1ac72452cb591758cee.png": "local-GL-5003-10.png",
 "attachment-2755349d7d31b8e7dcd592935519457d.png": "local-GL-5003-2.png",
 "attachment-2aebe7ce3990f383e4f8376cd6e7130c.png": "local-GL-5003-8.png",
 "attachment-2c440f84b2d507d84b731401fe5188c1.png": "local-GL-5002-4.png",
 "attachment-35749d79e59de54a752404b17259f243.png": "local-GL-5003-25.png",
 "attachment-35d360e9284e520f8adb40b44bfaf258.png": "local-GL-5003-16.png",
 "attachment-37a5460a566e4b854bd5d06a03363a70.png": "local-GL-5003-15.png",
 "attachment-3b82dc48ad86f5ead2e076e3305e4276.jpeg": "local-GL-5003-0.jpeg",
 "attachment-45f9b2da95548907310373e8138b9792.png": "local-GL-5002-6.png",
 "attachment-4c34fb866aed8327339a2747fc20280a.png": "local-GL-5003-5.png",
 "attachment-5cd99f1cd36f621e196d91e7bf58d4ed.png": "local-GL-5003-12.png",
 "attachment-5fe320b7d81e8fb934e708cd4101a3c1.png": "local-GL-5002-7.png",
 "attachment-5fe6895b49d80e99d58b19e024721e4f.png": "local-GL-5002-1.png",
 "attachment-65cc6e1586014097a90428caf003ba28.png": "local-GL-5002-5.png",
 "attachment-690a96eeaf9ab85d4c94a4024614c2c6.png": "local-GL-5003-4.png",
 "attachment-69d8e8429de10dab0070ce3d72b75fc5.png": "local-GL-5002-3.png",
 "attachment-6f10f027ded94174c38c17fc50c5f46d.png": "local-GL-5003-17.png",
 "attachment-750eaf4987722971bf190a4c79958bd9.gif": "local-GL-5003-26.gif",
 "attachment-7efe5249a3ecefe48f9917f311021daa.png": "local-GL-5003-28.png",
 "attachment-8083b8f08c61d97729c138ed16fd133c.png": "local-GL-5003-29.png",
 "attachment-842ea827a60bb5c49e1f2c0b80fab763.png": "local-GL-5003-14.png",
 "attachment-8e0728fc8ff0b223207288217276b77e.png": "local-GL-5003-9.png",
 "attachment-8f47528698c3a607c0d12957ac068ea7.png": "local-GL-5003-3.png",
 "attachment-a0bc9d320b20b7a7b1199af3e85ca7f5.png": "local-GL-5003-19.png",
 "attachment-a3a3dc7770b064a2bfa9c8652627e1fd.png": "local-GL-5003-13.png",
 "attachment-a6fe6ad44e39adab7491c47eec087fbf.jpeg": "local-GL-5001-1.jpeg",
 "attachment-b482d923e9ff9ca59663ce390c411ed6.png": "local-GL-5003-24.png",
 "attachment-b54003acbeb9b6f8ac9008de9e741b3b.png": "local-GL-5003-22.png",
 "attachment-b9661cac08c468a4a8d0891b83098c48.jpeg": "local-GL-5001-2.jpeg",
 "attachment-b982f2355c4667cc31f68212c444bd38.jpeg": "local-GL-5001-0.jpeg",
 "attachment-ba007f9b386912f92f5251b48dfc1515.png": "local-GL-5003-7.png",
 "attachment-bc4a87d808b0a07a9627ae0f48d8e267.png": "local-GL-5003-18.png",
 "attachment-bd9fc1f57ab4ffc2c6cc3a6fff5a127b.jpeg": "local-GL-5003-1.jpeg",
 "attachment-ce215fed7ab5d7adf5069e25a73e35e3.png": "local-GL-5003-6.png",
 "attachment-d933c698fa5879fe0ef53aee1001324d.png": "local-GL-5003-20.png",
 "attachment-d94ee8adc1d3ed954420c929a015316e.png": "local-GL-5003-21.png",
 "attachment-6d45e3ef8c30eeaac70a4c4e5d4135aa.png": "local-GL-7001-0.png"
}
if(typeof document!=='undefined'){
 for(const img of document.querySelectorAll('img[src]')){
  const src=new URL(img.src,document.baseURI)
  const name=decodeURIComponent(src.pathname.split('/').at(-1))
  const alias=archiveImageAliases[name]
  if(!alias||src.origin!==location.origin)continue
  const restore=()=>{
   if(img.dataset.archiveAliasApplied)return
   img.dataset.archiveAliasApplied='1'
   img.src=new URL(alias,src).href
  }
  img.addEventListener('error',restore,{once:true})
  if(img.complete&&!img.naturalWidth)restore()
 }
}

// News illustrations are compact previews; the original image remains unchanged.
export function articleImagePreviews(doc,win){
 const body=doc.body
 if(body?.dataset.section!=="news"||!["article","parallel"].includes(body.dataset.page))return
 const selector=":is([data-b=body],[data-b=original],[data-b=translation],[data-b=notes]) [data-write] img[src]"
 const scope="body[data-section=news]:is([data-page=article],[data-page=parallel])"
 const style=doc.createElement("style")
 style.textContent=`
 ${scope} .article-photo-preview{display:block!important;width:auto!important;height:auto!important;max-width:min(100%,240px)!important;max-height:180px!important;object-fit:contain!important;cursor:zoom-in;vertical-align:top}
 ${scope} .article-photo-preview:focus-visible{outline:2px solid var(--ink,#143f34);outline-offset:3px}
 ${scope} .article-preview-tile{display:inline-flex!important;flex:0 1 240px!important;flex-direction:column;align-items:flex-start;vertical-align:top;max-width:min(100%,240px)!important;margin:6px 10px 6px 0!important;padding:0;box-sizing:border-box}
 ${scope} .article-image-row>.article-preview-tile{margin:0!important}
 ${scope} .article-preview-tile figcaption{max-width:100%;overflow-wrap:anywhere}
 @media(max-width:600px){
  ${scope} .article-photo-preview{max-width:min(100%,42vw)!important;max-height:148px!important}
  ${scope} .article-preview-tile{max-width:min(100%,42vw)!important;flex-basis:42vw!important;margin-right:6px!important}
 }
 ${scope} [contenteditable=true] .article-photo-preview{cursor:default}
 `
 doc.head.append(style)
 for(const img of doc.querySelectorAll(selector)){
  if(img.closest(".reaction,.reactions,[data-reaction],.reaction-stickers,.archive-replay,.archive-zoom")||img.matches(".emoji,.emoticon,[data-emoji]")||/emoji|emoticon|reaction-stickers|face\.t\.sinajs\.cn/i.test(img.getAttribute("src")||""))continue
  img.classList.add("article-photo-preview")
  const tile=img.closest("figure,.local-attachment-image")
  if(tile&&!tile.querySelector("video,iframe")&&tile.querySelectorAll("img").length===1)tile.classList.add("article-preview-tile")
  if(!img.closest("a")){img.tabIndex=0;img.setAttribute("role","button")}
  img.setAttribute("aria-label",(img.alt?img.alt+" · ":"")+"查看原图 / 원본 이미지 보기")
  const open=e=>{
   if(img.closest("[contenteditable=true]"))return
   let url
   try{url=new URL(img.currentSrc||img.src,doc.baseURI)}catch{return}
   if(!["http:","https:"].includes(url.protocol))return
   e.preventDefault();e.stopPropagation()
   win.open(url.href,"_blank","noopener,noreferrer")
  }
  img.addEventListener("click",open)
  img.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ")open(e)})
 }
}

if(typeof document!=='undefined'){
 articleImagePreviews(document,window)
 for(const link of document.querySelectorAll('.menu a')){
  if(link.getAttribute('href')===(document.body.dataset.section||document.body.dataset.page)+'.html')link.setAttribute('aria-current','page')
 }
 const photos=[...document.querySelectorAll('body[data-section=gallery] [data-b=body] :is(img,video.gallery-video)')]
 for(const [index,img] of photos.entries()){
  img.id='photo-'+index;if(img.tagName==='VIDEO'||img.closest('a'))continue;
  img.tabIndex=0;img.setAttribute('role','button')
  img.setAttribute('aria-label','放大图片 / 사진 확대 '+(index+1))
  const zoom=()=>{
   if(img.closest('[contenteditable=true]'))return
   const box=document.createElement('dialog'),close=document.createElement('button'),photo=new Image()
   box.className='archive-zoom';photo.src=img.currentSrc||img.src;photo.alt=img.alt
   close.textContent='×';close.setAttribute('aria-label','关闭 / 닫기')
   box.append(photo,close);document.body.append(box)
   box.onclick=()=>box.close()
   box.onclose=()=>{box.remove();img.focus({preventScroll:true})}
   box.showModal()
  }
  img.addEventListener('click',zoom)
  img.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();zoom()}})
 }
 const selected=photos[Number(location.hash.match(/^#photo-(\d+)$/)?.[1])]
 if(selected){
  const preceding=photos.slice(0,photos.indexOf(selected)+1)
  for(const img of preceding)if(img.tagName==='IMG')img.loading='eager'
  Promise.allSettled(preceding.filter(img=>img.tagName==='IMG').map(img=>img.decode())).then(()=>selected.scrollIntoView({block:'center'}))
 }
}
// Only an explicit result can colour a match. Other records use a stable ID motif.
export function stoneFor(id,match,note,players,status){
 if(!match)return Number(id.split('-').pop())%2?'black':'white'
 if(/争议|存疑|无胜负|待核实|未核实|和棋/.test(status))return 'neutral'
 const result=/^(古力|李世石)执(黑|白)(?:中盘|[0-9又/½半子目.]+)?胜(古力|李世石)[。.]?$/u.exec(String(note||'').replace(/\s/g,''))
 if(!result||result[1]===result[3])return 'neutral'
 const colour=result[2]==='黑'?'black':'white'
 if(players&&(players[colour]!==result[1]||players[colour==='black'?'white':'black']!==result[3]))return 'neutral'
 return colour
}

// Keep the layout box and control hit areas fixed. Only the paper surface moves.
function folioMotion(doc,win){
 const reduce=win.matchMedia('(prefers-reduced-motion: reduce)')
 const sensor=win.DeviceOrientationEvent
 const mobile=win.matchMedia('(pointer: coarse)')
 const visible=new Set(),controls=[]
 // Light is enabled by default. Platforms requiring a gesture for motion permission
 // still show a permission action; the existing static sheen and mouse response remain on.
 let enabled=!!sensor,permissionNeeded=typeof sensor?.requestPermission==='function',origin=null,listening=false,pending=false
 try{const pref=win.sessionStorage.getItem('guli-stone-light');if(pref==='on')enabled=true;else if(pref==='off')enabled=false;if(win.sessionStorage.getItem('guli-motion-granted')==='yes')permissionNeeded=false}catch{}
 const clamp=n=>Math.max(-1,Math.min(1,n))
 function reset(el){
  if(el.hasAttribute('data-stone')){el.style.removeProperty('--glint');return}
  if(el.classList.contains('tilted'))el.querySelector('svg.replay-board')?.setLight?.(0,0)
  el.classList.remove('tilted')
  for(const k of ['--rx','--ry','--dx','--dy','--light'])el.style.removeProperty(k)
 }
 function tilt(el,x,y){
  if(!visible.has(el)||doc.hidden||reduce.matches)return
  if(el.hasAttribute('data-stone')){
   const light=Math.round(34+x*13)+'% '+Math.round(24+y*10)+'%'
   if(el.style.getPropertyValue('--glint')!==light)el.style.setProperty('--glint',light)
   return
  }
  const norm=Math.max(1,Math.hypot(x,y))
  x/=norm;y/=norm
  el.querySelector('svg.replay-board')?.setLight?.(x,y)
  el.style.setProperty('--rx',(-4*y).toFixed(2)+'deg')
  el.style.setProperty('--ry',(4*x).toFixed(2)+'deg')
  el.style.setProperty('--dx',(-5*x).toFixed(2)+'px')
  el.style.setProperty('--dy',(6-4*y).toFixed(2)+'px')
  el.style.setProperty('--light',(50+45*x)+'% '+(50+45*y)+'%')
  el.classList.add('tilted')
 }
 function orientation(e){
  if(!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return
  const angle=win.screen.orientation?.angle||win.orientation||0
  if(!origin||origin.angle!==angle)origin={beta:e.beta,gamma:e.gamma,angle}
  const x=clamp((e.gamma-origin.gamma)/25),y=clamp((e.beta-origin.beta)/25)
  const a=angle*Math.PI/180
  for(const el of visible)tilt(el,x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a))
 }
 function sync(){
  const subscribed=enabled&&mobile.matches&&visible.size>0&&!doc.hidden&&!reduce.matches
  if(subscribed!==listening){
   win[ subscribed?'addEventListener':'removeEventListener' ]('deviceorientation',orientation)
   listening=subscribed;origin=null
  }
  if(!subscribed)for(const el of visible)reset(el)
  for(const btn of controls){
   btn.hidden=reduce.matches||!mobile.matches
   btn.setAttribute('aria-pressed',String(enabled))
   if(enabled&&permissionNeeded){btn.textContent=doc.documentElement.lang==='ko'?'기울기 센서 허용':'授权陀螺仪';continue}
   if(btn.classList.contains('stone-light')){
    btn.textContent=doc.documentElement.lang==='ko'?(enabled?'바둑돌 빛 효과 끄기':'바둑돌 빛 효과 켜기'):(enabled?'关闭棋子光影':'开启棋子光影')
    continue
   }
   btn.textContent=doc.documentElement.lang==='ko'?(enabled?'기울기 효과 끄기':'기울기 효과 켜기'):(enabled?'关闭倾斜效果':'开启倾斜效果')
  }
 }
 async function toggle(){
  if(pending)return
  pending=true
  try{
   if(permissionNeeded&&!reduce.matches){
    if(await sensor.requestPermission()==='granted'){permissionNeeded=false;enabled=true;try{win.sessionStorage.setItem('guli-motion-granted','yes')}catch{}}
   }else if(enabled)enabled=false
   else if(!reduce.matches)enabled=true
  }catch{enabled=false}finally{try{win.sessionStorage.setItem('guli-stone-light',enabled?'on':'off')}catch{}pending=false;sync()}
 }
 const observer=new win.IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting)visible.add(entry.target)
   else {visible.delete(entry.target);reset(entry.target)}
  }
  sync()
 })
 const timeline=doc.querySelector('.archive-axis')
 // No timeline toggle: the stone sheen is always on, using sensor input only
 // where the system already permits it and the existing static/mouse fallback otherwise.
 if(timeline)enabled=true
 for(const el of doc.querySelectorAll('.plate a,.archive-replay .replay-board-host,[data-stone]')){
  observer.observe(el)
  el.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||reduce.matches||!visible.has(el))return
   const rect=el.getBoundingClientRect()
   tilt(el,clamp(2*(e.clientX-rect.left)/rect.width-1),clamp(2*(e.clientY-rect.top)/rect.height-1))
  },{passive:true})
  for(const type of ['pointerleave','pointercancel'])el.addEventListener(type,e=>{if(e.pointerType==='mouse')reset(el)})
  if(sensor&&win.isSecureContext&&el.closest('.archive-replay')){
   const button=doc.createElement('button');button.type='button';button.className='tilt-toggle'
   button.onclick=toggle;controls.push(button);el.closest('.archive-replay').append(button)
  }
 }

 doc.addEventListener('archive-language',sync)
 doc.addEventListener('visibilitychange',sync)
 reduce.addEventListener('change',sync);mobile.addEventListener('change',sync);sync()
}
if(typeof document!=='undefined'&&document.querySelector('.plate,.archive-replay,[data-stone]'))folioMotion(document,window)

// Keep native selects as the form and accessibility source of truth.
// Build the popup from current options each time (rounds, language, speed).
function paperMenus(doc,win){
 let current=null,box=null,index=-1,options=[],prefix='',lastTyped=0
 function dismiss(){
  if(!current)return
  current.removeAttribute('aria-controls')
  current.removeAttribute('aria-activedescendant')
  current.removeAttribute('aria-expanded')
  box.remove();current=box=null;options=[];prefix=''
 }
 function point(i){
  if(!options[i])return
  index=i
  const row=box.children[i]
  box.querySelector('.pointed')?.classList.remove('pointed')
  row.classList.add('pointed')
  current.setAttribute('aria-activedescendant',row.id)
  if(row.offsetTop<box.scrollTop)box.scrollTop=row.offsetTop
  if(row.offsetTop+row.offsetHeight>box.scrollTop+box.clientHeight)box.scrollTop=row.offsetTop+row.offsetHeight-box.clientHeight
 }
 function choose(i){
  const select=current,option=options[i]
  if(!select||!option)return
  const changed=select.selectedIndex!==option.index
  select.selectedIndex=option.index
  dismiss();select.focus({preventScroll:true})
  if(changed)for(const type of ['input','change'])select.dispatchEvent(new Event(type,{bubbles:true}))
 }
 function open(select){
  if(select.disabled||select.multiple||select.size>1)return
  dismiss()
  options=[...select.options].filter(o=>!o.disabled&&!o.hidden)
  if(!options.length)return
  select.focus({preventScroll:true})
  current=select;box=doc.createElement('div');box.id='paper-options';box.className='paper-options'
  box.setAttribute('role','listbox')
  box.setAttribute('aria-label',select.getAttribute('aria-label')||select.labels?.[0]?.innerText.split('\n')[0]||select.name)
  select.setAttribute('aria-controls',box.id);select.setAttribute('aria-expanded','true')
  for(const [i,o] of options.entries()){
   const row=doc.createElement('div')
   row.setAttribute('role','option');row.setAttribute('aria-selected',String(o.selected))
   row.id='paper-choice-'+i;row.textContent=o.label
   row.onpointermove=e=>{if(e.pointerType==='mouse'&&i!==index)point(i)}
   row.onclick=e=>{e.stopPropagation();choose(i)}
   box.append(row)
  }
  doc.body.append(box)
  const r=select.getBoundingClientRect(),width=win.innerWidth,height=win.innerHeight
  const below=height-r.bottom-12,above=r.top-12
  const upwards=below<Math.min(245,box.scrollHeight)&&above>below
  box.style.minWidth=Math.min(width-24,Math.max(r.width,144))+'px'
  box.style.maxHeight=Math.min(336,Math.max(48,upwards?above:below))+'px'
  box.style.left=Math.max(12,Math.min(r.left,width-box.offsetWidth-12))+'px'
  box.style.top=(upwards?r.top-box.offsetHeight-4:r.bottom+4)+'px'
  point(Math.max(0,options.findIndex(o=>o.selected)))
 }
 function target(e){
  const n=e.target.closest?.('select:not([multiple]):not(.axis-priority-picker)')
  return n&&!n.disabled&&n.size<=1?n:null
 }
 doc.addEventListener('pointerdown',e=>{if(current&&!box.contains(e.target)&&current!==target(e))dismiss()},true)
 doc.addEventListener('mousedown',e=>{
  if(e.button===0&&(target(e)||box?.contains(e.target)))e.preventDefault()
 },true)
 doc.addEventListener('click',e=>{
  const select=target(e)
  if(!select)return
  e.preventDefault()
  if(select===current)dismiss();else open(select)
 },true)
 doc.addEventListener('keydown',e=>{
  const select=target(e)
  if(!select||e.metaKey||e.ctrlKey)return
  const key=e.key
  if(key==='Tab'){dismiss();return}
  if(select!==current){
   if(!['Enter',' ','ArrowDown','ArrowUp','F4'].includes(key))return
   e.preventDefault();open(select);return
  }
  if(key==='Escape')dismiss()
  else if(key==='Enter'||key===' ')choose(index)
  else if(key==='Home')point(0)
  else if(key==='End')point(options.length-1)
  else if(key==='ArrowUp'||key==='ArrowDown')point(index+(key==='ArrowDown'?1:-1))
  else if(key.length===1){
   const now=Date.now();prefix=(now-lastTyped<700?prefix:'')+key.toLowerCase();lastTyped=now
   point(options.findIndex(o=>o.label.toLowerCase().startsWith(prefix)))
  }else return
  e.preventDefault();e.stopPropagation()
 },true)
 doc.addEventListener('focusin',e=>{if(current&&current!==e.target)dismiss()})
 doc.addEventListener('scroll',e=>{if(current&&e.target!==box)dismiss()},{capture:true,passive:true})
 for(const type of ['archive-language','reset','change'])doc.addEventListener(type,dismiss)
 for(const type of ['resize','blur','pagehide'])win.addEventListener(type,dismiss)
}
if(typeof document!=='undefined'&&document.body?.dataset.page)paperMenus(document,window)

// Decorative ink drops are independent of link text, language and click targets.
if(typeof document!=='undefined'){
 for(const link of document.querySelectorAll('.menu > a')){
  const ink=document.createElement('span');ink.className='nav-ink-drips';ink.setAttribute('aria-hidden','true')
  for(let j=0;j<3;j++)ink.append(document.createElement('i'))
  link.append(ink)
 }
}

// Reading history remains in this browser; no server, account or analytics.
if(typeof document!=='undefined'){
 const readKey='guli-archive-opened-v1'
 let sessionRead=new Set(),offset=0
 const offsetKey=readKey+'-offset-'+archiveDate()
 try{offset=Math.max(0,parseInt(sessionStorage.getItem(offsetKey)||'0',10)||0)}catch{}
 function getRead(){try{const saved=JSON.parse(localStorage.getItem(readKey)||'[]');if(Array.isArray(saved))for(const id of saved)if(/^GL-\d+$/.test(id))sessionRead.add(id)}catch{}return sessionRead}
 function markRead(id){if(!/^GL-\d+$/.test(id))return;const ids=getRead();ids.add(id);try{localStorage.setItem(readKey,JSON.stringify([...ids]))}catch{}}
 const here=document.body.dataset.file||''
 if(/^GL-\d+$/.test(here))markRead(here)
 const cards=[...document.querySelectorAll('[data-unread-card]')]
 const next=document.querySelector('[data-unread-next]')
 const empty=document.querySelector('[data-unread-empty]')
 function showUnread(){
  if(!cards.length)return
  const seen=getRead(),day=archiveDate(),hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
  const edition=document.documentElement.lang==='ko'?'unreadKo':'unreadZh'
  const list=cards.filter(c=>!seen.has(c.dataset.unreadCard)&&c.dataset[edition]==='1').sort((a,b)=>hash(day+a.dataset.unreadCard)-hash(day+b.dataset.unreadCard))
  for(const card of cards)card.hidden=true
  if(list.length){offset%=list.length;for(let i=0;i<Math.min(4,list.length);i++)list[(offset+i)%list.length].hidden=false}
  if(empty)empty.hidden=!!list.length
  if(next)next.hidden=list.length<=4
 }
 if(next)next.addEventListener('click',()=>{offset+=4;try{sessionStorage.setItem(offsetKey,String(offset))}catch{}showUnread()})
 document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;try{const url=new URL(a.href,location.href),m=url.pathname.match(/\/(GL-\d+)\.html$/);if(m&&url.origin===location.origin){markRead(m[1]);if(cards.length)setTimeout(showUnread,0)}}catch{}},true)
 if(cards.length){showUnread();document.addEventListener('archive-language',showUnread);window.addEventListener('pageshow',showUnread);window.addEventListener('storage',e=>{if(e.key===readKey)showUnread()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)showUnread()})}
}

// The two profiles have equal prominence: choose their visual order on each page visit.
if(typeof document!=="undefined"){
 const grid=document.querySelector(".home-profile-grid")
 if(grid){const gu=grid.querySelector("[data-person=gu]"),lee=grid.querySelector("[data-person=lee]");if(gu&&lee){const shuffle=()=>grid.append(...(Math.random()<.5?[gu,lee]:[lee,gu]));shuffle();window.addEventListener("pageshow",e=>{if(e.persisted)shuffle()})}}
}

// Local entry relationship graph; exports use the same classic-script-compatible runtime.
if(typeof document!=='undefined')for(const panel of document.querySelectorAll('.entry-graph[data-graph]')){
 let graph;try{graph=JSON.parse(panel.dataset.graph)}catch{continue}
 const nodes=graph.nodes||[],root=nodes.find(n=>n.id===graph.root),others=nodes.filter(n=>n!==root)
 if(!root)continue
 const host=panel.querySelector('.graph-host'),ns='http://www.w3.org/2000/svg',S=(name,attrs={})=>{const el=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el}
 const svg=S('svg',{viewBox:'0 0 300 220',role:'group',class:'graph-svg'}),scene=S('g'),lines=S('g'),points=S('g')
 scene.append(lines,points);svg.append(scene);host.append(svg)
 const toolbar=document.createElement('div');toolbar.className='graph-tools'
 const labels=document.createElement('p');labels.className='graph-label';labels.setAttribute('aria-live','polite')
 const list=document.createElement('div');list.className='graph-list';list.hidden=true
 const controls=[]
 const btn=(text,zh,ko,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',fn);controls.push([b,zh,ko]);toolbar.append(b);return b}
 let zoom=1,panX=0,panY=0,page=0,drag=null,moved=false,positions=new Map(),views=new Map(),edgeViews=[],shown=[]
 const isKo=()=>document.documentElement.lang==='ko',name=n=>isKo()?n.ko:n.zh
 const message=(zh,ko)=>isKo()?ko:zh
 const transform=()=>scene.setAttribute('transform','translate('+panX+' '+panY+') translate(150 110) scale('+zoom+') translate(-150 -110)')
 const zoomBy=f=>{zoom=Math.max(.65,Math.min(2.8,zoom*f));transform()}
 const plus=btn('+','放大','확대',()=>zoomBy(1.2))
 const minus=btn('−','缩小','축소',()=>zoomBy(1/1.2))
 btn('↺','重置图谱','위치 초기화',()=>{zoom=1;panX=panY=0;draw();transform()})
 const next=btn('›','下一组关联','다음 연결 항목',()=>{page=(page+1)%Math.max(1,Math.ceil(others.length/10));draw()})
 const show=btn('≡','列出关联条目','연결 항목 목록',()=>{list.hidden=!list.hidden;show.setAttribute('aria-expanded',String(!list.hidden))})
 show.setAttribute('aria-expanded','false')
 host.append(toolbar,labels,list)
 function setLabel(n){labels.textContent=n?name(n):others.length?message('点击棋子打开条目 · 拖动调整位置','기물을 눌러 열기 · 끌어서 위치 조정'):message('尚无其他关联条目','연결된 다른 항목이 없습니다')}
 function drawEdges(){
  for(const [a,b,l] of edgeViews){const x=positions.get(a),y=positions.get(b);if(x&&y){l.setAttribute('x1',x.x);l.setAttribute('y1',x.y);l.setAttribute('x2',y.x);l.setAttribute('y2',y.y)}}
  for(const [id,el] of views){const p=positions.get(id);el.setAttribute('transform','translate('+p.x+' '+p.y+')')}
 }
 function draw(){
  shown=[root,...others.slice(page*10,page*10+10)];positions=new Map([[root.id,{x:150,y:105}]]);views=new Map();edgeViews=[];lines.replaceChildren();points.replaceChildren();list.replaceChildren()
  const n=shown.length-1
  for(let i=0;i<n;i++){const angle=n===1?-Math.PI/2:n===2?(-.72+.86*i)*Math.PI:-Math.PI/2+2*Math.PI*i/n;positions.set(shown[i+1].id,{x:150+Math.cos(angle)*103,y:105+Math.sin(angle)*73})}
  for(const [a,b] of graph.edges||[])if(positions.has(a)&&positions.has(b)){const line=S('line',{class:'graph-line'});lines.append(line);edgeViews.push([a,b,line])}
  for(const item of shown){
   const selected=item===root,el=S(selected?'g':'a',selected?{'data-node':item.id,class:'graph-node graph-root'}:{href:item.href,'data-node':item.id,class:'graph-node graph-'+item.kind,tabindex:'0','aria-label':name(item)})
   const circle=S('circle',{r:selected?10:item.kind==='event'?8:7,class:'graph-stone'})
   const text=S('text',{y:selected?23:20,'text-anchor':'middle',class:'graph-node-name'})
   const title=S('title');title.textContent=name(item)
   const full=name(item),limit=selected?12:7;text.textContent=Array.from(full).length>limit?Array.from(full).slice(0,limit).join('')+'…':full
   el.append(title,circle,text);points.append(el);views.set(item.id,el)
   el.addEventListener('mouseenter',()=>setLabel(item));el.addEventListener('focus',()=>setLabel(item));el.addEventListener('mouseleave',()=>setLabel(null))
  }
  for(const item of others){const a=document.createElement('a');a.href=item.href;a.textContent=name(item);list.append(a)}
  next.hidden=others.length<=10
  for(const [b,zh,ko] of controls){b.title=message(zh,ko);b.setAttribute('aria-label',b.title)}
  if(others.length>10){next.textContent=(page+1)+'/'+Math.ceil(others.length/10)+' ›'}else next.textContent='›'
  svg.setAttribute('aria-label',message('当前条目的关系图谱','현재 항목의 연결 관계도'))
  setLabel(null);drawEdges();transform()
 }
 const local=(e)=>{const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return pt.matrixTransform(svg.getScreenCTM().inverse())}
 svg.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  const g=e.target.closest('[data-node]'),p=local(e)
  drag={id:g?.dataset.node,anchor:g||svg,p,initial:g?{...positions.get(g.dataset.node)}:{x:panX,y:panY},pointer:e.pointerId};moved=false
  // Capture only after movement, preserving the native click / keyboard link.
 })
 svg.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointer)return
  const q=local(e),dx=q.x-drag.p.x,dy=q.y-drag.p.y
  if(!moved&&Math.hypot(dx,dy)<4)return
  if(!moved){moved=true;try{drag.anchor.setPointerCapture(e.pointerId)}catch{}}
  e.preventDefault()
  if(drag.id){positions.set(drag.id,{x:Math.max(13,Math.min(287,drag.initial.x+dx/zoom)),y:Math.max(13,Math.min(195,drag.initial.y+dy/zoom))});drawEdges()}
  else{panX=drag.initial.x+dx;panY=drag.initial.y+dy;transform()}
 })
 function endDrag(){drag=null;setTimeout(()=>{moved=false},0)}
 svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag)
 svg.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation()}},true)
 svg.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey))return;e.preventDefault();zoomBy(e.deltaY<0?1.12:1/1.12)},{passive:false})
 document.addEventListener('archive-language',draw)
 const wide=window.matchMedia('(min-width:1000px)')
 panel.open=wide.matches&&others.length>0
 draw()
 // Let metadata use the otherwise empty space under the title, beside the graph.
 // Reserve only any remaining height that actually extends past the metadata.
 const compact=window.matchMedia('(min-width:1000px) and (max-width:1699px)')
 const heading=panel.parentElement,meta=document.querySelector('[data-b=meta] > dl')
 let layoutFrame=0
 function layoutGraph(){
  const active=compact.matches
  heading.classList.toggle('graph-compact-heading',active)
  heading.classList.toggle('graph-compact-open',active&&panel.open)
  if(meta)meta.classList.toggle('graph-compact-meta',active&&panel.open)
  const rect=panel.getBoundingClientRect(),head=heading.getBoundingClientRect()
  const useMeta=active&&panel.open&&meta&&meta.getBoundingClientRect().top>=head.bottom-2
  if(meta){
   meta.classList.toggle('graph-compact-meta',!!useMeta)
   const previous=Number.parseFloat(meta.style.getPropertyValue('--graph-clearance'))||0
   const measured=meta.getBoundingClientRect().bottom-(useMeta?previous:0)
   const extra=useMeta?Math.max(0,Math.ceil(rect.bottom-measured)):0
   if(extra!==previous)meta.style.setProperty('--graph-clearance',extra+'px')
   heading.classList.toggle('graph-meta-shared-rule',!!useMeta)
  }
  heading.style.setProperty('--graph-min-height',active&&!useMeta?Math.ceil(rect.height+2)+'px':'0px')
 }
 const scheduleGraph=()=>{cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(layoutGraph)}
 if(typeof ResizeObserver!=='undefined'){const ro=new ResizeObserver(scheduleGraph);ro.observe(panel);ro.observe(heading);if(meta)ro.observe(meta)}
 window.addEventListener('resize',scheduleGraph,{passive:true});panel.addEventListener('toggle',scheduleGraph);compact.addEventListener('change',scheduleGraph)
 layoutGraph()
}


// Homepage only: keep the end of each title together in both display languages.
// Independent attributes preserve the original source text and translations.
if(typeof document!=='undefined'&&document.body.dataset.page==='home'){
 const keepTail=value=>{
  const chars=Array.from(value.trimEnd());
  if(chars.length<3)return value;
  const last=chars.pop(),before=chars.pop();
  return chars.join('')+before+'\u2060'+last;
 };
 for(const a of document.querySelectorAll('.archive-today .today-events>li>a')){
  if(a.dataset.ko)a.dataset.todayKoBalanced=keepTail(a.dataset.ko);
  if(a.dataset.zhTitle)a.dataset.todayZhBalanced=keepTail(a.dataset.zhTitle);
  if(a.querySelector('.unbroken-end'))continue;
  const walker=document.createTreeWalker(a,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())if(walker.currentNode.data.trim()&&!walker.currentNode.parentElement.closest('small,[data-copy]'))nodes.push(walker.currentNode);
  const node=nodes.at(-1);
  if(!node)continue;
  const match=node.data.match(/\S{2,3}\s*$/u);
  if(!match)continue;
  const remaining=node.splitText(match.index);
  const span=document.createElement('span');span.className='unbroken-end';
  remaining.replaceWith(span);span.append(remaining);
 }
}
