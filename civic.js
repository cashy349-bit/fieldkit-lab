let all=[],loc=null
$('home').hidden=!isHost
let voter=localStorage.rpv||(localStorage.rpv=Array.from(crypto.getRandomValues(new Uint32Array(5))).join('-'))
function photoInput(){let input=node('input','');input.type='file';input.accept='image/*';return input}
async function photo(el){
 let f=el.files[0];if(!f)return ''
 if(f.size>12000000)throw Error('Choose an image below 12 MB')
 let im=await createImageBitmap(f),c=node('canvas',''),k=Math.min(1,700/Math.max(im.width,im.height))
 c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close()
 let s=c.toDataURL('image/jpeg',.66);if(s.length>410000)throw Error('Choose a smaller photo');return s
}
async function refresh(){all=await api('reports');render()}
function render(){
 let open=all.filter(r=>r.status!=='Repaired')
 let totals=$('totals');totals.replaceChildren()
 for(let [label,val] of [['OPEN',open.length],['REPAIRED',all.length-open.length],['ESTIMATED COST','₹'+all.reduce((s,r)=>s+r.cost,0).toLocaleString('en-IN')]]){
 let a=node('div','');a.append(node('small',label),node('b',val));totals.append(a)}
 $('wards').replaceChildren()
 for(let w of new Set(all.map(r=>r.ward)))$('wards').append(node('p',w+' · '+open.filter(r=>r.ward===w).length+' active / '+all.filter(r=>r.ward===w).length+' reported'))
 let count=+localStorage.rpPosts||0;$('award').textContent='Your submissions · '+count+(count>=3?' • Street scout badge':'')
 let by=new Map()
 for(let r of open){let k=r.ward+' / '+r.place.toLowerCase();by.set(k,(by.get(k)||0)+1)}
 $('clusters').textContent='Repeat locations · '+([...by].filter(([k,v])=>v>=2).map(([k,v])=>k+' ×'+v).join(', ')||'none yet')
 let box=$('queue');box.replaceChildren()
 let priority=r=>r.status==='Repaired'?-1:r.severity*3+Math.min(6,r.votes)
 let distance=r=>r.lat==null?Infinity:111.2*Math.hypot(loc.latitude-r.lat,(loc.longitude-r.lon)*Math.cos(r.lat*Math.PI/180))
 let visible=all.filter(r=>(r.ward+' '+r.place).toLowerCase().includes($('filter').value.toLowerCase()))
 visible.sort((a,b)=>loc?distance(a)-distance(b):priority(b)-priority(a))
 if(!visible.length)box.textContent='No matching reports.'
 for(let r of visible){
 let el=node('article','','panel')
 el.append(node('small',r.ward+' / '+r.status+' / '+new Date(r.date).toLocaleDateString()),node('h2',r.kind+' · '+r.place),node('p','Severity '+r.severity+'/5 · '+r.votes+' confirmations · '+(r.assignee||'Unassigned')+' · ₹'+r.cost))
 if(r.lat!=null){let a=node('a',loc?distance(r).toFixed(2)+' km • Open map ↗':'Open map ↗');a.href='https://www.openstreetmap.org/?mlat='+r.lat+'&mlon='+r.lon+'#map=18/'+r.lat+'/'+r.lon;a.target='_blank';a.rel='noopener noreferrer';el.append(a)}
 for(let k of ['before','after'])if(r[k]){let img=node('img','');img.src=r[k];el.append(node('p',k.toUpperCase()),img)}
 el.append(button('Confirm issue',async()=>{await api('report-vote',{id:r.id,voter});refresh()}))
 if(isHost){
 let status=node('select',''),cost=node('input',''),who=node('input',''),after=photoInput()
 for(let item of ['Open','Assigned','Repairing','Repaired'])status.add(new Option(item,item))
 status.value=r.status;cost.type='number';cost.min=0;cost.value=r.cost;who.value=r.assignee;who.placeholder='Contractor'
 let edit=node('details','')
 edit.append(node('summary','Manage repair'),status,who,node('label','ESTIMATE ₹'),cost,node('label','AFTER PHOTO'),after,button('Update',async()=>{await api('report-update',{id:r.id,cost:cost.value,status:status.value,assignee:who.value,after:await photo(after)});refresh()}),button('Delete',async()=>{if(confirm('Delete this report?')){await api('report-delete',{id:r.id});refresh()}}))
 el.append(edit)
 }
 box.append(el)
 }
}
$('form').onsubmit=async e=>{
 e.preventDefault();let d={}
 for(let k of ['kind','ward','place','lat','lon','severity'])d[k]=$(k).value
 if(Boolean(d.lat)!==Boolean(d.lon))return toast('Supply both coordinates or neither.')
 d.before=await photo($('before'));await api('report-new',d);localStorage.rpPosts=(+localStorage.rpPosts||0)+1
 $('form').reset();$('filter').value='';toast('Submitted');refresh()
}
on('pdf',()=>print());on('reload',refresh);$('filter').oninput=render
on('near',()=>{if(loc){loc=null;render();return}navigator.geolocation?.getCurrentPosition(p=>{loc=p.coords;render()},()=>toast('Location permission unavailable.'))||(!navigator.geolocation&&toast('Location requires a secure browser context.'))})
if(isHost)api('init').then(async s=>{if(s.community){$('invite').hidden=false;await qr($('invite'),s.community)}})
refresh()
