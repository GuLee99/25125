export function eventFields(m,id){
 if(m.section!=='时间线')return
 m.id??=id
 m.date=String(m.date||'不详')
 const date=m.date,precision=date==='不详'?'不详':({4:'年',7:'月',10:'日'})[date.length]
 const full=date+({4:'-01-01',7:'-01',10:''}[date.length]||'')
 if(!precision||(date!=='不详'&&(!/^\d{4}-\d\d-\d\d$/.test(full)||!Number.isFinite(Date.parse(full))||new Date(full).toISOString().slice(0,10)!==full)))throw Error(id+' 的发生日期无效，请用 YYYY-MM-DD、YYYY-MM、YYYY 或不详')
 m.precision=precision
 for(const [k,v] of Object.entries({event:'不详',round:[],type:'事件',language:'不详',people:[],status:'未核实',sources:[],related:[],credit:'huoxiaqudeliyou（编者）',licence:'仅文字索引'}))m[k]??=v
 if(m.title==='待填写')throw Error(id+' 需要填写 title')
}
export function sourceFields(m,id){
 if(!Array.isArray(m.sources)){
  if(typeof m.sources!=='string')return
  m.sources=[m.sources]
 }
 m.sources=m.sources.map((s,i)=>{
 if(typeof s!=='string')return s
 if(s.trim()==='不详')return {url:'不详',label:'来源不详',date:'不详'}
 const fields=s.split(/[｜|]/).map(x=>x.trim())
 const url=fields.pop()
 const parsed=URL.canParse(url)?new URL(url):null
 if(!parsed||!['http:','https:'].includes(parsed.protocol))throw Error(id+' 的第 '+(i+1)+' 条来源请填写完整的原站网址')
 return {url,date:fields.length>1?fields.shift():'不详',label:fields.join(' · ')||parsed.hostname}
 })
}
