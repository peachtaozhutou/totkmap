import sys,http.client,json,time
sys.path.insert(0,'Sources')
import service as s
s.localServer=s.host('127.0.0.1',0)
s.sharing='test'
s.lan=s.host('127.0.0.1',0)
def poll(server,key,query=''):
 c=http.client.HTTPConnection(*server.server_address,timeout=2)
 c.request('GET','/pos?t=1'+query,headers={'Cookie':'mapkey='+key})
 r=c.getresponse()
 data=json.loads(r.read())
 c.close()
 return r.status,data
def active():return poll(s.localServer,s.secret)[1]['phoneAudio']
q='&phoneAudio=1'
assert not active()
assert poll(s.lan,'wrong',q)[0]==403 and not active()
poll(s.lan,s.sharing)
assert not active()
poll(s.lan,s.sharing,q)
assert active()
time.sleep(3.1)
assert not active()
poll(s.lan,s.sharing,q)
assert active()
s.closeLAN()
assert not active()
s.localServer.shutdown()
print('PASS pairing, foreground, timeout and unshare')
