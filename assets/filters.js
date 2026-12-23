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
 const ko=!parent?'대회를 먼저 선택하세요':matches.length?'전체':'등록된 대국 없음'
 const first=new Option(zh,'')
 first.dataset.zhOption=zh;first.dataset.koOption=ko
 roundSelect.replaceChildren(first,...matches)
 document.dispatchEvent(new Event('archive-options'))
 roundSelect.disabled=!matches.length
 selectValue(roundSelect,requested)
}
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
 for(const row of rows)row.hidden=[...params].some(([k,v])=>k==='round'?!row.dataset.round.split(' ').includes(v):row.dataset[k]!==v)
 const count=rows.filter(r=>!r.hidden).length
 const status=document.querySelector('[role=status]')
 status.textContent=count?ui.筛选计数.replace('{数量}',count):ui.筛选为空提示
 status.dataset.zhCount=status.textContent
 status.dataset.koCount=count?'총 '+count+'건':'조건에 맞는 항목이 없습니다. 필터를 조정해 주세요.'
 document.dispatchEvent(new Event('archive-options'))
}
for(const el of form.elements){
 if(!el.name||el===roundSelect)continue
 const v=initial.get(el.name)||''
 if(el.options)selectValue(el,v)
 else el.value=v
}
updateRounds(initial.get('round')||'')
form.onchange=e=>{if(e.target===eventSelect)updateRounds();update()}
form.onreset=()=>setTimeout(()=>{updateRounds();update()})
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
