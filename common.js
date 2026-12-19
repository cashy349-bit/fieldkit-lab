const $=id=>document.getElementById(id), on=(id,fn)=>$(id).onclick=fn
const isHost=['/','/bridge','/council'].includes(location.pathname)
let secret=location.hash.slice(1)
const auth=isHost?fetch('/session',{headers:{'X-App':'fieldkit'}}).then(r=>r.text()).then(s=>secret=s):Promise.resolve()
async function api(op,data={}){
 await auth
 let r=await fetch('/api/'+op,{method:'POST',headers:{'X-Pair':secret,'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!r.ok)throw Error('Session expired, request invalid or access denied.')
 return r.json()
}
function node(tag,text,cls=''){let el=document.createElement(tag);el.textContent=text;el.className=cls;return el}
function button(text,fn){let b=node('button',text);b.type='button';b.onclick=fn;return b}
function download(name,blob){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
async function qr(box,url){
 box.replaceChildren();if(!url)return
 let img=document.createElement('img');img.src='data:image/svg+xml;base64,'+await api('qr',{url});img.alt='Private invite'
 box.append(img,node('code',url))
}
function toast(msg){let el=$('toast');el.hidden=false;el.textContent=msg;clearTimeout(el.tick);el.tick=setTimeout(()=>el.hidden=true,5000)}
window.addEventListener('unhandledrejection',e=>toast(e.reason?.message||'Action failed'))
const compact=()=>document.body.classList.toggle('lite',localStorage.lite==='1')
compact()
on('lite',()=>{localStorage.lite=localStorage.lite==='1'?'0':'1';compact();toast(localStorage.lite==='1'?'Reduced motion':'Standard mode')})
document.addEventListener('click',e=>{if(e.target.closest('button')&&!document.body.classList.contains('lite'))navigator.vibrate?.(10)})
if(isHost&&'serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
