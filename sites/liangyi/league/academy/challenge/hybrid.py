from train import *
# The teacher is the same 37 across all opponents. Blending decisions are
# gated by severity, the shanten stage and observable pressure, never by ID.
def hybrid(m,menu=0,paired=0.):
 x=dict(m,adjust=m['adjust'][:32])
 v=[ [70,.27,.82,.94,1.,1.,140,130,1.],
     [135,.64,.54,.83,.90,.8,240,380,1.],
     [90,.35,1.8,1.,.8,1.1,180,130,.8],
     [140,.46,1.,1.,1.,.9,300,150,.65],
     [225,.78,1.,1.3,1.2,1.,360,150,1.],
     [390,.82,.50,1.,.8,.7,300,250,1.]][menu]
 x['adjust'] += [paired,20.,2800.,*v]
 return x
if __name__=='__main__':
 settings=json.loads((folder/'pilot-2.json').read_text())
 source=Path(sys.argv[1]) if len(sys.argv)>1 else folder/'pilot-2.json'
 init=json.loads(source.read_text())
 with Arena()as a:
  load(a)
  sch=fixture(556298072,620)
  for j in range(-1,6):
   m=roster['pool'][0] if j<0 else hybrid(init,j)
   if j>=0:(folder/f'hybrid-{j}.json').write_text(json.dumps(m))
   a.add(8,m);q=a.play(sch)
   print(j,summary(q),flush=True)
