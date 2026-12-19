document.body.classList.add(isHost?'hosting':'watching')
const screenEl=$('screen'),v=$('video'),g=screenEl.getContext('2d'),paper=$('paper'),ink=paper.getContext('2d')
const peers=new Map(),pending=new Map(),inbox=new Map(),outbox=new Map(),partial=new Map()
let basicPeers=new Map(),receiving=false,paused=false;let self='',stream,mode='idle',clock=0,rec,polling=false,role=false,serial=0,inkHistory=[],undone=[],stroke,killTimer
const id=()=>Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
function log(text){
 let arr=JSON.parse(sessionStorage.events||'[]');arr.unshift(new Date().toLocaleTimeString()+' · '+text)
 sessionStorage.events=JSON.stringify(arr.slice(0,12));$('log').replaceChildren(...arr.slice(0,5).map(s=>node('p',s)))
}
function post(p,obj){if(p?.dc?.readyState==='open')p.dc.send(JSON.stringify(obj))}
function broadcast(obj){for(let p of peers.values())post(p,obj)}
function show(){let selected=$('dest').value;$('dest').replaceChildren();$('peers').replaceChildren()
 for(let [uid,m] of pending){
 let a=node('div','','entry');a.append(node('p',m.name+(known().includes(m.name)?' (remembered name)':'')+' • Check code '+m.pin),button(m.basic||!window.RTCPeerConnection?'Approve • JPEG only':'Approve view',async()=>{
 let basic=m.basic||!window.RTCPeerConnection
 pending.delete(uid);show();await api('approve',{id:uid,basic})
 if(basic){basicPeers.set(uid,m.name);show();log('JPEG viewer approved');return}
 await make(uid,m.name,true)
 }),button('Remember name',()=>remember(m.name)),button('Deny',()=>kick(uid)));$('peers').append(a)}
 for(let [uid,name] of basicPeers){
 let box=node('div',name+' • JPEG ','entry');box.append(button('Disconnect',()=>kick(uid)));$('peers').append(box)
 }
 for(let [uid,p] of peers){
 if(p.dc?.readyState==='open')$('dest').add(new Option(p.name,uid))
 let a=node('div','','entry')
 a.append(node('p',p.name+' · '+p.pc.connectionState+' '+(p.power||'')),button(p.control?'Revoke input':'Allow input',()=>{
 p.control=!p.control;post(p,{t:'rights',allow:p.control});show()
 }),button('Disconnect',()=>kick(uid)))
 $('peers').append(a)}
 if(peers.has(selected))$('dest').value=selected
}
function drop(uid){
 basicPeers.delete(uid);pending.delete(uid);let p=peers.get(uid)
 if(p){peers.delete(uid);p.pc.close();log('Disconnected '+p.name)}
 for(let [i,x] of outbox)if(x.p===p){x.status.textContent='Disconnected';outbox.delete(i)}
 for(let [i,x] of inbox)if(x.p===p){x.busy=false;inbox.delete(i)}
 if(!isHost){$('pin').textContent='Disconnected. Scan a fresh code.';receiving=false;$('still').hidden=true;$('still').removeAttribute('src');v.srcObject=null;v.hidden=true;screenEl.hidden=false;role=false;$('state').textContent='DISCONNECTED';$('rights').textContent='Scan a fresh invite to reconnect.'}
 show()
}
function kick(uid){drop(uid);api('kick',{id:uid}).catch(()=>{})}
function clearAll(){for(let k of [...peers.keys(),...pending.keys(),...basicPeers.keys()])drop(k);partial.clear();$('desktop').checked=false}
async function newInvite(url){
 await qr($('invite'),url)
 if(url)$('info').textContent='Scan on trusted Wi-Fi. Invite expires in 3 minutes. Refresh for a new code.'
}
on('renew',async()=>newInvite(await api('rotate')))
on('panic',async()=>{stop();clearAll();await newInvite(await api('panic'));toast('Connections closed')})
on('leave',()=>{polling=false;kick(self)})
on('joinBtn',async()=>{
 if(!secret)return toast('Scan the host QR code first.')
 let d=await api('join',{basic:$('basic').checked||!window.RTCPeerConnection,name:$('name').value||'Viewer'})
 self=secret=d.id;$('pin').textContent='Match this code on the host: '+d.pin
 $('joinBtn').disabled=true;poll()
})
async function poll(){
 if(polling)return;polling=true
 while(polling){
 try{
 for(let m of await api('poll')){
 if(m.type==='basic'&&!isHost&&!receiving){receiving=true;document.body.classList.add('jpeg');$('request').hidden=true;$('rights').textContent='JPEG compatibility • view only';fetchStill()}
 if(m.type==='ask'&&isHost){pending.set(m.id,m);show();log('Request '+m.name)}
 if(m.type==='left')drop(m.id)
 if(m.type==='signal'){
 if(!isHost&&m.data.type==='offer')await make(self,'Host',false,m.data)
 else if(isHost&&m.data.type==='answer')await peers.get(m.id)?.pc.setRemoteDescription(m.data)
 }
 }
 }catch(e){if(!isHost){drop(self);polling=false;$('pin').textContent='Session ended. Ask for a new QR.';return}
 $('state').textContent='CHECK LOCAL SERVER'}
 await new Promise(r=>setTimeout(r,1100))
 }
}
async function signal(p,desc){
 await p.pc.setLocalDescription(desc)
 if(p.pc.iceGatheringState!=='complete')await new Promise(ok=>{
 let done=()=>{if(p.pc.iceGatheringState==='complete')ok()};p.pc.onicegatheringstatechange=done;setTimeout(ok,3500)})
 await api('signal',{id:p.uid,data:p.pc.localDescription})
}
async function make(uid,name,offer,desc){
 let pc=new RTCPeerConnection({iceServers:[]}),p={uid,name,pc,control:false}
 peers.set(uid,p);show()
 pc.onconnectionstatechange=()=>{
 show()
 if(pc.connectionState==='failed'&&peers.get(uid)===p)kick(uid)
 if(pc.connectionState==='disconnected')$('state').textContent='RECONNECTING'
 if(pc.connectionState==='connected')$('state').textContent='CONNECTED'
 }
 if(offer){
 p.video=pc.addTransceiver('video',{direction:'sendonly'}).sender
 p.audio=pc.addTransceiver('audio',{direction:'sendonly'}).sender
 await replace(p)
 channel(p,pc.createDataChannel('studio'));await signal(p,await pc.createOffer())
 }else{
 let incoming=new MediaStream()
 pc.ontrack=e=>{incoming.addTrack(e.track);v.srcObject=incoming;v.play().catch(()=>{})}
 pc.ondatachannel=e=>channel(p,e.channel)
 await pc.setRemoteDescription(desc);await signal(p,await pc.createAnswer())
 }
}
async function replace(p){
 if(!p.video)return
 await p.video.replaceTrack(stream?.getVideoTracks()[0]||null)
 await p.audio.replaceTrack(stream?.getAudioTracks()[0]||null)
}
function channel(p,dc){
 p.dc=dc;dc.binaryType='arraybuffer'
 dc.onopen=async()=>{
 log('Connected '+p.name);show()
 if(isHost){post(p,{t:'mode',mode});post(p,{t:'rights',allow:false})}
 else{$('request').hidden=true;$('rights').textContent='View only'}
 if(navigator.getBattery){let b=await navigator.getBattery();post(p,{t:'power',value:Math.round(100*b.level)})}
 }
 dc.onclose=()=>{if(peers.get(p.uid)===p)drop(p.uid)}
 dc.onmessage=e=>{
 if(typeof e.data!=='string')return chunk(p,e.data)
 if(e.data.length>65000)return
 try{receive(p,JSON.parse(e.data))}catch{toast('Invalid peer message')}
 }
}
function receive(p,m){
 if(m.t==='ping')return post(p,{t:'pong',at:m.at})
 if(m.t==='pong')p.rtt=Math.round(performance.now()-m.at)
 if(m.t==='power'){p.power=Number(m.value)+'%';show()}
 if(m.t==='mode'&&!isHost){v.hidden=m.mode==='idle';screenEl.hidden=!v.hidden;$('state').textContent='HOST • '+m.mode;v.play().catch(()=>{})}
 if(m.t==='rights'&&!isHost){role=m.allow;$('rights').textContent=role?'Input enabled':'View only'}
 if(m.t==='input'&&isHost&&p.control)apply(m)
 if(m.t==='stroke'&&isHost&&p.control&&Array.isArray(m.points)&&m.points.length<=1000&&m.points.every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))&&/^#[0-9a-f]{6}$/i.test(m.color)&&[0,1,2].includes(m.layer)&&m.size>=1&&m.size<=30){inkHistory.push(m);renderInk()}
 if(m.t==='text'&&typeof m.text==='string'&&confirm(p.name+' offers text. Show in transfer box?'))$('copy').value=m.text.slice(0,8000)
 if(m.t==='offer')acceptFile(p,m)
 if(m.t==='accept'&&outbox.get(m.id)?.p===p)sendChunks(p,m)
 if(m.t==='reject'&&outbox.get(m.id)?.p===p){outbox.get(m.id).status.textContent='Declined';outbox.delete(m.id)}
}
if(isHost){
 api('init').then(async d=>{
 $('native').hidden=!d.desktop
 if(d.url){poll();await newInvite(d.url)}else $('renew').disabled=true
 }).catch(()=>toast('Local tools available. Start run.py to connect.'))
}
function pattern(t){
 let w=screenEl.width,h=screenEl.height
 g.fillStyle='#101e31';g.fillRect(0,0,w,h)
 for(let i=0;i<42;i++){
 g.beginPath();g.strokeStyle='hsl('+(182+i)+',86%,'+(42+i*.8)+'%)';g.lineWidth=1.8
 for(let x=0;x<=w;x+=5)g.lineTo(x,h*(.58+.17*Math.sin(x*6/w+t+i*.07)+.09*Math.cos(x*10/w-t+i*.06)+i*.006))
 g.stroke()}
 g.fillStyle='#effaff';g.font='bold '+w*.062+'px system-ui';g.fillText('ScreenBridge',w*.065,h*.215)
 g.font=w*.022+'px monospace';g.fillText(mode==='idle'?'STANDBY   /   FIELDKIT 03':'SIGNAL   /   '+t.toFixed(1)+' s',w*.067,h*.31)
}
pattern(0)
function stop(){
 if(basicPeers.size)fetch("/still",{method:"POST",headers:{"X-Pair":secret}})
 ++serial;clearInterval(clock)
 if(rec?.state==='recording')rec.stop()
 stream?.getTracks().forEach(t=>t.stop());stream=null;mode='idle'
 v.srcObject=null;v.hidden=true;screenEl.hidden=false;pattern(0)
 for(let p of peers.values())replace(p)
 broadcast({t:'mode',mode});$('state').textContent='STANDBY'
}
async function start(which){
 stop();let run=serial,rate=+$('fps').value,h=+$('size').value
 if(which==='display'){
 if(!navigator.mediaDevices?.getDisplayMedia)return toast('Use a desktop browser on localhost for screen capture.')
 let chosen=await navigator.mediaDevices.getDisplayMedia({video:{height:{ideal:h},frameRate:{ideal:rate}},audio:$('audio').checked})
 if(run!==serial){chosen.getTracks().forEach(t=>t.stop());return}
 stream=chosen;stream.getVideoTracks()[0].onended=()=>{if(run===serial)stop()}
 v.srcObject=stream;v.hidden=false;screenEl.hidden=true;v.play().catch(()=>{})
 }else{
 screenEl.width=Math.round(h*16/9);screenEl.height=h
 let begin=performance.now()
 let tick=()=>{if(which==='drive'){drive((performance.now()-begin)/1000)}else if(which==='board'){g.fillStyle='#122234';g.fillRect(0,0,screenEl.width,h);g.drawImage(paper,0,0,screenEl.width,h)}else pattern((performance.now()-begin)/1000)}
 tick();clock=setInterval(tick,1000/rate)
 stream=screenEl.captureStream?.(rate)||null
 }
 mode=which;$('state').textContent='LIVE • '+mode
 for(let p of peers.values())await replace(p)
 broadcast({t:'mode',mode})
}
on('race',()=>start('drive'));on('share',()=>start('display'));on('test',()=>start('signal'));on('board',()=>start('board'));on('stop',stop)
on('full',()=>$('stage').requestFullscreen?.());on('sound',()=>{v.muted=!v.muted;v.play();$('sound').textContent=v.muted?'Play audio':'Mute'})
on('pause',()=>{if(receiving){paused=!paused;$('pause').textContent=paused?'Resume':'Pause';return}if(v.paused)v.play();else v.pause();$('pause').textContent=v.paused?'Resume':'Pause'})
on('pip',()=>!v.hidden&&v.requestPictureInPicture?v.requestPictureInPicture():toast('Select live video in a browser with PiP.'))
on('snap',()=>{let a=screenEl;if(receiving&&$('still').naturalWidth){a=node('canvas','');a.width=$('still').naturalWidth;a.height=$('still').naturalHeight;a.getContext('2d').drawImage($('still'),0,0)}else if(!v.hidden&&v.videoWidth){a=node('canvas','');a.width=v.videoWidth;a.height=v.videoHeight;a.getContext('2d').drawImage(v,0,0)}
 a.toBlob(b=>download('frame.png',b))})
on('record',()=>{
 if(rec?.state==='recording')return rec.stop()
 if(!stream||!window.MediaRecorder)return toast('Start a supported source first')
 if(!confirm('Record this source locally for up to 2 minutes? Obtain consent first.'))return
 let data=[],r=rec=new MediaRecorder(stream)
 r.ondataavailable=e=>data.push(e.data);r.onstop=()=>{download('capture.'+(r.mimeType.includes('mp4')?'mp4':'webm'),new Blob(data,{type:r.mimeType}));$('record').textContent='Record'}
 r.start(1000);$('record').textContent='End recording';setTimeout(()=>{if(r.state==='recording')r.stop()},120000)
})
$('wall').onchange=e=>{
 let k=e.target.selectedIndex
 let surface=receiving?$('still'):v;surface.style.transformOrigin=(k===1||k===3||k===5?'left':k?'right':'center')+' '+(k>=5?'bottom':k>=3?'top':'center')
 surface.style.transform=k>2?'scale(2)':k?'scaleX(2)':'none'
}
let chart=[]
setInterval(async()=>{
 let kb=0,fps=0,rtt=0
 for(let p of peers.values()){
 post(p,{t:'ping',at:performance.now()});rtt=Math.max(rtt,p.rtt||0)
 for(let a of (await p.pc.getStats()).values())if(a.type===(isHost?'outbound-rtp':'inbound-rtp')&&a.kind==='video'){
 let b=a.bytesSent||a.bytesReceived||0
 if(p.prev&&a.timestamp>p.prev.t)kb+=8*(b-p.prev.b)/(a.timestamp-p.prev.t)
 p.prev={t:a.timestamp,b};fps=Math.max(fps,a.framesPerSecond||0)
 }
 if(isHost&&$('adapt').checked&&p.video?.track){
 let opt=p.video.getParameters()
 if(opt.encodings?.length){let max=rtt>350?400000:rtt>150?1000000:3500000
 if(opt.encodings[0].maxBitrate!==max){opt.encodings[0].maxBitrate=max;p.video.setParameters(opt).catch(()=>{})}}
 }
 }
 if(receiving){
 kb=jpegBytes*8/1000;$('stats').textContent=jpegCount+' fps · '+Math.round(kb)+' kb/s · View only';jpegCount=jpegBytes=0
 }else if(!peers.size&&basicPeers.size)$('stats').textContent=basicPeers.size+' compatibility viewer(s)'
 else $('stats').textContent=peers.size?Math.round(fps)+' fps · '+Math.round(kb)+' kb/s · '+rtt+' ms RTT':'Offline preview · no peers'
 chart.push(kb);if(chart.length>80)chart.shift()
 let c=$('graph').getContext('2d');c.clearRect(0,0,640,64);c.fillStyle='#64caff';chart.forEach((x,i)=>c.fillRect(i*8,64,6,-2-60*x/Math.max(1,...chart)))
},1000)
// Data channel transfers. One binary stream per peer. Files stay in memory until saved.
let chosen=[]
$('files').onchange=e=>chosen=[...e.target.files]
$('drop').ondragover=e=>e.preventDefault()
$('drop').ondrop=e=>{e.preventDefault();chosen=[...e.dataTransfer.files];toast(chosen.length+' files ready')}
function recipient(){let p=peers.get($('dest').value);if(!p)throw Error('Connect a device first.');return p}
on('sendText',()=>post(recipient(),{t:'text',text:$('copy').value.slice(0,8000)}))
on('clipboard',async()=>{if(navigator.clipboard){await navigator.clipboard.writeText($('copy').value);toast('Copied')}else{$('copy').select();toast('Use Copy on the selected text.')}})
on('sendFiles',()=>{
 let p=recipient()
 if(!chosen.length)return toast('Choose files first.')
 for(let f of chosen){
 if(!f.size||f.size>128*1024**2){toast('Choose nonempty files up to 128 MiB each.');continue}
 let i=id(),status=node('p','Offered '+f.name)
 $('transfers').prepend(status);outbox.set(i,{p,f,status})
 post(p,{t:'offer',id:i,name:f.name,size:f.size,modified:f.lastModified})}
})
function acceptFile(p,m){
 if(!Number.isSafeInteger(m.size)||m.size<1||m.size>128*1024**2||typeof m.name!=='string'||m.name.length>300||typeof m.id!=='string')return
 let k=JSON.stringify([p.uid,m.name,m.size,m.modified])
 let box=node('div','','entry'),title=node('p',p.name+' offers '+m.name+' · '+(m.size/1048576).toFixed(2)+' MiB')
 box.append(title,button('Accept',()=>{
 if(p.busy)return toast('Finish the current transfer first.')
 let x=partial.get(k)||{parts:[],size:0}
 x.p=p;x.id=m.id;x.k=k;x.meta=m;x.box=box
 box.replaceChildren(title);x.title=title;partial.set(k,x);inbox.set(m.id,x);p.busy=m.id
 box.append(button('Pause',()=>{post(p,{t:'reject',id:m.id});p.busy=null;inbox.delete(m.id);title.textContent='Paused. Re-offer this file to resume.'}))
 post(p,{t:'accept',id:m.id,offset:x.size})
 }),button('Decline',()=>{post(p,{t:'reject',id:m.id});box.remove()}))
 $('transfers').prepend(box)
}
async function sendChunks(p,m){
 let x=outbox.get(m.id);if(x.sending||!Number.isSafeInteger(m.offset)||m.offset<0||m.offset>x.f.size)return
 x.sending=true
 let prefix=new TextEncoder().encode(m.id.padEnd(48))
 for(let i=m.offset;i<x.f.size;i+=16000){
 while(p.dc.bufferedAmount>400000&&outbox.has(m.id))await new Promise(r=>setTimeout(r,30))
 if(!outbox.has(m.id)||p.dc.readyState!=='open')return
 let buf=new Uint8Array(await x.f.slice(i,i+16000).arrayBuffer()),bytes=new Uint8Array(48+buf.length)
 bytes.set(prefix);bytes.set(buf,48);p.dc.send(bytes)
 x.status.textContent=x.f.name+' '+Math.floor(100*(i+buf.length)/x.f.size)+'% sent'
 }
 log('Sent '+x.f.name);outbox.delete(m.id)
}
function chunk(p,buf){
 if(buf.byteLength<49||buf.byteLength>16048)return
 let i=new TextDecoder().decode(buf.slice(0,48)).trim(),x=inbox.get(i)
 if(!x||x.p!==p||p.busy!==i||x.size+buf.byteLength-48>x.meta.size)return
 x.parts.push(buf.slice(48));x.size+=buf.byteLength-48
 x.title.textContent=x.meta.name+' '+Math.floor(100*x.size/x.meta.size)+'%'
 if(x.size===x.meta.size){
 x.box.replaceChildren(button('Save '+x.meta.name,()=>{download(x.meta.name,new Blob(x.parts));x.box.remove()}))
 log('Received '+x.meta.name);partial.delete(x.k);inbox.delete(i);p.busy=null
 }
}
function renderInk(){
 ink.clearRect(0,0,1280,720)
 for(let l=0;l<3;l++){
 let tmp=node('canvas','');tmp.width=1280;tmp.height=720
 let c=tmp.getContext('2d');c.lineCap=c.lineJoin='round'
 for(let s of inkHistory)if(s.layer===l){
 c.globalCompositeOperation=s.kind==='Eraser'?'destination-out':'source-over'
 c.globalAlpha=s.kind==='Marker'?.23:1;c.strokeStyle=s.color
 s.points.forEach(([x,y,force],i)=>{
 let a=s.points[i-1]||[x+.1,y]
 c.lineWidth=Math.max(1,Math.min(60,s.size*force));c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(x,y);c.stroke()})
 }
 ink.drawImage(tmp,0,0)
 }
}
function plotInk(e){
 let r=paper.getBoundingClientRect()
 stroke.points.push([(e.clientX-r.left)*1280/r.width,(e.clientY-r.top)*720/r.height,e.pressure?e.pressure*2:1])
 renderInk()
}
paper.onpointerdown=e=>{
 if(!e.isPrimary)return
 paper.setPointerCapture(e.pointerId);undone=[];stroke={t:'stroke',color:$('color').value,size:+$('weight').value,layer:$('layer').selectedIndex,kind:$('brush').value,points:[]};inkHistory.push(stroke);plotInk(e)
}
paper.onpointermove=e=>{if(stroke&&e.isPrimary&&stroke.points.length<1000)plotInk(e)}
paper.onlostpointercapture=()=>{if(stroke&&!isHost&&role)broadcast(stroke);stroke=null}
on('undo',()=>{if(inkHistory.length)undone.push(inkHistory.pop());renderInk()})
on('redo',()=>{if(undone.length)inkHistory.push(undone.pop());renderInk()})
on('clear',()=>{if(confirm('Clear this board?')){inkHistory=[];undone=[];renderInk()}})
on('png',()=>paper.toBlob(b=>download('drawing.png',b)))
on('svg',()=>{
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">',seq=0
 for(let layer=0;layer<3;layer++){
 let group=''
 for(let s of inkHistory.filter(s=>s.layer===layer)){
 let erase=s.kind==='Eraser',path=''
 s.points.forEach(([x,y,f],i)=>{
 let [a,b]=s.points[i-1]||[x+.1,y]
 path+='<path d="M'+a+' '+b+'L'+x+' '+y+'" stroke-linecap="round" stroke="'+(erase?'black':s.color)+'" stroke-width="'+Math.max(1,Math.min(60,s.size*f))+'" opacity="'+(s.kind==='Marker'?.23:1)+'"/>'
 })
 if(erase){let key='m'+(++seq);group='<mask id="'+key+'"><rect width="1280" height="720" fill="white"/>'+path+'</mask><g mask="url(#'+key+')">'+group+'</g>'}
 else group+=path
 }
 svg+='<g id="layer'+(layer+1)+'">'+group+'</g>'
 }
 download('drawing.svg',new Blob([svg+'</svg>'],{type:'image/svg+xml'}))
})
let x=50,y=50,scale=1,slide=1
function input(key,a=0,b=0,text=''){
 let m={t:'input',key,x:Math.round(a),y:Math.round(b),text}
 if(!isHost&&role)broadcast(m)
 apply(m)
}
function apply(m){
 const key=m.key
 if(['leftStick','rightStick','Steer'].includes(key))wheel=Math.max(-1,Math.min(1,m.x/60))
 if(['Gas','Boost','A','R2'].includes(key))velocity=Math.min(3,velocity+.25)
 if(['Brake','B','L2'].includes(key))velocity=Math.max(.3,velocity-.3)
 if(key==='move'||key==='laser'){
 x=Math.max(0,Math.min(100,x+m.x*.14));y=Math.max(0,Math.min(100,y+m.y*.18))
 $('laser').hidden=false;$('laser').style.left=x+'%';$('laser').style.top=y+'%'
 }else if(key==='zoom'){scale=Math.max(1,Math.min(3,scale+m.x*.01));screenEl.style.transform='scale('+scale+')'}
 else if(key==='text')$('scratch').textContent=String(m.text).slice(0,1000)
 else if(key==='next'||key==='prev')slide=Math.max(1,slide+(key==='next'?1:-1))
 $('feedback').textContent=(isHost&&$('desktop').checked?'Windows • ':role?'Paired • ':'Preview • ')+key+' '+m.x+', '+m.y+' · Slide '+slide
 if(isHost&&$('desktop').checked&&['move','click','right','up','down','prev','next','play','vol+','vol-','mute','track','back'].includes(key))api('input',m).catch(()=>{$('desktop').checked=false})
}
$('desktop').onchange=()=>{if($('desktop').checked&&!confirm('Allow approved input peers to control Windows pointer, volume and slides for five minutes?'))$('desktop').checked=false
 clearTimeout(killTimer);killTimer=setTimeout(()=>$('desktop').checked=false,300000)}
let fingers=new Map(),moved=false,when=0
$('pad').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY]);moved=fingers.size>1;when=Date.now()}
$('pad').onpointermove=e=>{
 let a=fingers.get(e.pointerId);if(!a)return
 let dx=e.clientX-a[0],dy=e.clientY-a[1]
 if(Math.abs(dx)+Math.abs(dy)>1)moved=true
 if(fingers.size>1){
 let q=[...fingers.entries()].find(([id])=>id!==e.pointerId)[1]
 let delta=Math.hypot(e.clientX-q[0],e.clientY-q[1])-Math.hypot(a[0]-q[0],a[1]-q[1])
 if(Math.abs(delta)>3)input('zoom',delta)
 else if(Math.abs(dy)>3)input(dy>0?'down':'up')
 }else input($('deck').value==='Presentation'?'laser':'move',dx,dy)
 fingers.set(e.pointerId,[e.clientX,e.clientY])
}
$('pad').onlostpointercapture=e=>{fingers.delete(e.pointerId);if(!moved&&Date.now()-when<250)input('click')}
on('typeBtn',()=>input('text',0,0,$('typed').value.slice(0,1000)))
for(let i=0;i<=9;i++)$('numbers').append(button(i,()=>$('typed').value+=i))
const actions={Touchpad:['click','right','up','down'],Presentation:['prev','next','back','play','track','vol-','vol+','mute'],Gamepad:['L1','L2','R1','R2'],Racing:['Brake','Gas','Drift','Boost']}
function deck(){
 let k=$('deck').value
 $('game').hidden=!['Gamepad','Racing'].includes(k);$('keyboard').hidden=k!=='Keyboard';$('pad').hidden=!['Touchpad','Presentation'].includes(k)
 $('keys').replaceChildren(...(actions[k]||[]).map(key=>button(key,()=>input(key))))
}
$('deck').onchange=deck
for(let k of 'ABXY')$('abxy').append(button(k,()=>input(k)))
for(let k of ['leftStick','rightStick']){
 let el=$(k)
 el.onpointerdown=e=>el.setPointerCapture(e.pointerId)
 el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId)){let r=el.getBoundingClientRect();input(k,(e.clientX-r.left-r.width/2)*$('gain').value/10,(e.clientY-r.top-r.height/2)*$('gain').value/10)}}
 el.onlostpointercapture=()=>input(k)
}
let steer=false
function turn(e){if(e.gamma!=null)input('Steer',e.gamma*$('gain').value/10)}
on('tilt',async()=>{
 if(!window.DeviceOrientationEvent)return toast('Tilt requires device orientation support and a secure context.')
 if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return
 steer=!steer;window[steer?'addEventListener':'removeEventListener']('deviceorientation',turn);$('tilt').textContent=steer?'Stop tilt':'Tilt steering'
})
let profile=JSON.parse(localStorage.controls||'{}')
$('deck').value=profile.deck||'Touchpad';$('gain').value=profile.gain||10;$('abxy').parentElement.classList.toggle('swap',!!profile.swap)
on('layout',()=>$('abxy').parentElement.classList.toggle('swap'))
on('savePad',()=>{localStorage.controls=JSON.stringify({deck:$('deck').value,gain:$('gain').value,swap:$('abxy').parentElement.classList.contains('swap')});toast('Layout saved')})
function shortcuts(){
 let items=JSON.parse(localStorage.quick||'[]')
 $('shortcuts').replaceChildren(...items.map(k=>button(k,()=>input(k))))
}
on('custom',()=>{
 let k=prompt('Choose click, right, up, down, prev, next, play, mute, vol+, vol-, track, back or reset')
 if(k==='reset')localStorage.quick='[]'
 else if(Object.values(actions).flat().includes(k))localStorage.quick=JSON.stringify([...new Set([...JSON.parse(localStorage.quick||'[]'),k])])
 shortcuts()
})
deck();shortcuts()
async function fetchStill(){
 if(!receiving)return
 try{
 let r=await fetch('/still',{headers:{'X-Pair':secret}})
 if(r.status===403)return drop(self)
 if(!receiving)return
 if(r.status===204){$('still').hidden=true;screenEl.hidden=false;$('state').textContent='STANDBY'}
 else if(r.ok&&!paused){
 let jpg=await r.blob();jpegCount++;jpegBytes+=jpg.size;let src=URL.createObjectURL(jpg)
 try{if(!receiving)return;$('still').src=src;await $('still').decode()
 if(receiving){$('still').hidden=false;screenEl.hidden=true;$('state').textContent='LIVE • JPEG'}}
 finally{URL.revokeObjectURL(src)}
 }
 }catch{$('state').textContent='RECONNECTING'}
 if(receiving)setTimeout(fetchStill,160)
}
let jpegCount=0,jpegBytes=0,busy=false
setInterval(async()=>{
 if(!isHost||!basicPeers.size||mode==='idle'||busy)return
 busy=true;let current=serial
 try{
 let src=mode==='display'?v:screenEl
 if(src===v&&!v.videoWidth)return
 let w=960,h=src===v?Math.round(960*v.videoHeight/v.videoWidth):540
 let a=node('canvas','');a.width=w;a.height=h;a.getContext('2d').drawImage(src,0,0,w,h)
 let blob=await new Promise(ok=>a.toBlob(ok,'image/jpeg',.7))
 if(serial===current)await fetch('/still',{method:'POST',headers:{'X-Pair':secret},body:blob})
 }finally{busy=false}
},180)
function known(){return JSON.parse(localStorage.remembered||'[]')}
function remember(name){
 let arr=new Set(known());if(name)arr.add(name)
 localStorage.remembered=JSON.stringify([...arr])
 let box=$('remembered');box.replaceChildren()
 for(let x of arr)box.append(button('Forget '+x,()=>{arr.delete(x);localStorage.remembered=JSON.stringify([...arr]);remember()}))
}
remember()
on('useText',async()=>{await navigator.clipboard.writeText($('scratch').textContent);toast('Copied. Paste into your chosen application.')})
let wheel=0,velocity=1
function drive(t){
 let w=screenEl.width,h=screenEl.height
 g.fillStyle='#071727';g.fillRect(0,0,w,h)
 const sky=g.createLinearGradient(0,0,0,h*.4);sky.addColorStop(0,'#153656');sky.addColorStop(1,'#f19774');g.fillStyle=sky;g.fillRect(0,0,w,h*.4)
 g.fillStyle='#ffd87f';g.beginPath();g.arc(w*.6,h*.29,h*.075,0,7);g.fill()
 for(let i=0;i<90;i++){
 let y=i/90,z=y*y,x=w*(.5+.13*Math.sin(t*.8+y*2)*(1-y)),top=h*(.4+z*.6),size=w*(.025+.43*z)
 g.fillStyle='#263342';g.fillRect(x-size,top,2*size,h*.018)
 g.fillStyle=Math.floor(y*14-t*velocity*7)%2?'#4fecde':'#214d58'
 for(let sign of [-1,1])g.fillRect(x+sign*size,top,w*.012,h*.018)
 if(Math.floor(y*12-t*velocity*6)%2)g.fillRect(x,top,w*.008,h*.018)
 }
 let x=w*(.5+.26*wheel)
 g.fillStyle='#48b2fb';g.fillRect(x-w*.05,h*.8,w*.1,h*.09);g.fillStyle='#a7e7fe';g.fillRect(x-w*.035,h*.77,w*.07,h*.05)
 g.fillStyle='#ff5560';for(let sign of [-1,1])g.fillRect(x+w*.035*sign-w*.012,h*.83,w*.024,h*.025)
 g.fillStyle='white';g.font='bold '+w*.024+'px monospace';g.fillText('DRIVE LAB    '+Math.round(velocity*40)+' km/h    •    DEMO',w*.04,h*.10)
}
