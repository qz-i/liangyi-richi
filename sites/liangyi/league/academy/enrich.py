"""Additional families of policies based on the best recent members.
Fresh streams score every member, without reusing the selecting games.
"""
from fresh_37 import *
def history(stage):
 return [json.loads(p.read_text()) for p in sorted(FRESH.glob('s%d-*.json'%stage))]
def choose(stage):
 previous=history(stage-1)
 ranked=sorted(previous,key=grade,reverse=True)
 return [restore(z['model']) for z in ranked[:4]]
def add(stage,group):
 path=FRESH/f'init-{stage}.json'
 if path.exists():
  return [restore(z)for z in json.loads(path.read_text())]
 return group
def pioneering():
 base=model(revision=8,risk=8.,fold=7,back=.23,visible=.82,advantage=1.1,accept=.13,declare=1.42,wait=1.23,dora=1.33,opening=1.8,claim=1.8)
 defense=model(revision=8,risk=6.2,fold=7,back=.16,visible=.82,advantage=1.1,accept=.13,declare=1.42,wait=1.23,opening=3.,claim=1.45)
 return [
  model(base,9,value=.25),model(base,10,value=.28),
  model(defense,9,value=.72),model(defense,10,value=.82),
  model(base,10,value=1.12,advantage=1.5,back=.09),model(base,10,value=.55,risk=6.4,opening=3.65),
  model(defense,10,value=.15,dora=1.3,risk=7.4,back=.19),
  model(base,10,value=.03,risk=6.55,advantage=1.25,back=.21)]
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--stage',type=int,default=2);p.add_argument('--blocks',type=int,default=10);p.add_argument('--jobs',type=int,default=2)
 args=p.parse_args()
 if args.stage==2:pop=pioneering()
 else:pop=[restore(z)for z in json.loads((FRESH/f'init-{args.stage}.json').read_text())]
 evolve(args.stage,add(args.stage,pop),args.blocks,jobs=args.jobs)
