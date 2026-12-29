import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {reactionKey} from './reactions.mjs'
export function commentKey(m){
 if(m.example||m.draft||m.approved!==true)return ''
 if(m.section==='新闻与报道')return reactionKey(m)
 if(m.section==='时间线'&&m.type==='对局')return 'g-'+createHash('sha256').update(m.id).digest('hex').slice(0,32)
 return ''
}
export function commentMarkup(m){const key=commentKey(m);return key?'<div class="archive-comments" data-comment-key="'+key+'" aria-label="留言 / 댓글"></div>':''}
export function commentBuild(items){
 const entries=items.flatMap(m=>{const key=commentKey(m);return key?[{key,id:m.id}]:[]})
 if(new Set(entries.map(x=>x.key)).size!==entries.length)throw Error('Duplicate comment key')
 fs.writeFileSync('dist/comment-index.json',JSON.stringify({schema:1,entries})+'\n')
 const config=JSON.parse(fs.readFileSync('site/comment-config.json','utf8'))
 const api=process.env.COMMENTS_API||config.api||''
 if(api&&!/^https?:\/\//.test(api))throw Error('Invalid comments API')
 fs.writeFileSync('dist/comment-config.json',JSON.stringify({api}))
 for(const f of ['comment-client.mjs','comment.css'])fs.copyFileSync('site/'+f,'dist/'+f)
 const version=createHash('sha256').update(fs.readFileSync('dist/comment-client.mjs')).update(fs.readFileSync('dist/comment.css')).digest('hex').slice(0,10)
 for(const name of fs.readdirSync('dist').filter(f=>f.endsWith('.html'))){
  const file='dist/'+name;let html=fs.readFileSync(file,'utf8');if(!html.includes('data-comment-key='))continue
  html=html.replace('<body ','<link rel="stylesheet" href="comment.css?v='+version+'"><body ').replace('</body>','<script type="module" src="comment-client.mjs?v='+version+'"></script></body>');fs.writeFileSync(file,html)
 }
}
