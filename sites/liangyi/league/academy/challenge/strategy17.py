from build17 import *
def final17(out,cmd):
 competition(out,cmd)
 p=out/'audit-game.hpp';p.write_text(edit(p.read_text(),'#include "turn16.hpp"','#include "lessons17.hpp"\n#include "turn16.hpp"'))
 q=out/'driver.cpp';f=q.read_text()
 f=edit(f,'#include "positions16.hpp"','#include "positions16.hpp"\n#include "cal16.hpp"')
 f=edit(f,'during16.read(name+"/advance.net");','during16.read(name+"/advance.net");align16::wait.read(name+"/wait.linear");align16::advance.read(name+"/advance.linear");')
 f=edit(f,'  if(op==12){','''  if(op==14||op==12){''')
 f=edit(f,'start.decision16(seat,draw,ban,declare,true);','start.decision16(seat,draw,ban,declare,true,op==14);')
 f=edit(f,'  if(op==13){','''  if(op==15){
   int id,len,player,tile;cin>>id>>len>>player>>tile;assert(id>=8&&id<64&&len<=640);
   LOOP(i,len)cin>>input[i];teacher=bot[id];readVisible();
   CallOption best{};
   for(int k=0;k<=1;k++){
    if(k&&seat!=(player+1)%4)continue;
    auto q=start.considerCalls(seat,tile,k);
    if(q.type){best=q;break;}
   }
   cout<<best.type<<" "<<best.a<<" "<<best.b<<" "<<best.gain<<endl;continue;
  }
  if(op==13){''')
 q.write_text(f)
 q=out/'turn16.hpp';f=q.read_text()
 f=edit(f,'int decision16(int s,int draw,U ban,bool&declare,bool inspect=false){','int decision16(int s,int draw,U ban,bool&declare,bool inspect=false,bool lessons=false){')
 f=edit(f,'const Route16&after,bool ready)const{','const Route16&after,bool ready,double shrink)const{')
 f=edit(f,'   q=compare16(origin,u,wait);','   q=compare16(origin,u,wait,rank[wait?13:14]);')
 f=edit(f,' r.utility[0]=.27*r.utility[1]', ''' auto&correction=ready?align16::wait:align16::advance;
 if(correction.loaded&&shrink>0.){
  align16::Design d;d.fill(a,b,z,estimate,after.risk-before.risk);
  auto v=correction.predict(d);
  r.amount+=shrink*clamp(v[0]-r.amount,-1100.,1100.);
  for(int j=1;j<=3;j++)r.utility[j]+=shrink*clamp(v[j]-r.utility[j],-.09,.09);
 }
 r.utility[0]=.27*r.utility[1]''')
 f=edit(f,'if(!model&&!inspect&&config[12]==0.&&config[13]==0.)','if(!model&&!inspect&&config[12]==0.&&config[13]==0.&&rank[16]==0.&&config[30]==0.)')
 f=edit(f,'  if(inspect){\n   cout<<','''  if(i!=anchor&&e.merit>-1.e6)score+=correct17(s,v,ref);
  if(inspect){
   cout<<''')
 f=edit(f,'<<q.utility[role]<<" "<<e.merit;','<<q.utility[role]<<" "<<e.merit;\n   if(lessons){auto z=concepts17(v);for(double u:z.x)cout<<" "<<u;}')
 q.write_text(f)
if __name__=='__main__':
 tag=sys.argv[1] if len(sys.argv)>1 else 'ready17'
 make('pathroll',tag,['-DTREE_LANES=1'],final17)
