from lab import *
path=folder/'call1';path.mkdir(exist_ok=True)
records=json.loads((folder/'search/h2/screen.json').read_text())['finalists']
profiles=[[.25,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.],[.50,100.,50.,.1,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.],[.72,260.,120.,.2,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.],[1.,220.,140.,.1,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.]]
for i,z in enumerate(records):
 m=z['model'];m['revision']=101
 m['adjust']=m['adjust']+[0.]*(49-len(m['adjust']))+profiles[i]
 (path/f'init{i}.json').write_text(json.dumps(m,indent=1))
for i,z in enumerate(records):
 m=z['model'];m['revision']=101;m['v'][4]*=1.0
 m['adjust']=m['adjust']+[0.]*(49-len(m['adjust']))+profiles[(i+1)%4]
 m['v'][0]+=(-1 if i%2 else 1)*.12;m['v'][10]+=(i-1.5)*60
 (path/f'extra{i}.json').write_text(json.dumps(m,indent=1))
