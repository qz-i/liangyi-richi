"""Verify the compressed archives and prepare the offline edition."""
import argparse, csv, gzip, hashlib, io, json, struct, zipfile, os
from pathlib import Path
from collections import Counter
from rare_archive import RARE
from mass import ROLE, HOME
Z=zipfile.ZipFile
def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as fp:
        for b in iter(lambda:fp.read(2**20),b''): h.update(b)
    return h.hexdigest()
def read(f):
    return json.loads(f.read_text(encoding='utf-8'))
def brief(f):
    print(f.name,'%.2f MiB'%(f.stat().st_size/1048576),digest(f))
    if f.suffix=='.zip':
        with Z(f) as a: assert not a.testzip()
def small(folder):
    info=read(folder/'figures.json')
    examples=read(folder/'examples.json')
    p=info['p']
    assert info['audit']['verified'] and info['net']==info['pt']==0
    assert [sum(x['type']==k for x in examples) for k in ('six','four')]==[p['six'],p['four']]
    with Z(folder/'Tables.zip') as z:
        assert sum(n.endswith('.csv') for n in z.namelist())==len(info['counts'])
        for k,n in info['counts'].items():
            assert z.read('CSV/'+k+'.csv').count(b'\n')==n+1
    helptext=f"""两仪立直　·　六役同和研究
从第 1 局到第 {p['hands']:,} 局，含最初的 43,809,502 局，每局仅一次。

阅读
解压整个文件夹后打开 league.html，或用 PDF 阅读器打开 League.pdf。
网页可以切换分母、按役检索、比较复合关系和排序下载表格。纸本有目录书签。
PDF 内的局号会跳转到线上牌谱，需具备站点访问权限。离线阅读请在 replay.html 里输入局号。
打开 replay.html 可看全部 {p['six']} 个六役同和、{p['four']} 个四杠子以及对照牌局。
局号 43809502 是首例六役，局号 5588240 是首例四杠子。打开后可以跳到立直或开杠的时刻。

核算
CSV 文件夹有 {len(info['counts'])} 张统计表。PLAN.md 说明排程与区间，NOTES.md 解释各字段和分母。
精选牌谱的原始动作、和牌摘要及程序复核结果在 selected 目录内。
Census.npz 保存全样本的汇总计数、分轮统计、目标牌例和摸牌机会。可用源码中的 report_data.py 重新生成表格。
完整的稀有和牌库另附，含 {info['raw']['rareSeats']:,} 条赢家记录。普通牌局只留汇总。
"""
    bonus=[]
    if (folder/'highlights.html').exists():
        bonus=['highlights.html','名局选录.csv','picks.tsv','selection.json','picks.json']
        museum=read(folder/'selection.json')
        assert museum['indexSize']==info['raw']['rareSeats']
        assert len(museum['groups'])==len(read(folder/'picks.json'))
        helptext+=f"\n另附 {len(museum['groups']):,} 手大牌选集。打开 highlights.html 可看海底 24 牌翻、三倍役满及其他稀有复合。筛选条件可重叠，按赢家去重。详情见名局选录.csv。\n"
    target=folder/'Review.zip'
    with Z(target,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as a:
        a.writestr('先读我.txt',helptext.encode('utf-8-sig'))
        for name in bonus+['league.html','replay.html','League.pdf','Census.npz','examples.json','selected/hands.json','selected/hits.tsv','selected/summary.json','selected/hits.csv','selected/crosscheck.log']:
            a.write(folder/name,name)
        with Z(folder/'Tables.zip') as z:
            for name in z.namelist(): a.writestr(name,z.read(name))
    for name in ('League.pdf','Review.zip','Tables.zip','league.html','replay.html','Census.npz'): brief(folder/name)

# Every recorded winner in the action stream is matched to the compact index again,
# independently of the C++ reconstruction and the browser's decoder.
U32=struct.Struct('<I')
IDENT=struct.Struct('<IIIIBI4xB4xQi16x4B16xI')
assert IDENT.size==82
def check_reel(src,idx,lo,hi):
    with gzip.open(src,'rb') as stream: blob=stream.read()
    magic,ver,zero,n=struct.unpack_from('<4sHHI',blob)
    assert (magic,ver,zero)==(b'LYR1',1,0)
    k=12; types=Counter()
    records=idx.read(RARE.size*n)
    assert len(records)==RARE.size*n
    for h,m,w,s,t,b,score,num,seat,i0,i1,i2,i3,d,fu,han,yak,tile in RARE.iter_unpack(records):
        size=U32.unpack_from(blob,k)[0]
        end=k+4+size
        off=k+5+blob[k+4]
        tag=blob[k+5:off]
        types[tag]+=1
        *v,actions=IDENT.unpack_from(blob,off)
        assert v==[h-1,m-1,num,s,d,t,seat,b,score,i0,i1,i2,i3] and lo<=h<=hi,(h,m,v)
        assert (tag==b'six')==(b&ROLE==ROLE)
        assert (tag==b'four')==bool(b&(1<<40))
        j=off+82+actions
        cnt=blob[j]
        assert 1<=cnt<=3 and end==j+1+10*cnt and actions>0
        j+=1
        while j<end and blob[j]!=seat: j+=10
        assert j<end and (blob[j+1],blob[j+2],blob[j+8],blob[j+9])==(fu,han,yak,tile)
        k=end
    assert k==len(blob)
    return n,types
def large(folder):
    base=folder.parent;idxdir=base/'rare'; destination=folder/'Records.zip'
    info=read(folder/'figures.json');data=read(folder/'summary-by-cycle.json')
    end=info['end']
    assert end%100==0 and end==len(data)
    total=0;categories=Counter();entries=[];lo=1
    chart=io.StringIO()
    writer=csv.writer(chart)
    writer.writerow(['文件','起始轮次','终止轮次','首局号','末局号','稀有和牌记录','六役同和','四杠子','SHA-256'])
    helptext="""两仪立直　·　稀有和牌逐巡牌谱库

1　解压外层 ZIP 文件，保留每个 .lyr.gz 文件的压缩状态。
2　用近期版本的 Chrome、Edge 或支持 DecompressionStream 的浏览器打开 library.html。
3　对照分卷目录.csv 中的全局局号范围，选取对应一卷。每卷覆盖 100 轮。所有文件均在本地处理。
4　按局号、程序号、役种或点数检索，选中结果后逐巡回放。局号从 1 起。换卷时重新选择文件。
5　首卷试读可输入 43809502 看首例六役，或输入 5588240 看首例四杠子。如在移动端内存不足，建议在桌面浏览器打开。

同一位赢家即使满足多项，也只存一条。多人荣和按目标赢家分别保存，牌谱内有该局所有赢家的结算。
收录所有天然役满、累计役满、两仪和，以及同时具备混一色、全带幺九和两般高的和牌。
"""
    with gzip.open(idxdir/'rare.bin.gz','rb') as idx, Z(idxdir/'rare_csv.zip') as search:
        assert len(search.namelist())==end//100
        for start in range(1,end+1,100):
            stop=start+99;hi=data[stop-1]['lastHand']
            stem=f'{start:04d}-{stop:04d}'; src=base/'reels'/(stem+'.lyr.gz')
            n,t=check_reel(src,idx,lo,hi)
            with search.open('rare_'+stem+'.csv') as f:
                assert sum(s.count(b'\n') for s in iter(lambda:f.read(2**20),b''))==n+1
            for key in ('six','four'):assert t[key.encode()]==sum(r[key] for r in data[start-1:stop])
            total+=n; categories.update(t);entries.append(src)
            writer.writerow([src.name,start,stop,lo,hi,n,t[b'six'],t[b'four'],digest(src)])
            print(stem,lo,hi,n,'verified',flush=True)
            lo=hi+1
        assert not idx.read(1)
    assert total==info['raw']['rareSeats'] and categories[b'six']==info['p']['six'] and categories[b'four']==info['p']['four']
    (folder/'分卷目录.csv').write_text(chart.getvalue(),encoding='utf-8-sig')
    with Z(destination,'w',compression=zipfile.ZIP_STORED) as a:
        a.writestr('先读我.txt',(helptext+f'\n本次共 {total:,} 条赢家记录，{len(entries)} 卷。').encode('utf-8-sig'))
        a.write(folder/'分卷目录.csv','分卷目录.csv')
        a.write(folder/'library.html','library.html')
        for f in entries:a.write(f,'reels/'+f.name)
    print(total,categories)
    brief(destination);brief(idxdir/'rare_csv.zip')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('mode',choices=('small','large'));p.add_argument('folder',type=Path)
    a=p.parse_args(); (small if a.mode=='small' else large)(a.folder.resolve())
