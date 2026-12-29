from build16 import *
def play16(out,cmd):
 engine16(out,cmd)
 q=out/'audit-game.hpp';q.write_text(edit(q.read_text(),'#include "pivot16.hpp"','#include "pivot16.hpp"\n#include "turn16.hpp"'))
 q=out/'driver.cpp';p=q.read_text()
 p=edit(p,'trained14::MLP<320,96,64> open15;','''trained14::MLP<320,96,64> open15;
#include "positions16.hpp"
trained14::MLP<640,96,64> atWait16,during16;''')
 p=edit(p,'open15.read(name+"/open.net");','open15.read(name+"/open.net");atWait16.read(name+"/wait.net");during16.read(name+"/advance.net");')
 p=edit(p,'  if(op==3||op==6)',r'''  if(op==11){
   int id,n;cin>>id>>n;assert(id>=8&&id<64&&n>=0&&n<=256);
   for(int i=0;i<256;i++)bot[id].tweak[4+i/32][i%32]=0.;
   LOOP(i,n)cin>>bot[id].tweak[4+i/32][i%32];
   continue;
  }
  if(op==12){
   int id,len;cin>>id>>len;assert(id>=8&&id<64&&len<=640);
   LOOP(i,len)cin>>input[i];teacher=bot[id];readVisible();
   bool declare=false;start.decision16(seat,draw,ban,declare,true);continue;
  }
  if(op==13){
   int id,len;cin>>id>>len;assert(id>=8&&id<64&&len<=640);
   LOOP(i,len)cin>>input[i];teacher=bot[id];readVisible();
   bool declare=false;int t=start.pickTile(seat,draw,ban,declare);int first=t+136*declare;
   start.info.ura=(start.info.ura+17)%34;start.rng.v=123;fill(begin(start.deck),end(start.deck),-1);
   SEAT(j)if(j!=seat){auto&z=start.p[j];z.temp=z.perma=true;z.kinds=z.odd=z.four=z.wait=bit(31);z.n=2;z.hand[31]=3;z.codes[3]=2*pow5[4];}
   declare=false;t=start.pickTile(seat,draw,ban,declare);
   if(first!=t+136*declare)throw runtime_error("private states changed the model decision");
   cout<<first<<endl;continue;
  }
  if(op==3||op==6)''')
 q.write_text(p)
 q=out/'policy.hpp'
 q.write_text(edit(q.read_text(),' if(kernel[s]->revision>=200)return pathPick',' if(kernel[s]->revision>=600)return decision16(s,draw,ban,declare);\n if(kernel[s]->revision>=200)return pathPick'))
 q=out/'navigate.hpp';p=q.read_text()
 p=edit(p,'if(kernel[s]->revision>=500)e.merit+=improve15','if(kernel[s]->revision>=500&&kernel[s]->revision<600)e.merit+=improve15')
 p=edit(p,'  int st=ref.ev[ref.best].st;double factor=', '  mentor16=ref.ev[ref.best].tile+136*ref.ev[ref.best].ri;\n  int st=ref.ev[ref.best].st;double factor=')
 q.write_text(p)
 # Existing anchor methods and the frozen reference opponents are unchanged.
 (out/'choices.hpp').write_text((here/'choices.hpp').read_text())
 q=out/'late.hpp'
 p=(here/'late.hpp').read_text()
 p=edit(p,' if(!above||above<now||info.left==0)return true;', ''' if(kernel[s]->revision>=600&&kernel[s]->tweak[5][12]>0.){
  int ties=0;SEAT(j)if(j!=s)ties+=points[j]==points[s];
  int target=kernel[s]->revision%4;
  if(target==1&&above+ties>0&&info.left>0)return false;
  if(target==3&&2*above+ties>2&&info.left>0)return false;
 }
 if(!above||above<now||info.left==0)return true;''')
 q.write_text(p)
if __name__=='__main__':make('pathroll','play16b',['-DTREE_LANES=1'],play16)
