import {commentMarkup} from './comments.mjs'
import {reactionMarkup} from './reactions.mjs'
import {localise,defaults as copyDefaults} from './copy.mjs'
import {scopes,buildReplayFrames,stoneFor} from './layers.mjs'
import {rules,baseCSS} from './canvas.mjs'
import {css} from './theme.mjs'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {widgetFeed} from './widgets.mjs'
import {koreanHTML,koreanText} from './ko.mjs'
const e=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const localGalleryCSS='[data-page=gallery] .r1{display:block!important;column-count:2;column-gap:10px;padding:4px}[data-page=gallery] .r1>.row{break-inside:avoid;overflow:visible;margin:0 0 10px;padding:0}[data-page=gallery] .r1>.row[hidden]{display:none!important}[data-page=gallery] .r1>.row>a{display:block;line-height:0}.local-gallery-image{display:block;margin-block:12px}:is([data-page=gallery] .r1,[data-section=gallery] [data-b=body]) img{display:block;width:100%;max-width:100%;height:auto;aspect-ratio:auto;object-fit:contain}[data-page=gallery] .r1>.row>a,[data-section=gallery] [data-b=body] :is(.local-gallery-image,figure){padding:4px;border-radius:8px;background:color-mix(in srgb,var(--paper,#fffdf5) 96%,white);border:1px solid color-mix(in srgb,var(--ink,#153e35) 14%,transparent);box-shadow:0 2px 6px rgb(21 62 53 / .16)}[data-section=gallery] [data-b=body] figure{margin:0 0 12px}:is([data-page=gallery] .r1,[data-section=gallery] [data-b=body]) img{border-radius:4px}[data-page=gallery] .r1>.row>a:focus-visible{outline:2px solid var(--ink);outline-offset:2px}'
const names=['新闻与报道','画廊','时间线'], files=['news','gallery','timeline'], dates=['发布日期','拍摄日期','事件日期']
export function render(items,repo,{copy,design,extras,events,localPreview=false,feedbackForm,replayRecords={}}){
 copy={...copyDefaults,...copy}
 const unset=new Set(['','未指定','未填写','待填写','未填','不详','未知','无','暂无','—','-','无关联赛事','未登记','미상','미지정','미작성','알 수 없음','unknown','unspecified'])
 const present=v=>v!=null&&!unset.has(String(v).trim().toLowerCase())
 const tokens=(values,separator=' · ')=>values.filter(present).map(e).join(separator)
 const displayTitle=m=>present(m.title)?m.title:(m.section==='画廊'?'图像档案':m.id)
 if(localPreview){
  for(const key of ['授权标签','授权输入提示','许可标签'])delete copy[key]
  for(const key of ['投稿隐私说明','条目投稿隐私说明','补充资料说明']){
   copy[key]=copy[key].replace(/或上传未(?:经)?授权(?:的)?文件|及授权情况/g,'')
  }
 }
 function formatted(k,v){
 const fmt=design.formats?.[k]
 if(!fmt||fmt.text!==v)return e(v)
 const clean=fmt.html.replace(/<span style="(?:\s*(?:font-family: (?:&quot;)?[\p{L}0-9 _-]+(?:&quot;)?|font-weight: 700|font-size: \d+px|font-style: italic|color: rgb\([0-9, ]+\));\s*)+">|<\/span>/gu,'')
 if(clean.includes('<'))throw Error('文字样式不支持，请清除格式再保存')
 return fmt.html
 }
 const field=k=>`<span data-copy="${k}" style="font:inherit;color:inherit;letter-spacing:inherit">${formatted(k,copy[k])}</span>`
 const tag=m=>!localPreview&&m.example?`<small>${field('示例标记')}</small>`:''
 const simplified=m=>!!m&&(/^(简体中文|简中|中文简体|zh-Hans|zh-CN)$/i.test(m.language)||m.language==='中文'&&/<h2[^>]*>原文[^<]*简体中文/.test(m.html||''))
 const translatedTitle=m=>typeof m.title_zh==='string'&&present(m.title_zh)?m.title_zh.trim():''
 const koTitle=m=>{if(!present(m.title))return m.section==='画廊'?'이미지 자료':'';const k=typeof m.title_ko==='string'&&present(m.title_ko)?m.title_ko.trim():localPreview&&m.koOriginal?koreanText(m.koOriginal).replace(/^\d{4}\s*/,''):koreanText(m.title);return k&&(k!==m.title||translatedTitle(m))?k:''}
 const foreignLang=m=>/\p{Script=Hangul}/u.test(m.title)?'ko':/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(m.title)?'ja':/^[\p{ASCII}]+$/u.test(m.title)?'en':m.language==='日语'?'ja':'zh-Hans'
 const titleAttrs=m=>(koTitle(m)?' data-ko="'+e(koTitle(m))+'"':'')+(translatedTitle(m)?' data-zh-title="'+e(translatedTitle(m))+'"':'')
 const titleBody=(m,editable=false)=>translatedTitle(m)?'<span class="foreign-original" lang="'+foreignLang(m)+'"'+(editable?' data-title':'')+'>'+formatted(m.id,m.title)+'</span>':editable&&present(m.title)?formatted(m.id,m.title):e(displayTitle(m))
 const link=m=>'<a '+(translatedTitle(m)?'class="foreign-report-title" ':'')+'data-simplified="'+simplified(m)+'" href="'+m.id+'.html"'+titleAttrs(m)+'>'+titleBody(m)+' '+tag(m)+'</a>'

 if(repo&&!/^[\w.-]+\/[\w.-]+$/.test(repo))throw Error('repository')
 const gh='https://github.com/'+repo
 // Only the local preview and the local ZIP get the approved respondent form.
 const feedback=localPreview&&typeof feedbackForm==='string'&&/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/.test(feedbackForm)?e(feedbackForm):''
 const feedbackTitle='匿名留言 / 익명 의견 / 匿名メッセージ'
 const contribution=m=>{
 if(feedback)return `<hr><h2>参与这条档案</h2><div class="contribute"><a class="btn" href="board.html">纠错与补充</a></div><p>${field('编号标签')} ${e(m.id)} · <span data-interface="zh">匿名留言</span><span data-interface="ko" lang="ko">익명 의견</span></p>`
 const path='entries/'+m.id+'.md'
 const query=new URLSearchParams({template:'correction.yml',entry:m.id,title:'['+m.id+'] 纠错与补充 · '+m.title})
 const issue=repo?gh+'/issues/new?'+query:'board.html?entry='+m.id
 const actions=repo?`<a href="${gh}/edit/main/${path}">提交修改稿</a><a href="${gh}/commits/main/${path}">修订历史</a>`:
 `<details><summary>提交修改稿</summary><p>本地预览 · 尚未连接 GitHub。连接后将打开 <code>${path}</code> 的在线编辑页。读者可在自己的副本中编辑，再提交 Pull Request 供维护者审核。</p></details><details><summary>修订历史</summary><p>连接后将显示 <code>${path}</code> 在主分支上的提交记录。本机试填不会生成修订记录。</p></details>`
 return `<hr><h2>参与这条档案</h2><div class="contribute"><a class="btn" href="${e(issue)}">纠错与补充</a>${actions}</div>
 <p id="local">${repo?'':field('本地投稿提示')}${field('编号标签')} ${m.id} · ${field('条目投稿说明')}</p>
 <p>GitHub 投稿需要账号。公开仓库会显示留言、署名和账号，请勿填写联系方式${localPreview?'':'或上传未授权文件'}。${repo?`<a href="${gh}/blob/main/CONTRIBUTING.md">投稿指南</a> · <a href="${gh}/issues?q=is%3Aissue+${m.id}">本条讨论</a>`:''}</p>`
 }
 for(const asset of ['style.css','filters.mjs','board.mjs','layers.mjs','player.html','player.js','p5.min.js','p5-licence.txt'])fs.copyFileSync('site/'+asset,'dist/'+asset)
 if(fs.existsSync('site/fonts/archive-serif.css'))fs.cpSync('site/fonts','dist/fonts',{recursive:true})
 fs.writeFileSync('dist/theme.css',css(JSON.parse(fs.readFileSync('site/theme.json','utf8'))))
 const styleVersion=createHash('sha256').update(fs.readFileSync('dist/style.css')).digest('hex').slice(0,10)
 const layersVersion=createHash('sha256').update(fs.readFileSync('dist/layers.mjs')).digest('hex').slice(0,10)
 const filtersVersion=createHash('sha256').update(fs.readFileSync('dist/filters.mjs')).digest('hex').slice(0,10)
 function page(file,title,blocks,kind=file){
 const tabTitle=file==='index'?'首页':file==='board'?(copy.留言板||title):(copy[file]||title)
 const tabSuffix='25125'
 const entry=items.find(m=>m.id===file)
 const section=entry?files[names.indexOf(entry.section)]:files.includes(file)?file:''
 const scenes=Object.fromEntries(scopes(file,section).filter(k=>design.scenes?.[k]).map(k=>[k,design.scenes[k]]))
 const all={brand:`<header data-b="brand"><a href="index.html">${field('馆名')}</a><span><a href="https://x.com/huoxiaqudeliyou" target="_blank" rel="noopener noreferrer" class="archive-contact">${field('页眉')}</a></span><div class="language-choice" role="group" aria-label="界面语言 / 언어"><button type="button" lang="zh-Hans" data-language="zh">中文</button><button type="button" lang="ko" data-language="ko" aria-label="切换至韩语 / 한국어">KR</button></div></header>`,
 ...(kind==='home'?{}:{menu:'<div class="menu" data-b="menu">'+names.map((n,i)=>'<a href="'+files[i]+'.html">'+field(files[i])+'</a>').join('')+'</div>'}),
 ...blocks,foot:`<footer data-b="foot">${field("页脚")}<a href="board.html">${field("留言板")}</a></footer>`}
 const body=Object.entries(all).map(([key,value])=>value.startsWith?.('<header data-b')||value.startsWith?.('<footer data-b')||value.startsWith?.('<div class="menu"')||value.startsWith?.('<a class="portal"')?value:`<section data-b="${key}" >${value.trim()}</section>`).join('')
 const pageHTML=localise(`<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><title>${e(tabTitle)} · ${e(tabSuffix)}</title><link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Cdefs%3E%3CclipPath%20id%3D%22b%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20rx%3D%223%22%2F%3E%3C%2FclipPath%3E%3C%2Fdefs%3E%3Cg%20clip-path%3D%22url(%23b)%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20fill%3D%22%23ebe5d5%22%2F%3E%3Cpath%20d%3D%22M0%201H32M0%2011H32M0%2021H32M0%2031H32M1%200V32M11%200V32M21%200V32M31%200V32%22%20fill%3D%22none%22%20stroke%3D%22%23625b4d%22%20stroke-width%3D%22.8%22%2F%3E%3Ccircle%20cx%3D%2211%22%20cy%3D%2211%22%20r%3D%224.6%22%20fill%3D%22%23171715%22%2F%3E%3Ccircle%20cx%3D%2221%22%20cy%3D%2221%22%20r%3D%224.15%22%20stroke%3D%22%23222%22%20stroke-width%3D%22.9%22%20fill%3D%22%23faf8ee%22%2F%3E%3Cpath%20d%3D%22M8.4%209.6Q9.6%207.7%2011%208%22%20fill%3D%22none%22%20stroke%3D%22%2374736c%22%20stroke-width%3D%22.65%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E"><link rel="stylesheet" href="style.css?v=${styleVersion}"><link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="fonts/archive-serif.css"><style>${baseCSS}${localPreview?localGalleryCSS:''}</style><style id="placement">${rules(design.pages[file])}</style><body data-page="${kind}" data-file="${file}" data-simplified="${simplified(entry)}" data-section="${section}" data-scenes="${e(JSON.stringify(scenes))}" data-ui="${e(JSON.stringify(copy))}"><script type="module" src="layers.mjs?v=${layersVersion}"></script>${body}${Object.entries(extras[file]||{}).map(([key,html])=>`<section data-extra data-b="${key}"><div data-write="${key}">${html}</div></section>`).join('')}</body></html>`,copy)
 fs.writeFileSync('dist/'+file+'.html',koreanHTML(pageHTML))
 }
 const timelineItem=m=>m.section==='时间线'||m.section==='新闻与报道'
 const todayEntries=items.filter(m=>timelineItem(m)&&/^\d{4}-\d{2}-\d{2}(?:$|[ T])/.test(m.date)).sort((a,b)=>a.date.localeCompare(b.date,'en')||a.id.localeCompare(b.id,'en'))
 const dayGroups=new Map()
 for(const item of todayEntries){
  const md=item.date.slice(5,10)
  if(!dayGroups.has(md))dayGroups.set(md,[])
  dayGroups.get(md).push(item)
 }
 const currentSummary=m=>String(m.timeline_note||'').trim()||String(m.html?.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1]||'').replace(/<[^>]+>/g,'').trim().slice(0,120)
 const currentMedia=m=>{
  const v=m.today_preview,p=m.today_preview_poster
  return typeof v==='string'&&typeof p==='string'&&/^GL-\d{4,}-[A-Za-z0-9_-]+\.mp4$/.test(v)&&/^GL-\d{4,}-[A-Za-z0-9_-]+\.jpe?g$/.test(p)&&fs.existsSync('dist/'+v)&&fs.existsSync('dist/'+p)?galleryVideo(p,v,m.title).replace('preload="metadata"','preload="none"'):''
 }
 const recentNews=todayEntries.filter(m=>m.section==='新闻与报道').reverse()
 fs.writeFileSync('dist/widgets.json',JSON.stringify(widgetFeed(items,{titleKo:koTitle,titleZh:m=>translatedTitle(m)||m.title,hasAsset:f=>fs.existsSync('dist/'+f)}),null,2)+'\n')

 const currentEvents=recentNews.length?'<section class="archive-current" data-current-archive hidden><h2>近期新闻</h2><ul>'+recentNews.map(m=>{const summary=currentSummary(m),media=currentMedia(m);return '<li class="'+(media?'current-with-media':'')+'" data-current-date="'+e(m.date.slice(0,10))+'" hidden><div class="current-copy"><h3>'+link(m)+'</h3><time class="recent-news-date" datetime="'+e(m.date.slice(0,10))+'">'+e(m.date.slice(0,10))+'</time>'+(summary?'<p class="current-summary">'+e(summary)+'</p>':'')+'</div>'+media+'</li>'}).join('')+'</ul></section>':''
 const todayArchive=dayGroups.size?'<div class="archive-today" data-sub="todayaxis" data-today-archive hidden><ul class="today-axis">'+[...dayGroups].sort(([a],[b])=>a.localeCompare(b,'en')).map(([md,group])=>'<li data-today-date="'+e(md)+'" hidden><div class="today-point" data-stone="'+stoneFor(group[0].id,group[0].type==='对局',group[0].timeline_note,replayRecords[group[0].id],group[0].status)+'"></div><time class="today-monthday">'+Number(md.slice(0,2))+'月'+Number(md.slice(3))+'日</time><ul class="today-events">'+group.map(m=>'<li data-today-priority="'+axisPriority(m)+'" data-today-id="'+e(m.id)+'">'+link({...m,koOriginal:m.title,title:m.title.startsWith(m.date.slice(0,4))?m.title.slice(4).replace(/^年?\s*/,'')||m.title:m.title})+'</li>').join('')+'</ul></li>').join('')+'<li data-today-empty data-today-state="today" hidden><div class="today-point" aria-hidden="true"></div><time class="today-monthday"><span data-interface="zh"></span><span data-interface="ko" hidden></span></time></li></ul></div>':''
 const localizedField=(zh,ko)=>'<span data-interface="zh">'+field(zh)+'</span><span data-interface="ko" lang="ko" hidden>'+field(ko)+'</span>'
 const unreadZh=m=>translatedTitle(m)||(!/[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(m.title)&&/\p{Script=Han}/u.test(m.title)?m.title:'')
 const unreadKo=m=>String(m.title_ko||koTitle(m)||(/\p{Script=Hangul}/u.test(m.title)?m.title:'')).trim()
 const unreadItems=items.filter(m=>m.section==='新闻与报道'&&!/^(赛场战报|古力抖音|视频索引)$/.test(m.type)&&!m.example)
 const unreadArchive=`<div class="home-reading-head"><h2>${localizedField('未读档案标题','未读档案标题韩')}</h2><button type="button" class="home-read-next" data-unread-next><span data-interface="zh">换一组</span><span data-interface="ko" lang="ko" hidden>다른 기록</span></button></div>
 <div class="home-unread-grid" data-unread-grid>${unreadItems.map(m=>`<article data-unread-card="${e(m.id)}" data-unread-zh="${unreadZh(m)?1:0}" data-unread-ko="${unreadKo(m)?1:0}" hidden><div class="home-card-meta">${present(m.date)?'<time>'+e(m.date)+'</time>':''}${present(m.type)?'<span data-interface="zh">'+e(m.type)+'</span><span data-interface="ko" lang="ko" hidden>'+e(koreanText(m.type)||m.type)+'</span>':''}</div><h3><a href="${e(m.id)}.html"><span data-interface="zh">${e(unreadZh(m))}</span><span data-interface="ko" lang="ko" hidden>${e(unreadKo(m))}</span></a></h3></article>`).join('')}</div>
 <p class="home-unread-empty" data-unread-empty hidden><span data-interface="zh">暂时没有未读档案。</span><span data-interface="ko" lang="ko" hidden>아직 읽지 않은 기록이 없습니다.</span></p>`
 const profileArchive=`<div class="home-reading-head"><h2>${localizedField('棋手小传标题','棋手小传标题韩')}</h2></div><div class="home-profile-grid">
 <article class="home-profile" data-person="gu"><div class="home-profile-seal" aria-hidden="true"><span data-interface="zh">古</span><span data-interface="ko" hidden>구</span></div><div><h3>${localizedField('古力姓名','古力姓名韩')}</h3><p class="home-profile-meta">${localizedField('古力生年','古力生年韩')}</p><p class="home-profile-copy">${localizedField('古力小传','古力小传韩')}</p><p class="home-profile-sources"><a href="https://wqwh.weiqi.org.cn/%E5%8F%A4%E5%8A%9B%EF%BC%8C%E6%A3%8B%E5%9D%9B%E5%85%AB%E5%86%A0%E7%8E%8B%E4%BC%A0%E5%A5%87/"><span data-interface="zh">中国围棋协会</span><span data-interface="ko" lang="ko" hidden>중국바둑협회</span></a> · <a href="https://qipai.people.com.cn/n/2014/0124/c374123-24219991.html"><span data-interface="zh">人民网</span><span data-interface="ko" lang="ko" hidden>인민망</span></a></p></div></article>
 <article class="home-profile" data-person="lee"><div class="home-profile-seal" aria-hidden="true"><span data-interface="zh">李</span><span data-interface="ko" hidden>이</span></div><div><h3>${localizedField('李世石姓名','李世石姓名韩')}</h3><p class="home-profile-meta">${localizedField('李世石生年','李世石生年韩')}</p><p class="home-profile-copy">${localizedField('李世石小传','李世石小传韩')}</p><p class="home-profile-sources"><a href="https://www.baduk.or.kr/record/player_view.asp?pkey=10000119"><span data-interface="zh">韩国棋院</span><span data-interface="ko" lang="ko" hidden>한국기원</span></a> · <a href="https://m.baduk.or.kr/news/B01_view.asp?news_no=3252"><span data-interface="zh">退役回顾</span><span data-interface="ko" lang="ko" hidden>은퇴 회고</span></a> · <a href="https://www.ttplus.cn/publish/app/data/2019/11/22/285356/os_news.html"><span data-interface="zh">体坛周报</span><span data-interface="ko" lang="ko" hidden>티탄스포츠</span></a></p></div></article>
 </div><p class="home-profile-record"><a href="timeline.html?type=%E5%AF%B9%E5%B1%80">${localizedField('古李交锋','古李交锋韩')}</a></p>`
 page('index','馆藏目录',{hero:`<div class="hero"><label data-sub="kicker">${field("题签")}</label><h1 data-sub="headline">${field("首页标题")}</h1><p data-sub="introline"${copy.简介?'':' hidden'}>${field("简介")}</p></div>${currentEvents}${todayArchive}`,
 ...Object.fromEntries(names.map((n,i)=>[files[i],`<a class="portal" data-b="${files[i]}" href="${files[i]}.html"><h2>${field(files[i])}</h2><span>${field(files[i]+"介绍")}</span></a>`])),unread:unreadArchive,profiles:profileArchive},'home')
 if(feedback)page('board','匿名留言板',{
 intro:`<h1>${field('留言板')}</h1>`,
 write:`<p data-interface="zh">可直接在下方填写，不收集姓名或邮箱。</p><p data-interface="ko" lang="ko">아래 양식에 바로 의견을 남길 수 있습니다. 이름과 이메일은 수집하지 않습니다.</p><p hidden lang="ja">下のフォームから直接送信できます。氏名やメールアドレスは収集しません。</p>
 <p><a href="${feedback}" target="_blank" rel="noopener noreferrer"><span data-interface="zh">打不开？在新窗口填写</span><span data-interface="ko" lang="ko">새 창에서 열기</span></a></p>
 <iframe title="${feedbackTitle}" src="${feedback}?embedded=true" referrerpolicy="no-referrer" style="display:block;width:100%;height:clamp(940px,160vh,1550px);border:0;background:#fff"></iframe>`})
 else page('board','纠错留言板',{
 intro:`<h1>${field('留言板')}</h1><p>${field('留言介绍')}</p><p>留言使用 GitHub Issues，需登录 GitHub。留言和账号公开可见，请勿填写联系方式${localPreview?'':'或上传未经授权的文件'}。维护者核对后才会修改正文。</p>`,
 write:`<h2>补充资料</h2><p>请提供条目编号、修改建议、出处、日期${localPreview?'':'及授权情况'}。</p>`+(repo?`<div class="contribute"><a class="btn" href="${gh}/issues/new?template=material.yml">提供新资料</a><a href="${gh}/issues/new?template=correction.yml">条目纠错</a><a href="${gh}/issues/new?template=message.yml">留言与网站建议</a></div><p><a href="${gh}/blob/main/CONTRIBUTING.md">如何提交完整译稿或修改稿</a></p>`:`<p class="warning">本地试填 · 不保存、不发送。请勿输入私人信息。</p>
 <form id="draft" autocomplete="off">
 <label>反馈类型<select name="kind"><option value="提供新资料">提供新资料</option><option value="条目纠错">条目纠错</option><option value="新增译本">新增译本</option><option value="留言与网站建议">留言与网站建议</option></select></label>
 <label>条目编号<input name="entry" value="新增" required></label>
 <label>日期<input name="date" placeholder="发生与发表日期或不详"></label>
 ${localPreview?'':'<label>授权情况<input name="rights" placeholder="不详仅索引"></label>'}
 <label>公开署名<input name="credit" placeholder="可填匿名"></label>
 <label>修改建议<textarea name="text" required></textarea></label>
 <label>资料出处<textarea name="source" placeholder="链接、页码或时间码"></textarea></label>
 <button type="submit" disabled>复制反馈草稿</button></form><p id="copyStatus" role="status"></p><script type="module" src="board.mjs"></script>`),
 history:'<h2>查看公开讨论</h2>'+(repo?`<a href="${gh}/issues?q=is%3Aissue+is%3Aopen">开放中的留言</a><a href="${gh}/issues?q=is%3Aissue+is%3Aclosed">已关闭的留言</a><a href="${gh}/pulls">审核中的修改稿</a>`:'绑定仓库后可前往 GitHub 查看开放和已关闭的留言。')})
 function axisPriority(m){return ['1','2','3'].includes(String(m.timeline_priority))?String(m.timeline_priority):m.section==='新闻与报道'?'3':'2'}
 function axisHeading(m){
 const parts=m.title.match(/^(.*?)\s*[·・]\s*(第\s*[0-9０-９一二三四五六七八九十百零〇]+\s*局)$/u)
 if(!parts||!parts[1])return link(m)
 return '<a href="'+m.id+'.html">'+e(parts[1])+'<br><span class="axis-round-title">'+e(parts[2].replace(/\s+/g,''))+'</span></a>'
 }
 const foxRecord=url=>{try{const p=new URL(url);return p.protocol==='https:'&&p.hostname==='h5.foxwq.com'&&p.pathname==='/yehunewshare/'&&/^\d+$/.test(p.searchParams.get('chessid')||'')}catch{return false}}
 const sinaRecord=url=>{try{const p=new URL(url);return ['https:','http:'].includes(p.protocol)&&p.hostname==='sinago.com'&&/^\/cgibo\/(?:\d+\/)?[^/]+\.sgf$/i.test(p.pathname)}catch{return false}}
 const hotRecord=url=>{try{const p=new URL(url);return ['https:','http:'].includes(p.protocol)&&p.hostname==='www.hotongo.com'&&p.pathname==='/matchviewer_html_2011.jsp'&&/^\d+$/.test(p.searchParams.get('id')||'')}catch{return false}}
 const japanRecord=url=>{try{const p=new URL(url);return p.protocol==='https:'&&p.hostname==='kifudepot.net'&&p.pathname==='/kifucontents.php'&&/^[\w+/=]+$/.test(p.searchParams.get('id')||'')}catch{return false}}
 const cwiRecord=url=>{try{const p=new URL(url);return p.protocol==='https:'&&p.hostname==='homepages.cwi.nl'&&(/^\/~aeb\/go\/games\/games\/[A-Za-z0-9]+\/\d+\/[A-Za-z0-9]+\.sgf$/.test(p.pathname)||/^\/~aeb\/go\/games\/games\/AlphaGo\/LeeSedol\/[1-5]\.sgf$/.test(p.pathname))}catch{return false}}
 const koreanRecord=url=>{try{const p=new URL(url);return p.protocol==='https:'&&p.hostname==='open.cyberoro.com'&&/^\/gibo\/(?:test|\d{6})\/[\w.()%-]+\.sgf$/i.test(p.pathname)}catch{return false}}
 const sourceName=url=>koreanRecord(url)?'韩国棋院':japanRecord(url)?'KifuDepot':cwiRecord(url)?'CWI':sinaRecord(url)?'弈秋棋谱库':hotRecord(url)?'弘通围棋':foxRecord(url)?'野狐围棋':'101 围棋'
 const recordLinks=m=>[...new Map(m.sources.filter(s=>/^https:\/\/www\.101weiqi\.com\/chessbook\/player\/[0-9]+\/[0-9]+\/$/.test(s.url)||foxRecord(s.url)||sinaRecord(s.url)||hotRecord(s.url)||japanRecord(s.url)||cwiRecord(s.url)||koreanRecord(s.url)).map(s=>[s.url,s])).values()]
 const localRecord=m=>{
  const data=replayRecords[m.id]
  if(!data||!recordLinks(m).some(s=>s.url===data.source))return null
  try{if(buildReplayFrames(data).length!==data.moves.length+1)return null;return data}catch{return null}
 }
 function dimensions(src){
  if(!/^[a-zA-Z0-9_.-]+\.(png|jpe?g)$/i.test(src)||!fs.existsSync('dist/'+src))return ''
  const data=fs.readFileSync('dist/'+src)
  const size=(w,h)=>w&&h?' width="'+w+'" height="'+h+'"':''
  if(data.length>24&&data.readUInt32BE(0)===0x89504e47)return size(data.readUInt32BE(16),data.readUInt32BE(20))
  for(let i=2;i+9<data.length&&data[i]===255;){
   const marker=data[i+1]
   if([192,193,194,195].includes(marker))return size(data.readUInt16BE(i+7),data.readUInt16BE(i+5))
   if(marker===218)break
   i+=2+data.readUInt16BE(i+2)
  }
  return ''
 }
 function galleryVideo(src,video,title){
  return '<video class="gallery-video" controls playsinline preload="metadata" poster="'+e(src)+'" src="'+e(video)+'" aria-label="'+e(title)+'"></video>'
 }
 function galleryCard(m){
  const url=m.id+'.html#photo-'+m.photoIndex
  const title=m.title==='待填写'?'查看图片组':m.title
  const video=m.galleryVideos?.[m.thumbnail]
  return video?'<div class="gallery-video-tile">'+galleryVideo(m.thumbnail,video,title)+'<a class="gallery-video-detail" href="'+e(url)+'">查看相册</a></div>':'<a href="'+e(url)+'" aria-label="'+e(title)+'"><img loading="lazy" decoding="async"'+dimensions(m.thumbnail)+' alt="" src="'+e(m.thumbnail)+'"></a>'
 }
 function axisEntry(m){
 const game=localRecord(m)
 const plate=game&&!game.partial&&game.moves.length?`<figure class="axis-photo plate"><a href="${m.id}.html#folio" data-plate="${e(JSON.stringify(game))}"><span class="replay-board-host"></span><span class="plate-title" data-caption-ko="${e(koTitle(m))}">${e(m.title)}</span></a></figure>`:''

 const remark=typeof m.timeline_note==='string'&&present(m.timeline_note)?m.timeline_note.trim():''
 return `<div class="axis-pair${plate||m.axisImage?' axis-has-photo':''}"><div class="axis-card">${present(m.date)?`<p class="axis-date">${e(m.date)}</p>`:''}<h2>${axisHeading(m)}</h2><p class="axis-note" data-write="axis-${m.id}" aria-label="时间轴备注">${e(remark)}</p></div>${plate}${m.axisImage?`<figure class="axis-photo"><a href="${m.id}.html" aria-label="${e(m.title)}"><img loading="lazy" decoding="async" src="${e(m.axisImage)}" alt=""></a></figure>`:''}</div>`
 }
 names.forEach((n,i)=>{
 const axis=i===2
 const list=items.filter(m=>axis?timelineItem(m):m.section===n).sort((a,b)=>a.date.localeCompare(b.date,'en')||a.round.localeCompare(b.round,'zh',{numeric:true})||a.id.localeCompare(b.id,'en'))
 const available=events.filter(event=>list.some(m=>m.eventId===event.id))
 const eventOptions=available.map(ev=>`<option value="${ev.id}">${e(ev.title)}</option>`).join('')
 const roundOptions=available.flatMap(ev=>ev.rounds.map(r=>`<option data-parent="${ev.id}" value="${r.id}">${e(r.title)}</option>`)).join('')
 const fields={type:'资料类型',year:i===0?'年份':dates[i]+' · 年份'}
 const val=(m,k)=>k==='year'?m.date.slice(0,4):m[k]
 const options=k=>[...new Set(list.map(m=>val(m,k)))].filter(present)
 const searchFields=m=>{
  const fields=[m.title,m.title_zh,m.title_ko,m.koOriginal,koreanText(m.title),m.date,m.type,koreanText(m.type),m.event,koreanText(m.event),m.round,koreanText(m.round),m.id,...(m.people||[]),...(m.people||[]).map(koreanText),...(m.sources||[]).flatMap(x=>{let aliases=[];try{if(new URL(x.url).hostname.replace(/^www\./,'')==='eweiqi.com')aliases=['弈城','弈城围棋网','eweiqi','이청 바둑']}catch{}return [x.label,...aliases]})]
  const body=String(m.html||'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|lt|gt|quot|#\d+);/g,' ')
  return ' data-search-keys="'+e(fields.filter(Boolean).join('\n'))+'" data-search-body="'+e(body)+'"'
 }
 const searchControl='<label class="news-search"><span data-interface="zh">搜索新闻</span><span data-interface="ko" lang="ko" hidden>뉴스 검색</span><input type="search" name="q" maxlength="100" autocomplete="off" placeholder="标题、人物、关键词、日期…" data-placeholder-ko="제목, 인물, 키워드, 날짜…" enterkeyhint="search"></label>'
 const mediaKind=m=>/^(古力抖音|视频索引)$/.test(m.type)?'video':'text'

 // News cards: take a genuine existing introductory paragraph, never invent a summary.
 const posterText=html=>String(html||'').replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]*>/g,'').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ').trim()
 function posterSummary(m,lang){
  const groups=String(m.html||'').split(/(?=<h2\b)/i), candidates=[]
  for(const group of groups){
   const heading=posterText(group.match(/^<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1]||'')
   if(/注释|주석|来源|출처|相关条目|관련 항목|图注|사진 설명|附图|附件|资料索引|编者注|영상|拍摄/i.test(heading))continue
   const plainGroup=group.replace(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/gi,'')
   for(const p of plainGroup.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)){
    const intro=p[1].match(/<em\b[^>]*>([\s\S]*?)<\/em>/i)?.[1]
    const value=posterText(intro||p[1]);if(value.length<18||/^(原文链接|原报道署名|原文出处|来源[:：]|出处[:：]|署名[:：]|原文作者|기사 원문|원문 출처|출처[:：]|저자[:：]|原文日期|日期[:：]|https?:\/\/)/i.test(value))continue
    const han=(value.match(/\p{Script=Han}/gu)||[]).length,hangul=(value.match(/\p{Script=Hangul}/gu)||[]).length;
    if(lang==='ko'?hangul<5||hangul<han:han<5||han<hangul)continue
    const score=(/<em\b/i.test(p[1])?8:0)+(/全文摘要|전체 요약|概要|내용 요약|摘要|요약|译文|번역/i.test(heading)?4:0)
    candidates.push({value,score})
   }
  }
  candidates.sort((a,b)=>b.score-a.score)
  let value=lang==='zh'&&typeof m.timeline_note==='string'&&m.timeline_note.trim()&&/\p{Script=Han}/u.test(m.timeline_note)?m.timeline_note.trim():candidates[0]?.value|| (lang==='ko'?koTitle(m):translatedTitle(m)||m.title)
  value=String(value||m.title||m.id).trim()
  const max=lang==='ko'?125:85,chars=Array.from(value)
  if(chars.length>max){const prefix=chars.slice(0,max).join(''),cut=Math.max(prefix.lastIndexOf('。'),prefix.lastIndexOf('！'),prefix.lastIndexOf('？'),prefix.lastIndexOf('. '),prefix.lastIndexOf('，'),prefix.lastIndexOf('；'))
   value=(cut>=max*.6?prefix.slice(0,cut+1):prefix)+'…'
  }
  return value
 }
 function newsPoster(m){
  const zh=posterSummary(m,'zh'),ko=posterSummary(m,'ko')
  const tone=['paper','sage','wheat','mist'][Number(m.id.slice(-4))%4]||'paper'
  return '<article class="news-poster-card"><a class="news-poster-cover tone-'+tone+'" href="'+e(m.id)+'.html" aria-label="'+e(displayTitle(m))+'"><div class="news-poster-copy"><span lang="zh-Hans" data-interface="zh">'+e(zh)+'</span><span lang="ko" data-interface="ko" hidden>'+e(ko)+'</span></div></a><div class="news-poster-info"><h2>'+link(m)+'</h2><div class="news-poster-bottom">'+reactionMarkup(m)+'</div></div></article>'
 }
 const rowMeta=m=>{
  const label=tokens([m.date,m.type]), detail=tokens([...new Set([m.event,m.round])],'　')
  return (label?`<label>${label}</label>`:'')+`<h2>${link(m)}</h2>`+(detail?`<span>${detail.replace(/第\s*(\d+)\s*局/g, "第 $1 局")}</span>`:'')
 }
 page(files[i],n,{heading:`<h1>${field(files[i])}</h1>`,summary:`<p>${field(files[i]+"说明")}</p>`,filters:`
 <form>${i===0?searchControl:''}<label>赛事<select name="event"><option value="">全部</option>${eventOptions}</select></label>
 <label>局次<select name="round" disabled><option value="">先选择赛事</option>${roundOptions}</select></label>
 ${Object.entries(fields).map(([k,l])=>`<label>${l}<select name="${k}">${i===0&&k==='type'?'<option value="text-only">仅文字</option><option value="all" selected>全部</option>':'<option value="">全部</option>'}${options(k).map(x=>`<option>${e(x)}</option>`).join('')}</select></label>`).join('')}
 ${i===2?'<label>时间顺序<select name="order"><option value="">正序</option><option value="desc">倒序</option></select></label>':''}<button type="reset">清除筛选</button></form>`,count:'<p role="status"></p>',list:`
 <section class="rows r${i}${axis?' archive-axis':''}"${axis?' aria-label="按日期排列的事件时间轴"':''}>${(i===1?list.flatMap(m=>(m.galleryImages||[]).map(src=>({...m,thumbnail:src,photoIndex:m.galleryImages.indexOf(src)}))):list).map(m=>`<div class="row" data-simplified="${simplified(m)}"${axis?` data-axis-id="${m.id}" data-stone="${stoneFor(m.id,m.type==='对局',m.timeline_note,replayRecords[m.id],m.status)}" data-axis-priority="${axisPriority(m)}"`:''} data-event="${m.eventId}" data-round="${m.roundRefs.map(r=>r.id).join(' ')}" data-day="${m.date}"${i===0?searchFields(m)+' data-media="'+mediaKind(m)+'"':''} ${Object.keys(fields).map(k=>'data-'+k+'="'+e(val(m,k))+'"').join(' ')}>
 ${axis?axisEntry(m):i===1?galleryCard(m):newsPoster(m)}</div>`).join('')}</section>${axis&&!list.length?'<p class="axis-empty">时间轴还没有事件。在 Obsidian 写一篇时间线笔记并保存，就会按发生日期排在这里。</p>':''}<script type="module" src="filters.mjs?v=${filtersVersion}"></script>`})
 })

 const isMatch=m=>m.section==='时间线'&&m.type==='对局'
 const eventPage=ev=>'EV-'+ev.replace(/^EV-/,'')+'.html'
 const gameOrder=(a,b)=>a.date.localeCompare(b.date,'en')||((a.round==='原局'?0:a.round==='加赛'?1:2)-(b.round==='原局'?0:b.round==='加赛'?1:2))||a.round.localeCompare(b.round,'zh',{numeric:true})
 function matchRecord(m,showHeading=true){
  const links=recordLinks(m),data=localRecord(m)
  const heading=showHeading?'<h2>棋谱</h2>':''
  if(!links.length)return heading+'<p>这局暂未找到可逐手复盘的完整棋谱。</p>'
  // Keep the actual replay source first, then other distinct URLs. Only the
  // compact replay-source row uses site names; the archive sources stay bare.
  const orderedLinks=data?[...links.filter(s=>s.url===data.source),...links.filter(s=>s.url!==data.source)]:links
  const totals=new Map(),seen=new Map()
  for(const s of orderedLinks){const name=sourceName(s.url);totals.set(name,(totals.get(name)||0)+1)}
  const originalLinks=orderedLinks.map(s=>{
   const name=sourceName(s.url),number=(seen.get(name)||0)+1
   seen.set(name,number)
   const label=totals.get(name)>1?name+'（'+number+'）':name
   return '<a data-record-source href="'+e(s.url)+'" target="_blank" rel="noopener noreferrer">'+e(label)+'</a>'
  }).join(' · ')
  if(data)return heading+'<div class="archive-replay" id="folio'+(showHeading?'':'-'+m.id)+'" data-replay="'+e(JSON.stringify(data))+'"><div class="replay-board-host"></div><div class="replay-toolbar"></div><p class="replay-count" aria-live="off"></p></div>'+(data.partial?'<p class="replay-warning">'+sourceName(data.source)+' 原站目前仅记录 '+data.moves.length+' 手，非完整棋谱。'+(data.expectedMoves?' 野狐同期报道记载全局 '+data.expectedMoves+' 手。':'')+'</p>':'')+'<p class="record-source">棋谱来源：'+originalLinks+'</p><p class="record-copyright">棋谱及解说版权归原权利人所有；此处仅按原始着法复盘。</p>'
  return heading+'<p class="record-source">本地棋步尚未核实；'+originalLinks+'</p><p class="record-copyright"><small>棋谱及解说版权归原权利人所有，本站仅嵌入展示。</small></p><iframe class="match-record" title="101 围棋棋谱" sandbox="allow-scripts allow-same-origin" loading="lazy" referrerpolicy="no-referrer" src="'+e(links[0].url)+'"></iframe>'
 }
 const linked=(assigned,section,heading)=>{
   const entries=assigned.filter(m=>m.section===section).sort((a,b)=>a.date.localeCompare(b.date,'en'))
   return '<h2>'+heading+'</h2>'+(entries.length?'<ul>'+entries.map(m=>'<li>'+link(m)+(present(m.date)?' · '+e(m.date):'')+'</li>').join('')+'</ul>':'<p>暂无关联条目</p>')
  }
 // Only rendered notes and registered events are eligible; no private or missing targets.
 const graphEntry=m=>({id:m.id,zh:translatedTitle(m)||displayTitle(m),ko:koTitle(m)||displayTitle(m),kind:m.section==='画廊'?'gallery':m.section==='时间线'?'timeline':'news',href:m.id+'.html'})
 const graphEvent=ev=>({id:ev.id,zh:ev.title,ko:koreanText(ev.title)||ev.title,kind:'event',href:localPreview?ev.id+'.html':'timeline.html?event='+encodeURIComponent(ev.id)})
 function graphPanel(root,neighbours,edges){
  const nodes=[root,...new Map(neighbours.filter(n=>n.id!==root.id).map(n=>[n.id,n])).values()]
  const ids=new Set(nodes.map(n=>n.id))
  const safeEdges=[...new Map(edges.filter(([a,b])=>a!==b&&ids.has(a)&&ids.has(b)).map(([a,b])=>[[a,b].sort().join('|'),[a,b]])).values()]
  return '<details class="entry-graph" data-graph="'+e(JSON.stringify({root:root.id,nodes,edges:safeEdges}))+'"><summary><span data-interface="zh">关联图谱</span><span data-interface="ko" lang="ko" hidden>연결 관계도</span><span class="graph-count">'+(nodes.length-1)+'</span></summary><div class="graph-host"></div></details>'
 }
 function graphForEntry(m){
  const root=graphEntry(m), nodes=[], edges=[]
  const direct=items.filter(t=>t.id!==m.id&&(m.related.includes(t.id)||t.related.includes(m.id)))
  for(const t of direct){nodes.push(graphEntry(t));edges.push([m.id,t.id])}
  const ev=events.find(v=>v.id===m.eventId)
  if(ev){
   nodes.push(graphEvent(ev));edges.push([m.id,ev.id])
   const rounds=new Set(m.roundRefs.map(r=>r.id))
   for(const r of m.roundRefs){
    nodes.push({id:r.id,zh:r.title,ko:koreanText(r.title)||r.title,kind:'round',href:'timeline.html?event='+encodeURIComponent(ev.id)+'&round='+encodeURIComponent(r.id)})
    edges.push([m.id,r.id],[ev.id,r.id])
   }
   // Only related entries from the same registered event/round, not apparent similarities.
   for(const t of items.filter(t=>t.id!==m.id&&(t.eventId===ev.id||ev.entryLinks?.includes(t.id))&&(!rounds.size||!t.roundRefs.length||t.roundRefs.some(r=>rounds.has(r.id))))){
    nodes.push(graphEntry(t));edges.push([ev.id,t.id])
    for(const r of t.roundRefs)if(rounds.has(r.id))edges.push([r.id,t.id])
   }
  }
  const neighbours=new Set(nodes.map(n=>n.id))
  for(const t of items)if(neighbours.has(t.id))for(const id of t.related)if(neighbours.has(id))edges.push([t.id,id])
  return graphPanel(root,nodes,edges)
 }
 function graphForEvent(ev){
  const root=graphEvent(ev),nodes=[],edges=[]
  for(const r of ev.rounds){nodes.push({id:r.id,zh:r.title,ko:koreanText(r.title)||r.title,kind:'round',href:'timeline.html?event='+encodeURIComponent(ev.id)+'&round='+encodeURIComponent(r.id)});edges.push([ev.id,r.id])}
  for(const t of items.filter(t=>t.eventId===ev.id||ev.entryLinks?.includes(t.id))){
   nodes.push(graphEntry(t));edges.push([ev.id,t.id]);for(const r of t.roundRefs)edges.push([r.id,t.id])
  }
  return graphPanel(root,nodes,edges)
 }
 if(localPreview)for(const ev of events){
  const matches=items.filter(m=>isMatch(m)&&m.eventId===ev.id).sort(gameOrder)
  const assigned=items.filter(m=>m.eventId===ev.id||ev.entryLinks?.includes(m.id))
  page(ev.id,ev.title,{
   back:'<a class="archive-back" href="timeline.html?event='+ev.id+'"><span class="archive-back-arrow" aria-hidden="true">←</span> 返回时间线</a>',
   heading:'<h1>'+e(ev.title)+'</h1>'+graphForEvent(ev),
   ...(matches.length?{record:matches.length===1?matchRecord(matches[0]):'<h2>棋谱</h2>'+matches.map((m,i)=>'<details class="event-record"'+(i===matches.findIndex(x=>recordLinks(x).length)?' open':'')+'><summary>'+e(m.round)+' · '+e(m.date)+'</summary>'+matchRecord(m,false)+'</details>').join('')}:{}),
   body:'<h2>局次与赛果</h2>'+(matches.length?'<ul class="event-matches">'+matches.map(m=>'<li><time datetime="'+e(m.date)+'">'+e(m.date)+'</time> · <a href="'+m.id+'.html">'+e(matches.length===1?'查看本局':m.round)+'</a>'+(present(m.timeline_note)?' · <span>'+e(m.timeline_note)+'</span>':'')+'</li>').join('')+'</ul>':'<p>暂无已录入的对局</p>'),
   relatedNews:linked(assigned,'新闻与报道','关联新闻'),
   relatedGallery:linked(assigned,'画廊','关联画廊条目')
  },'event')
 }
 const entryOrder=(a,b)=>a.date.localeCompare(b.date,'en')||a.round.localeCompare(b.round,'zh',{numeric:true})||a.id.localeCompare(b.id,'en')
 const entryLists=new Map(names.map(n=>[n,items.filter(m=>m.section===n).sort(entryOrder)]))
 function entryPager(m){
  const list=entryLists.get(m.section)||[],at=list.indexOf(m)
  if(at<0||list.length<2)return ''
  const button=(item,previous)=>{
   if(!item)return '<span class="entry-pager-empty" aria-hidden="true"></span>'
   const zh=previous?'上一条':'下一条',ko=previous?'이전':'다음',dir=previous?'prev':'next'
   const titleZh=translatedTitle(item)||displayTitle(item),titleKo=koTitle(item)||displayTitle(item)
   return `<a class="entry-page-link entry-page-${dir}" rel="${dir}" href="${item.id}.html" title="${e(titleZh)}"><span class="entry-pager-arrow" aria-hidden="true">${previous?'‹':'›'}</span><span class="entry-pager-label"><span data-interface="zh">${zh}</span><span data-interface="ko" lang="ko" hidden>${ko}</span></span><span class="entry-pager-title"><span data-interface="zh">${e(titleZh)}</span><span data-interface="ko" lang="ko" hidden>${e(titleKo)}</span></span></a>`
  }
  return '<nav class="entry-pager" aria-label="相邻条目 / 이전·다음 자료">'+button(list[at-1],true)+button(list[at+1],false)+'</nav>'
 }
 for(const m of items){
 const i=names.indexOf(m.section)
 const related=items.filter(t=>m.related.includes(t.id)||t.related.includes(m.id))
 const conciseStatus=['有来源','未核实','已核实'].includes(m.status)?m.status:m.status==='没核实'?'未核实':['已核对','原帖未找到 · 同期原始报道已核对'].includes(m.status)?'已核实':m.sources.some(s=>/^https?:\/\//.test(s.url||''))?'有来源':'未核实'
 const fields={[dates[i]]:m.date+'（'+m.precision+'）',赛事:m.event,局次:m.round,人物:m.people.join('、'),资料类型:m.type,原文语言:m.language,...(localPreview?{来源:m.sources.some(s=>/^https?:\/\//.test(s.url||''))?'sources':''}:{核实状态:conciseStatus,使用许可:m.licence}),贡献署名:m.credit}
 fields[dates[i]]=present(m.date)?m.date+(present(m.precision)?'（'+m.precision+'）':''):''
 fields.人物=m.people.filter(present).join('、')
 const matchDetail=isMatch(m)
 const explicit=new Set(related.map(t=>t.id))
 const homeEvent=matchDetail?events.find(ev=>ev.id===m.eventId):null
 const matchRounds=new Set(m.roundRefs.map(r=>r.id))
 const relatedMedia=matchDetail?items.filter(t=>{
  if(t.section!=='新闻与报道'&&t.section!=='画廊')return false
  if(explicit.has(t.id))return true
  if(!homeEvent||(t.eventId!==homeEvent.id&&!homeEvent.entryLinks?.includes(t.id)))return false
  return !t.roundRefs.length||t.roundRefs.some(r=>matchRounds.has(r.id))
 }):[]
 const remaining=matchDetail?related.filter(t=>t.section!=='新闻与报道'&&t.section!=='画廊'):related
 const matchRelated=matchDetail?linked(relatedMedia,'新闻与报道','关联新闻')+linked(relatedMedia,'画廊','关联画廊条目'):''
 const eventURL=files[i]+'.html?event='+m.eventId
 const metadata=(k,v)=>{
  if(k==='赛事'&&m.eventId!=='unknown')return `<a href="${localPreview?eventPage(m.eventId):eventURL}">${e(v)}</a>`
  if(k==='局次'&&m.roundRefs.length)return m.roundRefs.map(r=>`<a href="${eventURL}&amp;round=${r.id}">${e(r.title)}</a>`).join('、')
  if(k==='来源'){
   const links=[...new Map(m.sources.filter(s=>present(s.url)&&/^https?:\/\//.test(s.url)).map(s=>[s.url,s])).values()]
   const counts=new Map(),seen=new Map()
   links.forEach(s=>{const name=siteName(s.url);counts.set(name,(counts.get(name)||0)+1)})
   return links.map(s=>{const name=siteName(s.url),n=(seen.get(name)||0)+1;seen.set(name,n);const suffix=counts.get(name)>1?' '+n:'';return `<a href="${e(s.url)}" class="meta-source-link"${koreanText(name)?' data-ko="'+e(koreanText(name)+suffix)+'"':''}>${e(name+suffix)}</a>`}).join('、')
  }
  return e(v)
 }

 const siteName=url=>{
  const domain=new URL(url).hostname.replace(/^www\./,'')
  return recordLinks(m).some(l=>l.url===url)?sourceName(url):({'eweiqi.com':'弈城围棋网','bilibili.com':'哔哩哔哩','weibo.com':'微博','douyin.com':'抖音','v.douyin.com':'抖音','sports.sina.cn':'新浪体育','sports.sina.com.cn':'新浪体育','sports.sohu.com':'搜狐体育','sports.cctv.com':'央视体育','news.txwq.qq.com':'腾讯围棋','foxwq.com':'野狐围棋','news.tygem.com':'Tygem','class101.net':'CLASS101','photo.sina.cn':'新浪体育','slide.sports.sina.com.cn':'新浪体育','m.tygem.com':'Tygem','tygem.game.naver.com':'Tygem','nihonkiin.or.jp':'日本棋院','archive.nihonkiin.or.jp':'日本棋院存档','baduk.lg.co.kr':'LG杯官网','open.cyberoro.com':'CyberOro','cyberoro.com':'CyberOro','xportsnews.com':'Xports News','sportschosun.com':'Sports Chosun','yna.co.kr':'韩联社','h5.foxwq.com':'野狐围棋','info.archives.global.fujitsu':'富士通档案','baduk.hangame.com':'Hangame 围棋','m.bjnews.com.cn':'新京报','shaotianxiang.com':'邵天祥网站'}[domain]||domain)
 }
 const metaRows=Object.entries(fields).filter(([,v])=>present(v)).map(([k,v])=>`<div><dt>${k}</dt><dd data-prop="${k}">${metadata(k,v)}</dd></div>`).join('')
 const sourceRows=m.sources.filter(s=>present(s.url)&&/^https?:\/\//.test(s.url)).map(s=>`<p class="bare-source"><a href="${e(s.url)}">${e(siteName(s.url))}</a></p>`).join('')
 if(matchDetail)m.html=m.html.replace(/(<h2\b[^>]*>)事件经过(<\/h2>)/,'$1赛果$2')
 if(m.galleryVideos){
  m.html=m.html.replace(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g,(tag,src)=>m.galleryVideos[src]?galleryVideo(src,m.galleryVideos[src],m.title):tag)
 }
 // Distinguish the two principal editorial sections from ordinary green subheadings.
 if(m.section==='新闻与报道')m.html=m.html.replace(/<strong>([^<>]{1,80})<\/strong>/g,(tag,label)=>{
  const text=label.trim()
  const principal=/^(?:全文摘要|(?:[中英韩日]文|韩语|英语|日语)?原文节选(?:译文)?|节选译文|资料摘记与原文节选|전체(?: 내용)? 요약|전문 요약|(?:(?:영어|한국어|중국어|일본어) )?원문 발췌(?: 번역)?|발췌 번역|자료 정리 및 원문 발췌 번역)(?:\s*[（(][^）)]+[）)])?$/.test(text)
  return principal?'<strong class="archive-major-heading">'+label+'</strong>':tag
 })
 const parts=m.html.split(/(?=<h2[^>]*>(?:原文|원문|翻译|译文|한국어 번역|編者注|编者注|资料索引|关联条目|附图))/)
 const dual=parts.some(x=>/^<h2[^>]*>(?:原文|원문)/.test(x))&&parts.some(x=>/^<h2[^>]*>(翻译|译文|한국어 번역)/.test(x))
 const prose=dual?{body:'',original:'',translation:'',notes:''}:{body:''}
 const series=dual&&(m.translation_layout||parts.filter(x=>/^<h2[^>]*>(翻译|译文|한국어 번역)/.test(x)).length>1)
 let n=0,columns=[]
 for(const part of (dual?parts:[m.html])){
 if(!part.trim())continue
 const k=!dual?'body':/^<h2[^>]*>(?:原文|원문)/.test(part)?'original':/^<h2[^>]*>(翻译|译文|한국어 번역)/.test(part)?'translation':/^<h2[^>]*>(編者注|编者注|关联条目)/.test(part)?'notes':/^<h2[^>]*>资料索引/.test(part)?'index':'body'
 const group=series&&(k==='original'||k==='translation')
 const code=group?'version'+n++:k
 const partHeading=part.split('</h2>')[0]
 const lang=/韩语|韓語|韩文|韓文|한국어/.test(partHeading)||(k==='original'&&/韩|韓/.test(m.language))?'ko':/日语|日文|日本語/.test(partHeading)||(k==='original'&&/日语|日文/.test(m.language))?'ja':'zh-Hans'
 const html=`<div data-part="${k}" lang="${lang}" data-write="${code}">${part}</div>`
 if(group)columns.push(html)
 else if(k==='index')prose.notes+=html
 else prose[k]+=html
 }
 if(series){
 const count=m.translation_layout==='上下'?1:Math.min(columns.length,3)
 prose.original=`<div class="versions" style="--versions:${count}">${columns.join('')}</div>`
 delete prose.translation
 }
 page(m.id,displayTitle(m),{back:`<div class="archive-back-row"><a class="archive-back" href="${files[i]}.html"><span class="archive-back-arrow" aria-hidden="true">←</span> 返回${field(files[i])}</a><span class="archive-entry-id">${m.id}</span>${tag(m)}</div>`,heading:`<h1${translatedTitle(m)?' class="foreign-report-title"':' data-title'}${titleAttrs(m)}>${titleBody(m,true)}</h1>
 ${reactionMarkup(m,true)}
 ${m.example?'<p class="warning">示例条目，仅演示归档格式，不作史料引用。</p>':''}
 ${graphForEntry(m)}`,...(metaRows||!localPreview||matchDetail?{meta:`${metaRows?`<dl>${metaRows}</dl>`:''}${matchDetail?`<div data-b="record" class="detail-record">${matchRecord(m)}</div>`:''}`}:{}),...prose,body:`
 ${i===1?(m.galleryImages||[]).filter(src=>!m.html.includes('src="'+src+'"')&&!m.html.includes('poster="'+src+'"')).map(src=>`<figure><img loading="lazy" src="${e(src)}" alt="${e(m.title)}"></figure>`).join(''):''}
 ${m.previewWarning?'<p>'+e(m.previewWarning)+'</p>':prose.body}`,...(sourceRows||!localPreview?{sources:`<h2>来源与日期说法</h2>
 ${sourceRows||'暂无可核对的来源'}
 `}:{}),...(matchDetail||remaining.length||!localPreview?{related:`${matchRelated}${remaining.length||!localPreview?'<h2>相关条目与反向链接</h2>'+(remaining.map(t=>'<p>'+link(t)+'</p>').join('')||'暂无'):''}
 `}:{}),feedback:commentMarkup(m)+contribution(m),entrynav:entryPager(m)},dual?'parallel':'article')
 }
}
