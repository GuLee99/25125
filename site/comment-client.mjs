const el=document.querySelector('[data-comment-key]')
const zh={title:'评论',name:'昵称 / ID',body:'评论内容',send:'发表评论',hint:'无需登录。昵称和留言将公开，请勿冒充他人或留下私人联系方式；举报不会公开身份。',empty:'还没有评论，欢迎留言。',loading:'正在加载评论…',failed:'评论暂时不可用，请稍后再试。',sent:'评论已发表。',report:'举报',reported:'已举报',reportConfirm:'确认举报这条评论？3位不同访客举报后会自动隐藏。',delete:'删除自己的评论',deleteConfirm:'删除自己的这条评论？',deleted:'评论已删除。',more:'查看更多',validation:'请输入昵称（最多24字）和评论（最多600字）。',rate:'操作过于频繁，请稍后再试。'}
const ko={title:'댓글',name:'닉네임 / ID',body:'댓글 내용',send:'댓글 작성',hint:'로그인 없이 이용할 수 있습니다. 닉네임과 댓글은 공개되므로 사칭 및 개인정보 공개는 삼가 주세요. 신고자 정보는 공개되지 않습니다.',empty:'아직 댓글이 없습니다.',loading:'댓글을 불러오는 중…',failed:'현재 댓글을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.',sent:'댓글을 작성했습니다.',report:'신고',reported:'신고 완료',reportConfirm:'이 댓글을 신고할까요? 각각 다른 방문자 3명이 신고하면 자동으로 숨겨집니다.',delete:'내 댓글 삭제',deleteConfirm:'내 댓글을 삭제할까요?',deleted:'댓글을 삭제했습니다.',more:'더 보기',validation:'닉네임(최대 24자)과 댓글(최대 600자)을 입력해 주세요.',rate:'너무 자주 요청했습니다. 잠시 후 다시 시도해 주세요.'}
const language=()=>document.documentElement.lang==='ko'?ko:zh
let token='',nick='',config,records=[],offset=0,hasMore=false,message='',busy=false
try{token=localStorage.getItem('archive-comment-token')||'';if(!/^[0-9a-f-]{36}$/i.test(token)){token=crypto.randomUUID();localStorage.setItem('archive-comment-token',token)}nick=localStorage.getItem('archive-comment-nick')||''}catch{token=crypto.randomUUID()}
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
const headline=node('h2'),status=node('p','comment-status'),list=node('ul','comment-list'),form=node('form','comment-form'),nameLabel=node('label','comment-name'),textLabel=node('label','comment-body'),nameTitle=node('span'),bodyTitle=node('span'),name=node('input'),body=node('textarea'),hint=node('span','comment-policy'),submit=node('button','comment-submit'),more=node('button','comment-more')
name.maxLength=24;name.autocomplete='nickname';name.required=true;name.value=nick;body.maxLength=600;body.rows=3;body.required=true
nameLabel.append(nameTitle,name);textLabel.append(bodyTitle,body);submit.type='submit';more.type='button';status.setAttribute('role','status');form.append(nameLabel,textLabel,hint,submit);el.append(headline,status,form,list,more)
function render(){
 const t=language();headline.textContent=t.title;nameTitle.textContent=t.name;bodyTitle.textContent=t.body;hint.textContent=t.hint;submit.textContent=t.send;more.textContent=t.more;more.hidden=!hasMore;submit.disabled=busy||!config?.api;status.textContent=message?t[message]||message:records.length?'':t.empty
 list.replaceChildren(...records.map(r=>{
  const item=node('li','comment-item'),head=node('header'),author=node('span','comment-author',r.name),time=node('time','comment-time',new Intl.DateTimeFormat(document.documentElement.lang==='ko'?'ko-KR':'zh-CN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(r.at))),text=node('p','comment-text',r.text),actions=node('div','comment-actions')
  time.dateTime=r.at;head.append(author,time);item.append(head,text,actions)
  const report=node('button','comment-action',r.reported?t.reported:t.report);report.type='button';report.disabled=!!r.reported||!!r.mine||busy;report.onclick=()=>mutate('report',r.id,t.reportConfirm,'reported');actions.append(report)
  if(r.mine){const del=node('button','comment-action',t.delete);del.type='button';del.disabled=busy;del.onclick=()=>mutate('delete',r.id,t.deleteConfirm,'deleted');actions.append(del)}
  return item
 }))
}
async function api(route,data={}){
 const response=await fetch(config.api+'/v1/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:el.dataset.commentKey,token,...data}),credentials:'omit'})
 if(!response.ok){const e=new Error('request');e.ui=response.status===429?'rate':'failed';throw e}return response.json()
}
async function load(reset=true){
 if(!config?.api)return
 try{busy=true;if(reset){offset=0;message='loading'}render();const result=await api('list',{offset});records=reset?result.comments:[...records,...result.comments];offset=records.length;hasMore=result.more;message=''}catch(e){message=e.ui||'failed'}finally{busy=false;render()}
}
async function mutate(route,id,confirmText,success){
 if(busy||!window.confirm(confirmText))return
 try{busy=true;render();await api(route,{id});await load();message=success}catch(e){message=e.ui||'failed'}finally{busy=false;render()}
}
form.onsubmit=async e=>{e.preventDefault();if(busy)return;const n=name.value.trim(),text=body.value.trim();if(!n||n.length>24||!text||text.length>600){message='validation';render();return}
 try{busy=true;render();await api('comment',{name:n,text});try{localStorage.setItem('archive-comment-nick',n)}catch{}body.value='';await load();message='sent'}catch(e){message=e.ui||'failed'}finally{busy=false;render()}
}
more.onclick=()=>load(false)
// Refresh a visible page without disturbing the comment the visitor is typing.
setInterval(async()=>{if(!config?.api||busy||document.hidden||offset>50)return;try{const result=await api('list',{offset:0});records=result.comments;offset=records.length;hasMore=result.more;render()}catch{}},45000)
document.addEventListener('archive-language',render)
try{config=await fetch('comment-config.json',{cache:'no-cache'}).then(r=>r.json());if(!config.api||(location.hostname!=='gulee99.github.io'&&!/^https?:\/\/127\.0\.0\.1:/.test(config.api))){config={api:''};message='failed';render()}else await load()}catch{message='failed';render()}
