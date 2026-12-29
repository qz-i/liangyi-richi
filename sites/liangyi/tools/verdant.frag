precision highp float;
varying vec2 uv;
float hash(vec2 v) {
  vec3 p = fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float n(vec2 x) {
 vec2 p=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(hash(p),hash(p+vec2(1.,0.)),f.x),mix(hash(p+vec2(0.,1.)),hash(p+1.),f.x),f.y);
}
float bell(float x) {return exp(-x*x);}
float wash(vec2 p,vec2 c,vec2 size){vec2 v=(p-c)/size;return exp(-dot(v,v));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 silk(vec3 bg,vec2 p,vec2 pivot,float angle, vec4 width,vec3 tint, float turn,float power) {
  vec2 v=rot(angle)*(p-pivot);float u=v.x;float opening=width.w;
  float line=width.x+width.y*u+width.z*u*u+.024*sin(u*5.5+turn);
  float w=opening*(.64+.41*cos(u*4.85+turn));
  float coord=(v.y-line)/w;
  float shadow=bell((coord+.94)*2.3);
  vec3 sub=bg*(1.-.31*power*shadow);
  if(abs(coord)>1.05)return sub;
  float a=coord*.5+.5;
  float fold=.5+.5*cos(a*3.9+turn+u*3.);
  float crest=bell((coord+.82+u*.3)*13.);
  float ribs=sin(a*395.+sin(u*8.+a*9.)*2.)*.51+sin(a*289.+u*8.)*.49;
  float edge=bell((abs(coord)-.976)*54.);
  float f=mod(a*18.,1.);
  float flute=.45+.45*cos(a*110.+sin(a*3.+u*6.)*.65);
  float rim=pow(abs(min(1.,coord)),16.);
  float ruffle=sin(a*10.+turn+u*2.6)*.5+.5;
  float sheen=pow(1.-abs(sin(a*3.4+u*1.6+turn)),2.7);
  vec3 pigment=tint*(.28+.44*fold+.16*ruffle+.12*flute+.022*ribs);
  pigment+=vec3(.22,.34,.08)*crest*.44;
  pigment+=vec3(.23,.34,.17)*sheen;
  pigment+=vec3(.22,.24,.09)*(flute*.19+rim*.44)*fold;
  pigment+=vec3(.61,.91,.53)*edge*(.06+.32*fold);
  float mask=(1.-smoothstep(.982,1.015,abs(coord)))*power;
  return mix(sub,pigment+.2*bg,mask*(.72+.25*fold));
}
vec3 fern(vec3 c,vec2 p,vec2 start,vec2 tip,float width,float bow,vec3 color,float b) {
 vec2 dir=tip-start;
 float length2=dot(dir,dir);
 vec2 rel=p-start;
 float t=dot(rel,dir)/length2;
 if (t<=.0||t>=1.)return c;
 float y=dot(rel,vec2(dir.y,-dir.x))/sqrt(length2);
 float z=sin(t*3.141593);
 float w=width*pow(max(0.,z),.91)*(.68+.65*t);
 float d=y-bow*z;
 float q=abs(d)/(w+.00001);
 if(q>=1.04)return c;
 float vein=bell(d/.00125);
 float ribs=.5+.5*cos((t-.14*abs(d/width)+d*d)*250.);
 float mark=smoothstep(.0,.045,t)*smoothstep(.0,.04,1.-t);
 float mask=(1.-smoothstep(.94,1.04,q))*b*mark;
 vec3 leaf=color*(.53+.45*t+.11*sin(t*7.)+.10*sign(d)+.068*ribs);
 leaf+=vec3(.042,.12,.058)*vein;
 leaf+=vec3(.19,.29,.094)*pow(q,11.)*(.38+.58*t);
 return mix(c,leaf,mask);
}
float circles(vec2 p,float scale,float seed){
 vec2 tile=p*scale+seed;
 vec2 id=floor(tile);
 float r=hash(id+seed); vec2 uv=fract(tile)-.5-vec2(hash(id+23.1)-.5,hash(id+11.8)-.5)*.46;
 float d=length(uv);float size=.05+.144*r;
 return (.2*(1.-smoothstep(.2*size,size,d))+.25*bell((d-size)*21.)+.11*bell(d*4.75))*(r*r*r*r);
}
void main(){
 vec2 p=vec2(uv.x*1.6,uv.y);
 float y=uv.y;
 vec3 col=mix(vec3(.02,.235,.154),vec3(.02,.536,.354),(1.-smoothstep(-.19,.87,y)));
 col+=vec3(.50,.44,.015)*wash(p,vec2(.045,.03),vec2(.48,.46));
 col+=vec3(.14,.22,.03)*wash(p,vec2(.63,-.08),vec2(.54,.4));
 col+=vec3(.0,.22,.29)*wash(p,vec2(1.59,.29),vec2(.46,.7));
 col+=vec3(.12,.28,.04)*wash(p,vec2(1.35,1.),vec2(.38,.41));
 float caustic=n(p*4.)*.72+n(p*9.)*.22+n(p*22.)*.06;
 col+=(caustic-.5)*vec3(.13,.15,.06);
 float shaft=n(vec2(p.x*8.+p.y*4.,.76))+.5*n(vec2(p.x*24.+p.y*9.,.07));
 col+=(shaft-.6)*vec3(.16,.145,.074)*wash(p,vec2(.29,.0),vec2(.52,.68));
 col+=vec3(.93,1.,.69)*(circles(p,8.,4.5)+circles(p,3.7,2.)*.65)*.66;
 // Large, overlapping green laminae. The ribs follow each turning surface.
 col=silk(col,p,vec2(.10,.35),1.12,vec4(-.11,.06,.77,.236),vec3(.44,.79,.095),.74,.78);
 col=silk(col,p,vec2(.17,.29),.82,vec4(.06,.12,-.83,.163),vec3(.11,.66,.258),1.48,.76);
 col=silk(col,p,vec2(.02,.42),-.72,vec4(-.05,-.23,.66,.24),vec3(.028,.52,.285),.52,.95);
 col=silk(col,p,vec2(.22,.93),-.15,vec4(.088,-.01,-.74,.16),vec3(.069,.55,.34),1.85,.96);
 col=silk(col,p,vec2(1.48,.46),-1.03,vec4(.064,.02,.79,.28),vec3(.014,.66,.44),1.78,.82);
 col=silk(col,p,vec2(1.43,.19),-.45,vec4(-.112,.12,.65,.21),vec3(.46,.81,.174),3.63,.72);
 col=silk(col,p,vec2(1.46,.74),.77,vec4(.02,.02,-.92,.25),vec3(.087,.61,.261),1.05,.96);
 col=silk(col,p,vec2(1.63,.63),1.29,vec4(-.04,-.20,.54,.14),vec3(.03,.39,.23),1.55,.84);
 // Tapered foreground leaves with a crease and closely spaced secondary veins.
 col=fern(col,p,vec2(-.24,.95),vec2(.16,.24),.108,.035,vec3(.024,.435,.243),.76);
 col=fern(col,p,vec2(-.06,.93),vec2(.385,.628),.076,.068,vec3(.026,.46,.23),.89);
 col=fern(col,p,vec2(.25,1.08),vec2(.044,.565),.094,.053,vec3(.045,.522,.31),.88);
 col=fern(col,p,vec2(1.71,.22),vec2(1.236,.068),.087,-.032,vec3(.125,.63,.295),.80);
 col=fern(col,p,vec2(1.74,.98),vec2(1.43,.383),.089,-.057,vec3(.067,.57,.268),.9);
 col=fern(col,p,vec2(1.76,1.07),vec2(1.102,.815),.108,.018,vec3(.207,.65,.125),.85);
 float mask=length((uv-vec2(.485,.475))*vec2(1.87,1.63));
 vec3 floorGlow=mix(vec3(.018,.257,.191),vec3(.06,.556,.35),.65*wash(p,vec2(.658,.28),vec2(.62,.58))+.16*caustic);
 floorGlow+=vec3(.014,.016,.011)*n(p*111.);
 col=mix(floorGlow,col,smoothstep(.25,1.04,mask)*.91+.045);
 col+=vec3(.122,.115,.032)*wash(p,vec2(.32,.035),vec2(.44,.32));
 col+=vec3(.05,.12,.096)*wash(p,vec2(1.5,.16),vec2(.25,.74));
 col+=vec3(.52,.83,.37)*circles(p,14.,1.64)*smoothstep(.48,1.,mask)*.32;
 col+=(hash(p*3241.)-.5)*.019;
 gl_FragColor=vec4(col,1.);
}
