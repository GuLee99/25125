// Private archive: small, static, date-bounded feed for home-screen widgets.
// No full article bodies, credentials, unpublished attachment paths or audio.
const DAY=86400000
const safeImage=/^[A-Za-z0-9_-]{1,120}\.(?:png|jpe?g|webp|gif)$/i
export function beijingDate(now=new Date()){
 const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
 const p=Object.fromEntries(f.formatToParts(now).map(x=>[x.type,x.value]))
 return p.year+'-'+p.month+'-'+p.day
}
const dayNumber=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?Math.floor(t/DAY):NaN}
const short=(s,n)=>Array.from(String(s||'').replace(/\s+/g,' ').trim()).slice(0,n).join('')
export function widgetFeed(items,{now=new Date(),titleKo=m=>m.title_ko||'',titleZh=m=>m.title_zh||m.title,hasAsset=()=>false}={}){
 const today=beijingDate(now),day=dayNumber(today)
 const result=items.filter(m=>m.section==='新闻与报道'&&m.approved===true&&!m.example&&/^GL-\d+$/.test(m.id)&&Number.isFinite(dayNumber(m.date))&&dayNumber(m.date)<=day&&dayNumber(m.date)>=day-6)
 .sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))
 .map(m=>{
 const poster=m.today_preview_poster
 const source=(m.sources||[]).find(x=>typeof x.url==='string'&&/^https:\/\//.test(x.url))?.url||''
 return {id:m.id,date:m.date,dateLabel:m.date.slice(5).replace('-','.'),title:short(titleZh(m),90),titleKo:short(titleKo(m),100),
 summary:short(m.timeline_note,100),type:short(m.type,24),page:m.id+'.html',image:typeof poster==='string'&&safeImage.test(poster)&&hasAsset(poster)?poster:'',
 source,expiresAt:Math.floor(Date.parse(m.date+'T00:00:00+08:00')/1000)+7*86400}
 })
 const slots=Array.from({length:3},(_,i)=>result[i]||{id:'',date:'',dateLabel:'',title:'',titleKo:'',summary:'',type:'',page:'',image:'',source:'',expiresAt:0})
 return {format:'guli-recent-news-v1',timezone:'Asia/Shanghai',asOf:today,windowDays:7,newsPage:'news.html',items:result,slots}
}
