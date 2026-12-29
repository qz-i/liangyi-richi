from defs import *
m,h,w=load()
y=w['y'].copy()
em=np.memmap(DATA/'events.bin',mode='r',dtype='u1')
def record(idx):
 row=h[idx];start=int(row['offset']);length=int(row['bytes'])
 sl=np.searchsorted(w['hand'],idx)
 ws=w[sl:sl+int(row['nw'])]
 awarded=[[int(x[k]) for k in 'seat fu han plus base yak tile'.split()] for x in ws]
 return dict(idx=int(idx),match=int(row['match']),seed=int(row['seed']),d=int(row['dealer']),rd=int(row['round']),h=int(row['honba']),pot=int(row['pot']),before=row['s']['before'].tolist(),ids=row['ids'].tolist(),delta=row['s']['delta'].tolist(),actions=em[start:start+length].tolist(),awarded=awarded,high=max(ws['points'].tolist()+[0]),labels=list(dict.fromkeys(names[j] for x in ws for j in range(len(names)) if int(x['y'])>>j&1 and j not in [46,47,48])))
if __name__=='__main__':
 selected=set(w['hand'][(w['yak']>0)|((y>>53)&1!=0)|((y>>8)&1!=0)].tolist())
 for j in [8,10,15,25,39,40,49,50,51,52,53,54,6,35,37,38,44,45]:
  ix=np.flatnonzero((y>>j)&1);selected.update(w['hand'][ix[np.argsort(-w['points'][ix])[:8]]].tolist())
 selected.update(np.flatnonzero(h['nw']>1)[:6].tolist())
 selected.update(np.flatnonzero(h['nw']==3)[:8].tolist())
 selected.update(np.flatnonzero(h['kan']>=4)[:5].tolist())
 lst=[record(v) for v in sorted(selected)]
 lst.sort(key=lambda r:(-r['high'],r['idx']))
 (OUT/'replays.json').write_text(json.dumps(lst,ensure_ascii=False,separators=(',',':')))
 check=[record(v) for v in np.linspace(0,len(h)-1,120,dtype=int)]
 (OUT/'sample.json').write_text(json.dumps(check,ensure_ascii=False))
 print('saved',len(lst),'spot',len(check))
