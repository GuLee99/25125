const config=await fetch(new URL('reaction-config.json',import.meta.url),{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
const boxes=[...document.querySelectorAll('[data-reaction-key]')]
const lang=()=>document.documentElement.lang==='ko'?'ko':'zh'
const t=(zh,ko)=>lang()==='ko'?ko:zh
const source='https://x.com/glss71617/status/2137831936580325757'
let token;try{token=localStorage.getItem('guli-reaction-browser-v1');if(!/^[0-9a-f-]{36}$/.test(token||'')){token=crypto.randomUUID();localStorage.setItem('guli-reaction-browser-v1',token)}}catch{token=crypto.randomUUID()}
const codes=config?.stickers||[]
const byKey=new Map(),state=new Map(),pending=new Set(),pickerOpen=new Set()
for(const box of boxes){let key=box.dataset.reactionKey;if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(box)}
const image=(code)=>{const img=document.createElement('img');img.src='reaction-stickers/'+code+'.png';img.alt='';img.width=28;img.height=28;img.loading='lazy';return img}
const label=code=>t('表情 '+Number(code.slice(-2)),'리액션 '+Number(code.slice(-2)))
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el}
function button(code,key,count,mine,inPicker=false){
 const b=node('button','archive-reaction-chip'+(mine?' is-selected':'')+(inPicker?' in-picker':''))
 b.type='button';b.dataset.code=code;b.setAttribute('aria-pressed',String(mine));b.setAttribute('aria-label',label(code)+(inPicker?'':', '+count));b.title=label(code);b.disabled=pending.has(key)||!state.get(key)?.ready
 b.append(image(code));if(!inPicker){const n=node('span','archive-reaction-count',String(count));n.style.setProperty('color','#342e28','important');b.append(n)}
 b.onclick=(event)=>{event.stopPropagation();pickerOpen.delete(key);mutate(key,code,!mine)};return b
}
function draw(key){
 const s=state.get(key);for(const box of byKey.get(key)||[]){
  box.replaceChildren();const row=node('div','archive-reaction-row')
  if(box.classList.contains('archive-reactions-detail'))row.append(node('span','archive-reaction-label',t('表情反应','리액션')))
  if(s?.ready)for(const code of codes){const r=s.values[code]||{n:0,mine:false};if(r.n||r.mine)row.append(button(code,key,r.n,r.mine))}
  const plus=node('button','archive-reaction-add');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width','17');svg.setAttribute('height','17');svg.setAttribute('viewBox','0 0 20 20');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M10 3v14M3 10h14');path.setAttribute('stroke','#342e28');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');svg.append(path);plus.append(svg);plus.type='button';plus.title=t('添加表情','리액션 추가');plus.setAttribute('aria-label',plus.title);plus.setAttribute('aria-expanded',String(pickerOpen.has(key)));plus.disabled=!s?.ready||pending.has(key)
  plus.onclick=(event)=>{event.stopPropagation();if(pickerOpen.has(key))pickerOpen.delete(key);else{pickerOpen.clear();pickerOpen.add(key)};for(const k of byKey.keys())if(state.has(k))draw(k)}
  row.append(plus)
  const msg=node('small','archive-reaction-status',s?.error?t('表情暂不可用','리액션을 사용할 수 없습니다'):!s?.ready?t('加载中…','불러오는 중…'):pending.has(key)?t('保存中…','저장 중…'):'');msg.setAttribute('role','status');if(msg.textContent)row.append(msg)
  box.append(row)
  if(pickerOpen.has(key)&&s?.ready){
   const panel=node('div','archive-reaction-picker');panel.setAttribute('role','group');panel.setAttribute('aria-label',t('选择表情','리액션 선택'))
   for(const code of codes){const r=s.values[code]||{n:0,mine:false};panel.append(button(code,key,r.n,r.mine,true))}
   const credit=node('a','archive-reaction-credit',t('表情：두징 @glss71617','이모지: 두징 @glss71617'));credit.href=source;credit.target='_blank';credit.rel='noopener noreferrer';panel.append(credit); box.append(panel)
  }
 }
}
async function request(path,data,method='POST'){
 if(!config?.api)throw Error('unconfigured');const r=await fetch(config.api.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({browser:token,...data}),credentials:'omit',cache:'no-store'});if(!r.ok)throw Error('reaction service');return r.json()
}
function markError(key){state.set(key,{ready:false,error:true,values:{}});draw(key)}
async function read(keys){
 for(let i=0;i<keys.length;i+=40){const batch=keys.slice(i,i+40);try{const result=await request('/v1/read',{keys:batch});for(const key of batch){if(!result.articles||!Object.hasOwn(result.articles,key)){markError(key);continue}state.set(key,{ready:true,values:result.articles[key]});draw(key)}}catch{batch.forEach(markError)}}
}
async function mutate(key,code,value){if(pending.has(key))return;pending.add(key);draw(key);try{const result=await request('/v1/reaction',{key,code,value},'PUT');state.set(key,{ready:true,values:result.articles[key]})}catch{
 // Do not guess the count after a failed or uncertain write.
 await read([key])
}finally{pending.delete(key);draw(key)}}
let queue=new Set(),timer,observer;
const enqueue=key=>{if(state.has(key))return;state.set(key,{ready:false,values:{}});draw(key);queue.add(key);clearTimeout(timer);timer=setTimeout(()=>{const batch=[...queue];queue.clear();read(batch)},80)}
if(config?.api){if('IntersectionObserver'in window){observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);enqueue(entry.target.dataset.reactionKey)}},{rootMargin:'400px'});boxes.forEach(b=>{draw(b.dataset.reactionKey);observer.observe(b)})}else{read([...byKey.keys()])}}
else byKey.forEach((_,key)=>markError(key))
document.addEventListener('archive-language',()=>byKey.forEach((_,key)=>draw(key)))
document.addEventListener('visibilitychange',()=>{if(!document.hidden){const visible=[...byKey.keys()].filter(k=>state.has(k)&&byKey.get(k).some(b=>{const r=b.getBoundingClientRect();return r.bottom>=0&&r.top<=innerHeight+400}));if(visible.length)read(visible)}})
window.addEventListener('pageshow',e=>{if(e.persisted){const visible=[...state.keys()].filter(k=>byKey.get(k).some(b=>{const r=b.getBoundingClientRect();return r.bottom>=0&&r.top<=innerHeight+400}));read(visible)}})
document.addEventListener('click',e=>{if(pickerOpen.size&&!e.target.closest('.archive-reactions')){const keys=[...pickerOpen];pickerOpen.clear();keys.forEach(draw)}})
setInterval(()=>{if(document.hidden)return;const visible=[...state.keys()].filter(k=>!pending.has(k)&&byKey.get(k).some(b=>{const r=b.getBoundingClientRect();return r.bottom>=0&&r.top<=innerHeight+400}));if(visible.length)read(visible)},15000)
