"""Native training-only build. Reuse generated rules and frozen opponents."""
from pathlib import Path
import os,sys,subprocess,hashlib,shutil
here=Path(__file__).resolve().parent;academy=here.parent
root=Path(os.environ['T'])
def make(source,tag='',extra=(),patch=None):
 out=root/'include'/f'{source}{tag}'
 out.mkdir(exist_ok=True,parents=True)
 old=os.environ['T'];args=sys.argv
 try:
  os.environ['T']=str(out);sys.argv=['build.py',source]
  src=(here/'build.py').read_text().split('subprocess.run(cmd,check=True)')[0]
  env={'__file__':str(here/'build.py'),'__name__':'__main__'}
  exec(compile(src,'build.py','exec'),env)
 finally:
  os.environ['T']=old;sys.argv=args
 cmd=env['cmd']
 cmd[1:1]=['-static','-Wl,--stack,16777216','-mprefer-vector-width=256',*extra]
 if '-mprefer-vector-width=512' in cmd:cmd.remove('-mprefer-vector-width=512')
 binary=root/(source+tag+'.exe')
 cmd[-1]=str(binary)
 if patch:patch(out,cmd)
 (out/'args.txt').write_text(repr(cmd))
 subprocess.run(cmd,check=True)
 print(binary.name,hashlib.sha256(binary.read_bytes()).hexdigest(),flush=True)
if __name__=='__main__':make(*sys.argv[1:])
