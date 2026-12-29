// The pictures on the news cards: our own rendered scenes, because outlets' photos cannot be used in a store listing.
import { COMMON } from "./tracer.js";
const HEAD = `
float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*ns(p); p=p*2.03+vec3(7.1,3.3,1.7); a*=.5; } return s; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cyl(vec3 p,float r,float h){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
void basis(vec3 n,out vec3 a,out vec3 b){ a=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))); b=cross(n,a); }
`;
// c: camera, look-at, view height at distance 1, focus blur; sun direction and colour; fog.
const TAIL = (c) => `
vec3 nrm(vec3 p,float t){ vec2 e=vec2(1,-1)*(.0012+.0003*t); return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x); }
float march(vec3 o,vec3 d,float tm,int n,out int m){ float t=.01; for(int i=0;i<n;i++){ vec2 h=map(o+d*t); if(abs(h.x)<.0008+.0004*t){ m=int(h.y+.5); return t; } t+=h.x; if(t>tm) break; } return -1.; }
vec3 trace(vec3 o,vec3 d){ vec3 L=vec3(0),T=vec3(1); vec3 SD=normalize(${c.sun});
  for(int b=0;b<4;b++){ int m=0; float t=march(o,d,${c.far ?? "400."},b==0?320:90,m); 
    if(b==0){ vec4 v=vol(o,d,t<0.?${c.far ?? "400."}:t); L+=v.rgb; T*=v.a; }
    if(t<0.){ L+=T*min(sky(d),vec3(b==0?30.:3.)); break; }
    if(b==0){ float fg=1.-exp(-pow(t*${c.fog},1.3)); L+=T*fg*fogc(d); T*=1.-fg; }
    vec3 p=o+d*t,n=nrm(p,t),A=vec3(.5),E=vec3(0); if(dot(n,d)>0.) n=-n; float rough=.6,coat=0.; mat(m,p,n,A,rough,coat,E); L+=min(T*E,vec3(b==0?30.:2.));
    float F=coat*(.05+.95*pow(1.-max(dot(n,-d),0.),5.)); o=p+n*(.004+.0006*t);
    if(rnd()<F){ d=normalize(reflect(d,n)+rough*rough*(vec3(rnd(),rnd(),rnd())-.5)); if(dot(d,n)<0.) break; continue; }
    T*=A; vec3 x,y; basis(SD,x,y); float w=rnd()*6.2831853,s1=sqrt(rnd())*.03; vec3 l=normalize(SD+x*cos(w)*s1+y*sin(w)*s1); int k;
    if(dot(l,n)>0.&&march(o,l,120.,80,k)<0.) L+=min(T*${c.sunc}*dot(l,n),vec3(b==0?30.:2.)); L+=T*lamp(p,n);
    basis(n,x,y); float u=rnd(); w=rnd()*6.2831853; d=normalize(x*cos(w)*sqrt(u)+y*sin(w)*sqrt(u)+n*sqrt(1.-u));
  } return L; }
void main(){ ivec2 I=ivec2(gl_FragCoord.xy); s=uint(I.x)*1973u+uint(I.y)*9277u+uint(N)*26699u+7u; rnd(); rnd();
  vec2 u=((gl_FragCoord.xy+vec2(rnd()+rnd()-1.,rnd()+rnd()-1.)*.7)/R-.5)*vec2(R.x/R.y,1.)*${c.fov}; vec3 e=${c.eye},w=normalize(${c.look}-e),a=normalize(cross(w,vec3(0,1,0))),v=cross(a,w);
  vec3 d=normalize(w+a*u.x+v*u.y); float q=rnd()*6.2831853,r=sqrt(rnd())*${c.blur ?? "0."}; vec3 fp=e+d*(${c.focus ?? "30."}/dot(d,w)); vec3 o=e+(a*cos(q)+v*sin(q))*r; d=normalize(fp-o);
  vec3 C=trace(o,d); if(!(C.x+C.y+C.z<1e6)) C=vec3(0); C=C*${c.expo ?? "1."}; C=clamp((C*(2.51*C+.03))/(C*(2.43*C+.59)+.14),0.,1.); C=pow(C,vec3(${c.gamma ?? "1.45"})); C=max(mix(vec3(dot(C,vec3(.2126,.7152,.0722))),C,1.12),0.);
  vec4 h=texelFetch(P,I,0); O=N==0?vec4(C,1.):h+vec4(C,1.); }`;
const NOVOL = "vec4 vol(vec3 o,vec3 d,float t){ return vec4(0,0,0,1); } vec3 lamp(vec3 p,vec3 n){ return vec3(0); }";
const size = [1300, 856], art = (body, c) => ({ size, glsl: COMMON + HEAD + body + TAIL(c) });

export const ART = {
  // A launch at dusk: the vehicle, its flame, and a bank of smoke lit from inside.
  rocket: art(`
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(vec3(1.25,.42,.16),vec3(.52,.2,.3),smoothstep(0.,.13,y)); c=mix(c,vec3(.075,.085,.24),smoothstep(.08,.36,y)); c=mix(c,vec3(.012,.018,.07),smoothstep(.3,.75,y));
  float k=fbm(vec3(d.x*3.,d.y*26.,2.),5); c=mix(c,vec3(1.1,.42,.26),smoothstep(.5,.78,k)*.55*smoothstep(.32,.02,y)); vec2 g=floor(d.xy/d.z*620.); c+=step(.9982,h2(g))*smoothstep(.22,.5,y)*.8*h2(g+3.); return c; }
vec3 fogc(vec3 d){ return sky(vec3(d.x,.01,d.z))*.8; }
vec2 map(vec3 p){ vec2 h=vec2(p.y+.05*fbm(vec3(p.xz*1.3,0.),3),1.); vec3 q=p-vec3(0,8.6,0); float b=length(q)-6.; if(b>1.) return h.x<b?h:vec2(b,2.);
  float r=.46; float c=cyl(q-vec3(0,-.6,0),r,2.9); vec3 u=q-vec3(0,2.3,0); float f=cyl(u-vec3(0,.45,0),.56,.55); float nose=length(vec3(q.x,max(q.y-3.3,0.)*.36,q.z))-.56; nose=max(nose*.8,3.25-q.y); nose=max(nose,q.y-4.95); c=min(c,min(f,nose));
  vec3 s=vec3(abs(q.x)-.86,q.y,q.z); float bo=cyl(s-vec3(0,-1.7,0),.36,2.1); float bn=max((length(vec3(s.x,max(s.y-.38,0.)*.42,s.z))-.36)*.8,.36-s.y); c=min(c,min(bo,bn)); float nz=max(length(s.xz)-(.16-.22*(s.y+3.8)),abs(s.y+3.98)-.2)*.8; c=min(c,nz);
  return c<h.x?vec2(c,2.):h; }
void mat(int m,vec3 p,vec3 n,out vec3 A,out float rough,out float coat,out vec3 E){ E=vec3(0); if(m==1){ A=vec3(.03,.035,.045); rough=.2; coat=1.; return; } float y=p.y-8.6; A=vec3(.86,.86,.84); rough=.35; coat=.7; float side=step(.5,abs(p.x));
  if(side<.5){ if(abs(y-1.72)<.07||abs(y+.55)<.05||abs(y+1.9)<.05) A=vec3(.06); if(y>2.3&&y<2.42) A=vec3(.75,.18,.05); } else { if(abs(y+3.35)<.28) A=vec3(.05); if(abs(y-.1)<.1) A=vec3(.75,.18,.05); } if(y<-3.78) A=vec3(.07,.06,.06); }
float den(vec3 p){ float y=p.y; float r=length(p.xz-vec2(.0,0.)); float col=r-mix(1.5,.34,smoothstep(0.,4.6,y)); if(y>4.55) col=9.; vec3 e=p-vec3(.6,.2,.0); float g=(length(e/vec3(10.5,2.5,5.))-1.)*2.1; float d=smin(col,g,1.6); if(d>1.6) return 0.;
  float f=fbm(p*.62+vec3(0,y*-.25,3.),6)-.47; return clamp((-d-f*-4.6-.35)*1.5,0.,1.)*1.7; }
vec3 lamp(vec3 p,vec3 n){ vec3 l=vec3(0,3.6,0)-p; float r=dot(l,l); return vec3(15.,6.2,1.9)*max(dot(n,normalize(l)),0.)/(1.5+r); }
vec4 vol(vec3 o,vec3 d,float tm){ vec3 L=vec3(0); float T=1.; vec3 S=normalize(vec3(-.8,.22,-.35)); float t=14.+rnd()*.22; for(int i=0;i<120;i++){ if(t>tm||t>46.||T<.01) break; vec3 p=o+d*t; float st=.24;
    if(p.y<5.4&&abs(p.x)<13.){
      for(int k=0;k<3;k++){ vec3 q=p-vec3(float(k-1)*.86,4.62,0); if(k==1) continue; float a=-q.y; if(a>-.1&&a<3.2){ float w=.17+.13*a; float g=exp(-dot(q.xz,q.xz)/(w*w)*1.7)*exp(-a*.75)*smoothstep(-.1,.08,a); L+=T*g*st*mix(vec3(26.,15.,6.),vec3(18.,6.,1.4),clamp(a*.55,0.,1.)); } }
      float D=den(p); if(D>.002){ float sh=0.; for(int j=1;j<=4;j++) sh+=den(p+S*float(j)*.55); vec3 l=vec3(0,3.5,0)-p; float r2=dot(l,l),fs=0.; vec3 ld=l/sqrt(r2); for(int j=1;j<=3;j++) fs+=den(p+ld*float(j)*.5);
        vec3 c=vec3(1.9,.72,.42)*exp(-sh*.75)+vec3(.13,.12,.24)*(.5+.5*clamp(p.y*.4,0.,1.))+vec3(34.,13.,3.8)/(1.6+r2*1.15)*exp(-fs*.42); float a=1.-exp(-D*st*3.4); L+=T*a*c*.62; T*=1.-a; } }
    t+=st*(.9+.2*rnd()); } return vec4(L,T); }
`, { eye: "vec3(1.6,1.15,27.)", look: "vec3(.25,6.75,0.)", fov: ".55", sun: "vec3(-.8,.22,.45)", sunc: "vec3(2.1,.95,.6)", fog: ".004", far: "300.", expo: ".95" }),

  // A high-speed train on a viaduct over fields, early morning.
  train: art(`
vec3 SU=normalize(vec3(.52,.2,-.8));
vec3 sky(vec3 d){ float y=max(d.y,0.),s=max(dot(d,SU),0.); vec3 c=mix(vec3(1.0,.8,.6),vec3(.17,.4,.82),smoothstep(0.,.3,y)); c+=vec3(1.,.62,.28)*pow(s,7.)*.55+vec3(2.2,1.6,.9)*pow(s,240.); float k=fbm(vec3(d.xz/(d.y+.16)*1.1,1.),6); return mix(c,vec3(1.25,1.06,.9),smoothstep(.5,.78,k)*.6*smoothstep(.02,.2,y)); }
vec3 fogc(vec3 d){ return sky(normalize(vec3(d.x,.04,d.z))); }
vec3 rt(vec3 p){ float a=-.36; return vec3(p.x*cos(a)-p.z*sin(a),p.y,p.x*sin(a)+p.z*cos(a)); }
float tr(vec3 q){ float L=9.,x=q.x-4.; float k=x>0.?pow(max(1.-pow(min(x/L,.999),2.1),.0004),.52):1.; vec2 s=vec2(q.y-7.05-(1.-k)*-.85,q.z); vec2 b=vec2(1.55*mix(k,1.,.12),1.5*mix(k,1.,.22)); float d=rr(s,b,min(b.x,b.y)*.62); return max(d*.55,x-L); }
vec2 map(vec3 p){ float hl=max(0.,-p.z-90.)*.09; vec2 h=vec2((p.y+.12*ns(vec3(p.xz*.5,0.))-hl*fbm(vec3(p.xz*.011,3.),4)*2.6)*.75,1.); vec3 q=rt(p-vec3(-3.,0.,-7.));
  float dk=ex(rr(q.yz-vec2(4.75,0.),vec2(.42,2.9),.1),0.,1.,.0); dk=min(dk,rr(vec2(q.y-5.25,abs(q.z)-2.85),vec2(.42,.09),.03)); dk=min(dk,rr(q.yz-vec2(4.1,0.),vec2(.5,1.6),.2)); if(dk<h.x) h=vec2(dk,2.);
  vec3 c=q; c.x=mod(q.x+7.,14.)-7.; float pr=rr(vec2(c.x,c.z),vec2(.62,1.25)+.5*smoothstep(3.,4.2,p.y)*vec2(.2,1.),.45); pr=max(pr*.8,p.y-4.); if(pr<h.x) h=vec2(pr,2.);
  float t=tr(q); if(t<h.x) h=vec2(t,3.);
  vec3 g=q; g.x=mod(q.x+9.,18.)-9.; float ps=max(length(g.xz-vec2(0,-2.75))-.09,abs(p.y-8.3)-3.4); ps=min(ps,max(length(g.xy-vec2(0,11.2))-.05,abs(g.z+1.35)-1.4)); ps=min(ps,length(vec2(q.y-10.2,q.z+.1))-.022); ps=min(ps,length(vec2(q.y-11.05-.0*q.x,q.z+.1))-.022); if(ps<h.x) h=vec2(ps,4.); 
  vec2 tc=floor(p.xz/7.); vec3 tp=vec3(mod(p.x,7.)-3.5+(h2(tc)-.5)*4.,p.y,mod(p.z,7.)-3.5+(h2(tc+9.)-.5)*4.); if(h2(tc+4.)>.62&&p.z<-14.&&p.z>-120.){ float r=.7+h2(tc+2.)*.8; float tt=(length(tp-vec3(0,r*.9,0))-r+(ns(p*2.6)-.5)*.7)*.55; if(tt<h.x) h=vec2(tt,5.); } else h.x=min(h.x,max(2.2,.0)+0.*p.x);
  return h; }
void mat(int m,vec3 p,vec3 n,out vec3 A,out float rough,out float coat,out vec3 E){ E=vec3(0); rough=.6; coat=0.; if(m==1){ vec2 c=floor(vec2(p.x*.09+p.z*.02,p.z*.055)); float k=h2(c); A=mix(vec3(.17,.25,.06),vec3(.42,.36,.12),k); A=mix(A,vec3(.1,.2,.05),step(.7,h2(c+5.))); A*=.75+.5*ns(vec3(p.xz*3.,0.)); vec2 f=fract(vec2(p.x*.09+p.z*.02,p.z*.055)); if(min(f.x,f.y)<.035) A=vec3(.12,.16,.05); if(p.z<-90.) A=mix(vec3(.12,.17,.08),vec3(.2,.22,.12),ns(p*.08)); }
  else if(m==2){ A=vec3(.52,.5,.47)*(.88+.2*fbm(p*1.5,3)); } else if(m==4) A=vec3(.2,.21,.23); else if(m==5) A=vec3(.05,.1,.025)*(.7+.8*ns(p*3.)); else { vec3 q=rt(p-vec3(-3.,0.,-7.)); A=vec3(.88,.89,.9); rough=.12; coat=1.; float y=q.y; bool sd=q.x<5.6; if(sd&&y>7.15&&y<7.75){ float w=mod(q.x,1.55); bool door=mod(q.x+3.,12.4)<1.3; if(w>.2&&!door){ A=vec3(.012,.016,.024); rough=.03; } } if(y>6.22&&y<6.6) A=vec3(.72,.05,.035); if(y<5.75) A=vec3(.12,.13,.15); if(q.x>7.4&&q.x<10.1&&y>7.05+ (q.x-7.4)*-.12&&abs(q.z)<.95){ A=vec3(.01,.014,.02); rough=.03; } if(q.x>11.2&&q.x<12.2&&abs(y-6.86-(12.2-q.x)*.1)<.05&&abs(q.z)>.3){ E=vec3(5.,4.6,3.8); } if(sd&&abs(mod(q.x+3.,12.4)-.65)>.63&&abs(mod(q.x+3.,12.4)-.65)<.67) A*=.5; } }
` + NOVOL, { eye: "vec3(15.5,8.6,18.)", look: "vec3(-.6,6.6,-4.)", fov: ".56", sun: "vec3(.52,.3,.55)", sunc: "vec3(2.9,2.25,1.6)", fog: ".0042", far: "420.", expo: ".6" }),

  // The metro through a city at blue hour.
  metro: art(`
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(vec3(1.15,.44,.26),vec3(.62,.25,.42),smoothstep(0.,.14,y)); c=mix(c,vec3(.13,.13,.36),smoothstep(.1,.42,y)); c=mix(c,vec3(.03,.045,.16),smoothstep(.35,.9,y)); float k=fbm(vec3(d.x*3.,d.y*20.,5.),5); return mix(c,vec3(1.1,.45,.4),smoothstep(.48,.75,k)*.5*smoothstep(.4,.05,y)); }
vec3 fogc(vec3 d){ return mix(vec3(.62,.27,.33),vec3(.32,.17,.33),clamp(d.y*5.+.3,0.,1.)); }
vec3 bl(vec3 p,out vec2 c){ c=floor(p.xz/vec2(11.,15.)); return vec3(p.x-(c.x+.5)*11.,p.y,p.z-(c.y+.5)*15.); }
vec3 bs(vec2 c){ float k=h2(c+.7); return vec3(2.6+1.7*h2(c+3.),4.+30.*k*k*smoothstep(-1.,-7.,c.y)+7.*h2(c+8.),3.+2.*h2(c+5.)); }
vec3 rt(vec3 p){ float a=-.33; return vec3(p.x*cos(a)-p.z*sin(a),p.y,p.x*sin(a)+p.z*cos(a)); }
vec2 map(vec3 p){ vec2 h=vec2(p.y,1.); if(p.z<-26.){ vec2 c; vec3 q=bl(p,c); vec3 s=bs(c); float d=ex(rr(q.xz,s.xz,.25),q.y,s.y,.05); d=min(d,ex(rr(q.xz-vec2(.6,.4),s.xz*.45,.1),q.y,s.y+1.5,.05)); d=min(d,5.6+min(0.,0.)); if(d<h.x) h=vec2(d,2.); } else h.x=min(h.x,max(p.z+25.,.4));
  vec3 q=rt(p-vec3(-2.,0.,-5.)); float dk=rr(q.yz-vec2(5.3,0),vec2(.45,2.5),.1); dk=min(dk,rr(vec2(q.y-6.,abs(q.z)-2.45),vec2(.5,.08),.03)); vec3 g=q; g.x=mod(q.x+8.,16.)-8.; dk=min(dk,max(rr(g.xz,vec2(.7,.8)+vec2(.1,1.2)*smoothstep(3.6,4.9,p.y),.5)*.75,p.y-4.9)); if(dk<h.x) h=vec2(dk,3.);
  float x=q.x-7.5; float c=mod(q.x-7.5+.0,8.6)-4.3; float k=smoothstep(-1.4,.1,x); float t=ex(rr(q.yz-vec2(7.75-.12*k,0),vec2(1.45-.12*k,1.28-.12*k),.34),x<-26.?x+30.1:abs(x+13.)-13.,.0,.0); t=max(rr(q.yz-vec2(7.75-.1*k,0),vec2(1.45-.16*k,1.28-.16*k),.36)*.8,max(x,-x-60.)); t=max(t,.07-abs(c+4.3-(c>0.?8.6:0.))); if(t<h.x) h=vec2(t,4.); return h; }
void mat(int m,vec3 p,vec3 n,out vec3 A,out float rough,out float coat,out vec3 E){ E=vec3(0); rough=.5; coat=0.; if(m==1){ A=vec3(.035,.035,.045); rough=.25; coat=1.; float l=mod(p.x+p.z*.44,9.); if(p.z>-24.&&abs(l-4.5)<.2&&h2(floor(vec2(p.x*.2,p.z*.6)))>.45) E=vec3(.9,.4,.14); }
  else if(m==2){ vec2 c; vec3 q=bl(p,c); vec3 s=bs(c); A=mix(vec3(.13,.13,.19),vec3(.26,.2,.24),h2(c)); if(abs(n.y)<.5){ float u=abs(n.x)>.5?q.z:q.x; float fy=1.25,fx=.85+.5*h2(c+6.); vec2 w=vec2(u/fx,p.y/fy),i=floor(w),f=fract(w); if(f.x>.18&&f.x<.82&&f.y>.25&&f.y<.8&&p.y<s.y-.4){ float r=h2(i+c*17.+floor(n.xz*2.)*5.); A=vec3(.02,.025,.045); rough=.05; coat=1.; if(r>.52) E=mix(vec3(1.9,1.05,.42),vec3(1.25,1.3,1.35),step(.88,h2(i+c)))*(.35+.9*h2(i*3.+c)); } } }
  else if(m==3) A=vec3(.36,.34,.36)*(.85+.25*fbm(p*1.6,3)); else { vec3 q=rt(p-vec3(-2.,0.,-5.)); float x=q.x-7.5,c=mod(x,8.6); A=vec3(.74,.76,.8); rough=.18; coat=1.; float y=q.y; if(x<-.12){ bool dr=abs(mod(c,2.866)-1.433)<.5; if(y>7.65&&y<8.55&&c>.35&&c<8.25){ float w=mod(c,2.866); if(abs(w-1.433)>.62&&w>.12&&w<2.75||(dr&&abs(abs(w-1.433)-.24)<.17)){ E=vec3(2.6,2.2,1.6)*(.8+.35*ns(p*2.)); A=vec3(.02); } } if(y>6.95&&y<7.2) A=vec3(.02,.42,.45); if(y<6.6) A=vec3(.05); } else { if(y>7.55&&y<8.75&&abs(q.z)<.95) { A=vec3(.01); rough=.03; E=vec3(.35,.3,.24); } if(y>6.95&&y<7.2&&abs(q.z)>.55&&abs(q.z)<.95) E=vec3(9.,8.4,7.); if(y>6.95&&y<7.2&&abs(q.z)<.5) A=vec3(.02,.42,.45); if(y>8.72&&y<8.95&&abs(q.z)<.6) E=vec3(4.,1.6,.3); } } }
` + NOVOL, { eye: "vec3(17.5,8.8,20.)", look: "vec3(-1.2,9.6,-8.)", fov: ".6", sun: "vec3(-.6,.12,-.7)", sunc: "vec3(1.1,.42,.28)", fog: ".006", far: "330.", expo: ".8" }),

  // Wind turbines over a solar field at sunrise.
  wind: art(`
vec3 SU=normalize(vec3(-.42,.14,-.9));
vec3 sky(vec3 d){ float y=max(d.y,0.),s=max(dot(d,SU),0.); vec3 c=mix(vec3(1.2,.72,.4),vec3(.2,.5,.74),smoothstep(0.,.26,y)); c=mix(c,vec3(.05,.22,.5),smoothstep(.2,.7,y)); c+=vec3(1.3,.68,.24)*pow(s,9.)*.75+vec3(7.,4.6,2.2)*pow(s,900.); float k=fbm(vec3(d.xz/(d.y+.12)*.9,4.),6); return mix(c,vec3(1.35,.98,.74),smoothstep(.52,.8,k)*.6*smoothstep(.0,.15,y)); }
vec3 fogc(vec3 d){ return sky(normalize(vec3(d.x,.035,d.z)))*.95; }
float tb(vec3 p,vec3 a,float H,float r){ p-=a; float d=length(p.xz)-mix(.34,.16,clamp(p.y/H,0.,1.))*H*.09; d=max(d,p.y-H); vec3 q=p-vec3(0,H,.25); d=min(d,ex(rr(q.xy,vec2(.03,.028)*H,.02*H),q.z+.03*H,.055*H,.02)); d=min(d,length(q-vec3(0,0,.05*H))-.026*H); q.z-=.05*H; for(int i=0;i<3;i++){ float g=r+float(i)*2.0944; vec2 e=vec2(sin(g),cos(g)); float l=dot(q.xy,e),s=dot(q.xy,vec2(e.y,-e.x)); float w=mix(.026,.006,clamp(l/(.62*H),0.,1.))*H; d=min(d,max(length(vec2(max(abs(s-.012*H)-w,0.),q.z))-.0045*H,max(-l,l-.62*H))*.9); } return d; }
vec2 map(vec3 p){ float far=smoothstep(-55.,-130.,p.z); vec2 h=vec2((p.y-far*(26.*fbm(vec3(p.xz*.012,1.),5)-5.))*.62,1.);
  if(p.z>-62.&&p.y<4.){ vec3 q=p; q.z=mod(p.z,4.4)-2.2; float cx=mod(p.x,12.4)-6.2; float a=-.42; vec2 yz=vec2((q.y-1.15)*cos(a)-(q.z)*sin(a),(q.y-1.15)*sin(a)+(q.z)*cos(a)); float d=box(vec3(cx,yz),vec3(5.95,.045,1.45)); d=min(d,max(length(vec2(mod(p.x,3.1)-1.55,q.z+.1))-.06,p.y-1.1)); if(d<h.x) h=vec2(d*.9,2.); } else h.x=min(h.x,max(max(p.y-3.6,-p.z-61.),.5));
  float t=min(tb(p,vec3(9.5,0,-50.),19.,.35),min(tb(p,vec3(-7.,0,-66.),21.,1.1),min(tb(p,vec3(24.,0,-84.),22.,.1),min(tb(p,vec3(-27.,0,-96.),22.,1.7),tb(p,vec3(5.,3.,-128.),22.,.8))))); if(t<h.x) h=vec2(t*.85,3.); return h; }
void mat(int m,vec3 p,vec3 n,out vec3 A,out float rough,out float coat,out vec3 E){ E=vec3(0); rough=.6; coat=0.; if(m==1){ A=mix(vec3(.2,.2,.07),vec3(.36,.29,.13),fbm(vec3(p.xz*.5,0.),4)); if(p.z<-70.) A=mix(vec3(.1,.15,.08),vec3(.25,.23,.13),fbm(p*.07,4)); } else if(m==3){ A=vec3(.86); rough=.3; coat=.5; }
  else { float z=mod(p.z,4.4)-2.2,cx=mod(p.x,12.4)-6.2; if(n.y>.5){ vec2 u=vec2(cx+5.95,(z+1.35)*1.095); vec2 f=fract(u/vec2(.992,1.42)); A=vec3(.012,.03,.085); rough=.05; coat=1.; vec2 g=fract(u/vec2(.165,.178)); if(min(g.x,g.y)<.06) A=vec3(.06,.09,.16); if(min(f.x,1.-f.x)<.018||min(f.y,1.-f.y)<.014) { A=vec3(.62,.64,.67); coat=.3; } } else A=vec3(.42,.43,.45); } }
` + NOVOL, { eye: "vec3(1.,6.6,12.)", look: "vec3(1.4,9.6,-30.)", fov: ".66", sun: "vec3(-.42,.26,-.35)", sunc: "vec3(3.,2.1,1.25)", fog: ".0034", far: "420.", expo: ".62" }),
};
