"""Cross-check browser decisions and the complete table play on new matches."""
from benchmark import *
import tempfile,subprocess
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--matches',type=int,default=32);args=p.parse_args()
 check=read(37);a=Arena()
 for no in check['ids']:assign(a,no)
 try:
  with tempfile.TemporaryDirectory(dir=BUILD) as td:
   tmp=Path(td)
   results=a.duel(check['ids'],2007957319,args.matches,records=tmp)
   cases=decode(tmp,full=True)
   assert len(cases)==results['hands']
   path=tmp/'replay.json'
   path.write_text(json.dumps(cases,separators=(',',':')))
   subprocess.run(['node',str(ROOT/'parity.mjs'),str(path),str(BUILD/'parity.json'),str(args.matches)],check=True)
 finally:a.close()
