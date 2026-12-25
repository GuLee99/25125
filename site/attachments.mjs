import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {archiveImageAliases} from './layers.mjs'

// Only locally referenced raster images, never arbitrary files or outside-vault paths.
const imageExt=/\.(?:png|jpe?g|webp|gif)$/i
const imageRef=/!\[\[([^\]\r\n|]+)(?:\|[^\]\r\n]+)?\]\]|!\[([^\]\r\n]*)\]\((?:<([^>\r\n]+)>|([^\s)\r\n]+))\)/g
const excluded=new Set(['dist','node_modules','外观编辑器','本地预览'])
const normalize=v=>v.normalize('NFC')
function decode(v){try{return decodeURIComponent(v)}catch{return v}}
function safeRef(v){
 if(typeof v!=='string')return ''
 const s=normalize(decode(v.trim()))
 if(!s||s.length>1024||/^[a-z][a-z0-9+.-]*:/i.test(s)||s.startsWith('/')||/[\x00-\x1f\x7f\\]/.test(s)||!imageExt.test(s))return ''
 return s
}
export function attachmentRefs(body,metadata={}){
 const refs=[...(Array.isArray(metadata.images)?metadata.images:[]),metadata.image]
 for(const m of body.matchAll(imageRef))refs.push(m[1]??m[3]??m[4])
 return [...new Set(refs.filter(v=>safeRef(v)))]
}
function imageMatches(data,ext){
 if(ext==='png')return data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
 if(ext==='jpg'||ext==='jpeg')return data[0]===255&&data[1]===216&&data[2]===255
 if(ext==='gif')return /^(GIF87a|GIF89a)$/.test(data.toString('ascii',0,6))
 return ext==='webp'&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'
}
export function attachmentResolver(mediaRoot,dist='dist',stagedMedia='media'){
 const media=path.resolve(mediaRoot),publicRoot=path.dirname(media),vault=path.dirname(publicRoot)
 const stage=path.resolve(stagedMedia),output=path.resolve(dist)
 const roots=[vault,stage]
 const byName=new Map(),done=new Map()
 function buildIndex(dir){
  let entries;try{entries=fs.readdirSync(dir,{withFileTypes:true})}catch{return}
  for(const item of entries){
   if(item.name.startsWith('.')||excluded.has(item.name)||item.isSymbolicLink())continue
   const f=path.join(dir,item.name)
   if(item.isDirectory())buildIndex(f)
   else if(item.isFile()&&imageExt.test(item.name)){
    const key=normalize(item.name)
    if(!byName.has(key))byName.set(key,[])
    byName.get(key).push(f)
   }
  }
 }
 buildIndex(vault)
 const within=(base,f)=>f===base||f.startsWith(base+path.sep)
 function regular(f){
  try{
   const parent=roots.find(r=>within(r,f))
   if(!parent)return false
   const relative=path.relative(parent,f).split(path.sep)
   if(relative.some(x=>x.startsWith('.')||excluded.has(x)))return false
   let current=parent
   for(const part of relative){current=path.join(current,part);if(fs.lstatSync(current).isSymbolicLink())return false}
   const stat=fs.lstatSync(f)
   return stat.isFile()&&stat.size>0&&stat.size<=32*1024*1024
  }catch{return false}
 }
 function source(ref,id){
  const s=safeRef(ref);if(!s)return null
  const original=path.join(publicRoot,'entries',id+'.md')
  const noteDir=fs.existsSync(original)?path.dirname(original):path.join(vault,'时间线待审')
  const candidates=s.includes('/')?[path.resolve(noteDir,s),path.resolve(vault,s),path.resolve(publicRoot,s),path.resolve(media,s)]:[path.resolve(noteDir,s),path.resolve(stage,s),path.resolve(media,s),path.resolve(vault,s)]
  for(const f of new Set(candidates))if(regular(f))return f
  const unique=(byName.get(normalize(path.basename(s)))||[]).filter(f=>regular(f)&&(!s.includes('/')||normalize(path.relative(vault,f)).endsWith('/'+s)||normalize(path.relative(vault,f))===s))
  if(!unique.length&&/^Pasted image (20261224)(201921|220740|220746|222049|222404|222641)\.png$/.test(s)){
   const renamed=path.resolve(media,s.replace(/^Pasted image (\d{8})(\d{6})/,'pasted-$1-$2'))
   if(regular(renamed))return renamed
  }
  return unique.length===1?unique[0]:null
 }
 return (ref,id)=>{
  const f=source(ref,id);if(!f)return null
  if(done.has(f))return done.get(f)
  try{
   const ext=path.extname(f).slice(1).toLowerCase(),data=fs.readFileSync(f)
   if(!imageMatches(data,ext))return null
   const digest=createHash('sha256').update(data).digest('hex')
   // Preserve already deployed, byte-identical filenames. New assets use the
   // human-readable Obsidian name rather than an opaque content hash.
   const oldName=archiveImageAliases['attachment-'+digest.slice(0,32)+'.'+ext]
   const original=path.basename(f,path.extname(f)).normalize('NFC')
   const stem=original.replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100)
   let name=oldName||((/^GL-\d{4,}-[A-Za-z0-9_-]+$/.test(stem)?stem:'local-'+id+'-'+(stem||'image'))+'.'+ext)
   let dest=path.join(output,name)
   // Never overwrite a different image with the same readable name.
   if((!oldName&&Object.values(archiveImageAliases).includes(name))||(fs.existsSync(dest)&&!fs.readFileSync(dest).equals(data))){
    name=path.basename(name,'.'+ext)+'-'+digest.slice(0,12)+'.'+ext
    dest=path.join(output,name)
   }
   if(fs.existsSync(dest)&&!fs.readFileSync(dest).equals(data))throw Error('附件命名冲突 '+name)
   if(!fs.existsSync(dest))fs.writeFileSync(dest,data,{flag:'wx'})
   done.set(f,name);return name
  }catch{return null}
 }
}
