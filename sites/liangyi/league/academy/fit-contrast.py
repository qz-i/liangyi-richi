"""Collect paired training labels using complete simulated synthetic hands."""
from fresh_37 import *
import subprocess,tempfile
class Printed:
 def __init__(self):self.out=[]
 def add(self,m):
  params=[5,m['id'],m['parent'],m.get('revision',(m['id']-25)//3),*m['v'],*sum(expanded(m),[])]
  self.out.append(' '.join(map(str,params)))
def collect(n,dest):
 directory=BUILD/'duet';directory.mkdir(parents=True,exist_ok=True)
 sys.argv=[__file__,str(directory)]
 from webcore import step
 p=directory/'engine.hpp';engine=p.read_text()
 formal='''void finishForPair(int s,int preset,int forcedTile,bool forcedRi){
  int mode=preset<0?1:0,nRi=0;
  U forbidden=0;bool forcing=true;
  SEAT(j)nRi+=p[j].ri;
'''+step+' }\n'
 def insert(old,new):
  nonlocal engine
  assert engine.count(old)==1,old
  engine=engine.replace(old,new)
 insert('   noteRiver(s,tile,dec);event(s,dec?7:6,tile);',
        '   if(w[s].id==37&&!x.ri)collectContrast(s,draw,lastBan,tile,dec);\n   noteRiver(s,tile,dec);event(s,dec?7:6,tile);')
 insert('  if(bank!=100000)','  closeContrast();\n  if(bank!=100000)')
 insert('#include "policy.hpp"','#include "policy.hpp"\n#ifndef CONTRAST_PUBLIC\n#include "contrast.hpp"\n#endif\n'+formal+'#include "fit-contrast.hpp"')
 p.write_text(engine)
 subprocess.run(['g++','-std=c++17','-O3','-march=native','-fno-fast-math','-ffp-contract=off','-I..','-I../census','-I.','-I'+str(directory),'fit-contrast.cpp','-o',str(directory/'fit-contrast')],check=True)
 printer=Printed()
 for i in [34,35,36]:assign(printer,i)
 source=FRESH/'s6-00059.json'
 if source.exists():m=restore(json.loads(source.read_text())['model'])
 else:
  from reproduce import candidate
  m=candidate(next(r for r in csv.DictReader(open(D/'37-search.csv')) if r['stage']=='6' and r['no']=='59'))
 printer.add(m)
 with open(dest,'wb') as f:
  subprocess.run([str(directory/'fit-contrast'),str(BUILD/'ancestors.dat'),str(n)],input='\n'.join(printer.out)+'\n',text=True,stdout=f,check=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('--matches',type=int,default=30000)
 parser.add_argument('--dest',default=str(BUILD/'pairs.bin'))
 opt=parser.parse_args();collect(opt.matches,opt.dest)
