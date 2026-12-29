from development import *
if __name__=='__main__':
 pool={'control':model(risk=4.5,fold=6,visible=.8)}
 for rev in [6,7]:
  for label,r,f,u in [('flat',6.5,6,.04),('balanced',6.5,6,.26),('shape',4,7,.72),('guard',10.,9,.13),('fast',3.5,8,.42)]:
   pool[str(rev)+label]=model(revision=rev,risk=r,fold=f,back=u,visible=.91)
 res=evaluate('value',pool,3162910017,1800)
 short=sorted(res,key=lambda z:z['first']+.97*z['pt']*10+z['net']*.007,reverse=True)[:3]
 variants={u['key']:u['model'] for u in short}
 variants['control']=pool['control']
 evaluate('valueCheck',variants,191005319,5500)
