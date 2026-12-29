"""Generate post-cut feature rows for learning continuation values."""
from generalize import *
class PrintModels:
 def __init__(self):self.out=[]
 def add(self,m):self.out.append(' '.join(map(str,[1,m['id'],m['parent'],*m['v'],*sum(expanded(m),[])])))
if __name__=='__main__':
 subprocess.run(['python3','weave.py',str(BUILD)],check=True)
 subprocess.run(['g++','-std=c++17','-O3','-march=native','-fno-fast-math','-ffp-contract=off','-I..','-I../census','-I.','-I'+str(BUILD),'fit-shape.cpp','-o',str(BUILD/'fit-shape')],check=True)
 p=PrintModels()
 for i in [34,35,36]:assign(p,i)
 p.add(get('qualified.json')['model'])
 with (BUILD/'shapes.bin').open('wb') as f:
  subprocess.run([str(BUILD/'fit-shape'),str(BUILD/'ancestors.dat'),sys.argv[1] if len(sys.argv)>1 else '54000'],input='\n'.join(p.out)+'\n',text=True,stdout=f,check=True)
