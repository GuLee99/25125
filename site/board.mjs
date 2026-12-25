const ui=JSON.parse(document.body.dataset.ui)
const form=document.querySelector('#draft'),id=new URLSearchParams(location.search).get('entry')
if(/^GL-\d+$/.test(id)){form.elements.entry.value=id;form.elements.kind.value='条目纠错'}
form.addEventListener('submit',async e=>{
 e.preventDefault()
 const data=Array.from(form.querySelectorAll('label')).map(label=>label.firstChild.textContent+'　'+label.lastElementChild.value).join('\n')
 const output=document.querySelector('#copyStatus')
 try{await navigator.clipboard.writeText(data);output.textContent=ui.复制成功提示}
 catch{output.textContent=data+'\n'+ui.手动复制提示}
})

form.querySelector('button').disabled=false
