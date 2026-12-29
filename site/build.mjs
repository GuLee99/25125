import {commentBuild} from './comments.mjs'
import {reactionBuild} from './reactions.mjs'
import {pushBuild} from './push-build.mjs'
import {verifyScenes} from './layers.mjs'
import {galleryImageNames,localGalleryVideos} from './gallery-media.mjs'
import {attachmentRefs,attachmentResolver} from './attachments.mjs'
import {catalogue} from './relations.mjs'
import {blocks,asset,prepare} from './canvas.mjs'
import {eventFields,sourceFields} from "./event.mjs"
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {render} from './render.mjs'
const q=process.env.Q, require=createRequire(q+'/package.json'), yaml=require('js-yaml')
const read=p=>{if(!fs.lstatSync(p).isFile())throw Error(p);return fs.readFileSync(p,'utf8')}
const write=fs.writeFileSync, manifest=JSON.parse(read('approved.json'))
const input=q+'/selected', raw=q+'/rendered'
for(const dir of [input,raw,'dist']){
 fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir)
}
const localPreview=process.env.ARCHIVE_LOCAL==='1'
const mediaRoot=process.env.ARCHIVE_MEDIA_ROOT||'media'
const resolveAttachment=localPreview?attachmentResolver(mediaRoot):()=>null
function localAttachments(m,body,id){
 return Object.fromEntries(attachmentRefs(body,m).flatMap(ref=>{
  const url=resolveAttachment(ref,id)
  return url?[[ref,url]]:[]
 }))
}
const listed=manifest.entries
if((!listed.length&&!localPreview)||new Set(listed).size!==listed.length||listed.some(id=>!/^GL-\d{4,}$/.test(id)))throw Error('检查清单')
const removed=new Set()
const published=localPreview?listed.filter(id=>{
 try{fs.lstatSync('entries/'+id+'.md');return true}catch(e){if(e.code!=='ENOENT')throw e;removed.add(id);return false}
}):listed
const editorDrafts=localPreview&&process.env.ARCHIVE_EDITOR_DRAFTS?JSON.parse(read(process.env.ARCHIVE_EDITOR_DRAFTS)):[]
const drafts=new Set(editorDrafts.filter(id=>/^GL-\d{4,}$/.test(id)))
const ids=[...new Set([...published,...drafts])]
for(const name of ['entries','media'])if(fs.existsSync(name)&&fs.lstatSync(name).isSymbolicLink())throw Error(name)
const design=JSON.parse(read('site/canvas.json')),pictures={},jobs=[]
const privatePath=process.env.ARCHIVE_LOCAL_DATA||'../本地预览/配置.json'
const pending=process.env.ARCHIVE_LOCAL==='1'&&fs.existsSync(privatePath)?JSON.parse(read(privatePath)):{}
Object.assign(design.images,pending.images||{})
if(pending.scenes)design.scenes=pending.scenes
const extras=blocks(pending.modules||read('site/modules.md'))
verifyScenes(design.scenes||{},design.images)
const copy=yaml.load(read('site/copy.md').split(/^---\s*$/m)[1],{schema:yaml.JSON_SCHEMA})
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
for(const [file,info] of Object.entries(design.images)){
 if(!asset(file)||(!localPreview&&!info.licence?.trim())||!info.caption?.trim()||(info.url!=='不详'&&!/^https?:\/\//.test(info.url))||!info.date||(!info.previewOnly&&(!manifest.media.includes(file)||!fs.lstatSync('media/'+file).isFile())))throw Error('图片信息无效，未知字段请填写不详')
 pictures[file]=`<figure data-file="${file}"><img src="${file}" alt="${esc(info.caption)}"><figcaption>${esc(info.caption)} · ${esc(info.date)} · ${info.url==='不详'?'来源不详':`<a href="${esc(info.url)}">来源</a>`}${localPreview?'':' · '+esc(info.licence)}</figcaption></figure>`
 if(info.previewOnly){if(process.env.ARCHIVE_LOCAL!=='1')throw Error('本地素材不能进入公开构建');fs.writeFileSync('dist/'+file,Buffer.from(info.data.split(',')[1],'base64'))}else fs.copyFileSync('media/'+file,'dist/'+file)
}
// Merge adjacent image-only paragraphs without rearranging prose or captions.
function groupArticleImages(html){
 const span='<span[^>]*class="[^"]*local-attachment-image[^"]*"[^>]*>\\s*<img\\b[^>]*>\\s*</span>'
 const paragraph='<p(?:\\s[^>]*)?>\\s*(?:'+span+'\\s*(?:<br\\s*\\/?\\s*>\\s*)?)+</p>\\s*'
 return html.replace(new RegExp('(?:'+paragraph+')+','g'),group=>{
  const images=group.match(new RegExp(span,'g'))||[]
  if(images.length<2)return group
  return '<div class="article-image-row">'+images.join('\n')+'</div>\n'
 })
}

function add(id,text,related,done,section,attachments){
 const job=prepare(text,ids,pictures,related,value=>reference(value,section),removed,localPreview,attachments)
 write(input+'/'+id+'.md',job.markdown+'\n')
 jobs.push(()=>{const html=job.finish(read(raw+'/'+id+'.html'));done(section==='新闻与报道'?groupArticleImages(html):html)})
}
const {events,resolve,reference}=catalogue(text=>yaml.load(text,{schema:yaml.JSON_SCHEMA}),{localPreview})
for(const [page,row] of Object.entries(extras))for(const [key,md] of Object.entries(row))add('extra'+jobs.length,md,[],html=>row[key]=html)
const items=ids.flatMap(id=>{
 if(!/^GL-\d{4,}$/.test(id))throw Error(id)
 const file='entries/'+id+'.md'
 const parts=read(file).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
 if(!parts&&drafts.has(id))return []
 if(!parts)throw Error(file+'：找不到完整的笔记属性区（两条 ---）。')
 const [,front,body]=parts
 let m
 try{m=yaml.load(front,{schema:yaml.JSON_SCHEMA})}
 catch(e){if(drafts.has(id))return [];throw Error(file+'：笔记属性格式错误。'+e.reason)}
 if(drafts.has(id)){
  if(!m||!['新闻与报道','画廊','时间线'].includes(m.section))return []
  m.id=id
  for(const k of ['title','date','precision','event','round','type','language','status','credit','licence']){
   if(k==='round')continue
   if(typeof m[k]!=='string'||!m[k].trim())m[k]=k==='title'?id:'不详'
  }
  if(m.title==='待填写')m.title=id
  m.people=Array.isArray(m.people)?m.people.map(String):[]
  m.sources=Array.isArray(m.sources)?m.sources.flatMap(s=>{
   try{const v={sources:[s]};sourceFields(v,id);return v.sources.filter(x=>x&&/^https?:\/\//.test(x.url)&&x.label)}catch{return []}
  }):[]
  m.related=Array.isArray(m.related)?m.related.filter(x=>ids.includes(x)):[]
  try{resolve(m,id)}catch{m.eventId='unknown';m.event=m.event||'不详';m.roundRefs=[];m.round='未指定'}
  const attachments=localAttachments(m,body,id)
  m.galleryImages=m.section==='画廊'?Object.values(attachments):[]
  m.galleryVideos=localGalleryVideos(m,attachments,mediaRoot,'dist',manifest.approvedVideos||{})
  if(m.section==='时间线')m.axisImage=Object.values(attachments)[0]
  m.image=m.galleryImages[0]||''
  try{add(id,body,m.related,html=>m.html=html,m.section,attachments)}
  catch{m.previewWarning='这篇草稿的正文格式暂时不能预览，请在 Obsidian 编辑。';m.html=''}
  return [m]
 }
 if(!m||typeof m!=='object')throw Error(file+'：笔记属性为空。')
 eventFields(m,id)
 m.licence??='版权归原权利人所有，仅作资料索引'
 if(typeof m.date==='string'&&/^\d{4}-\d\d-\d\d[ T]/.test(m.date))m.date=m.date.slice(0,10)
 sourceFields(m,id)
 if(Array.isArray(m.sources)&&!m.sources.length)m.sources=[{url:'不详',label:'来源不详',date:'不详'}]
 resolve(m,id)
 const check=v=>{if(!v)throw Error('检查条目 '+id)}
 check(m.id===id&&m.approved===true&&!m.draft&&['新闻与报道','画廊','时间线'].includes(m.section))
 for(const k of ['title','date','precision','event','round','type','language','status','credit',...(localPreview?[]:['licence'])])check(typeof m[k]==='string'&&m[k].trim())
 check(/^(不详|\d{4}(-\d\d(-\d\d)?)?)$/.test(m.date))
 check(Array.isArray(m.people)&&Array.isArray(m.sources)&&Array.isArray(m.related))
 check(m.example===true||m.sources.length)
 for(const s of m.sources)if(!s||!(s.url==='不详'||/^https?:\/\//.test(s.url))||!s.label)throw Error(file+'：sources 每条来源都要填写名称（label）和网址（url）。')
 m.galleryImages=[]
 if(m.section==='画廊'){
  const refs=[...(Array.isArray(m.images)?m.images:[]),m.image,...[...body.matchAll(/!\[\[([^\]\r\n|]+)(?:\|[^\]\r\n]+)?\]\]/g)].map(x=>x[1])]
  for(const name of [...new Set(refs.filter(Boolean))]){
   if(typeof name!=='string'||!/^[a-zA-Z0-9_-]{1,120}\.(?:jpe?g|png|webp|gif)$/i.test(name))throw Error(id+'：图片文件名无效 '+name)
   if(!localPreview&&!manifest.media.includes(name))throw Error(id+'：图片尚未加入附件清单 '+name)
   if(!fs.lstatSync('media/'+name).isFile())throw Error(id+'：找不到图片 '+name)
   const output=localPreview?'__gallery-'+name:name
   fs.copyFileSync('media/'+name,'dist/'+output)
   m.galleryImages.push(output)
   pictures[name]=`<figure data-gallery-file="${esc(name)}"><img loading="lazy" decoding="async" src="${esc(output)}" alt="${esc(m.title==='待填写'?'图片':m.title)}"></figure>`
  }
  m.image=m.galleryImages[0]||''
 }

 const attachments=localPreview?localAttachments(m,body,id):{}
 if(!localPreview&&m.videos&&typeof m.videos==='object'&&!Array.isArray(m.videos)){
  const refs=galleryImageNames(m,body)
  for(const [poster,video] of Object.entries(m.videos)){
   if(!refs.includes(poster)||!manifest.media.includes(poster)||!Object.hasOwn(manifest.approvedVideos||{},video))continue
   const photo=path.join(mediaRoot,poster)
   if(!fs.existsSync(photo)||!fs.lstatSync(photo).isFile())continue
   const dest=path.join('dist',poster)
   if(!fs.existsSync(dest))fs.copyFileSync(photo,dest)
   attachments[poster]=poster
   pictures[poster]??=`<figure data-gallery-file="${esc(poster)}"><img loading="lazy" decoding="async" src="${esc(poster)}" alt="${esc(m.title)}"></figure>`
  }
 }
 m.galleryVideos=localGalleryVideos(m,attachments,mediaRoot,'dist',manifest.approvedVideos||{})
 if(localPreview&&m.section==='时间线')m.axisImage=Object.values(attachments)[0]
 if(!localPreview)for(const ref of new Set([...body.matchAll(/!\[\[([^\]\r\n|]+)(?:\|[^\]\r\n]+)?\]\]/g)].map(x=>x[1]))){
  const name=manifest.media.includes(ref)?ref:ref.replace(/^Pasted image (\d{8})(\d{6})\.png$/,'pasted-$1-$2.png')
  if(!manifest.media.includes(name)||!fs.existsSync('media/'+name))continue
  if(!fs.existsSync('dist/'+name))fs.copyFileSync('media/'+name,'dist/'+name)
  if(m.section==='时间线'&&!m.axisImage&&/\.(?:png|jpe?g|webp|gif)$/i.test(name))m.axisImage=name
  pictures[ref]??=`<figure data-gallery-file="${esc(name)}"><img loading="lazy" decoding="async" src="${esc(name)}" alt="${esc(m.title)}"></figure>`
 }
 add(id,body,m.related,html=>m.html=html,m.section,attachments)
 m.related=[...new Set(m.related)]
 check(m.related.every(x=>ids.includes(x)))
 return [m]
})
if(!localPreview&&!removed.size){const unref=manifest.media.filter(file=>!pictures[file]&&!items.some(m=>m.galleryImages?.includes(file)));if(unref.length)console.warn('已登记但未被条目引用的附件（不进入站点）：'+unref.join('、'))}
if(jobs.length){
const cfg=execFileSync('git',['show','HEAD:quartz.config.ts'],{cwd:q,encoding:'utf8'})
write(q+'/quartz.config.ts',`import {toHtml} from "hast-util-to-html"
import {write} from "./quartz/plugins/emitters/helpers"
`+cfg.split('  plugins: {')[0].replace('cdnCaching: true','cdnCaching: false')+`
 plugins:{transformers:[Plugin.GitHubFlavoredMarkdown({linkHeadings:false,enableSmartyPants:false})], filters:[], emitters:[{
 name:"Archive",getQuartzComponents:()=>[],
 async *emit(ctx,docs){for(const [tree,file] of docs)yield await write({ctx,slug:file.data.slug,ext:".html",content:toHtml(tree)})}
 }]}
}
export default config`)
execFileSync(process.execPath,['quartz/bootstrap-cli.mjs','build','-d',input,'-o',raw,'--concurrency','1'],{cwd:q,stdio:'inherit',timeout:30000})
for(const job of jobs)job()
}
const replayPath=path.resolve(mediaRoot,'../../本地预览/棋谱.json')
const approvedReplayPath='site/replay-records.json'
const replayRecords=localPreview&&fs.existsSync(replayPath)?JSON.parse(read(replayPath)):fs.existsSync(approvedReplayPath)?JSON.parse(read(approvedReplayPath)):{}
render(items,process.env.GITHUB_REPOSITORY||manifest.repository,{copy,design,extras,events,localPreview,feedbackForm:pending.feedbackForm,replayRecords})

pushBuild(items,{localPreview})
reactionBuild(items,{localPreview})
commentBuild(items)
