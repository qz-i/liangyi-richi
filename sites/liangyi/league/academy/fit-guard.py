"""Fit public defense tables, preserving unseen deals for calibration."""
from generalize import *
class PrintModels:
 def __init__(self):self.out=[]
 def add(self,m):self.out.append(' '.join(map(str,[1,m['id'],m['parent'],*m['v'],*sum(expanded(m),[])])))
if __name__=='__main__':
 subprocess.run(['python3','weave.py',str(BUILD)],check=True)
 subprocess.run(['g++','-std=c++17','-O3','-march=native','-fno-fast-math','-ffp-contract=off','-I..','-I../census','-I.','-I'+str(BUILD),'fit-guard.cpp','-o',str(BUILD/'fit-guard')],check=True)
 p=PrintModels()
 for i in [34,35,36]:assign(p,i)
 p.add(get('qualified.json')['model'])
 with (BUILD/'guard-table.hpp').open('w') as f:
  subprocess.run([str(BUILD/'fit-guard'),str(BUILD/'ancestors.dat'),sys.argv[1] if len(sys.argv)>1 else '120000'],input='\n'.join(p.out)+'\n',text=True,stdout=f,check=True)
