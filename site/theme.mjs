export const layouts={
 home:{brand:'页眉',hero:'首页标题',news:'新闻',gallery:'画廊',timeline:'时间线',unread:'未读档案',profiles:'棋手小传',foot:'页脚'},
 news:{},gallery:{},timeline:{},
 article:{},parallel:{},
 board:{intro:'留言说明',write:'填写建议',history:'查看留言'}
}
for(const key of ['news','gallery','timeline']) layouts[key]={heading:'栏目标题',summary:'编目说明',filters:'筛选器',count:'条目数',list:'资料列表'}
for(const key of ['article','parallel'])layouts[key]={back:'返回与编号',heading:'标题与示例声明',meta:'资料属性',body:'正文',...(key==='parallel'?{original:'原文',translation:'翻译',notes:'编者注'}:{}),sources:'来源与日期',related:'双向链接',feedback:'纠错与贡献'}
for(const key in layouts) if(key!=='home')layouts[key]={brand:'页眉',menu:'栏目导航',...layouts[key],foot:'页脚'}
export const pages={home:'首页',news:'新闻',gallery:'画廊',timeline:'时间线',article:'单篇文章',parallel:'中韩对照',board:'纠错留言板'}
export const defaults={paper:'#faf9f6',ink:'#111111',accent:'#a63f39',line:'#bdbdb9',night:'#111111',gold:'#b7a16a',jade:'#52776d',blue:'#405d78',zh:'Songti SC',ko:'AppleMyungjo',en:'Georgia',size:17,spacing:0,height:1.8,width:1120,pad:20,gap:16,rule:1,mode:'浅色',nav:'顶部'}
export const devices=['desktop','tablet','phone']
export const empty=()=>({global:{},pages:{},css:''})
export const initial=(page,device)=>({cols:page==='home'?{desktop:3,tablet:3,phone:1}[device]:1,items:device==='phone'?1:page==='gallery'?2:1,align:page==='home'?'center':'left',order:Object.keys(layouts[page]),blocks:{},title:page==='home'?device==='phone'?36:62:device==='phone'?30:40})
export function get(t,page,d){
 const g={...defaults,...(d==='phone'?{pad:12,gap:10,size:16}:{}),...t.global.desktop,...t.global[d]}
 const p={...initial(page,d),...t.pages[page]?.[d]}
 if(page==='home'&&Array.isArray(p.order)&&!p.order.includes('unread')&&!p.order.includes('profiles')){const order=p.order.filter(k=>k!=='foot');p.order=[...order,'unread','profiles','foot']}
 return {g,p}
}
const safe=s=>typeof s==='string'&&!/[<>\\]/.test(s)&&!/(?:url|image|expression|src)\s*\(|@import|@font-face|\/\*/i.test(s)
export function validate(t){
 if(!t||Object.keys(t).some(k=>!['global','pages','css'].includes(k))||!safe(t.css)||!t.global||!t.pages||JSON.stringify(t).length>100000)throw Error('主题格式错误或 CSS 包含外部资源')
 for(const device of devices){
 for(const [k,v] of Object.entries(t.global[device]||{})){
 if(!Object.hasOwn(defaults,k)||(typeof defaults[k]==='number'?(!Number.isFinite(v)||Math.abs(v)>2000):typeof v!=='string'||!/^[-#\p{L}\d ._]{1,70}$/u.test(v)))throw Error('检查设置 '+k)
 }
 for(const page in layouts){
 const {p}=get(t,page,device)
 if(['heading','feedback','intro'].some(k=>p.blocks[k]?.hide))throw Error('标题与纠错说明必须保留')
 if(!Array.isArray(p.order)||JSON.stringify(p.order.slice().sort())!==JSON.stringify(Object.keys(layouts[page]).sort())||!['left','center','right'].includes(p.align)||![p.cols,p.items].every(n=>[1,2,3,4].includes(n))||!Number.isFinite(p.title))throw Error('检查页面布局')
 for(const b of Object.values(p.blocks))for(const [k,v] of Object.entries(b))if(k==='align'?!['left','center','right',''].includes(v):k==='hide'?typeof v!=='boolean':!Number.isFinite(v))throw Error('模块设置错误')
 }
 }
 return t
}
export function css(t,only){
 validate(t)
 let out=`body{display:grid;align-items:start;grid-template-columns:repeat(var(--cols),minmax(0,1fr));width:min(var(--width),100%);padding:var(--pad);gap:var(--gap);font-family:var(--zh),"STSong","SimSun","宋体","Noto Serif CJK SC",var(--en),serif;font-size:var(--size);line-height:var(--height);letter-spacing:var(--spacing);color:var(--ink);background:var(--paper)}
 .r1{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:16px}.r1 .row{display:block!important;border:0!important;padding:0!important}.r1 .row a{display:block}.r1 .row img{display:block;width:100%;height:260px;object-fit:cover} [data-b]{min-width:0;grid-column:span var(--span);order:var(--order)}
 body *{border-color:var(--line)!important}
 body :is(header,footer,.row,article h2,hr,.portal){border-width:var(--rule)}
 body :is(label,span,dt,footer,small,#local,[role=status],input,button,select,.btn){font-family:inherit;letter-spacing:inherit;line-height:inherit;font-size:.9em;color:inherit}
 body :is(strong,small,.warning,.hero label,a:hover){color:var(--accent)}
 body :is(form,dl,select,input){background:color-mix(in srgb,var(--ink) 6%,var(--paper))}
 body :is(button,.btn){background:var(--ink);color:var(--paper)}
 body :is(button,.btn):hover{background:var(--accent);color:var(--paper)}
 body h1,body .hero h1{font-size:var(--title);letter-spacing:inherit}
 body h2{font-size:1.32em;letter-spacing:inherit}
 body header,body footer{flex-wrap:wrap}
 body .hero{min-height:0;padding:clamp(32px,8vw,125px) 0;display:block}
 body .hero label{letter-spacing:inherit}
 .portal{display:block;border-block:1px solid;padding:1.4em .4em;text-decoration:none}
 .portal h2{margin:.12em 0}
 .rows,body dl{display:grid;gap:var(--gap);grid-template-columns:repeat(var(--items),minmax(0,1fr))}
 .row{min-width:0}.row[hidden]{display:none}
 body [lang=ko]{font-family:var(--ko),"Batang","Noto Serif CJK KR",var(--en),serif}
 .menu{display:flex;flex-wrap:wrap;gap:1em}.menu a{text-decoration:none}
 body[data-page=parallel] [data-b]:is([data-b=original],[data-b=translation],[data-b=notes]){border-top:var(--rule) solid;padding-top:.5em}
 body form>*{max-width:100%;min-width:0}body input,body select{max-width:100%}
 [data-b=body]:empty{display:none}
 #draft label{flex:1 1 43%}#draft input,#draft textarea{display:block;width:100%;color:inherit;font:inherit;padding:9px;border:1px solid;background:var(--paper)}#draft textarea{min-height:100px}#copyStatus{white-space:pre-wrap}
 @media(max-width:600px){
 body .portal{padding:.55em 0}

 body .portal h2{font-size:1.16em;margin:0}
 body .portal span{font-size:.8em}
 body .hero{padding:1.25em 0}
 body .hero p{font-size:.81em}
 body header{padding:6px 0}
 body .menu{gap:.65em}
 }
 body [data-b=history] a{margin-right:1em}
 `
 for(const d of devices){
 const {g}=get(t,'home',d)
 const dark='body{--paper:#142622;--ink:#e7ede2;--line:#567167;--accent:#efa68b;color-scheme:dark}'
 let part=`body{--night:${g.night};--gold:${g.gold};--jade:${g.jade};--blue:${g.blue};--paper:${g.paper};--ink:${g.ink};--accent:${g.accent};--line:${g.line};--zh:"${g.zh}";--ko:"${g.ko}";--en:"${g.en}";--size:${g.size}px;--height:${g.height};--spacing:${g.spacing}px;--width:${g.width}px;--pad:${g.pad}px;--rule:${g.rule}px;--gap:${g.gap}px}`+(g.mode==='深色'?dark:g.mode==='跟随系统'?'@media(prefers-color-scheme:dark){'+dark+'}':'')
 for(const key of Object.keys(layouts)){
 if(only&&only!==key)continue
 const {p}=get(t,key,d),sel='body[data-page='+key+']'
 const left=g.nav==='左侧'&&d!=='phone'&&key!=='home'&&!p.blocks.menu?.hide
 part+=`${sel}{--cols:${p.cols};--items:${p.items};--title:${p.title}px;${left?'grid-template-columns:minmax(105px,17%) repeat(var(--cols),minmax(0,1fr))':''}}`
 for(const [i,k] of p.order.entries()){
 const b=p.blocks[k]||{},entry=key==='home'&&['news','gallery','timeline'].includes(k)
 const span=Math.max(1,Math.min(p.cols,b.span||(entry?1:p.cols)))
 const align=b.align||(['hero','heading'].includes(k)?p.align:'left')
 const flex=b.align?'justify-content:'+({left:'flex-start',center:'center',right:'flex-end'})[align]+';gap:1em;':''
 part+=`${sel} [data-b=${k}]{--order:${i};--span:${span};text-align:${align};${flex}margin-top:${b.top||0}px;padding-inline:${b.indent||0}px;${b.hide?'display:none!important;':''}${left&&k==='menu'?'grid-column:1;grid-row:1 / span '+p.order.filter(x=>!p.blocks[x]?.hide).length+';flex-direction:column;':''}}`
 }
 }
 if(!only||only==='event'){
  const {p}=get(t,'article',d),scope='body[data-page=event]'
  part+=scope+'{--cols:1;--items:1;--title:'+p.title+'px}'
  for(const [i,k] of ['brand','menu','back','heading','record','body','relatedNews','relatedGallery','foot'].entries())
   part+=scope+' [data-b='+k+']{--order:'+i+';--span:1}'
 }
 for(const key of ['article','parallel']){
  if(only&&only!==key)continue
  const {p}=get(t,key,d)
  part+='body[data-page='+key+'] [data-b=record]{--order:'+(p.order.indexOf('body')-.5)+';--span:'+p.cols+'}'
 }
 out+='@media '+({desktop:'(min-width:961px)',tablet:'(min-width:601px) and (max-width:960px)',phone:'(max-width:600px)'})[d]+'{'+part+'}\n'
 }
 return out+t.css
}
