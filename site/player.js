// This document is only used in a sandboxed, opaque-origin frame.
(() => {
 if(parent===window||window.origin!=='null')return
 let started=false,instance,paused=false,wasLooping=true
 const report=(state,message='')=>parent.postMessage({channel:'archive-p5',state,message},'*')
 function error(message){
  const box=document.createElement('pre')
  box.textContent=String(message).slice(0,400)
  document.body.replaceChildren(box)
  report('error',box.textContent)
 }
 window.addEventListener('error',e=>error(e.message))
 window.addEventListener('unhandledrejection',e=>error(e.reason))
 window.archivePointer={x:0,y:0,active:false}
 window.archiveScroll=0
 window.archiveScrollY=0
 function pause(value){
  if(value===paused)return
  paused=value
  if(value){wasLooping=instance?.isLooping?.()!==false;instance?.noLoop?.()}
  else if(wasLooping)instance?.loop?.()
 }
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||e.data?.channel!=='archive-host')return
  const {code,progress,scroll,freeze,pointer,click}=e.data
  if(pointer&&Number.isFinite(pointer.x)&&Number.isFinite(pointer.y))window.archivePointer={x:pointer.x,y:pointer.y,active:pointer.active===true}
  if(typeof progress==='number')window.archiveScroll=progress
  if(typeof scroll==='number')window.archiveScrollY=scroll
  if(!started&&typeof code==='string'){
   started=true
   try{
    const script=document.createElement('script')
    script.textContent=code;document.body.append(script)
    if(document.querySelector('pre'))return
    if(typeof window.setup!=='function'&&typeof window.draw!=='function')throw Error('请使用全局模式，定义 function setup() 或 function draw()。')
    if(typeof window.windowResized!=='function')window.windowResized=()=>instance?.resizeCanvas(innerWidth,innerHeight)
    instance=new window.p5()
    setTimeout(()=>{if(!document.querySelector('pre'))report('running')},180)
   }catch(err){error(err.message)}
  }
  if(typeof freeze==='boolean')pause(freeze)
  if(click&&Number.isFinite(click.x)&&Number.isFinite(click.y)){window.archivePointerClicked?.(click);if(paused)instance?.redraw?.()}
  if(pointer&&paused)instance?.redraw?.()
 })
 report('ready')
})()
