import fs from 'node:fs'
import {createHash} from 'node:crypto'
const keyPattern=/^r-[0-9a-f]{32}$/
export const stickerCodes=Array.from({length:7},(_,i)=>'sticker-'+String(i+1).padStart(2,'0'))
export function reactionKey(m){
 if(m.section!=='新闻与报道'||m.example)return ''
 if(keyPattern.test(m.reaction_key||''))return m.reaction_key
 // Stable source fallback for newly added articles; persist it as reaction_key
 // when preparing an entry for public release rather than tying to GL IDs.
 const sources=(m.sources||[]).map(s=>typeof s==='string'?s:s.url).filter(v=>/^https?:\/\//.test(v||''))
 if(!sources.length)return ''
 const u=new URL(sources[0]);u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^(ref|from|source|fbclid|gclid)$/i.test(k))u.searchParams.delete(k); u.searchParams.sort()
 return 'r-'+createHash('sha256').update(u.hostname+u.pathname+u.search).digest('hex').slice(0,32)
}
export function reactionMarkup(m,detail=false){
 const key=reactionKey(m); if(!key)return ''
 return '<div class="archive-reactions'+(detail?' archive-reactions-detail':'')+'" data-reaction-key="'+key+'" aria-label="表情反应 / 리액션"></div>'
}
export function reactionBuild(items,{localPreview=false}={}){
 const keys=items.map(reactionKey).filter(Boolean);if(new Set(keys).size!==keys.length)throw Error('重复的表情条目标识：请为同一个来源的不同报道分配独立 reaction_key')
 const settings=fs.existsSync('site/reaction-config.json')?JSON.parse(fs.readFileSync('site/reaction-config.json','utf8')):{};const api=process.env.REACTION_API||settings.api||''; if(api&&!/^https?:\/\//.test(api))throw Error('invalid reaction API')
 const config={api,stickers:stickerCodes}
 fs.cpSync('site/reaction-stickers','dist/reaction-stickers',{recursive:true})
 for(const f of ['reaction-client.mjs','reaction.css'])fs.copyFileSync('site/'+f,'dist/'+f)
 fs.writeFileSync('dist/reaction-config.json',JSON.stringify(config))
 fs.writeFileSync('dist/reaction-index.json',JSON.stringify({schema:1,keys})+'\n')
 const version=createHash('sha256').update(fs.readFileSync('dist/reaction-client.mjs')).update(fs.readFileSync('dist/reaction.css')).digest('hex').slice(0,10)
 for(const name of fs.readdirSync('dist').filter(f=>f.endsWith('.html'))){
  const file='dist/'+name;let html=fs.readFileSync(file,'utf8');if(!html.includes('data-reaction-key='))continue
  html=html.replace('<body ', '<link rel="stylesheet" href="reaction.css?v='+version+'"><body ').replace('</body>','<script type="module" src="reaction-client.mjs?v='+version+'"></script></body>');fs.writeFileSync(file,html)
 }
}
