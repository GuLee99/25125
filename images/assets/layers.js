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
 let pointer={x:0,y:0,active:false,blocked:false}
 const replaySelector=".archive-replay,.match-record"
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


function updateTodayArchive(doc,now=new Date()){
 const block=doc.querySelector('[data-today-archive]')
 if(!block)return 0
 const items=[...block.querySelectorAll('[data-today-date]')]
 const md=String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0')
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
  if(state==='today')item.setAttribute('aria-current','date')
  else item.removeAttribute('aria-current')
 }
 block.hidden=visible.size===0
 return today?today.item.querySelectorAll('.today-events > li').length:0
}
if(typeof window!=='undefined'&&document.querySelector('[data-today-archive]')){
 const refreshToday=()=>updateTodayArchive(document)
 refreshToday()
 window.addEventListener('pageshow',refreshToday)
 document.addEventListener('visibilitychange',refreshToday)
 window.setInterval(refreshToday,60000)
}


// Independent Go replay engine. The source only supplies factual move coordinates.
function buildReplayFrames(record){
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
function mountReplay(host){
 const record=JSON.parse(host.dataset.replay),doc=host.ownerDocument,win=doc.defaultView,frames=buildReplayFrames(record),end=frames.length-1
 const size=19,ns='http://www.w3.org/2000/svg'
 function svg(tag,attrs={}){
  const el=doc.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v))
  return el
 }
 const board=svg('svg',{viewBox:'0 0 420 420',role:'img','aria-label':'围棋棋盘'})
 board.classList.add('replay-board')
 board.append(svg('rect',{width:420,height:420,rx:8,fill:'#dcb279'}))
 const gap=20,start=30
 for(let i=0;i<19;i++){
  const v=start+gap*i
  board.append(svg('line',{x1:start,y1:v,x2:390,y2:v,stroke:'#5c4127','stroke-width':.8}),svg('line',{x1:v,y1:start,x2:v,y2:390,stroke:'#5c4127','stroke-width':.8}))
  const x=svg('text',{x:v,y:16,'text-anchor':'middle',fill:'#624a31','font-size':9})
  x.textContent='ABCDEFGHJKLMNOPQRST'[i];board.append(x)
  const y=svg('text',{x:15,y:v+3,'text-anchor':'middle',fill:'#624a31','font-size':9});y.textContent=String(19-i);board.append(y)
 }
 for(const x of [3,9,15])for(const y of [3,9,15])board.append(svg('circle',{cx:start+gap*x,cy:start+gap*y,r:2.7,fill:'#5c4127'}))
 const stones=svg('g');board.append(stones)
 host.querySelector('.replay-board-host').append(board)
 const toolbar=host.querySelector('.replay-toolbar'),counter=host.querySelector('.replay-count')
 const players=doc.createElement('div');players.className='replay-players';players.textContent='● '+record.black+'　 ○ '+record.white
 const bilingual=!!doc.body.querySelector('[data-ko]')
 const koreanName=name=>({'古力':'구리','李世石':'이세돌'}[name]||name)
 if(bilingual)players.dataset.ko='● '+koreanName(record.black)+'　 ○ '+koreanName(record.white)
 host.prepend(players)
 const buttons=doc.createElement('div');buttons.className='replay-buttons'
 function button(label,title,fn){
  const b=doc.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',title);b.title=title+(bilingual?' / '+({'第一手':'첫 수','上一手':'이전 수','播放或暂停':'재생 또는 일시 정지','下一手':'다음 수','最后一手':'마지막 수'}[title]||''):'');b.addEventListener('click',fn);buttons.append(b);return b
 }
 let move=0,running=!win.matchMedia('(prefers-reduced-motion: reduce)').matches,visible=false,timer=null,rate=1
 const first=button('⏮','第一手',()=>seek(0,false))
 const previous=button('‹','上一手',()=>seek(move-1,false))
 const toggle=button('播放','播放或暂停',()=>seek(move===end?0:move,move===end||!running))
 const next=button('›','下一手',()=>seek(move+1,false))
 const last=button('⏭','最后一手',()=>seek(end,false))
 const speed=doc.createElement('select');speed.setAttribute('aria-label','播放速度')
 for(const n of [.5,1,2,4,8,16]){const opt=doc.createElement('option');opt.value=String(n);opt.textContent=n+'×';speed.append(opt)}
 speed.value='1';speed.addEventListener('change',()=>{rate=Number(speed.value)||1;schedule()})
 buttons.append(speed)
 const slider=doc.createElement('input');slider.type='range';slider.min='0';slider.max=String(end);slider.value='0';slider.setAttribute('aria-label','棋谱进度');slider.addEventListener('input',()=>seek(Number(slider.value),false))
 toolbar.append(slider,buttons)
 function draw(){
  const frame=frames[move],fragment=doc.createDocumentFragment()
  for(let i=0;i<frame.board.length;i++){
   const c=frame.board[i];if(!c)continue
   const cx=start+gap*(i%size),cy=start+gap*Math.floor(i/size)
   fragment.append(svg('circle',{cx,cy:cy+1,r:9.4,fill:'#695034','fill-opacity':.32}),svg('circle',{cx,cy,r:9.5,fill:c===1?'#202523':'#fffaf0',stroke:c===1?'#111412':'#aa9c84','stroke-width':.65}))
   if(i===frame.last)fragment.append(svg('circle',{cx,cy,r:3.2,fill:'#b34b35',stroke:'#fff7e6','stroke-width':.75}))
  }
  stones.replaceChildren(fragment)
  slider.value=String(move)
  counter.textContent=(move===0?'开局':('第 '+move+' / '+end+' 手'))+'　·　黑提 '+frame.blackCaptured+'　白提 '+frame.whiteCaptured+(move>0&&frame.last<0?'　·　停一手':'')
  board.setAttribute('aria-label','围棋棋盘，'+counter.textContent)
  first.disabled=previous.disabled=move===0;next.disabled=last.disabled=move===end
  if(move===end)running=false
  toggle.textContent=running?'暂停':move===end?'重播':'播放'
  if(bilingual){toggle.dataset.ko=running?'일시 정지':move===end?'다시 재생':'재생';counter.dataset.ko=(move===0?'시작':('제 '+move+' / '+end+'수'))+'　·　흑 '+frame.blackCaptured+'개 포획　백 '+frame.whiteCaptured+'개 포획'+(move>0&&frame.last<0?'　·　한 수 쉼':'')}
 }
 function schedule(){
  if(timer!==null){win.clearTimeout(timer);timer=null}
  if(!running||!visible||doc.hidden||move>=end||!host.isConnected)return
  timer=win.setTimeout(()=>{move++;draw();schedule()},520/rate)
 }
 function seek(n,play){move=Math.max(0,Math.min(end,n));running=play;draw();schedule()}
 draw()
 const observer=new win.IntersectionObserver(entries=>{
  visible=entries[0]?.isIntersecting&&entries[0].intersectionRatio>=.3;schedule()
 },{threshold:[0,.3]})
 observer.observe(board)
 doc.addEventListener('visibilitychange',schedule)
 win.addEventListener('pagehide',()=>{if(timer!==null)win.clearTimeout(timer);timer=null})
 win.addEventListener('pageshow',schedule)
}
if(typeof window!=='undefined')for(const node of document.querySelectorAll('[data-replay]')){
 try{mountReplay(node)}catch(error){const msg=document.createElement('p');msg.textContent='此局棋步暂不能本地复盘，请打开 101 围棋原棋谱。';node.replaceChildren(msg)}
}
