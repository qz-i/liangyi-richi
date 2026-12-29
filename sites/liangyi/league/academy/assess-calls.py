"""Common development comparison for opening choices. No qualification deal."""
from importlib import import_module
from certify import *
def make():
 template=import_module('assess-delta').control()
 variants={'control':template}
 for label,claim,opening in [('conservative',1.20,1.33),('flexible',1.50,.87),('active',1.72,.34)]:
  variants[label]=model(template,22,claim=claim,opening=opening)
 return variants
if __name__=='__main__':
 rows=evaluate('call-development',make(),28032561,4000)
 (BUILD/'call-development.json').write_text(json.dumps([{**r,'model':skeleton(r['model'])}for r in rows],separators=(',',':')))
