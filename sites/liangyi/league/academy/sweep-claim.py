from development import *
def variant(rev=8,**values):
 ops=dict(risk=6.2,fold=7,back=.16,visible=.82,advantage=1.1,accept=.13,declare=1.42,wait=1.23)
 return model(revision=rev,**{**ops,**values})
if __name__=='__main__':
 pool={'main':variant(7),'calm':variant(6),'boost':variant(7,claim=1.65,opening=1.23,back=.08,risk=8.,dora=1.45)}
 for i,(cost,gain) in enumerate([(1.72,1.53),(1.,2.),(.25,2.25),(0.,4.),(3.,1.45),(4.,.41)]):
  pool['call'+str(i)]=variant(opening=cost,claim=gain)
 for i,(risk,back) in enumerate([(4.,.04),(4.,.26),(8.,.05),(8.,.23)]):
  pool['battle'+str(i)]=variant(risk=risk,back=back,dora=1.33,opening=1.8,claim=1.8)
 res=evaluate('claim',pool,1285016112,2200)
 short=sorted(res,key=lambda z:z['first']+z['pt']*11+z['net']*.011,reverse=True)[:3]
 variants={u['key']:u['model'] for u in short}
 variants['main']=pool['main']
 evaluate('claimCheck',variants,2820551901,6000)
