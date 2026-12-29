import roll14
from combo14 import *
from pathlib import Path
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--workers',type=int,default=20)
 p.add_argument('--start',type=int,default=0);p.add_argument('--end',type=int,default=64000)
 p.add_argument('--seed',type=int,default=4432441);p.add_argument('--prob',type=int,default=1000)
 p.add_argument('--mode',type=int,default=0);p.add_argument('--pack',default='focus15-0024')
 p.add_argument('--exe',default='pathrollp16.exe')
 a=p.parse_args();a.prob+=10000*a.mode
 pack=folder/'bundles'/a.pack
 for file,check in get(pack/'lock.json').items():assert digest(pack/file)==check
 roll14.run(a,(pack,choice(2,0),a.exe,864))
