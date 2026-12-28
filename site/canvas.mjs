export const validKey=s=>/^(index|news|gallery|timeline|board|GL-\d{4,})$/.test(s)
export const asset=s=>/^GL-\d{12,24}\.png$/.test(s)
export function blocks(text){
 const out={}
 for(const section of text.split(/^## (?=(?:index|news|gallery|timeline|board|GL-\d+) \/ x\d+\s*$)/m).slice(1)){
 const [,page,key,body]=section.match(/^(\S+) \/ (x\d+)\s*\n([\s\S]*)$/)||[]
 if(!page||!validKey(page)||out[page]?.[key]!=null)throw Error('模块编号无效或重复')
 ;(out[page]??={})[key]=body.trim()
 }
 return out
}
export const moduleFonts={
 'Songti SC': ['宋体','"Songti SC","STSong","SimSun","宋体","Noto Serif CJK SC",serif'],
 'PingFang SC': ['黑体','"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'],
 'Kaiti SC': ['楷体','"Kaiti SC","STKaiti","KaiTi",serif'],
 'Georgia': ['Georgia','Georgia,serif'],
 'Arial': ['Arial','Arial,sans-serif'],
 'AppleMyungjo': ['韩文明朝体','"AppleMyungjo","Batang","Noto Serif CJK KR",serif'],
 'Hiragino Mincho ProN': ['日文明朝体','"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif']
}
export function customFontName(value){
 if(typeof value!=='string')throw Error('请输入字体名称')
 const name=value.trim()
 if(!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._()\-]{0,99}$/u.test(name))throw Error('请输入字体簿里的字体名称，不要粘贴 CSS 或网址')
 return name
}
function moduleFontStack(font){
 if(typeof font==='string'&&Object.hasOwn(moduleFonts,font))return moduleFonts[font][1]
 if(typeof font==='string'&&font.startsWith('local:'))return '"'+customFontName(font.slice(6))+'",var(--font-sans,sans-serif)'
 throw Error('区块字体无效')
}
export function rules(map={},only){
 let css=''
 for(const [device,items] of Object.entries(map)){
 const query={desktop:'(min-width:961px)',tablet:'(min-width:601px) and (max-width:960px)',phone:'(max-width:600px)'}[device]
 if(!query)throw Error('设备无效')
 if(only&&device!==only)continue
 css+='@media '+query+'{'
 for(const [key,item] of Object.entries(items)){
 if(!/^[a-z]+\d*$/.test(key))throw Error('无效模块')
 const {x=0,y=0,w=0,h=0,z=1,align='',hide=false,font=''}=item
 if(font){
 const family=moduleFontStack(font)
 const target='body[data-page] :is([data-b="'+key+'"],[data-sub="'+key+'"],[data-write="'+key+'"])'
 css+=target+'{--module-font:' +family+';font-family:var(--module-font)}'+
 target+' :where(h1,h2,h3,h4,h5,h6,p,a,label,span,small,strong,em,b,i,blockquote,li,td,th,dt,dd,button,input,select,textarea,time,cite){font-family:var(--module-font)}'
 }
 if(!Object.keys(item).some(k=>k!=='font'))continue
 if(![x,y,w,h,z].every(n=>Number.isFinite(n)&&Math.abs(n)<50000)||!['','left','center','right'].includes(align))throw Error('排版数值无效')
 css+=`body[data-page] :is([data-b="${key}"],[data-sub="${key}"]){position:relative;transform:translate(${x}px,${y}px);z-index:${z};${w?'width:'+w+'px;max-width:none;justify-self:start;':''}${h?'height:'+h+'px;overflow:auto;':''}${align?'text-align:'+align+';':''}${hide&&!['heading','feedback','intro'].includes(key)?'display:none!important;':''}}`
 }
 css+='}'
 }
 return css
}
export const baseCSS=`.hero [data-sub]{display:block;position:relative;max-width:100%;margin-inline:auto}
.versions{display:grid;gap:1.4em;grid-template-columns:repeat(var(--versions),minmax(0,1fr))}
.versions>[data-write]{min-width:0}
.versions>[data-write] h2{font-size:1.12em}
@media(max-width:800px){.versions{grid-template-columns:1fr}}
[data-extra]{grid-column:1/-1;order:10;min-width:0}body [data-b=foot]{order:100!important}
[data-b] table{border-collapse:collapse;max-width:100%;display:block;overflow:auto}
[data-b] :is(td,th){padding:.4em .7em;border:1px solid}
[data-b] blockquote{margin:1em 0;border-left:3px solid;padding-left:1em}
[data-b] :is(p,li) strong{font:inherit;font-weight:700;color:inherit}
[data-b] :is(p,h1,h2,h3,li) em{font:inherit;font-style:italic}
[data-b] figure{display:block;margin:0;max-width:100%}
[data-b] figure img{width:100%;display:block}
[data-b] figcaption{font-size:.85em;padding:.5em 0}
[data-b] [data-write] span{font:inherit;color:inherit}`
export function prepare(text,ids,images,related=[],reference=()=>null,removed=new Set(),localPreview=false,attachments={}){
 const tokens=[]
 const hold=value=>{tokens.push(value);return 'GLFORMATMARK'+tokens.length+'END'}
 if(text.includes('GLFORMATMARK'))throw Error('保留字 GLFORMATMARK')
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
 const nonPublicEmbed=value=>hold('<span data-local-embed="'+esc(value)+'">〔附件未找到或格式不支持〕</span>')
 const clean=text.replace(/<span style="((?:(?:color:#[a-f0-9]{6}|font-size:\d{1,3}px|font-family:[\p{L}\d _-]{1,60}|font-weight:700|font-style:italic|text-decoration:underline);?)+)">|<\/span>/giu,s=>hold(s))
 .replace(/!\[\[([^\[\]\r\n]+)\]\]/g,(full,file)=>{
 const name=file.split('|')[0]
 if(localPreview&&Object.hasOwn(attachments,name)){
  const width=file.split('|')[1]?.match(/^\d{1,4}$/)?.[0]
  return hold('<span class="local-gallery-image local-attachment-image" data-local-embed="'+esc(file)+'"><img loading="lazy" decoding="async" src="'+esc(attachments[name])+'" alt=""'+(width?' width="'+width+'"':'')+'></span>')
 }
 if(Object.hasOwn(images,file))return hold(images[file])
 if(localPreview)return nonPublicEmbed(file)
 if(/^GL-\d+\.png$/.test(file))throw Error('图片未获许可 '+file)
 return full
 })
 .replace(/!\[([^\]\r\n]*)\]\((?:<([^>\r\n]+)>|([^\s)\r\n]+))\)/g,(full,alt,angle,target)=>{
  if(!localPreview)return full
  const name=angle??target
  const url=Object.hasOwn(attachments,name)?attachments[name]:''
  const content=url?'<img loading="lazy" decoding="async" src="'+esc(url)+'" alt="'+esc(alt)+'">':'〔附件未找到或格式不支持〕'
  return hold('<span class="local-attachment-image" data-local-markdown="'+esc(full)+'">'+content+'</span>')
 })
 if(/![ \t]*\[|<|%%|^\s*\[.*\]:/m.test(clean))throw Error('不支持 HTML、嵌入或注释，请使用工具栏')

 const markdown=clean.replace(/\[\[([^\[\]\n]+)\]\]/g,(full,value)=>{
  const ref=reference(value)
  if(!ref)return full
  const label=value.split('|')[1]||ref.title
  return hold(`<a href="${ref.href}" data-relation="${esc(value)}">${esc(label)}</a>`)
 }).replace(/\[\[(GL-\d+)(?:\|([^\]\n]+))?\]\]/g,(_,id,label)=>{
 if(removed.has(id))return hold('<span data-missing-entry="'+id+'">'+esc(label||id)+'</span>')
 if(!ids.includes(id))throw Error('未收录的双链 '+id)
 related.push(id)
 return '['+(label||id)+'](./'+id+'.html)'
 })
 if(markdown.includes('[[')||/\]\s*\((?!https?:\/\/|\.\/GL-\d+\.html\))/i.test(markdown))throw Error('使用已审核的双链或 http(s) 网址')
 return {markdown,finish(html){
 if(/<img\b|<a [^>]*href="(?!https?:\/\/|\.\/GL-\d+\.html"|mailto:)/i.test(html))throw Error('检测到不支持的链接或图片')
 return html.replace(/<p>(GLFORMATMARK\d+END)<\/p>/g,(s,t)=>tokens[Number(t.match(/\d+/)[0])-1]?.startsWith('<figure')?t:s).replace(/GLFORMATMARK(\d+)END/g,(_,n)=>tokens[n-1])
 }}
}
