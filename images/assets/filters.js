const ui=JSON.parse(document.body.dataset.ui)
const form=document.querySelector('form')
const rows=[...document.querySelectorAll('.row')]
const eventSelect=form.elements.event,roundSelect=form.elements.round
const choices=[...roundSelect.options].slice(1)
const initial=new URLSearchParams(location.search)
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
 roundSelect.replaceChildren(new Option(zh+(bilingual?' / '+ko:''),''),...matches)
 roundSelect.disabled=!matches.length
 selectValue(roundSelect,requested)
}
function update(){
 const params=new URLSearchParams(new FormData(form))
 for(const k of [...params.keys()])if(!params.get(k))params.delete(k)
 if(location.protocol!=='file:') history.replaceState(null,'',location.pathname+(params.size?'?'+params:''))
 for(const row of rows)row.hidden=[...params].some(([k,v])=>k==='round'?!row.dataset.round.split(' ').includes(v):row.dataset[k]!==v)
 const count=rows.filter(r=>!r.hidden).length
 const status=document.querySelector('[role=status]')
 status.textContent=count?ui.筛选计数.replace('{数量}',count):ui.筛选为空提示
 if(document.body.querySelector('[data-ko]'))status.dataset.ko=count?'총 '+count+'건':'조건에 맞는 항목이 없습니다. 필터를 조정해 주세요.'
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
