// Compare the strongest structurally eligible call with keeping the
// current hand. Both profiles use public information at this instant.
struct CallFeatures{B x[208];};
CallFeatures callFeatures(int s,int t,const ClaimData&infoSet){
 CallFeatures out{};
 auto &m=infoSet.proposal;
 auto&x=p[s];int k=t/4;
 memcpy(out.x,infoSet.before.feature,88);
 memcpy(out.x+88,infoSet.after.feature,88);
 int i=176;
 auto addFeature=[&](int value){assert(i<208);out.x[i++]=B(min(255,max(0,value)));};
 addFeature(m.type);addFeature(x.value(k,info.round));addFeature(k>=27);
 addFeature(outside(k));addFeature(k==info.dor);addFeature(red(t));addFeature(red(m.a)+red(m.b));
 addFeature((m.a/4==info.dor)+(m.b/4==info.dor));addFeature(publicN[k]);addFeature(x.cnt(k));
 addFeature(infoSet.before.feature[0]-infoSet.after.feature[0]+3);
 addFeature(infoSet.before.feature[54]+80-infoSet.after.feature[54]);
 addFeature(128+int(infoSet.passValue/40.));addFeature(128+int(infoSet.callValue/40.));
 addFeature(128+int((infoSet.callValue-infoSet.passValue)/16.));
 addFeature(128+int(m.gain/16.));addFeature(int(infoSet.risk/9.));
 addFeature(rd);addFeature(128+lead(s)/500);
 addFeature(m.type==CHI?k-m.start+1:0);
 addFeature(x.ri);addFeature(x.nm);
 addFeature(x.discards);addFeature(pot);addFeature(honba);
 int calls=0,value=0,enemyDora=0,declared=0;
 SEAT(j)if(s!=j){
  auto e=threat(j);calls+=p[j].open;value+=e.bonus;enemyDora=max(enemyDora,e.bonus);declared+=e.ri;
 }
 addFeature(calls);addFeature(value);addFeature(enemyDora);addFeature(declared);
 addFeature(info.first);addFeature(128+int((attackingValue(infoSet.after)-attackingValue(infoSet.before))/22.));
 addFeature(s==dealer);
 assert(i==208);return out;
}
