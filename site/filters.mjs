const ui=JSON.parse(document.body.dataset.ui)
const form=document.querySelector('form')
const rows=[...document.querySelectorAll('.row')]
const eventSelect=form.elements.event,roundSelect=form.elements.round
const choices=[...roundSelect.options].slice(1)
const prior=history.state
// Read the return anchor before update() normalises the HTTP URL.
const restoreY=prior?.y??location.hash.match(/^#scroll-(\d+)$/)?.[1]
const initial=new URLSearchParams(prior?.archiveList?new URL(prior.archiveList,location.href).search:location.search)
function selectValue(input,value){
 const options=[...input.options]
 const choice=options.find(o=>o.value===value)||options.find(o=>o.textContent===value||o.dataset.zhOption===value)
 input.value=choice?.value||''
}
function updateRounds(requested=''){
 const parent=eventSelect.value
 const matches=choices.filter(o=>o.dataset.parent===parent)
 const bilingual=document.body.querySelector('[data-ko]')
 const zh=!parent?ui.先选赛事提示:matches.length?ui.全部选项:ui.无局次提示
 const ko=!parent?'대회 먼저 선택':matches.length?'전체':'등록된 대국 없음'
 const first=new Option(zh,'')
 first.dataset.zhOption=zh;first.dataset.koOption=ko
 roundSelect.replaceChildren(first,...matches)
 document.dispatchEvent(new Event('archive-options'))
 roundSelect.disabled=!matches.length
 selectValue(roundSelect,requested)
}
// Search both language editions and the visible article text. Punctuation,
 // width, case, and spacing do not affect matches; allow small typos in metadata.
const search=form.elements.q
const normalise=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const searchable=search?new Map(rows.map(row=>{
 const fields=(row.dataset.searchKeys||'').split('\n')
 for(const el of row.querySelectorAll('[data-ko]'))fields.push(el.dataset.ko)
 const keys=fields.map(normalise).filter(Boolean)
 return [row,{keys,body:normalise(row.dataset.searchBody)}]
})):null
function near(haystack,term){
 if(haystack.includes(term))return true
 const n=term.length
 if(n<3||/\p{N}/u.test(term))return false
 const limit=n>=8?2:1
 // Minimum Levenshtein distance against any substring of a metadata field.
 let prev=Array.from({length:n+1},(_,i)=>i)
 for(const ch of haystack){
  const next=[0]
  for(let i=1;i<=n;i++)next[i]=Math.min(prev[i]+1,next[i-1]+1,prev[i-1]+(ch===term[i-1]?0:1))
  if(next[n]<=limit)return true
  prev=next
 }
 return false
}
function matchesSearch(row,terms){
 const {keys,body}=searchable.get(row)
 return terms.every(term=>keys.some(key=>key.includes(term))||body.includes(term)||keys.some(key=>near(key,term)))
}
// Balance successive news posters left-to-right while retaining the original news order for filtering.
const posterList=document.querySelector('body[data-page=news] .r0')
let posterColumns=null,posterFrame=0
function balanceNewsPosters(){
 if(!posterList)return
 cancelAnimationFrame(posterFrame)
 posterFrame=requestAnimationFrame(()=>{
  const visible=rows.filter(row=>!row.hidden),hidden=rows.filter(row=>row.hidden)
  const count=Number(getComputedStyle(posterList).getPropertyValue('--poster-columns'))===4?4:2
  const phone=matchMedia('(max-width:600px)').matches
  if(phone){
   const short=visible.map(row=>{
    const span=row.querySelector('.news-poster-copy>span:not([hidden])')
    return span?span.scrollHeight<=parseFloat(getComputedStyle(span).lineHeight)*4+1:false
   })
   visible.forEach((row,i)=>row.classList.toggle('poster-short',short[i]))
  }
  const heights=visible.map(row=>row.getBoundingClientRect().height+20)
  if(!posterColumns||posterColumns.length!==count){
   posterColumns=Array.from({length:count},()=>document.createElement('div'))
   for(const col of posterColumns)col.className='news-poster-column'
   posterList.replaceChildren(...posterColumns);posterList.classList.add('news-poster-balanced')
  }
  const piles=Array.from({length:count},()=>[]),sizes=Array(count).fill(0)
  visible.forEach((row,i)=>{const col=count===4?i%count:sizes.indexOf(Math.min(...sizes));piles[col].push(row);sizes[col]+=heights[i]||250})
  piles[0].push(...hidden)
  posterColumns.forEach((col,i)=>col.replaceChildren(...piles[i]))
  requestAnimationFrame(()=>{
   for(const row of visible){
    const span=row.querySelector('.news-poster-copy>span:not([hidden])')
    if(span)span.classList.toggle('poster-truncated',(count===4||phone)&&(span.scrollHeight>span.clientHeight+1||span.textContent.trim().endsWith('…')))
    const title=row.querySelector('.news-poster-info h2 a')
    if(title)title.classList.toggle('poster-title-truncated',count===4&&title.scrollHeight>title.clientHeight+Math.max(2,parseFloat(getComputedStyle(title).lineHeight)*.3))
   }
  })
 })
}
if(posterList){window.addEventListener('resize',balanceNewsPosters,{passive:true});document.fonts?.ready.then(balanceNewsPosters);document.addEventListener('archive-language',balanceNewsPosters)}
function update(){
 const params=new URLSearchParams(new FormData(form))
 for(const k of [...params.keys()])if(!params.get(k))params.delete(k)
 if(location.protocol!=='file:') history.replaceState(null,'',location.pathname+(params.size?'?'+params:''))
 // Attach the exact list and active filters to each detail link. This also
 // works in an offline ZIP, where file:// pages cannot reliably replaceState.
 const list=location.pathname.split('/').pop()
 if(/^(news|gallery|timeline)\.html$/.test(list)){
  const returnTo=list+(params.size?'?'+params.toString():'')
  for(const row of rows)for(const a of row.querySelectorAll('a[href]')){
   let target;try{target=new URL(a.href,location.href)}catch{continue}
   if(target.origin!==location.origin||!/(?:^|\/)(?:GL|EV)-\d+\.html$/.test(target.pathname))continue
   target.searchParams.set('returnTo',returnTo)
   a.href=target.href
  }
 }
 const terms=(params.get('q')||'').trim().split(/\s+/u).map(normalise).filter(Boolean)
 for(const row of rows)row.hidden=[...params].some(([k,v])=>k==='q'||k==='order'||(k==='type'&&v==='all')?false:k==='type'&&v==='text-only'?row.dataset.media!=='text':k==='round'?!row.dataset.round.split(' ').includes(v):row.dataset[k]!==v)||(terms.length>0&&searchable&&!matchesSearch(row,terms))
 // Order only the timeline rows; restore original stable chronology on reset.
 if(form.elements.order){
  const ordered=params.get('order')==='desc'?[...rows].reverse():rows
  const parent=rows[0]?.parentNode
  if(parent&&ordered.some((r,i)=>parent.children[i]!==r))parent.append(...ordered)
  // Compact only neighboring visible supplemental events, respecting filters and order.
  for(const row of rows)delete row.dataset.axisSpacing
  const visible=ordered.filter(row=>!row.hidden)
  for(let i=0;i<visible.length-1;i++){
   const current=visible[i],next=visible[i+1]
   if(current.dataset.axisPriority!=='3'||next.dataset.axisPriority!=='3')continue
   const photo=current.querySelector('.axis-photo')||next.querySelector('.axis-photo')
   current.dataset.axisSpacing=photo?'media':current.dataset.day===next.dataset.day?'same-day':'compact'
  }
 }
 const count=rows.filter(r=>!r.hidden).length
 const status=document.querySelector('[role=status]')
 status.textContent=count?ui.筛选计数.replace('{数量}',count):terms.length?'没有找到新闻，试试缩短关键词或调整筛选。':ui.筛选为空提示
 status.dataset.zhCount=status.textContent
 status.dataset.koCount=count?'총 '+count+'건':terms.length?'검색 결과가 없습니다. 검색어를 줄이거나 필터를 조정해 주세요.':'조건에 맞는 항목이 없습니다. 필터를 조정해 주세요.'
 document.dispatchEvent(new Event('archive-options'))
 balanceNewsPosters()
}
for(const el of form.elements){
 if(!el.name||el===roundSelect)continue
 const v=initial.get(el.name)||(el.name==='type'&&search?'all':'')
 if(el.options)selectValue(el,v)
 else el.value=v
}
updateRounds(initial.get('round')||'')
form.onchange=e=>{if(e.target===eventSelect)updateRounds();update()}
form.onreset=()=>setTimeout(()=>{updateRounds();update()})
if(search){
 form.addEventListener('submit',e=>{e.preventDefault();update()})
 search.addEventListener('input',()=>{if(!search.matches(':disabled'))update()})
 const placeholder=search.placeholder
 const syncLanguage=()=>{search.placeholder=document.documentElement.lang==='ko'?search.dataset.placeholderKo:placeholder}
 document.addEventListener('archive-language',syncLanguage)
 syncLanguage()
}
update()

// Offline file URLs cannot always replace the search string. Save per-history-entry
// state as well as the explicit return link, without modifying archive data.
document.addEventListener('click',event=>{
 const a=event.target.closest('.row a[href]')
 if(!a)return
 const target=new URL(a.href),back=target.searchParams.get('returnTo')
 if(!back)return
 const y=Math.round(scrollY)
 history.replaceState({archiveList:back,y},'')
 target.searchParams.set('returnTo',back.split('#')[0]+'#scroll-'+y)
 a.href=target.href
},true)
if(restoreY!=null)document.fonts.ready.then(()=>requestAnimationFrame(()=>scrollTo(0,Number(restoreY))))
