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
 const replaySelector=".archive-replay,.match-record,.gloss-term,.gloss-popover"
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
 const playerZh=players.textContent
 if(bilingual)players.dataset.playerKo='● '+koreanName(record.black)+'　 ○ '+koreanName(record.white)
 host.prepend(players)
 const buttons=doc.createElement('div');buttons.className='replay-buttons'
 function button(label,title,fn){
  const b=doc.createElement('button');b.type='button';b.textContent=label;b.dataset.zhTitle=title;b.setAttribute('aria-label',title);b.title=title+(bilingual?' / '+({'第一手':'첫 수','上一手':'이전 수','播放或暂停':'재생 또는 일시 정지','下一手':'다음 수','最后一手':'마지막 수'}[title]||''):'');b.addEventListener('click',fn);buttons.append(b);return b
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
if(typeof window!=='undefined')for(const node of document.querySelectorAll('[data-replay]')){
 try{mountReplay(node)}catch(error){const msg=document.createElement('p');msg.textContent='此局棋步暂不能本地复盘，请打开 101 围棋原棋谱。';msg.dataset.ko='이 대국은 여기서 복기할 수 없습니다. 101바둑에서 원본 기보를 열어 주세요.';node.replaceChildren(msg)}
}

// A detail reached from a filtered list returns to that exact list, including
// timeline entries for news and gallery records. Only allow local list routes.
if(typeof document!=='undefined'){
 const raw=new URLSearchParams(location.search).get('returnTo')
 const back=document.querySelector('.archive-back')
 if(back&&raw&&/^(news|gallery|timeline)\.html(?:\?[^#]*)?$/.test(raw)){
  const target=new URL(raw,location.href)
  if(target.origin===location.origin){
   const names={news:['新闻与报道','뉴스 및 보도'],gallery:['画廊','갤러리'],timeline:['时间线','연표']}
   const page=target.pathname.split('/').pop().replace(/\.html$/,'')
   const old=new URL(back.href,location.href).pathname.split('/').pop().replace(/\.html$/,'')
   back.href=target.href
   if(page!==old){
    back.textContent='← 返回'+names[page][0]
    back.dataset.ko='← '+names[page][1]+'로 돌아가기'
   }
  }
 }
}

// The reader's interface preference never changes the archival text or editable HTML.
if(typeof document!=='undefined' && document.querySelector('.language-choice')){
 const key='guli-interface-language'
 const controls=document.querySelector('.language-choice')
 const choices=controls.querySelectorAll('button')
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
  const ref=n.closest('[data-simplified]')===document.body?n.querySelector('a[data-simplified]'):null
  const source=ref||n.closest('[data-simplified]')
  const parallel=source?.dataset.simplified==='true'&&n.matches('[data-title],.axis-note,.row h2,.row h2 a,.today-events a,[data-write] p,[data-write] li,[data-b=related] a')
  if(parallel){n.classList.add('ko-parallel');continue}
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
function glossPattern(title){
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
function mountGlosses(doc,win=doc.defaultView){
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
    term.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'&&!editable()&&!pinned)show(term,gloss)})
    term.addEventListener('pointerleave',delayedHide)
    term.addEventListener('focus',()=>{if(!editable()&&!pinned)show(term,gloss)})
    term.addEventListener('blur',delayedHide)
    term.addEventListener('pointerdown',e=>{if(!editable())e.stopPropagation()})
    term.addEventListener('click',e=>{if(editable())return;e.preventDefault();e.stopPropagation();if(active===term&&pinned)hide();else show(term,gloss,true)})
    term.addEventListener('keydown',e=>{if(editable())return;if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(active===term&&pinned)hide();else show(term,gloss,true)}})
    frag.append(term);from=m.index+m[0].length
   }
   frag.append(doc.createTextNode(text.slice(from)));node.replaceWith(frag)
  }
 }
}
if(typeof document!=='undefined')mountGlosses(document)

// Keep short endings together in generated links. Never change editable notes.
if(typeof document!=='undefined'){
 for(const a of document.querySelectorAll('.row h2 a, .bare-source a, .today-events a, .match-record a, .event-matches a')){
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
const archiveImageAliases={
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
