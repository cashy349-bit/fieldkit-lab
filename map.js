let offline=[];let streetOn=false,zoom=16,center=null,follow=true,lastMap=[],isDemo=false
function world(lat,lon){
 const scale=256*2**zoom
 return [(lon+180)/360*scale,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*scale]
}
const area=$('street'),layer=node('div','', 'tiles'),trace=node('canvas','')
let attr=node('a','© OpenStreetMap contributors');attr.href='https://www.openstreetmap.org/copyright';attr.target='_blank';attr.rel='noopener'
area.append(layer,trace,attr)
function renderStreet(data,fake){
 lastMap=data;isDemo=fake
 if(!streetOn)return
 let points=data.filter(r=>r[3]!==''&&Math.abs(r[3])<85)
 let w=area.clientWidth,h=area.clientHeight
 trace.width=w;trace.height=h
 if(fake||!points.length){layer.replaceChildren();$('mapInfo').textContent='Record with GPS enabled or load a GPS ride. Simulation uses an illustrative route.';return}
 let end=points.at(-1)
 if(follow||!center)center=world(end[3],end[4])
 let x=center[0]-w/2,y=center[1]-h/2
 let tiles=new Set()
 if(!offline.length)for(let i=Math.floor(x/256);i<(x+w)/256;i++)for(let j=Math.floor(y/256);j<(y+h)/256;j++){
 if(i<0||j<0||i>=2**zoom||j>=2**zoom)continue
 let id='t'+zoom+'-'+i+'-'+j,el=$(id)
 tiles.add(id)
 if(!el){el=node('img','');el.alt='';el.id=id;el.src='https://tile.openstreetmap.org/'+zoom+'/'+i+'/'+j+'.png';el.onerror=()=>{$('mapInfo').textContent='Street tiles offline. Trace remains available.'};layer.append(el)}
 el.style.transform='translate('+Math.round(256*i-x)+'px,'+Math.round(256*j-y)+'px)'
 }
 for(let el of [...layer.children])if(!tiles.has(el.id))el.remove()
 let c=trace.getContext('2d'),p=null,marks=[]
 if(offline.length){
 c.strokeStyle='#8294a2';c.lineWidth=3;c.beginPath()
 for(let line of offline)line.forEach(([lon,lat],i)=>{let [a,b]=world(lat,lon);if(!i)c.moveTo(a-x,b-y);else c.lineTo(a-x,b-y)})
 c.stroke()
 }
 let damage=new Set(points.filter(r=>r[2]).map(r=>Math.floor(r[0]/5)))
 for(let r of points){
 let [a,b]=world(r[3],r[4]);a-=x;b-=y
 if(p&&(a!==p[0]||b!==p[1])){
 c.beginPath();c.moveTo(...p);c.lineTo(a,b);c.strokeStyle=damage.has(Math.floor(r[0]/5))?'#ff6439':'#19ac86';c.lineWidth=5;c.stroke()}
 if(r[2])marks.push([a,b,r])
 p=[a,b]
 }
 for(let [a,b] of marks){c.fillStyle='#fa5824';c.fillRect(a-6,b-6,12,12)}
 c.fillStyle='#178aff';c.beginPath();c.arc(...p,8,0,7);c.fill();c.strokeStyle='white';c.lineWidth=3;c.stroke()
 trace.onclick=e=>{let hit=marks.find(([a,b])=>Math.hypot(a-e.offsetX,b-e.offsetY)<16)
 if(hit)$('mapInfo').textContent='Impact at '+hit[2][0].toFixed(1)+' s • '+Math.abs(hit[2][1]).toFixed(2)+' m/s² · GPS ±'+Math.round(hit[2][5])+' m'}
}
function redraw(){renderStreet(lastMap,isDemo)}
on('tiles',()=>{streetOn=!streetOn;area.hidden=$('streetTools').hidden=!streetOn;$('tiles').textContent=streetOn?'Hide map':'Load map';$('mapInfo').textContent=streetOn?'Orange = impact window · tap a marker for details.':'';if(streetOn)renderStreet(rows,sim)})
function changeZoom(d){let next=Math.max(3,Math.min(18,zoom+d));if(center)center=center.map(v=>v*2**(next-zoom));zoom=next;redraw()}
on('zoomIn',()=>changeZoom(1));on('zoomOut',()=>changeZoom(-1));on('follow',()=>{follow=true;redraw()})
on('dark',()=>layer.classList.toggle('night'))
let drag
trace.onpointerdown=e=>{if(center){drag=[e.clientX,e.clientY,...center];trace.setPointerCapture(e.pointerId)}}
trace.onpointermove=e=>{if(drag){follow=false;center=[drag[2]+drag[0]-e.clientX,drag[3]+drag[1]-e.clientY];redraw()}}
trace.onlostpointercapture=()=>drag=null
window.addEventListener('resize',redraw)
$('geo').onchange=async e=>{
 let file=e.target.files[0];if(!file)return
 if(file.size>5000000)return toast('Choose a GeoJSON file under 5 MB.')
 let data=JSON.parse(await file.text()),lines=[]
 for(let f of data.features||[]){
 let g=f.geometry
 if(g?.type==='LineString')lines.push(g.coordinates)
 if(g?.type==='MultiLineString')lines.push(...g.coordinates)
 }
 if(!lines.length||!lines.every(l=>Array.isArray(l)&&l.every(p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]))))return toast('No valid lines found.')
 offline=lines;attr.hidden=true;layer.replaceChildren();toast('Offline streets loaded')
 if(!streetOn)$('tiles').click();else redraw()
}
