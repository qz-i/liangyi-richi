from combo14 import *
import roll14
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--workers',type=int,default=16)
 p.add_argument('--seed',type=int,default=773443);p.add_argument('--start',type=int,default=0);p.add_argument('--end',type=int,default=64000)
 p.add_argument('--prob',type=int,default=1000);p.add_argument('--variant',type=int,default=0)
 a=p.parse_args()
 pack=package(a.name,risk='h14/02.net')
 roll14.run(a,(pack,choice(2,a.variant),'pathrollc15.exe',368))
