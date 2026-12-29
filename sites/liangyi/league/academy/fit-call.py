"""Build counterfactual labels for actual opportunities to chi or pon."""
from fresh_37 import *
import subprocess,importlib
def collect(matches,output):
 directory=BUILD/'call-data';directory.mkdir(exist_ok=True,parents=True)
 sys.argv=[__file__,str(directory)]
 from weave import s
 step=s[s.index('  while(true){\n   serial++;'):s.index('  ++serial;h.kan=nkan;')]
 outer='''void continueCall(int f,int t){
  int nRi=0;SEAT(j)nRi+=p[j].ri;
  U forbidden=0;
  int next=call(f,t,forbidden),s=next<0?(f+1)%4:next;
  int mode=next<0?0:p[s].m[p[s].nm-1].type==MINKAN?2:1;
 '''+step+' }\n'
 main=directory/'engine.hpp'
 code=main.read_text()
 def sub(a,b):
  nonlocal code
  assert code.count(a)==1,a
  code=code.replace(a,b)
 sub('CallOption opt=considerCalls(s,t,chi);','CallOption opt=collectCall(f,s,t,chi);')
 sub('  if(bank!=100000)','  saveCalls();\n  if(bank!=100000)')
 sub('#include "policy.hpp"','#include "policy.hpp"\n#ifndef PUBLIC_CALL_MODEL\n#include "call-features.hpp"\n#endif\n'+outer+'#include "fit-call.hpp"')
 main.write_text(code)
 subprocess.run(['g++','-std=c++17','-O3','-march=native','-fno-fast-math','-ffp-contract=off','-I..','-I../census','-I.','-I'+str(directory),'fit-call.cpp','-o',str(directory/'fit-call')],check=True)
 spec=importlib.import_module('fit-contrast').Printed()
 for i in [34,35,36]:assign(spec,i)
 spec.add(importlib.import_module('assess-delta').control())
 with open(output,'wb')as f:
  subprocess.run([str(directory/'fit-call'),str(BUILD/'ancestors.dat'),str(matches)],input='\n'.join(spec.out)+'\n',text=True,stdout=f,check=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--matches',type=int,default=64000);p.add_argument('--dest',default=str(BUILD/'call-labels.bin'))
 args=p.parse_args();collect(args.matches,args.dest)
