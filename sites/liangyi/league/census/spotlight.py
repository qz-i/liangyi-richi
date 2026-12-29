"""Select the extreme hands without relying on any earlier pilot counts."""
from mass import np, Path, json, gzip, HOME, HIT, save_tsv
import argparse, subprocess, tempfile
from rare_archive import names_from_defs as load_roles, FIELDS
from collections import Counter

def choose(src, dest):
    dt=np.dtype(list(zip(FIELDS,['<u4']*5+['<u8','<i4']+['u1']*11)))
    assert dt.itemsize==43
    a=np.frombuffer(gzip.open(src,'rb').read(),dtype=dt)
    names=load_roles()
    def has(*roles):
        b=sum(1<<names.index(k) for k in roles)
        return a['mask'] & b == b
    choices=[
        ('high', (a['yak']==0)&(a['han']>=20)&has('累计役满')),
        ('triple', a['yak']>=3),
        ('kanCombo', (a['yak']>1)&has('三杠子')),
        ('honCombo', has('混老头','三色同刻','累计役满')),
        ('terminals', has('清老头')),
        ('plusTwo', has('两仪和','附二翻','累计役满')),
        ('mirrorHon', has('两仪和','混老头','累计役满')),
    ]
    # For browsing the first label wins. All category totals use the full index
    # before deduplication and every category can be selected independently.
    picked={};counts={}
    order={name:k for k,(name,_) in enumerate(choices)}
    for k,mask in choices:
        rows=np.flatnonzero(mask);counts[k]=len(rows)
        for i in rows:
            picked.setdefault(int(i),[]).append(k)
    selected=sorted(picked,key=lambda i:(order[picked[i][0]],-int(a['han'][i]) if picked[i][0]=='high' else -int(a['points'][i]),i))
    lines=[]
    for i in selected:
        x=a[i]
        rec=[picked[i][0],x['hand'],x['numWins'],x['match'],x['num'],x['seed'],x['first'],*[x['id'+str(j)] for j in range(4)],x['handseed'],x['seat'],x['mask'],x['fu'],x['han'],x['yak'],x['points'],x['tile']]
        lines.append(dict(zip(HIT,rec)))
    assert len(set((r['hand'],r['seat']) for r in lines))==len(lines)
    dest.mkdir(parents=True,exist_ok=True)
    save_tsv(dest/'picks.tsv',HIT,lines)
    meta=dict(counts=counts,groups=[picked[i] for i in selected],indexSize=len(a))
    (dest/'selection.json').write_text(json.dumps(meta,separators=(',',':')))
    print(len(lines),counts,Counter(int(x['han']) for x in a[choices[0][1]]))
def rebuild(dest):
    with tempfile.TemporaryDirectory() as t:
        tmp=Path(t)
        subprocess.run(['g++','-O3','-std=c++17','-march=native',HOME.parent/'capture.cpp','-o',tmp/'capture'],check=True)
        with (dest/'picks.json').open('w') as f:
            subprocess.run([tmp/'capture',HOME.parent/'fixtures/models.dat',dest/'picks.tsv',tmp],check=True,stdout=f)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('dest',type=Path)
    parser.add_argument('--index',type=Path)
    args=parser.parse_args()
    if args.index:choose(args.index,args.dest)
    rebuild(args.dest)
