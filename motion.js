

const ctx=$('wave').getContext('2d')
let lastPlot=-100,trigger=4,playback,timer,stored=false;let rows=[],running=false,sim=false,begin,watch,job,last,high,n,baseline,run=0,fix
function motion(e){
 let g=e.rotationRate
 spin=g?Math.round(Math.hypot(g.alpha||0,g.beta||0,g.gamma||0)):null
 let a=e.accelerationIncludingGravity
 if(!running||sim||!a||[a.x,a.y,a.z].some(x=>!Number.isFinite(x)))return
 let mag=Math.hypot(a.x,a.y,a.z)
 if(mag<1&&!baseline)return
 baseline=baseline||mag
 baseline+=.025*(mag-baseline)
 sample(mag-baseline)
}
function sample(v,t=(performance.now()-begin)/1000){
 if(rows.length&&t-rows.at(-1)[0]<.018)return
 let hit=t>.6&&Math.abs(v)>trigger&&t-last>.8
 if(hit){n++;last=t}
 high=Math.max(high,Math.abs(v))
 let f=fix&&Date.now()-fix.timestamp<10000?fix.coords:null
 rows.push([t,v,+hit,f?.latitude??'',f?.longitude??'',f?.accuracy??'',f?.speed??'',sim?Math.round(9*Math.abs(Math.sin(t))):spin??''])
 if(rows.length>=40000)stop()
}
function draw(at){
 let t=running?(performance.now()-begin)/1000:rows.at(-1)?.[0]||0
 if(at!=null)t=at
 $('clock').textContent=[Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':')
 $('count').textContent=n||0;$('peak').textContent=(high||0).toFixed(1)
 $('points').textContent=rows.length+' samples'
 let c=ctx;c.clearRect(0,0,840,230)
 c.strokeStyle='#34393c';c.beginPath()
 for(let x=0;x<=840;x+=84){c.moveTo(x,0);c.lineTo(x,230)}
 for(let y of [115-16*trigger,115,115+16*trigger]){c.moveTo(0,y);c.lineTo(840,y)}c.stroke()
 c.beginPath();c.strokeStyle='#ff844f';c.lineWidth=3
 let end=at==null?rows.length:rows.findIndex(r=>r[0]>at);if(end<0)end=rows.length
 for(let [s,v,h] of rows.slice(Math.max(0,end-600),end)){
 let x=840-(t-s)*84,y=Math.min(225,Math.max(5,115-v*16))
 c.lineTo(x,y);if(h){c.fillStyle='#fff';c.fillRect(x-5,y-5,10,10)}
 }c.stroke();c.lineWidth=1;plot(t);dashboard(t)
}
function stop(){
 running=false;clearInterval(job);removeEventListener('devicemotion',motion)
 if(watch!=null)navigator.geolocation.clearWatch(watch)
 watch=null;$('start').textContent='Record ride';$('demo').disabled=$('gps').disabled=false;$('save').disabled=!rows.length
 $('note').textContent=rows.length?'Ride complete. Impacts can include speed bumps and phone movement.':'No motion data. Check browser sensor permissions or try simulation.'
 controls(false);draw();if(rows.length)review()
}
async function startRide(fake){
 if(running)return stop()
 if(rows.length&&!stored&&!confirm('Replace the current unsaved ride?'))return
 pause();if(!fake)try{
 if(!window.DeviceMotionEvent)throw Error()
 if(DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted')throw Error()
 }catch{$('note').textContent='Motion unavailable. Open localhost in Chrome and allow sensors.';return}
 rideInfo={vehicle:$('vehicle').value,weather:$('weather').value};running=true;sim=fake;rows=[];last=-2;high=n=baseline=0;fix=null;begin=performance.now();let ticket=++run
 trigger=+$('limit').value;stored=false;controls(true);$('start').textContent='Stop ride';$('demo').disabled=$('gps').disabled=$('save').disabled=true
 $('mode').textContent=sim?'SIMULATED / 15 SECONDS':'LIVE / MOTION'
 $('note').textContent=sim?'Synthetic ride with three simulated impacts.':'Recording. Keep the screen on and the phone fixed.'
 $('locationNote').textContent='This session stays in memory until you reload or start again.'
 if(!sim){
 addEventListener('devicemotion',motion)
 if($('gps').checked&&navigator.geolocation)watch=navigator.geolocation.watchPosition(f=>{if(ticket===run&&running){fix=f;$('locationNote').textContent='GPS accuracy ±'+Math.round(f.coords.accuracy)+' m. CSV contains coordinates.'}},()=>{if(ticket===run)$('locationNote').textContent='GPS unavailable. Motion recording continues.'},{enableHighAccuracy:true})
 }
 job=setInterval(()=>{
 let t=(performance.now()-begin)/1000
 if(sim){
 for(let j=rows.length+1;j<=Math.min(300,Math.floor(t*20));j++){
 let u=j/20;sample(.28*Math.sin(u*21)+.36*Math.sin(u*11)+[3,7,12].reduce((s,k)=>s+7*Math.exp(-((u-k)**2)/.015),0),u)}
 if(t>=15)return stop()}
 else if(t>4&&!rows.length)$('note').textContent='Waiting for motion data. Check browser permissions.';else if(!sim&&rows.length)$('note').textContent='Recording motion. Keep this tab in front.'
 draw()
 },50)
}
$('start').onclick=()=>startRide(false);$('demo').onclick=()=>startRide(true)
$('save').onclick=()=>{
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['seconds,delta_m_s2,impact,latitude,longitude,accuracy_m,speed_m_s,rotation_deg_s\n'+rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}));a.download='roadpulse-'+(sim?'simulation':'live')+'-'+Date.now()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}

const path=[[0,353],[120,353],[215,258],[327,258],[443,142],[541,142],[614,215],[696,215],[840,71]]
function routePoint(t){
 let p=Math.min(7.999,Math.max(0,t/15*8)),a=path[Math.floor(p)],b=path[Math.floor(p)+1]
 return a.map((v,i)=>v+(b[i]-v)*(p%1))
}
function plot(t){
 if(running&&t>=lastPlot&&t-lastPlot<.25)return
 lastPlot=t
 const c=$('map').getContext('2d'),fake=sim||(!rows.length&&!running)
 c.fillStyle='#161e24';c.fillRect(0,0,840,440)
 function line(coords,color,w){
 if(!coords.length)return
 c.beginPath();c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round'
 coords.forEach(([x,y])=>c.lineTo(x,y));c.stroke()
 }
 function dot([x,y],r,color){c.beginPath();c.arc(x,y,r,0,7);c.fillStyle=color;c.fill()}
 let pts=[],hits=[]
 if(fake){
 c.save();c.translate(340,200);c.rotate(-Math.PI/4)
 for(let i=-800;i<=800;i+=65)for(let j=-800;j<=800;j+=92){
 c.fillStyle=(i+j)%7===0?'#21382f':'#202a30';c.fillRect(i,j,57,83)}
 c.restore()
 line([[550,520],[422,333],[310,298],[120,130],[40,-40]],'#224559',33)
 for(let i=0;i<7;i++)line([[i*140,-45],[i*140,100],[i*140+200,300],[i*140+200,440]],'#344048',6)
 line(path,'#0e1418',22);line(path,'#63727a',10)
 c.font='bold 17px system-ui';c.fillStyle='#a6b5be';c.fillText('NORTH PARK',400,95);c.fillText('RIVER RD',155,210);c.fillText('EAST GATE',652,314)
 if(sim){pts=path.slice(0,1+Math.floor(t*8/15));pts.push(routePoint(t));hits=rows.filter(r=>r[2]&&r[0]<=t).map(r=>routePoint(r[0]))}
 else{pts=path;hits=[3,7,12].map(routePoint)}
 }else{
 for(let i=0;i<840;i+=42)line([[i,0],[i,440]],'#263139',1)
 for(let i=0;i<440;i+=42)line([[0,i],[840,i]],'#263139',1)
 let a=rows.filter(r=>r[3]!==''&&r[0]<=t)
 if(a.length){
 let x=0,y=0,X=0,Y=0,cos=Math.cos(a[0][3]*Math.PI/180)
 let loc=a.map(r=>{let dx=(r[4]-a[0][4])*cos,dy=r[3]-a[0][3];x=Math.min(x,dx);X=Math.max(X,dx);y=Math.min(y,dy);Y=Math.max(Y,dy);return [dx,dy,r[2]]})
 let k=Math.min(710/Math.max(.0001,X-x),290/Math.max(.0001,Y-y))
 for(let [dx,dy,h] of loc){let p=[420+k*(dx-(X+x)/2),220-k*(dy-(Y+y)/2)];if(h)hits.push(p);if(!pts.length||pts.at(-1)[0]!==p[0]||pts.at(-1)[1]!==p[1])pts.push(p)}
 }else{
 c.fillStyle='#c5d0d3';c.font='24px system-ui';c.fillText('Motion timeline · no GPS fix',50,150)
 line([[50,276],[790,276]],'#334249',10)
 let x=s=>50+s/Math.max(1,rows.at(-1)?.[0]||t)*740
 pts=[[50,276],[x(t),276]];hits=rows.filter(r=>r[2]&&r[0]<=t).map(r=>[x(r[0]),276])
 }
 }
 line(pts,'#65e5cf',7)
 for(let p of hits){dot(p,14,'#12181e');dot(p,9,'#ff9653')}
 if(pts.length){dot(pts.at(-1),22,'#65e5cf44');dot(pts.at(-1),11,'white');dot(pts.at(-1),7,'#11b998')}
 if(rows.length)$('tag').textContent=hits.length+' marked · '+t.toFixed(1)+' s'
}
function controls(on){
 for(let id of ['vehicle','weather','cal'])$(id).disabled=on
 $('start').classList.toggle('live',on)
 for(let id of ['limit','gps','demo'])$(id).disabled=on
 for(let id of ['save','store','print'])$(id).disabled=on||!rows.length
 $('replay').hidden=on||!rows.length;$('history').hidden=on
}
function pause(){clearInterval(timer);$('play').textContent='Replay'}
function seek(t){playback=t;$('timeline').value=1000*t/(rows.at(-1)[0]||1);$('pos').textContent=t.toFixed(1)+' s';draw(t)}
function review(){
 showEvents();compareRides()
 $('mode').textContent=sim?'SIMULATION · REPLAY':'RECORDED · REPLAY'
 $('next').disabled=!n;seek(rows.at(-1)[0])
}
$('timeline').oninput=e=>{pause();seek(+e.target.value*rows.at(-1)[0]/1000)}
$('play').onclick=()=>{
 if($('play').textContent==='Pause')return pause()
 let end=rows.at(-1)[0];if(playback>=end)seek(0)
 $('play').textContent='Pause';let start=performance.now()-playback*1000
 timer=setInterval(()=>{seek(Math.min(end,(performance.now()-start)/1000));if(playback>=end)pause()},100)
}
$('next').onclick=()=>{pause();let a=rows.filter(r=>r[2]);if(a.length)seek((a.find(r=>r[0]>playback+.01)||a[0])[0])}
function library(){
 let list=$('list');list.replaceChildren();archive=[]
 try{
 for(let key of Object.keys(localStorage).filter(k=>k.startsWith('rp2-')).sort().reverse()){
 let rec=JSON.parse(localStorage.getItem(key)),item=document.createElement('div'),open=document.createElement('button'),del=document.createElement('button')
 archive.push({...rec.info,duration:rec.rows.at(-1)?.[0],trigger:rec.trigger,key,score:rec.info?.score??stats(rec.rows,rec.sim,rec.trigger).score})
 item.className='row';open.style.flex='1';open.textContent=(rec.info?.name||'Ride')+' · '+(rec.sim?'Demo':'Live')+' · '+new Date(+key.slice(4)).toLocaleString()+' · '+rec.n+' hits'
 open.onclick=()=>{
 if(rows.length&&!stored&&!confirm('Replace unsaved ride?'))return
 pause();rideInfo=rec.info||{};$('routeName').value=rideInfo.name||'';$('vehicle').value=rideInfo.vehicle||'Car';$('weather').value=rideInfo.weather||'Dry';rows=rec.rows;sim=rec.sim;trigger=rec.trigger;n=rec.n;stored=true;high=rows.reduce((v,r)=>Math.max(v,Math.abs(r[1])),0)
 $('limit').value=trigger;$('note').textContent='Saved ride loaded. Drag to inspect the ride.';$('locationNote').textContent=rows.some(r=>r[3]!=='')?'Contains GPS coordinates.':'No GPS coordinates.'
 controls(false);review();scrollTo(0,0)}
 del.textContent='Delete';del.onclick=()=>{if(confirm('Delete this saved ride?')){localStorage.removeItem(key);library()}}
 item.append(open,del);list.append(item)
 }
 if(!list.children.length)list.textContent='No rides saved yet.';compareRides()
 }catch{list.textContent='Browser storage unavailable.'}
}
$('store').onclick=()=>{
 if(rows.some(r=>r[3]!=='')&&!confirm('Save precise GPS coordinates in this browser?'))return
 try{localStorage.setItem('rp2-'+Date.now(),JSON.stringify({rows,sim,trigger,n,info:{...rideInfo,name:$('routeName').value.trim(),sim,score:stats(rows,sim,trigger).score}}));stored=true;library();$('notice').textContent='Saved on this device.'}
 catch{$('notice').textContent='Storage full or blocked. Export CSV instead.'}
}
$('print').onclick=()=>{pause();seek(rows.at(-1)[0]);window.print()}

let spin=null,archive=[],rideInfo={},updated=-1
const presets={Car:4,Motorcycle:5,Bicycle:6,Bus:4,Ambulance:3,Truck:5}
$('vehicle').onchange=()=>{$('limit').value=localStorage['s-'+$('vehicle').value]||presets[$('vehicle').value]}
$('limit').onchange=()=>localStorage['s-'+$('vehicle').value]=$('limit').value
$('vehicle').onchange()
$('cal').onclick=async()=>{
 if(!window.DeviceMotionEvent)return toast('Motion unavailable. Use Chrome on localhost.')
 if(DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted')return toast('Motion permission required')
 let values=[]
 const collect=e=>{let a=e.accelerationIncludingGravity;if(a&&a.x!=null)values.push(Math.hypot(a.x,a.y,a.z))}
 addEventListener('devicemotion',collect)
 $('note').textContent='Hold the mounted phone still for 3 seconds.'
 const keys=['start','demo','cal','vehicle','limit']
 keys.forEach(k=>$(k).disabled=true)
 setTimeout(()=>{
 removeEventListener('devicemotion',collect);keys.forEach(k=>$(k).disabled=false)
 if(values.length<10){$('note').textContent='Too few sensor readings to calibrate.';return}
 let mean=values.reduce((a,b)=>a+b,0)/values.length
 let noise=Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/values.length)
 if(noise>.7){$('note').textContent='Phone moved. Try again while parked.';return}
 $('limit').value=Math.min(6,Math.max(presets[$('vehicle').value],Math.ceil(noise*8)));$('limit').onchange()
 $('note').textContent='Noise '+noise.toFixed(2)+' m/s² · trigger '+$('limit').value+' m/s²'
 },3000)
}
function meters(a,b){
 return Math.hypot((b[3]-a[3])*111195,(b[4]-a[4])*111195*Math.cos(a[3]*Math.PI/180))
}
function stats(data,fake,threshold){
 let sum=0,hits=0,metersTotal=0,old=null,speed=null,max=0,segments=[]
 let duration=data.at(-1)?.[0]||0
 for(let r of data){
 let [t,v,h,lat,lon,acc,ms]=r
 let z=segments[Math.floor(t/5)]??={n:0,s:0,h:0}
 z.n++;z.s+=v*v;z.h+=h;sum+=v*v;hits+=h
 if(fake){speed=30+5*Math.sin(t);metersTotal=(30*t+5*(1-Math.cos(t)))/3.6}
 else if(lat!==''&&acc<=40){
 if(ms!=null&&ms!==''&&ms>=0&&ms<75)speed=ms*3.6
 if(!old)old=r
 else{
 let delta=meters(old,r),dt=t-old[0]
 if(dt>15)old=r
 else if(dt>=.5&&delta>Math.max(3,Math.min(acc,old[5])*.5)){
 if(delta/dt<75){metersTotal+=delta;if(ms===''||ms==null)speed=3.6*delta/dt}
 old=r
 }
 }
 }else speed=null
 max=Math.max(max,speed||0)
 }
 let rms=Math.sqrt(sum/Math.max(1,data.length))
 let score=Math.max(0,Math.round(100-12*rms-90*hits/Math.max(5,duration)))
 return {speed,max,rms,duration,km:metersTotal/1000,hits,score,segments}
}
const grade=s=>s>=90?'Excellent':s>=75?'Good':s>=55?'Average':s>=30?'Poor':'Critical'
const tint=s=>s>=90?'#60e1ae':s>=75?'#a5e488':s>=55?'#ffd46c':s>=30?'#ff995f':'#ff6666'
function dashboard(t){
 if(running&&t>=updated&&t-updated<.5)return
 updated=t
 if(!rows.length)return
 let data=t<rows.at(-1)[0]?rows.slice(0,Math.max(1,rows.findIndex(r=>r[0]>t))):rows
 if(!data.length)return
 let a=stats(data,sim,trigger);$('count').textContent=a.hits;$('peak').textContent=data.reduce((v,r)=>Math.max(v,Math.abs(r[1])),0).toFixed(1)
 $('speed').textContent=a.speed==null?'–':Math.round(a.speed)
 $('gauge').style.setProperty('--arc',Math.min(270,(a.speed||0)*2.25)+'deg')
 $('gyro').textContent='Rotation · '+(data.at(-1)[7]!==''&&data.at(-1)[7]!=null?data.at(-1)[7]+' °/s':'unavailable')
 $('score').textContent=a.duration>=3?a.score:'–';$('score').style.color=tint(a.score)
 $('grade').textContent=a.duration<3?'Sampling':grade(a.score)
 $('dist').textContent=a.km?a.km.toFixed(2)+' km':'–'
 $('average').textContent=a.km?'Avg '+Math.round(3600*a.km/a.duration)+' · Max '+Math.round(a.max)+' km/h':'No distance fix'
 let c=$('dna').getContext('2d')
 c.clearRect(0,0,720,100)
 let width=720/a.segments.length,worst=-1,index=0
 a.segments.forEach((z,i)=>{let v=Math.sqrt(z.s/z.n);if(v>worst){worst=v;index=i}
 c.fillStyle=tint(100-12*v-18*z.h);c.fillRect(i*width,94-Math.min(90,12+v*42),Math.max(.5,width-3),Math.min(90,12+v*42))})
 $('details').textContent='RMS '+a.rms.toFixed(2)+' m/s² · '+(a.km>.03?(a.hits/a.km).toFixed(1)+' impacts/km':'Distance too short')+' · Roughest window starts at '+index*5+' s. Experimental score.'
 if(streetOn)renderStreet(data,sim)
}
function showEvents(){
 let box=$('events');box.replaceChildren()
 rows.forEach((r,i)=>{
 if(!r[2]||box.children.length>=12)return
 let near=rows.slice(Math.max(0,i-5),i+12)
 let peak=Math.max(...near.map(x=>Math.abs(x[1])))
 let broad=near.filter(x=>Math.abs(x[1])>trigger*.6).length>=6
 let label=broad?'Possible hump':'Possible pothole'
 let degree=peak>trigger*1.6?'strong signal':'weak signal'
 box.append(button(r[0].toFixed(1)+'s • '+label+' • '+degree,()=>{pause();seek(r[0]);$('map').scrollIntoView({block:'center'})}))
 })
}
function compareRides(){
 let name=$('routeName').value.trim(),items=archive.filter(x=>x.name===name&&name&&x.vehicle===$('vehicle').value&&x.trigger===trigger&&!!x.sim===!!sim)
 let live=archive.filter(r=>!r.sim&&r.vehicle===$('vehicle').value)
 let counts=[7,30].map(days=>live.filter(r=>Date.now()-Number(r.key.slice(4))<days*86400000).length)
 let trend=$('trend');trend.replaceChildren()
 for(let r of items.slice(0,7)){
 let el=node('p',new Date(+r.key.slice(4)).toLocaleDateString()+' · '+r.weather+' · '+r.score+'/100')
 el.style.borderLeft='4px solid '+tint(r.score);el.style.paddingLeft='10px';trend.append(el)
 }
 let msg='Save two rides on the same road with matching vehicle and trigger.'
 if(items.length>=2){
 let delta=items[0].score-items[1].score
 msg='Latest change '+(delta>0?'+':'')+delta+' pts. Verify comparable speed and mount.'
 let dry=items.find(x=>x.weather==='Dry'),wet=items.find(x=>x.weather==='Monsoon')
 if(dry&&wet)msg+=' Wet vs dry '+(wet.score-dry.score)+' pts.'
 }
 $('summary').textContent=msg
 const results=$('best');results.replaceChildren()
 let options=live.filter(r=>r.name&&r.name.toLowerCase().includes($('endpoints').value.toLowerCase())&&r.trigger===trigger&&r.duration>=3)
 let groups=[...new Set(options.map(r=>r.name))].map(name=>{
 let list=options.filter(x=>x.name===name)
 return {name,avg:Math.round(list.reduce((sum,x)=>sum+x.score,0)/list.length),count:list.length}
 }).sort((a,b)=>b.avg-a.avg)
 for(let [i,r] of groups.slice(0,6).entries()){
 let p=node('p',(i?'':'Smoothest · ')+r.name+' · '+r.avg+'/100 · '+r.count+' trip(s)');p.style.color=tint(r.avg);results.append(p)
 }
 if(!groups.length)results.textContent='Save named GPS rides to compare routes.'
 let best=live.filter(r=>r.name).sort((a,b)=>b.score-a.score)[0]
 $('ranking').textContent='Live rides · '+counts[0]+' this week / '+counts[1]+' last 30 days'+(best?' · Smoothest recorded: '+best.name+' ('+best.score+')':'')
}
$('endpoints').oninput=compareRides;$('routeName').oninput=compareRides
$('vehicle').addEventListener('change',compareRides)
library();draw()
