"""Paired dev check on one fixed comparison stream. Used to sanity-check
the new candidate family. The final qualification uses fresh opponents'
deal streams and every candidate must complete its full 1,000 matches.
"""
from certify import *
from reproduce import candidate
def control():
 src=FRESH/'s6-00059.json'
 if src.exists():return restore(json.loads(src.read_text())['model'])
 return candidate(next(r for r in csv.DictReader(open(D/'37-search.csv')) if r['stage']=='6'and r['no']=='59'))
if __name__=='__main__':
 v=control()
 assert v['revision']==13
 variants={'control':v,'modest':model(v,18,wall=.52),'balanced':model(v,18,wall=.81),'strong':model(v,18,wall=.965)}
 result=evaluate('paired-development',variants,28032561,4000)
 dest=BUILD/'pair-development.json'
 dest.write_text(json.dumps([{**r,'model':skeleton(r['model'])}for r in result],separators=(',',':')))
