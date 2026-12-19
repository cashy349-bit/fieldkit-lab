import unittest,run,tempfile,threading,json,urllib.request,urllib.error
class Workflow(unittest.TestCase):
    def setUp(self):
        run.guests.clear();run.mail.clear();run.invites.clear()
        run.initdb(':memory:')
        run.lan=True;run.link='http://192.168.1.123:8787';run.desktop=False
        self.s=run.ThreadingHTTPServer(('127.0.0.1',0),run.Handler)
        self.url='http://127.0.0.1:'+str(self.s.server_port)
        threading.Thread(target=self.s.serve_forever,daemon=True).start()
    def tearDown(self):
        self.s.shutdown();self.s.server_close();run.db.close()
    def req(self,path,key='',data=None,local=False):
        if isinstance(data,dict):data=json.dumps(data).encode()
        req=urllib.request.Request(self.url+path,data=data,headers={'Host':'127.0.0.1:8787' if local else '192.168.1.123:8787','X-Pair':key,'X-App':'fieldkit'})
        try:
            with urllib.request.urlopen(req) as r:
                return r.status,r.read()
        except urllib.error.HTTPError as e:return e.code,b''
    def call(self,op,key=run.admin,**d):
        code,b=self.req('/api/'+op,key,d,key==run.admin)
        self.assertEqual(code,200,op)
        return json.loads(b)
    def test_isolation(self):
        for p in ['/','/council','/bridge','/session','/still']:
            self.assertEqual(self.req(p)[0],403)
        self.assertEqual(self.req('/session',local=True)[1],run.admin.encode())
        self.assertEqual(self.req('/api/init',run.admin,{})[0],403)
        self.assertEqual(self.req('/api/input',run.admin,{},True)[0],403)
        for p in ['/','/community','/council','/view','/bridge','/common.js','/base.css','/sw.js']:
            self.assertEqual(self.req(p,local=True)[0],200)
    def test_pair(self):
        u=self.call('init')['url'];k=u.split('#')[1]
        self.assertGreater(len(self.call('qr',url=u)),500)
        g=self.call('join',k)['id']
        self.assertEqual(self.req('/api/signal',g,{'data':{}})[0],403)
        self.assertEqual(self.req('/still',g)[0],403)
        self.call('approve',id=g,basic=True)
        self.assertEqual(self.req('/still',run.admin,b'\xff\xd8test',True)[0],204)
        self.assertEqual(self.req('/still',g)[1],b'\xff\xd8test')
        self.call('kick',id=g)
        self.assertEqual(self.req('/still',g)[0],403)
        self.call('rotate')
        self.assertEqual(self.req('/api/join',k,{})[0],403)
    def test_signaling(self):
        g=self.call('join',run.invite().split('#')[1])['id']
        self.call('approve',id=g)
        self.call('signal',id=g,data={'type':'offer'})
        self.assertEqual(self.call('poll',g)[0]['data']['type'],'offer')
        self.call('signal',g,data={'type':'answer'})
        self.assertEqual(self.call('poll')[-1]['data']['type'],'answer')
        self.call('panic')
        self.assertEqual(self.req('/api/poll',g,{})[0],403)
    def test_ward(self):
        c=run.community
        self.call('report-new',c,ward='A',kind='Pothole',place='Example',lat='',severity=4)
        for i in range(2):self.call('report-vote',c,id=1,voter='abcdefghijklm')
        self.assertEqual(self.call('reports')[0]['votes'],1)
        self.assertEqual(self.req('/api/report-delete',c,{'id':1})[0],403)
        self.call('report-update',id=1,status='Repaired',cost=500,assignee='Test')
        self.assertEqual(self.call('reports',c)[0]['status'],'Repaired')
        self.call('report-delete',id=1)
        self.assertFalse(self.call('reports'))
if __name__=='__main__':unittest.main()
