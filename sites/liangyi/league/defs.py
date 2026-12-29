from pathlib import Path
import json,os,struct
import numpy as np
ROOT=Path(__file__).resolve().parent
OUT=Path(os.environ.get("LEAGUE_OUT",str(ROOT/"output")))
DATA=OUT/"raw"
OUT.mkdir(parents=True,exist_ok=True);DATA.mkdir(exist_ok=True)
keys="noise pair near gap center honor dora defense call riichi kan mirror advance outs smart".split()
def readg(g):return json.loads((ROOT/f"g{g}.json").read_text())
def weights(models,path):
 with open(path,"w") as f:
  for a in models:print(a['id'],*[a.get(k,0) for k in keys],file=f)
def fields(keys,d='u1'):return [(n,d) for n in keys.split()]
seat=np.dtype(fields("before delta","<i4")+fields("disc draw open melds kan ready decl ri order chased furiten faces unseen live won dealt firstcall deadwait wallri miss missri noYaku"))
hand=np.dtype(fields("match seed offset","<u4")+[("bytes","<u2"),("ids","u1",4)]+fields("num round dealer honba pot left nw from repeat kan continues indicator under")+[("s",seat,4)])
win=np.dtype([('y','<u8'),('hand','<u4'),('points','<i4'),('base','<i4')]+fields("seat from tile turn fu raw han plus yak wait om ak ur opened kans liable"))
match=np.dtype(fields("match seed","<u4")+[("ids","u1",4)]+fields("hands first")+[(k,'<f8',4) for k in ['end','pt','rank']])
names="立直 双立直 一发 门前清自摸和 岭上开花 海底摸月 抢杠 河底捞鱼 两仪和 断幺九 混老头 混一色 清一色 平和 一般高 两般高 自风 场风 役牌白 役牌发 役牌中 对对和 三暗刻 小三元 三色同顺 三色同刻 一气通贯 全带幺九 纯全带幺九 七对子 天和 地和 字一色 清老头 绿一色 九莲宝灯 纯正九莲宝灯 四暗刻 四暗刻单骑 三杠子 四杠子 大三元 小四喜 大四喜 国士无双 国士无双十三面 表宝牌 赤宝牌 里宝牌 副露平和加符 副露一般高加符 附一翻 附二翻 累计役满 重复对七对子".split()
def load():
 return [np.memmap(DATA/f'{name}.bin',dtype=ty,mode='r') for name,ty in [('matches',match),('hands',hand),('wins',win)]]
