from frontier import *
def construct():
 base=known(history(1)+history(2))
 rng=random.Random(802620019)
 ans=[]
 for j,v in enumerate([13,14,13,15,14,13,14,13]):
  m=model(base[j],v,shape=[.05,.28,.2,.52,.53,.0,.33,.01][j],advantage=[.8,.65,.91,.64,.37,.77,.42,.52][j],value=rng.uniform(.08,.64),endgame=rng.uniform(.27,1.24))
  ans.append(m)
 return ans
if __name__=='__main__':
 if not (FRESH/'qualified.json').exists():
  evolve(4,add(4,construct()),10)
