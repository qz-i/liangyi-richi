from hybrid import *
def prepare(name,source,paired=False):
 h=folder/name;h.mkdir(exist_ok=True)
 for j in range(6):
  m=hybrid(source,j,[.62,.55,.91,.76,.40,.26][j] if paired else 0.)
  m['adjust']+=[[.4,1.,.5,1.,1.],[.8,.92,1.,1.,1.],[.62,1.2,1.,1.5,1.],[.9,1.1,1.,1.,1.],[.38,.85,.6,1.,1.],[.28,1.,1.,.5,1.]][j]
  (h/f'init{j}.json').write_text(json.dumps(m,indent=1))
if __name__=='__main__':prepare(sys.argv[1],json.loads(Path(sys.argv[2]).read_text()),'--paired'in sys.argv)
