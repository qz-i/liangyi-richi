"""Local GPU training and NPU validation pipeline for the live CPU optimizer."""
from parallel14 import *
import sys
end=float(sys.argv[1])
def job(tool,tag,args):
 if time.time()>end:return
 file=folder/(tag+'.log')
 print(tag,tool,args,flush=True)
 with file.open('w')as log:
  p=subprocess.run([sys.executable,'-u',tool+'.py',tag,*args.split()],stdout=log,stderr=subprocess.STDOUT)
 print(tag,p.returncode,flush=True)
 if p.returncode and tool=='heat15':job('fork_train',tag+'b','--seed '+str(3520901+i)+' --epochs 9')
i=0
while time.time()<end:
 code=f'deep15_{i:02}'
 job('heat15',code+'d',f'--strength {[.8,1.35,1.1,.55][i%4]} --mix {[1.25,.65,1.65,.92][i%4]} --rate {[.0018,.0022,.0014][i%3]} --seed {7256091+i} --epochs {10+2*(i%3)}')
 n=64000 if len(list((folder/'raw/offers15').glob('*.bin')))==128 else 10000
 job('offer_train',code+'c',f'--count {n} --epochs {14 if n==64000 else 6} --mix {[.76,.45,1.2][i%3]} --rate {[.0022,.0016,.0028][i%3]} --seed {824100+i}')
 if i%2==0:job('shield_train',code+'s',f'--epochs 9 --rate {[.0025,.002,.003][i%3]} --tilt {[1.25,.75,1.65][i%3]} --seed {920870+i}')
 i+=1
 if i>=32:break
