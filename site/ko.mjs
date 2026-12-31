import fs from 'node:fs'
import {createRequire} from 'node:module'
import os from 'node:os'
const require=createRequire((process.env.Q||os.homedir()+'/.cache/guli-quartz-d25a6ea')+'/package.json')
const {parse,serialize}=require('parse5')
const ui={
 '编者注 · 资料索引':'편집자 주 · 자료 색인','原文节选（简体中文）':'원문 발췌 (중국어 간체)','原始报道':'보도 원문',
 '此劫无解':'이 패는 풀 수 없다','施工中…出现的任何BUG都是我的错':'공사 중… 발생하는 모든 버그는 제 잘못입니다',
 '弈城围棋网':'이청 바둑','新闻与报道':'뉴스','新闻':'뉴스','画廊':'갤러리','时间线':'타임라인',
 '按赛事、局次与资料类型查阅':'대회·대국·자료 유형별로 보기','按赛事与年份浏览影像':'대회·연도별로 사진 보기','按事件发生日期浏览':'날짜순으로 보기',
 '按发布日期归档 · 同精度日期相同的条目按局次排列':'게시일 순으로 정리 · 같은 날짜의 항목은 대국 순서로 배열','随机浏览 · 可按赛事、资料类型与年份筛选':'무작위 탐색 · 대회, 자료 유형 및 연도별 필터','按拍摄日期归档 · 同精度日期相同的条目按局次排列':'촬영일 순으로 정리 · 같은 날짜의 항목은 대국 순서로 배열','按事件日期归档 · 同精度日期相同的条目按局次排列':'사건 발생일 순으로 정리 · 같은 날짜의 항목은 대국 순서로 배열',
 '独立维护的非官方互联网资料汇总，不代表棋手本人或棋院或其它任何组织。如有侵权，请随时联系X：@huoxiaqudeliyou删除。':'독립적으로 운영하는 비공식 인터넷 자료 아카이브입니다. 기사 본인, 기원 또는 다른 기관을 대변하지 않습니다. 권리 침해가 있다면 X: @huoxiaqudeliyou로 삭제를 요청해 주세요.',
 '纠错留言板':'정정 및 의견 게시판','匿名留言板':'익명 의견 게시판','匿名留言':'익명 의견','参与这条档案':'이 기록에 참여하기','纠错与补充':'정정 및 보완','编号':'번호','可直接在下方填写，不收集姓名或邮箱。':'아래 양식에 바로 의견을 남길 수 있습니다. 이름과 이메일은 수집하지 않습니다.',
 '赛事':'대회','局次':'대국','资料类型':'자료 유형','内容形式':'콘텐츠 형식','仅文字':'텍스트만','仅视频':'동영상만','全部':'전체','先选择赛事':'대회 먼저 선택','未登记局次':'등록된 대국 없음','不详':'미상','时间顺序':'시간 순서','正序':'오래된 순','倒序':'최신순','清除筛选':'필터 초기화','人物':'인물','原文语言':'원문 언어','核实状态':'확인 상태','贡献署名':'기여자 표시','使用许可':'이용 허락',
 '发布日期':'게시일','拍摄日期':'촬영일','事件日期':'발생일','发布日期 · 年份':'게시 연도','拍摄日期 · 年份':'촬영 연도','事件日期 · 年份':'발생 연도',
 '来源与日期说法':'출처 및 날짜 관련 기록','来源':'출처','暂无可核对的来源':'확인 가능한 출처 없음','相关条目与反向链接':'관련 항목 및 역링크','暂无':'없음','关联新闻与报道':'관련 뉴스','关联新闻':'관련 뉴스','关联画廊条目':'관련 갤러리 항목','暂无关联条目':'관련 항목 없음','返回时间线':'타임라인으로 돌아가기','返回新闻与报道':'뉴스로 돌아가기','返回新闻':'뉴스로 돌아가기','返回画廊':'갤러리로 돌아가기',
 '棋谱':'기보','棋谱来源：':'기보 출처','局次与赛果':'대국 및 결과','赛果':'대국 결과','事件经过':'사건 경과','查看本局':'이 대국 보기','暂无已录入的对局':'등록된 대국 없음','这局暂未找到可逐手复盘的完整棋谱。':'이 대국의 전체 복기용 기보를 아직 찾지 못했습니다.','棋谱及解说版权归原权利人所有；此处仅按原始着法复盘。':'기보 및 해설의 저작권은 원 권리자에게 있습니다. 이곳에서는 실제 대국의 수순대로 복기할 수 있습니다.','棋谱及解说版权归原权利人所有，本站仅嵌入展示。':'기보 및 해설의 저작권은 원 권리자에게 있으며, 이 사이트에서는 원본을 불러와 보여 드립니다.',
 '资料索引':'자료 색인','原始／相关链接':'원본 및 관련 링크','新闻原链接':'보도 원본 링크','同期原始报道':'당시 보도 원문','相关来源':'관련 출처','微博原链接':'웨이보 원문 링크','原文':'원문','原文（简体中文）':'원문 (중국어 간체)','原文（韩语）':'원문 (한국어)','原文（中文）':'원문 (중국어)','翻译':'번역','译文':'번역문','翻译（简中）':'번역 (중국어 간체)','翻译（韩语）':'번역 (한국어)','译文（韩语）':'번역문 (한국어)','编者注':'편집자 주','圖注':'사진 설명','图注':'사진 설명','资料来源':'자료 출처',
 '报道':'보도','赛场战报':'대회·대국 소식','采访':'인터뷰','报道原文':'보도 원문','微博原文':'웨이보 원문','古力微博':'구리 웨이보','古力腾讯微博':'구리 텐센트 웨이보','古力微博点赞':'구리 웨이보 좋아요','古力微博评论':'구리 웨이보 댓글','古力抖音':'구리 더우인','围棋课程':'바둑 강좌','线上课程转述':'온라인 강의 재정리','视频索引':'영상 색인','照片':'사진','对局':'대국','相识':'첫 만남','事件':'사건','重点':'중요','普通':'일반','补充':'보충',
 '简体中文':'중국어 간체','中文':'중국어','繁体中文':'중국어 번체','韩语':'한국어','日语':'일본어','英语':'영어','年月日':'연월일','年月':'연월','年份':'연도','年':'연도','月':'월','日':'일','古力':'구리','李世石':'이세돌','无关联赛事':'연관 대회 없음',
 '原始链接待补 · 内容未核实':'원문 링크 확인 중 · 내용 미확인','原帖未找到 · 同期原始报道已核对':'원 게시물 미발견 · 당시 보도 확인 완료','抖音原视频未找到 · B站补档链接':'더우인 원본 영상 미발견 · 비리비리 보존 링크','来源链接已定位 · 原站内容未独立核验':'출처 링크 확인 · 원 사이트 내용 독립 검증 전','相关原始报道或视频链接 · 内容未独立核验':'관련 원보도 또는 영상 링크 · 내용 독립 검증 전','待核实':'확인 필요','已核实':'확인 완료','编者':'편집자','编辑':'편집자','原局':'원 대국','加赛':'재대국','弈秋棋谱库':'이추 기보 데이터베이스','韩国棋院':'한국기원','野狐围棋':'폭스 바둑','101 围棋':'101 바둑','弘通围棋':'훙퉁 바둑','腾讯围棋':'텐센트 바둑','新浪体育':'시나 스포츠',
 '补充资料':'자료 보완','请提供条目编号、修改建议、出处、日期。':'항목 번호, 수정 제안, 출처 및 날짜를 알려 주세요.','提供新资料':'새 자료 제공','条目纠错':'항목 정정','新增译本':'새 번역 추가','留言与网站建议':'의견 및 사이트 제안','反馈类型':'의견 유형','条目编号':'항목 번호','日期':'날짜','公开署名':'공개 닉네임','修改建议':'수정 제안','资料出处':'자료 출처','复制反馈草稿':'의견 초안 복사','查看公开讨论':'공개 토론 보기','开放中的留言':'열린 의견','已关闭的留言':'닫힌 의견','审核中的修改稿':'검토 중인 수정안','提交修改稿':'수정안 제출','修订历史':'수정 이력','投稿指南':'기고 안내','本条讨论':'이 항목 토론','示例':'예시','仅文字索引':'텍스트 색인만 제공',
 '没有符合条件的条目，请调整筛选。':'조건에 맞는 항목이 없습니다. 필터를 조정해 주세요.','时间轴还没有事件。在 Obsidian 写一篇时间线笔记并保存，就会按发生日期排在这里。':'타임라인에 아직 사건이 없습니다.','原文（简中）':'원문 (중국어 간체)','原文（简体）':'원문 (중국어 간체)','译文（中文）':'번역 (중국어)','原文（韩文）':'원문 (한국어)','译文（韩文）':'번역 (한국어)','翻译（韩文）':'번역 (한국어)','译文（日本语）':'번역 (일본어)','原文链接':'원문 링크'
}
let entries={}
try{entries=JSON.parse(fs.readFileSync('site/ko-entries.json','utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const dict={...ui,...entries}
if(fs.existsSync('site/korean-reference.md')){
 for(const row of fs.readFileSync('site/korean-reference.md','utf8').split(/\r?\n/)){
  const match=row.match(/^\s*\|([^|]+)\|([^|]+)\|\s*$/)
  if(match&&match[1].trim()!=='中文'&&match[2].trim())dict[match[1].trim().replace(/\s+/g,' ')]=match[2].trim()
 }
}
const norm=v=>String(v||'').replace(/\s+/g,' ').trim()
const han=/[\p{Script=Han}]/u, hangul=/[\p{Script=Hangul}]/u
function tr(value){
 const s=norm(value).replace(/^←\s*/,'')
 if(!s)return ''
 if(Object.hasOwn(dict,s))return dict[s]
 if(s==='2009 第10届农心辛拉面杯三国擂台赛第 13 局')return '2009 제10회 농심신라면배 세계바둑최강전 제13국'
 if(!han.test(s)||hangul.test(s))return ''
 if(s.length%2===1&&s.slice(0,s.length>>1)===s.slice((s.length>>1)+1)&&s[s.length>>1]===' ')return tr(s.slice(0,s.length>>1))
 // Known date, round and record forms. Do not translate arbitrary unknown prose.
 let m=s.match(/^(\d+)月(\d+)日$/);if(m)return m[1]+'월 '+m[2]+'일'
 m=s.match(/^第\s*(\d+)\s*局$/);if(m)return '제'+m[1]+'국'
 m=s.match(/^第\s*(\d+)\s*轮$/);if(m)return '제'+m[1]+'라운드'
 m=s.match(/^共\s*(\d+)\s*条$/);if(m)return '총 '+m[1]+'건'
 m=s.match(/^(\d{4})\s+(.+)$/);if(m){const k=tr(m[2]);if(k)return m[1]+' '+k}
 m=s.match(/^([\d\-.: ]+)（(年月日时分|年月日|年月|年份)）$/);if(m)return m[1]+' ('+dict[m[2]]+')'
 m=s.match(/^(.+)（(\d+)）$/);if(m){const k=tr(m[1]);if(k)return k+' ('+m[2]+')'}
 m=s.match(/^返回\s*(.+)$/);if(m){const k=tr(m[1]);if(k)return k+' 목록으로 돌아가기'}
 if(s.includes(' · ')||s.includes('、')||s.includes('　')){
  const parts=s.split(/\s*·\s*|、|　/),ks=parts.map(p=>han.test(p)?tr(p):p)
  if(ks.every(Boolean))return ks.join(' · ')
 }
 if(s.startsWith('棋谱来源：')){
  const ks=s.slice(5).split(/\s*·\s*/).map(p=>tr(p)||(!han.test(p)?p:''))
  if(ks.every(Boolean))return '기보 출처: '+ks.join(' · ')
 }
 if(s.includes('（编者）'))return s.replace('（编者）',' (편집자)')
 return ''
}
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value
const set=(n,k,v)=>{n.attrs??=[];const old=n.attrs.find(a=>a.name===k);if(old)old.value=v;else n.attrs.push({name:k,value:v})}
const has=(n,k)=>n.attrs?.some(a=>a.name===k)
const text=n=>n.nodeName==='#text'?n.value:n.tagName==='br'?' · ':['select','input','textarea','img','script','style','iframe'].includes(n.tagName)?'':(n.childNodes||[]).map(text).join('')
const classes=(n,c)=>String(attr(n,'class')||'').split(' ').includes(c)
const candidates=new Set(['h1','h2','h3','h4','h5','h6','p','dt','dd','a','label','button','summary','li','time','figcaption','span','small'])
function option(n){
 const raw=norm(text(n)),k=tr(raw)
 if(k){if(!has(n,'value'))set(n,'value',raw);set(n,'data-zh-option',raw);n.childNodes=[{nodeName:'#text',value:raw+' / '+k,parentNode:n}]}
}
function walk(n,context={}){
 const tag=n.tagName
 if(['script','style','code','pre','iframe','title'].includes(tag))return
 const lang=attr(n,'lang')
 if(lang&&/^(?:ko|ja)(?:-|$)/i.test(lang))return
 if(classes(n,'bare-source')||classes(n,'language-choice'))return
 if(tag==='option'){option(n);return}
 const portal=context.portal||classes(n,'portal')
 const today=context.today||classes(n,'archive-today')
 const raw=norm(text(n))
 // Existing Korean paragraphs should render in Korean typefaces, not a CJK fallback.
 if(['p','h2','h3','figcaption'].includes(tag)&&hangul.test(raw)&&!han.test(raw)&&!lang)set(n,'lang','ko')
 let k=attr(n,'data-ko')||''
 if(!k&&candidates.has(tag)&&!(tag==='li'&&(n.childNodes||[]).some(c=>['ul','ol','div','section'].includes(c.tagName)))&&!(tag==='a'&&portal)&&!(tag==='span'&&has(n,'data-copy')&&context.title))k=tr(raw)
 // In a filter label, put the Korean line above the native control, not below.
 if(tag==='label'&&k&&(n.childNodes||[]).some(c=>['select','input','textarea'].includes(c.tagName))){
  const copy=(n.childNodes||[]).find(c=>has(c,'data-copy'))
  if(copy)set(copy,'data-ko',k)
  else{
   const first=(n.childNodes||[]).find(c=>c.nodeName==='#text'&&norm(c.value))
   if(first){const span={nodeName:'span',tagName:'span',attrs:[{name:'data-ko',value:k}],namespaceURI:'http://www.w3.org/1999/xhtml',parentNode:n,childNodes:[first]};first.parentNode=span;n.childNodes[n.childNodes.indexOf(first)]=span}
  }
  k=''
 }
 if((tag==='dd'&&attr(n,'data-prop')==='来源')||has(n,'data-plate')||classes(n,'plate-title')||(tag==='li'&&classes(n.parentNode||{},'event-matches')))k=''
 if(k&&tag==='li'&&(n.childNodes||[]).some(c=>has(c,'data-ko')))k=''
 if(k&&tag==='p'&&n.parentNode?.childNodes){const siblings=n.parentNode.childNodes,following=siblings.slice(siblings.indexOf(n)+1).find(x=>x.tagName);if(attr(following||{},'lang')==='ko'&&norm(text(following))===norm(k))k=''}
 if(k){set(n,'data-ko',k);if(portal&&tag==='h2')set(n,'data-ko-inline','');}
 // A matched parent supplies the parallel line, so skip duplicate nested text.
 for(const c of n.childNodes||[]){
  if(k&&!['select','option','input','textarea'].includes(c.tagName))continue
  walk(c,{portal,today,title:context.title||/^h[1-6]$/.test(tag||'')})
 }
}
export function koreanHTML(html){
 const doc=parse(html);walk(doc);return serialize(doc)
}
export {tr as koreanText}
