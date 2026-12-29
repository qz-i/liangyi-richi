"""Compact, auditable sufficient statistics for rebuilding the entire table set."""
from mass import Mass, np, json, Path, verify_prefix

def save_snapshot(z, dest):
    meta={key:getattr(z,key) for key in ('header','rounds','hits','offers','rows','end')}
    desc=json.dumps(meta,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
    loc=np.flatnonzero(z.hist)
    np.savez_compressed(dest,metadata=np.frombuffer(desc,dtype='u1'),per=z.per,byPlayer=z.byPlayer,
                        occupied=loc,distribution=z.hist.ravel()[loc],**{'a_'+k:v for k,v in z.a.items()})

def read_snapshot(src):
    z=Mass.__new__(Mass)
    z.root=Path(src).resolve().parent
    with np.load(src,allow_pickle=False) as archive:
        meta=json.loads(archive['metadata'].tobytes())
        for key in ('header','rounds','hits','offers','rows','end'):
            setattr(z,key,meta[key])
        z.a={key:archive['a_'+key] for key in z.header}
        z.per=archive['per']
        z.byPlayer=archive['byPlayer']
        z.hist=np.zeros((48,300001),np.int64)
        z.hist.ravel()[archive['occupied']]=archive['distribution']
    assert [c['cycle'] for c in z.rounds]==list(range(1,z.end+1))
    assert z.per.shape==(z.end,55) and z.byPlayer.shape==(z.end,24)
    assert np.array_equal(z.per.sum(axis=0),z.a['roles'][:,0])
    assert np.array_equal(z.byPlayer.sum(axis=0),z.series('results','pt120'))
    assert sum(c['offers'] for c in z.rounds)==len(z.offers)
    assert sum(c['shape']+c['four'] for c in z.rounds)==len(z.hits)
    z.prefix=verify_prefix(z.rounds,z.hits)
    z.total=z.row('total',0)
    z.audit()
    return z
