import fs from 'node:fs'
import path from 'node:path'

export const folders=['赛事','局次']
const diskFolders={'赛事':'events','局次':'rounds'}
const semanticFolder={'events':'赛事','rounds':'局次'}
export function relationPaths(root){
 const paths=[]
 for(const folder of folders){
  const dir=path.join(root,diskFolders[folder])
  if(!fs.existsSync(dir))continue
  if(!fs.lstatSync(dir).isDirectory())throw Error(folder+' 必须为本地文件夹')
  for(const name of fs.readdirSync(dir)){
   if(name.startsWith('.')||!name.endsWith('.md'))continue
   const rel=diskFolders[folder]+'/'+name
   if(!fs.lstatSync(path.join(root,rel)).isFile())throw Error('无效的关系笔记 '+rel)
   paths.push(rel)
  }
 }
 return paths.sort()
}
const norm=v=>String(v).normalize('NFC').trim()
const byTitle=(a,b)=>a.title.localeCompare(b.title,'zh',{numeric:true})
// The live editor sees incomplete notes while Obsidian is writing. Keep strict
// validation for public builds, but don't let one unfinished card block local preview.
export function catalogue(parse,{localPreview=false}={}){
 const cards=new Map(),refs=new Map(),events=[],names=new Set()
 const key=(type,name)=>type+'/'+name
 function lookup(value,folder,where){
  const m=typeof value==='string'&&value.trim().match(/^\[\[([^\[\]|#]+)(?:\|[^\[\]]+)?\]\]$/)
  const target=m&&norm(m[1]).replace(/\.md$/,'')
  const ref=target&&refs.get(key(folder,target.split('/').pop()))
  if(!ref||(target.includes('/')&&!target.endsWith(diskFolders[folder]+'/'+ref.name))){
   if(localPreview)return null
   throw Error(where+' 找不到已审核的'+folder+'笔记 '+JSON.stringify(value))
  }
  return ref
 }
 for(const file of relationPaths('.')){
  const [folder,filename]=file.split('/'),type=semanticFolder[folder]
  const note=fs.readFileSync(file,'utf8')
  if(!note.trim())continue
  const match=note.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  let m
  try{m=match&&parse(match[1])}catch(e){if(localPreview)continue;throw e}
  if(m&&m.title==='待填写')continue
  const name=norm(filename.slice(0,-3)),prefix=type==='赛事'?'EV':'RD'
  const validID=new RegExp('^'+prefix+'-[0-9]{'+(localPreview?1:2)+',}$')
  if(!m||m.type!==type||m.approved!==true||m.draft||typeof m.title!=='string'||!m.title.trim()||m.title==='待填写'||!validID.test(m.id)){
   if(localPreview)continue
   throw Error(file+' 请检查类型、标题、编号和审核状态')
  }
  if(cards.has(m.id)||refs.has(key(type,name))||(!localPreview&&names.has(name))){
   if(localPreview)continue
   throw Error('编号或文件名重复 '+file)
  }
  const ref={name,id:m.id,title:norm(m.title),type}
  if(type==='赛事'){
   if(events.some(e=>e.title===ref.title)||ref.title==='不详'){
    if(localPreview)continue
    throw Error('赛事重名，请在标题中注明年份或届次 '+file)
   }
   ref.rounds=[];ref.entryLinks=localPreview?[...note.slice(match[0].length).matchAll(/\[\[(?:entries\/)?(GL-\d{4,})(?:\.md)?(?:\|[^\]]*)?\]\]/g)].map(m=>m[1]):[];events.push(ref)
  }else ref.parent=m.event
  cards.set(ref.id,ref);refs.set(key(type,name),ref);names.add(name)
 }
 for(const ref of cards.values())if(ref.type==='局次'){
  const parent=lookup(ref.parent,'赛事',ref.name)
  if(!parent||parent.rounds.some(r=>r.title===ref.title)){
   if(localPreview){cards.delete(ref.id);refs.delete(key(ref.type,ref.name));continue}
   throw Error('同一赛事下局次重名 '+ref.name)
  }
  ref.parent=parent.id;parent.rounds.push(ref)
 }
 events.sort(byTitle)
 for(const event of events)event.rounds.sort(byTitle)
 function resolve(m,id){
  const raw=m.round
  const rounds=raw==null||raw===''||raw==='不详'||raw==='整体'?[]:Array.isArray(raw)?raw:[raw]
  let parent=null
  if(m.event&&m.event!=='不详'&&m.event!=='无关联赛事'){
   parent=typeof m.event==='string'&&!m.event.startsWith('[[')?events.find(e=>e.title===norm(m.event)):lookup(m.event,'赛事',id)
   if(!parent&&!localPreview)throw Error(id+' 赛事未登记，请使用赛事双链')
  }
  const links=new Map()
  for(const value of rounds){
   const ref=typeof value==='string'&&!value.startsWith('[[')?parent?.rounds.find(r=>r.title===norm(value)):lookup(value,'局次',id)
   if(!ref){
    if(localPreview)continue
    throw Error(id+' 局次无效，请每行填写一个局次双链')
   }
   parent??=cards.get(ref.parent)
   if(parent.id!==ref.parent){
    if(localPreview)continue
    throw Error(id+' 所选局次不属于同一赛事：'+ref.name+' 不属于 '+parent.title)
   }
   links.set(ref.id,ref)
  }
  m.eventId=parent?.id||'unknown'
  m.event=parent?.title||'不详'
  m.roundRefs=[...links.values()].sort(byTitle)
  m.round=m.roundRefs.map(r=>r.title).join('、')||(raw==='整体'?'整体':'未指定')
 }
 function reference(value,section){
  const parts=norm(value.split('|')[0]).replace(/\.md$/,'').split('/')
  const name=parts.at(-1),folder=semanticFolder[parts.at(-2)]||parts.at(-2)
  const opts=folders.includes(folder)?[refs.get(key(folder,name))]:folders.map(f=>refs.get(key(f,name)))
  const found=opts.filter(Boolean)
  if(found.length!==1)return null
  const card=found[0]
  if(!lookup('[['+value+']]',card.type,'正文'))return null
  const page=({'新闻与报道':'news','画廊':'gallery','时间线':'timeline'})[section]||'news'
  if(localPreview&&card.type==='赛事')return {href:card.id+'.html',title:card.title}
  return {href:page+'.html?event='+(card.parent?card.parent+'&amp;round='+card.id:card.id),title:card.title}
 }
 return {events,resolve,reference}
}
