import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
export const isGalleryImage=name=>typeof name==='string'&&name.length<=180&&!name.startsWith('.')&&!/[\x00-\x1f\x7f/\\]/.test(name)&&/\.(?:jpe?g|png|webp|gif)$/i.test(name)
export function galleryImageNames(metadata,body){
 const embedded=[...body.matchAll(/!\[\[([^\]\r\n|]+)(?:\|[^\]\r\n]+)?\]\]/g)].map(x=>x[1])
 return [...new Set([...(Array.isArray(metadata.images)?metadata.images:[]),metadata.image,...embedded].filter(isGalleryImage))]
}

// Videos are explicit, local-only news or gallery attachments linked by poster filename.
export function localGalleryVideos(metadata,attachments,mediaRoot,dist='dist',approvedVideos=null){
 if(!['新闻与报道','画廊'].includes(metadata.section)||!metadata.videos||typeof metadata.videos!=='object'||Array.isArray(metadata.videos))return {}
 const out={}
 for(const [poster,video] of Object.entries(metadata.videos)){
  if(!isGalleryImage(poster)||!/^GL-\d{4,}-[A-Za-z0-9_-]{1,100}\.mp4$/.test(video)||!Object.hasOwn(attachments,poster))continue
  const file=path.join(mediaRoot,video)
  try{
   const st=fs.lstatSync(file)
   if(!st.isFile()||st.size<12||st.size>64*1024*1024)continue
   const data=fs.readFileSync(file)
   if(data.toString('ascii',4,8)!=='ftyp')continue
   if(approvedVideos!==null&&(!Object.hasOwn(approvedVideos,video)||createHash('sha256').update(data).digest('hex')!==approvedVideos[video]))continue
   const target=path.join(dist,video)
   if(fs.existsSync(target)&&!fs.readFileSync(target).equals(data))throw Error('重复视频文件名 '+video)
   if(!fs.existsSync(target))fs.writeFileSync(target,data,{flag:'wx'})
   out[attachments[poster]]=video
   out['__gallery-'+poster]=video
  }catch(error){if(error.code!=='ENOENT')throw error}
 }
 return out
}
