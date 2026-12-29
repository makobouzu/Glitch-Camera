#include <metal_stdlib>
using namespace metal;

// Ported from public/render.js. The camera picture passes through untouched; only the rectangle around each person is glitched.
// uv runs upwards as in WebGL; textures run downwards, so every lookup turns y over.
struct Uniforms { float aspect, time, noise, size; float2 res; int look; int pad; };
struct V { float4 pos [[position]]; float2 uv; };

vertex V full(uint i [[vertex_id]]) {
  float2 p = float2(i == 1 ? 3. : -1., i == 2 ? 3. : -1.);
  V v; v.pos = float4(p, 0, 1); v.uv = p * .5 + .5; return v;
}
constexpr sampler lin(filter::linear, mip_filter::linear, address::clamp_to_edge);
static float2 down(float2 p) { return float2(p.x, 1. - p.y); }
static float modf_(float x, float y) { return x - y * floor(x / y); }
static float h1(float3 p) { p = fract(p * float3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }

// Colours of the surroundings, weighted; its mipmaps fill the hole.
fragment float4 hole(V v [[stage_in]], texture2d<float> frame [[texture(0)]], texture2d<float> mask [[texture(1)]]) {
  float w = 1. - smoothstep(.08, .25, mask.sample(lin, down(v.uv)).r);
  return float4(frame.sample(lin, down(v.uv)).rgb * w, w);
}
fragment float4 comp(V v [[stage_in]], texture2d<float> frame [[texture(0)]], texture2d<float> g [[texture(1)]]) {
  float4 c = g.sample(lin, down(v.uv));
  return float4(mix(frame.sample(lin, down(v.uv)).rgb, c.rgb, c.a), 1);
}
fragment float4 copy(V v [[stage_in]], texture2d<float> t [[texture(0)]]) { return float4(t.sample(lin, down(v.uv)).rgb, 1); }

// Every person has a number, and with it a noise and a clock of their own: two people side by side never break alike.
struct Glitch {
  texture2d<float> frame, mask, holes, prev; float2 uv, uRes; float uAspect, uTime, uNoise, uSize, me, T;
  float who(float2 p) { constexpr sampler near(filter::nearest, address::clamp_to_edge); return floor(mask.sample(near, down(p), level(0)).g * 255. + .5); }
  float4 tF(float2 p) { return frame.sample(lin, down(p), level(0)); }
  float4 tM(float2 p) { return mask.sample(lin, down(p), level(0)); }
  float4 tP(float2 p) { return prev.sample(lin, down(p), level(0)); }
  float4 tH(float2 p, float l) { return holes.sample(lin, down(p), level(l)); }
float M(float2 p){return tM(clamp(p,.001,.999)).r;}
float3 fill(float2 p){float3 c=float3(.05);for(int l=8;l>=0;l--){float4 s=tH(p,float(l));if(s.a>.02)c=mix(c,s.rgb/s.a,smoothstep(.02,.6,s.a));}return c;}
// A point that is not a person: beside this one if possible, else anywhere in the picture. If people fill the whole view, any point will do.
bool outside(float2 p,float side,float r,thread float2 &q){for(int i=0;i<6;i++){float d=(.03+.045*float(i)*(.6+r))*(i%2==0?side:-side);
q=p+float2(d,(r-.5)*.1);if(q.x>.01&&q.x<.99&&M(q)<.12)return true;}
for(int i=0;i<9;i++){float f=float(i);q=float2(h1(float3(p*91.,r*7.+f)),h1(float3(p*57.,r*5.-f)))*.96+.02;if(M(q)<.12)return true;}return true;}
float lum(float3 c){return dot(c,float3(.3,.59,.11));}
float3 fr(float2 q){return tF(1.-abs(1.-abs(q))).rgb;} // mirrored at the edges
float3 split(float2 q,float s){return float3(fr(q+float2(s,0)).r,fr(q).g,fr(q-float2(s,0)).b);}
float r1(float x,float y,float z){return h1(float3(x+me*13.7,y,modf_(z,701.)));}
float4 layer(float2 p,float n,float ratio,float seed){
 // uneven columns, each cut into uneven blocks
 float X=p.x*uAspect*n,cx=floor(X),w=1.;if(h1(float3(floor(cx/3.),seed,1.))<.4){cx=floor(cx/3.)*3.;w=3.;}
 float rows=n*ratio*(.5+h1(float3(cx,seed,2.))*1.3),Y=p.y*rows+h1(float3(cx,seed,3.)),cy=floor(Y);
 float rate=1.5+9.*pow(h1(float3(cx,cy,seed+4.)),3.),tk=floor(T*rate+h1(float3(cy,cx,seed)));
 float3 id=float3(cx+seed*17.,cy,modf_(tk,997.));
 float2 a=float2(cx/n/uAspect,(cy-h1(float3(cx,seed,3.)))/rows),z=float2(w/n/uAspect,1./rows),c=a+z*.5,f=(p-a)/z;
 float hit=max(M(c),max(max(M(a+z*float2(.2,.2)),M(a+z*float2(.8,.2))),max(M(a+z*float2(.2,.8)),M(a+z*.8))));
 hit=max(min(hit,M(c)*3.)*step(.3,h1(id+5.)),M(p));if(hit<.35)return float4(0); // whole blocks, so the edge is ragged
 float r=h1(id+7.),k=h1(id+11.);float2 q;
 if(!outside(c,h1(id+13.)<.5?-1.:1.,r,q))return float4(0);
 float2 px=floor((p-c)*uRes/mix(1.,5.,uSize*k))*mix(1.,5.,uSize*k)/uRes,s;float3 col;
 if(k<.62){s=float2(q.x+px.x*(1.+2.*r),q.y+floor(f.y*2.)*.006);s=M(s)<.12?s:q;col=tF(clamp(s,0.,1.)).rgb;}      // dragged downwards
 else if(k<.86){s=q+px;s=M(s)<.2?s:q;col=tF(clamp(s,0.,1.)).rgb;}                                  // a piece of the street
 else if(k<.95){col=tF(clamp(float2(q.x,q.y+px.y),0.,1.)).rgb;}                                      // dragged sideways
 else col=tH(q,3.).rgb/max(.05,tH(q,3.).a);
 float l=dot(col,float3(.3,.59,.11));col=mix(float3(l),col,1.25)*(.72+.6*h1(id+17.));                              // harsher than the source
 float bars=h1(float3(floor(p.x*uRes.x/2.),id.x,id.z));col*=mix(1.,.55+.9*bars,.5*step(.6,h1(id+19.)));
 float2 e=min(f,1.-f)*z*uRes;if(min(e.x,e.y)<1.5&&h1(id+23.)>.9)col=h1(id+29.)>.5?col*1.7+.12:col*.25;
 return float4(clamp(col,0.,1.),(.35+.65*h1(id+31.))*step(h1(id+37.),.25+uNoise*.75));}
// pieces of the surroundings, dragged and piled up, over their smeared colours; torn sideways, colours slipping
float3 pieces(float burst){float n=mix(34.,7.,uSize),tk=modf_(floor(T*11.),911.);
 float band=floor(uv.y*n*1.7+h1(float3(floor(uv.y*n*.4),tk,3.))*3.),tear=h1(float3(band,floor(tk*.5),7.));
 float2 p=uv+float2((tear>.62?h1(float3(band,tk,11.))-.5:0.)*(.1+.18*burst)*uNoise,0.);
 float3 c=fill(p);
 float4 l1=layer(p,n*.6,.42,1.+me),l2=layer(p,n*1.3,.3,2.+me),l3=layer(p,n*4.5,.1,3.+me);
 c=mix(c,l1.rgb,l1.a*.9);c=mix(c,l2.rgb,l2.a*min(1.,mix(.5,.95,uNoise)));c=mix(c,l3.rgb,l3.a*min(1.,uNoise));
 float sh=(.006+.022*h1(float3(band,tk,13.))+.03*burst)*uNoise;
 c.r=mix(c.r,tP(uv+float2(sh,0.)).r,.6*step(.4,M(uv+float2(sh,0.))));c.b=mix(c.b,tP(uv-float2(sh,0.)).b,.6*step(.4,M(uv-float2(sh,0.))));
 float2 q=floor(float2(p.x*uAspect*n*.8,p.y*n*1.6));float e=h1(float3(q,floor(T*7.)));
 if(e<.14*uNoise)c=floor(c*3.+.5)/3.;else if(e>1.-.05*uNoise)c=c.gbr*1.5;else if(e>1.-.08*uNoise)c=1.-c;
 return c;}
float4 run(){me=who(uv);T=uTime+me*3.71;float H=uRes.y/720.,asp=uAspect,N=uNoise,sz=mix(.6,1.8,uSize);
 // it holds, then snaps
 float beat=floor(T*1.7),in1=fract(T*1.7),burst=step(1.-.55*N,r1(beat,3.,7.))*step(in1,.45),fast=floor(T*16.);
 // bands of unequal height, each broken in its own way
 float by=uv.y*8./sz+r1(floor(T*.23),1.,1.),bi=floor(by),bf=fract(by);if(r1(bi,floor(T*.23),2.)<.55){float n=2.+floor(3.*r1(bi,4.,2.));bi=bi*7.+floor(bf*n);bf=fract(bf*n);by=n;}else by=1.;
 float bt=floor(T*(.7+1.9*r1(bi,5.,5.))+r1(bi,6.,6.))+burst*fast,kind=r1(bi,bt,8.),bh=sz/8./by; // bh: height of this band
 // taller zones, some of them made of pieces
 float zt=floor(T*.9+r1(bi,3.,40.)*.3),zi=floor(uv.y*3.6+r1(floor(T*.9),9.,42.));
 // torn rows
 float rh=mix(2.,15.,pow(r1(floor(uv.y*uRes.y/(44.*H)),bt,1.),1.6))*H*sz,row=floor(uv.y*uRes.y/rh),rt=floor(T*(2.+9.*r1(row,2.,2.)))+burst*fast,rk=r1(row,rt,3.);
 float shift=(r1(row,rt,4.)-.5)*step(.45,rk)*N;
 // rows and threads that leave the rectangle
 float out1=(rk>.80?sign(shift)*(rk-.80)*.75:0.)*N/asp;
 float px=floor(uv.x*uRes.x/max(1.,1.6*H)),grp=floor(px/9.),hg=r1(grp,floor(T*1.3),12.),th=r1(px,floor(T*1.3),13.),drip=(hg>.62?(hg-.62)*.42*(.35+.65*th):0.)*N;
 float in0=step(.5,M(uv)),side=who(uv-float2(out1,0.))==me?step(.5,M(uv-float2(out1,0.))):0.,low=who(uv+float2(0.,drip))==me?step(.5,M(uv+float2(0.,drip))):0.;
 if(max(in0,max(side,low))<.5)return float4(fr(uv),0);
 float sp=(.0035+.004*r1(bi,bt,14.)+.020*burst*r1(row,rt,15.))*N/asp;
 float3 c;
 if(in0<.5&&side<.5){// a drip: the bottom line of the rectangle, dragged on
  c=split(float2(uv.x+(th-.5)*.01,uv.y+drip+.02),sp)*mix(1.25,.35,th);
 }else if(r1(zi,zt,41.)<.46){c=pieces(burst); // about half of the zones
 }else if(kind<.46){// one line held, the pixels below it all repeat it
  float t=1.-bf,jit=(r1(px,bi,bt)-.5)*.030+(r1(grp,bi,bt+1.)-.5)*.10*step(.5,r1(grp,bi,9.));
  float2 q=float2(uv.x+(r1(bi,bt,10.)-.5)*.5*N+shift*.10*burst,uv.y+(1.-bf)*bh+.012+jit+(r1(bi,bt,19.)-.5)*.55*step(.4,r1(bi,bt,20.)));c=split(q,sp);
  c*=mix(1.12,.42+.5*r1(px,bi,11.),t);c=mix(c,float3(lum(c)),-.25);
 }else if(kind<.80){// rows pulled apart
  float2 q=float2(uv.x+shift*.75+(r1(bi,bt,16.)-.5)*.35,uv.y+(r1(bi,bt,17.)-.5)*.5+(r1(row,rt,22.)-.5)*.10);c=split(q,sp*1.6);
  float fine=step(.86,r1(floor(uv.y*uRes.y/(1.5*H)),rt,18.));c=mix(c,fr(float2(floor(uv.x*24.)/24.,q.y)).gbr,fine*.8);
 }else{// blocks that lost their data and moved with the wrong vector
  float2 bs=float2(16.,16.)*H*sz*.8,bl=floor(uv*uRes/bs),cl=floor(bl/float2(5.,2.));float vt=floor(T*4.)+burst*fast;
  float2 v=float2(r1(cl.x,cl.y,vt)-.5,r1(cl.x,cl.y,vt+31.)-.5)*float2(.62,.26);v+=sign(v)*float2(.12,.04);float2 q=uv+v;float e=h1(float3(bl,vt));
  if(e<.34)q=(bl+.5)*bs/uRes+v+(fract(uv*uRes/bs)-.5)*float2(.0,.02);c=split(q,sp);
  if(e>.80){float3 z=float3(step(.5,h1(float3(bl,2.))),step(.6,h1(float3(bl,3.))),step(.45,h1(float3(bl,4.))));c=mix(c,abs(c-z*.85),.85);}
 }
 // lost signal: hairlines, and now and then a whole row
 float hl=r1(floor(uv.y*uRes.y/(1.3*H)),floor(T*9.),21.);if(hl>1.-.012*N&&fract(uv.x*3.+hl*50.)<.6)c=float3(1.);
 if(rk>.985)c=float3(.02);
 c*=1.-.14*N*step(.5,fract(uv.y*uRes.y/(3.*H)));
 c=mix(float3(lum(c)),c,1.25);c=clamp((c-.42)*1.28+.44,0.,1.);
 return float4(c,1);}
};
fragment float4 glitch(V v [[stage_in]], constant Uniforms &u [[buffer(0)]], texture2d<float> frame [[texture(0)]], texture2d<float> mask [[texture(1)]], texture2d<float> holes [[texture(2)]], texture2d<float> prev [[texture(3)]]) {
  Glitch g = { frame, mask, holes, prev, v.uv, u.res, u.aspect, u.time, u.noise, u.size, 0, 0 };
  return g.run();
}

struct Grade {
  texture2d<float> pic, mask; float2 uv, frag, uRes; float uAspect, uTime; int uLook;
  float4 tC(float2 p, float l) { return pic.sample(lin, down(p), level(l)); }
  float4 tM(float2 p) { return mask.sample(lin, down(p), level(0)); }
float L(float3 c){return dot(c,float3(.2126,.7152,.0722));}
float3 S(float3 c,float k){return mix(float3(L(c)),c,k);}
float3 C(float3 c,float k){return clamp((c-.42)*k+.42,0.,1.);}
float3 tint(float3 c,float3 lo,float3 hi){float l=L(c);return c+lo*(1.-smoothstep(0.,.6,l))+hi*smoothstep(.35,1.,l);}
float4 run(){float2 d=uv-.5;float ab=uLook==0?0.:.0022;float2 k=d*dot(d,d)*ab*8.;
 float3 c=float3(tC(uv+k,0.).r,tC(uv,0.).g,tC(uv-k,0.).b);
 if(uLook>0){float3 g=float3(0);for(int i=4;i<8;i++){float3 b=tC(uv,float(i)).rgb;g+=b*smoothstep(.45,.95,L(b));}g*=.25;
  if(uLook==1){c=S(C(c,1.18),1.35);c=tint(c,float3(-.03,.015,.075),float3(.05,-.03,.045));c+=g*float3(.75,.35,.8);}
  if(uLook==2){c=S(C(c,1.12),.55);c=tint(c,float3(-.035,.012,.05),float3(-.05,.01,.035));c*=float3(.88,.99,1.08);c+=g*float3(.3,.55,.75);}
  if(uLook==3){float keep=smoothstep(.45,.7,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)))*smoothstep(.2,.4,tM(uv).r);c=mix(float3(smoothstep(.02,.88,L(c))+dot(g,float3(.12))),c,keep);}
  c*=1.-.75*dot(d,d);
  float n=h1(float3(frag,modf_(floor(uTime*24.),61.)))-.5;c+=n*.07*(1.-.6*L(clamp(c,0.,1.)));}
 return float4(c,1);}
};
fragment float4 grade(V v [[stage_in]], constant Uniforms &u [[buffer(0)]], texture2d<float> pic [[texture(0)]], texture2d<float> mask [[texture(1)]]) {
  Grade g = { pic, mask, v.uv, v.pos.xy, u.res, u.aspect, u.time, u.look };
  return g.run();
}
