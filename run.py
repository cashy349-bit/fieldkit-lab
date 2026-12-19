"""Local RoadPulse + optional ScreenBridge LAN relay. Python 3.9+."""
import sys, socket, secrets, threading, time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

root=Path(__file__).resolve().parent
latest=(0,b'')
lock=threading.Lock()

def pairing(url):
    from qr import QRCode, ErrorCorrectLevel
    q=QRCode.getMinimumQRCode(url,ErrorCorrectLevel.M)
    n=q.getModuleCount()
    path=''.join(f'M{x+4} {y+4}h1v1h-1z' for y in range(n) for x in range(n) if q.isDark(y,x))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n+8} {n+8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="{path}"/></svg>'.encode()

import argparse, ssl, ipaddress, json, sqlite3, base64, math
from collections import defaultdict
admin=secrets.token_urlsafe(24)
community=secrets.token_urlsafe(18)
guests={}
mail=defaultdict(list)
invites={}
now=time.monotonic
def initdb(path):
    global db
    db=sqlite3.connect(path,check_same_thread=False)
    db.execute('CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, data TEXT, votes TEXT)')
    db.commit()

def token():return secrets.token_urlsafe(18)
def invite():
    code=token()
    invites[code]=now()+180
    return link+'/view#'+code
def check(condition):
    if not condition:raise ValueError()
def sendto(uid,obj):
    check(len(mail[uid])<100)
    mail[uid].append(obj)
def service(api,d,k,local):
    host=local and k==admin
    who='host' if host else k
    if api=='init':
        check(host)
        return {'url':invite() if lan else '', 'community':link+'/community#'+community if lan else '', 'desktop':desktop}
    if api=='qr':
        check(host and lan and d['url'].startswith(link+'/') and len(d['url'])<100)
        return base64.b64encode(pairing(d['url'])).decode()
    if api=='rotate':
        check(host and lan)
        invites.clear()
        return invite()
    if api=='join':
        check(lan and invites.get(k,0)>now() and len(guests)<12)
        gid=token()
        pin=str(secrets.randbelow(900000)+100000)
        guests[gid]={'pin':pin,'seen':now(),'ok':False,'basic':bool(d.get('basic'))}
        sendto('host',{'type':'ask','id':gid,'pin':pin,'basic':guests[gid]['basic'],'name':str(d.get('name','Phone'))[:35]})
        return {'id':gid,'pin':pin}
    if api=='panic':
        check(host)
        guests.clear();mail.clear();invites.clear()
        return invite() if lan else ''
    if api=='input':
        check(host and desktop)
        import winpad
        winpad.act(d)
        return True
    if api.startswith('report'):
        check(host or (lan and k==community))
        return reports(api,d,host)
    check(host or k in guests)
    if not host:guests[k]['seen']=now()
    if api=='poll':
        return mail.pop(who,[])
    target=d['id'] if host else k
    check(target in guests)
    if api=='kick':
        if not host:sendto('host',{'id':k,'type':'left'})
        guests.pop(target);mail.pop(target,None)
        return True
    if api=='approve':
        check(host)
        guests[target]['ok']=True
        if d.get('basic') or guests[target]['basic']:
            guests[target]['basic']=True
            sendto(target,{'type':'basic'})
        return True
    check(api=='signal' and guests[target]['ok'] and len(json.dumps(d))<100000)
    sendto(target if host else 'host',{'id':target,'type':'signal','data':d['data']})
    return True

def photo(s):
    if not s:return ''
    check(s.startswith('data:image/jpeg;base64,') and len(s)<420000)
    check(base64.b64decode(s.split(',')[1],validate=True).startswith(b'\xff\xd8'))
    return s

def reports(api,d,host):
    if api=='reports':
        return [dict(json.loads(raw),id=i,votes=len(json.loads(v))) for i,raw,v in db.execute('SELECT * FROM reports ORDER BY id DESC LIMIT 60')]
    if api=='report-new':
        check(db.execute('select count(*) from reports').fetchone()[0]<60)
        x={a:str(d[a]).strip()[:100] for a in ['ward','kind','place']}
        check(all(x.values()))
        x.update(status='Open',cost=0,assignee='',before=photo(d.get('before')),after='',severity=max(1,min(5,int(d['severity']))),date=int(time.time()*1000))
        if d.get('lat')!='':
            lat,lon=float(d['lat']),float(d['lon'])
            check(abs(lat)<=85 and abs(lon)<=180)
            x.update(lat=round(lat,4),lon=round(lon,4))
        with db:db.execute('insert into reports(data,votes) values (?,?)',(json.dumps(x),'[]'))
        return True
    i=int(d['id'])
    raw,v=db.execute('select data,votes from reports where id=?',(i,)).fetchone()
    x=json.loads(raw);votes=json.loads(v)
    if api=='report-vote':
        vid=str(d['voter'])[:64]
        check(len(vid)>=12 and len(votes)<500)
        if vid not in votes:votes.append(vid)
    else:
        check(host)
        if api=='report-delete':
            with db:db.execute('delete from reports where id=?',(i,))
            return True
        check(api=='report-update' and d['status'] in ['Open','Assigned','Repairing','Repaired'])
        x.update(status=d['status'],assignee=str(d['assignee'])[:80],cost=max(0,min(100000000,int(d['cost']))))
        if d.get('after'):x['after']=photo(d['after'])
    with db:db.execute('update reports set data=?,votes=? where id=?',(json.dumps(x),json.dumps(votes),i))
    return True

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def send(self,code,body=b'',mime='text/plain'):
        self.send_response(code)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','strict-origin-when-cross-origin')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def host(self):
        return self.client_address[0]=='127.0.0.1' and self.headers.get('Host')=='127.0.0.1:8787'
    def do_GET(self):
        path=self.path.split('?')[0]
        pages={'/':'road.html','/bridge':'bridge.html','/view':'bridge.html','/community':'community.html','/council':'community.html'}
        if path in ('/','/bridge','/council') and not self.host():return self.send(403)
        assets={'base.css':'text/css','motion.js':'text/javascript','bridge.js':'text/javascript','common.js':'text/javascript','civic.js':'text/javascript','app.webmanifest':'application/manifest+json','icon.svg':'image/svg+xml','sw.js':'text/javascript','map.js':'text/javascript'}
        if path in pages:
            data=(root/pages[path]).read_bytes()
            return self.send(200,data,'text/html; charset=utf-8')
        if path=='/still':
            with lock:
                info=guests.get(self.headers.get('X-Pair',''),{})
                stamp,data=latest
            if not (info.get('ok') and info.get('basic')):return self.send(403)
            if data and now()-stamp<2:return self.send(200,data,'image/jpeg')
            return self.send(204)
        if path=='/session' and not self.host():return self.send(403)
        if path=='/session' and self.host() and self.headers.get('X-App')=='fieldkit':
            return self.send(200,admin.encode())
        if path[1:] in assets:return self.send(200,(root/path[1:]).read_bytes(),assets[path[1:]])
        self.send(404)
    def do_POST(self):
        try:
            size=int(self.headers.get('Content-Length','0'))
            if self.path=='/still':
                global latest
                check(self.host() and self.headers.get('X-Pair')==admin and 0<=size<=1200000)
                self.connection.settimeout(8)
                buf=self.rfile.read(size)
                check(not size or buf.startswith(b'\xff\xd8'))
                with lock:latest=(now(),buf)
                return self.send(204)
            check(self.path.startswith('/api/') and 0<size<=500000)
            self.connection.settimeout(12)
            obj=json.loads(self.rfile.read(size))
            check(isinstance(obj,dict))
            with lock:
                for code in list(invites):
                    if invites[code]<now():invites.pop(code)
                for g in list(guests):
                    if guests[g]['seen']<now()-100:
                        guests.pop(g);mail.pop(g,None)
                out=service(self.path[5:],obj,self.headers.get('X-Pair',''),self.host())
        except (ValueError,KeyError,TypeError,IndexError,OverflowError,AttributeError,OSError):
            return self.send(403)
        self.send(200,json.dumps(out).encode(),'application/json')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--lan',action='store_true')
    p.add_argument('--ip')
    p.add_argument('--tls',nargs=2,metavar=('CERT','KEY'))
    p.add_argument('--desktop',action='store_true')
    args=p.parse_args()
    lan=args.lan;desktop=args.desktop
    if desktop and (sys.platform!='win32' or not args.tls or not lan):
        p.error('Desktop control requires Windows, --lan and --tls CERT KEY')
    ip='127.0.0.1'
    if lan:
        if args.ip:ip=str(ipaddress.IPv4Address(args.ip))
        else:
            try:
                with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:
                    s.connect(('192.0.2.1',80));ip=s.getsockname()[0]
            except OSError:p.error('Use --ip with your Wi-Fi IPv4 address')
    server=ThreadingHTTPServer(('0.0.0.0' if lan else '127.0.0.1',8787),Handler)
    protocol='http'
    if args.tls:
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(*args.tls)
        server.socket=ctx.wrap_socket(server.socket,server_side=True)
        protocol='https'
    link=f'{protocol}://{ip}:8787'
    initdb(root/'reports.sqlite')
    print(f'Open {protocol}://127.0.0.1:8787/  or /bridge or /council')
    if lan:print('Private LAN enabled on',link,'- share demo data only. QR codes in host tabs.')
    if desktop:print('Windows control enabled. Press Ctrl+C here to stop.')
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
