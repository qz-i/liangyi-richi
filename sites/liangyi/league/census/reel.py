#!/usr/bin/env python3
"""Create 100-cycle LYR replay shards from the census Rare index."""
from __future__ import annotations
import argparse
import ast
import gzip
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path

RARE = struct.Struct('<IIIIIQi11B')
FIELDS = ('hand','match','numWins','seed','handseed','mask','points','num','seat',
          'id0','id1','id2','id3','first','fu','han','yak','tile')


def role_names() -> list[str]:
    defs = Path(__file__).resolve().parents[1] / 'defs.py'
    tree = ast.parse(defs.read_text(encoding='utf-8'))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'names' for t in node.targets):
            return ast.literal_eval(node.value.func.value).split()
    raise ValueError('defs.py has no names literal')


def counts(cycles: Path, n: int) -> tuple[int,int,int]:
    v=(cycles/f'{n:04d}.cnt').read_text(encoding='ascii').split()
    if len(v)<3 or int(v[0])!=n: raise ValueError(f'bad or missing counter {n:04d}.cnt')
    return int(v[1]),int(v[2])


def type_for(r: dict[str,int], ix: dict[str,int]) -> str:
    bit=lambda name: 1 << ix[name]
    m=r['mask']; parts=bit('混一色')|bit('全带幺九')|bit('两般高')
    if m & bit('四杠子'): return 'four'
    if m & parts == parts:
        ri=bool(m&bit('立直')); ts=bool(m&bit('门前清自摸和')); pin=bool(m&bit('平和'))
        dbl=bool(m&bit('双立直'))
        if ri and ts and pin: return 'six'
        if dbl and ts and pin: return 'double'
        if ri and ts or pin: return 'near'
        return 'shape'
    if r['yak']>0: return 'natural'
    if m&bit('累计役满'): return 'kazoe'
    if m&bit('两仪和'): return 'twoyi'
    return 'rare'


def input_rows(root: Path, lo: int, hi: int, manifest):
    cycles=root/'cycles'; prior_hands=prior_wins=0
    for cycle in range(1,hi+1):
        hand_count,win_count=counts(cycles,cycle)
        stem=cycles/f'{cycle:04d}'
        if cycle>=lo:
            rare=Path(str(stem)+'.rare.gz')
            if not rare.is_file(): raise FileNotFoundError(rare)
            local=Path(str(stem)+'.local').exists()
            with gzip.open(rare,'rb') as f:
                while True:
                    b=f.read(RARE.size)
                    if not b: break
                    if len(b)!=RARE.size: raise ValueError(f'truncated Rare record: {rare}')
                    r=dict(zip(FIELDS,RARE.unpack(b)))
                    if local: r['hand']+=prior_hands; r['numWins']+=prior_wins
                    typ=type_for(r,role_names_cached)
                    vals=[typ,r['hand'],r['numWins'],r['match'],r['num'],r['seed'],r['first'],
                          r['id0'],r['id1'],r['id2'],r['id3'],r['handseed'],r['seat'],r['mask'],
                          r['fu'],r['han'],r['yak'],r['points'],r['tile']]
                    manifest.write(' '.join(map(str,vals))+'\n')
        prior_hands+=hand_count;prior_wins+=win_count


def build(raw_root: Path, models: Path, out_dir: Path, start: int, end: int):
    if not (1<=start<=end<=1200): raise ValueError('start/end must be a cycle range within 1..1200')
    cycles=raw_root/'cycles'
    for c in range(1,end+1): counts(cycles,c)
    out_dir.mkdir(parents=True,exist_ok=True)
    source=Path(__file__).with_name('reel.cpp')
    with tempfile.TemporaryDirectory(prefix='liangyi-reel-') as td:
        tmp=Path(td); exe=tmp/'reel'
        subprocess.run(['g++','-O3','-std=c++17','-march=native',str(source),'-o',str(exe)],check=True)
        lo=start
        while lo<=end:
            hi=min(end,((lo-1)//100+1)*100)
            manifest=tmp/'hits.tsv'; raw=tmp/'shard.lyr'; writer=tmp/'writer';writer.mkdir(exist_ok=True)
            with manifest.open('w',encoding='ascii') as f:
                f.write('type hand winners match num seed first id0 id1 id2 id3 handSeed seat mask fu han yak points tile\n')
                input_rows(raw_root,lo,hi,f)
            subprocess.run([str(exe),str(models),str(manifest),str(raw),str(writer)],check=True)
            dest=out_dir/f'{lo:04d}-{hi:04d}.lyr.gz'
            temp_dest=out_dir/(dest.name+'.tmp')
            with raw.open('rb') as src, temp_dest.open('wb') as target:
                with gzip.GzipFile(fileobj=target,mode='wb',compresslevel=6,mtime=0) as dst:
                    shutil.copyfileobj(src,dst,1024*1024)
            temp_dest.replace(dest)
            print(f'wrote {dest}')
            lo=hi+1

role_names_cached={name:i for i,name in enumerate(role_names())}

def main():
    p=argparse.ArgumentParser(description='Rebuild all Rare replays into little-endian LYR gzip shards.')
    p.add_argument('raw_root',type=Path);p.add_argument('models',type=Path);p.add_argument('out_dir',type=Path)
    p.add_argument('start',type=int);p.add_argument('end',type=int)
    a=p.parse_args();build(a.raw_root,a.models,a.out_dir,a.start,a.end)
if __name__=='__main__': main()
