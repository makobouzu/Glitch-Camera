// WebGL2: the camera picture passes through untouched; only the rectangle around each detected person is glitched.
const VS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const HEAD = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform float uAspect,uTime;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
`;
const MASK = HEAD + `uniform sampler2D uMask;void main(){o=vec4(texture(uMask,uv).r,0,0,1);}`;
// Colours of the surroundings, weighted; its mipmaps fill the hole.
const HOLE = HEAD + `uniform sampler2D uFrame,uM;void main(){float w=1.-smoothstep(.08,.25,texture(uM,uv).r);o=vec4(texture(uFrame,uv).rgb*w,w);}`;
const TOOLS = HEAD + `uniform sampler2D uFrame,uM,uHole,uPrev;uniform float uNoise,uSize;uniform vec2 uRes;
float M(vec2 p){return texture(uM,clamp(p,.001,.999)).r;}
vec3 fill(vec2 p){vec3 c=vec3(.05);for(int l=8;l>=0;l--){vec4 s=textureLod(uHole,p,float(l));if(s.a>.02)c=mix(c,s.rgb/s.a,smoothstep(.02,.6,s.a));}return c;}
// A point that is not a person: beside this one if possible, else anywhere in the picture. If people fill the whole view, any point will do.
bool outside(vec2 p,float side,float r,out vec2 q){for(int i=0;i<6;i++){float d=(.03+.045*float(i)*(.6+r))*(i%2==0?side:-side);
q=p+vec2(d,(r-.5)*.1);if(q.x>.01&&q.x<.99&&M(q)<.12)return true;}
for(int i=0;i<9;i++){float f=float(i);q=vec2(h1(vec3(p*91.,r*7.+f)),h1(vec3(p*57.,r*5.-f)))*.96+.02;if(M(q)<.12)return true;}return true;}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}`;
// The picture itself breaking, the way damaged video does: held lines, torn rows, lost blocks, split colour
// Every person has a number, and with it a noise and a clock of their own: two people side by side never break alike.
const BREAK = TOOLS + `
uniform sampler2D uWho;float me=0.,T=0.;
float who(vec2 p){vec2 s=vec2(textureSize(uWho,0));return floor(texelFetch(uWho,ivec2(clamp(p*s,vec2(0.),s-1.)),0).g*255.+.5);}
vec3 fr(vec2 q){return texture(uFrame,1.-abs(1.-abs(q))).rgb;} // mirrored at the edges
vec3 split(vec2 q,float s){return vec3(fr(q+vec2(s,0)).r,fr(q).g,fr(q-vec2(s,0)).b);}
float r1(float x,float y,float z){return h1(vec3(x+me*13.7,y,mod(z,701.)));}
vec4 layer(vec2 p,float n,float ratio,float seed){
 // uneven columns, each cut into uneven blocks
 float X=p.x*uAspect*n,cx=floor(X),w=1.;if(h1(vec3(floor(cx/3.),seed,1.))<.4){cx=floor(cx/3.)*3.;w=3.;}
 float rows=n*ratio*(.5+h1(vec3(cx,seed,2.))*1.3),Y=p.y*rows+h1(vec3(cx,seed,3.)),cy=floor(Y);
 float rate=1.5+9.*pow(h1(vec3(cx,cy,seed+4.)),3.),tk=floor(T*rate+h1(vec3(cy,cx,seed)));
 vec3 id=vec3(cx+seed*17.,cy,mod(tk,997.));
 vec2 a=vec2(cx/n/uAspect,(cy-h1(vec3(cx,seed,3.)))/rows),z=vec2(w/n/uAspect,1./rows),c=a+z*.5,f=(p-a)/z;
 float hit=max(M(c),max(max(M(a+z*vec2(.2,.2)),M(a+z*vec2(.8,.2))),max(M(a+z*vec2(.2,.8)),M(a+z*.8))));
 hit=max(min(hit,M(c)*3.)*step(.3,h1(id+5.)),M(p));if(hit<.35)return vec4(0); // whole blocks, so the edge is ragged
 float r=h1(id+7.),k=h1(id+11.);vec2 q;
 if(!outside(c,h1(id+13.)<.5?-1.:1.,r,q))return vec4(0);
 vec2 px=floor((p-c)*uRes/mix(1.,5.,uSize*k))*mix(1.,5.,uSize*k)/uRes,s;vec3 col;
 if(k<.62){s=vec2(q.x+px.x*(1.+2.*r),q.y+floor(f.y*2.)*.006);s=M(s)<.12?s:q;col=texture(uFrame,clamp(s,0.,1.)).rgb;}      // dragged downwards
 else if(k<.86){s=q+px;s=M(s)<.2?s:q;col=texture(uFrame,clamp(s,0.,1.)).rgb;}                                  // a piece of the street
 else if(k<.95){col=texture(uFrame,clamp(vec2(q.x,q.y+px.y),0.,1.)).rgb;}                                      // dragged sideways
 else col=textureLod(uHole,q,3.).rgb/max(.05,textureLod(uHole,q,3.).a);
 float l=dot(col,vec3(.3,.59,.11));col=mix(vec3(l),col,1.25)*(.72+.6*h1(id+17.));                              // harsher than the source
 float bars=h1(vec3(floor(p.x*uRes.x/2.),id.x,id.z));col*=mix(1.,.55+.9*bars,.5*step(.6,h1(id+19.)));
 vec2 e=min(f,1.-f)*z*uRes;if(min(e.x,e.y)<1.5&&h1(id+23.)>.9)col=h1(id+29.)>.5?col*1.7+.12:col*.25;
 return vec4(clamp(col,0.,1.),(.35+.65*h1(id+31.))*step(h1(id+37.),.25+uNoise*.75));}
// pieces of the surroundings, dragged and piled up, over their smeared colours; torn sideways, colours slipping
vec3 pieces(float burst){float n=mix(34.,7.,uSize),tk=mod(floor(T*11.),911.);
 float band=floor(uv.y*n*1.7+h1(vec3(floor(uv.y*n*.4),tk,3.))*3.),tear=h1(vec3(band,floor(tk*.5),7.));
 vec2 p=uv+vec2((tear>.62?h1(vec3(band,tk,11.))-.5:0.)*(.1+.18*burst)*uNoise,0.);
 vec3 c=fill(p);
 vec4 l1=layer(p,n*.6,.42,1.+me),l2=layer(p,n*1.3,.3,2.+me),l3=layer(p,n*4.5,.1,3.+me);
 c=mix(c,l1.rgb,l1.a*.9);c=mix(c,l2.rgb,l2.a*min(1.,mix(.5,.95,uNoise)));c=mix(c,l3.rgb,l3.a*min(1.,uNoise));
 float sh=(.006+.022*h1(vec3(band,tk,13.))+.03*burst)*uNoise;
 c.r=mix(c.r,texture(uPrev,uv+vec2(sh,0.)).r,.6*step(.4,M(uv+vec2(sh,0.))));c.b=mix(c.b,texture(uPrev,uv-vec2(sh,0.)).b,.6*step(.4,M(uv-vec2(sh,0.))));
 vec2 q=floor(vec2(p.x*uAspect*n*.8,p.y*n*1.6));float e=h1(vec3(q,floor(T*7.)));
 if(e<.14*uNoise)c=floor(c*3.+.5)/3.;else if(e>1.-.05*uNoise)c=c.gbr*1.5;else if(e>1.-.08*uNoise)c=1.-c;
 return c;}
void main(){me=who(uv);T=uTime+me*3.71;float H=uRes.y/720.,asp=uAspect,N=uNoise,sz=mix(.6,1.8,uSize);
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
 float in0=step(.5,M(uv)),side=step(.5,M(uv-vec2(out1,0.)))*float(who(uv-vec2(out1,0.))==me),low=step(.5,M(uv+vec2(0.,drip)))*float(who(uv+vec2(0.,drip))==me);
 if(max(in0,max(side,low))<.5){o=vec4(fr(uv),0);return;}
 float sp=(.0035+.004*r1(bi,bt,14.)+.020*burst*r1(row,rt,15.))*N/asp;
 vec3 c;
 if(in0<.5&&side<.5){// a drip: the bottom line of the rectangle, dragged on
  c=split(vec2(uv.x+(th-.5)*.01,uv.y+drip+.02),sp)*mix(1.25,.35,th);
 }else if(r1(zi,zt,41.)<.46){c=pieces(burst); // about half of the zones
 }else if(kind<.46){// one line held, the pixels below it all repeat it
  float t=1.-bf,jit=(r1(px,bi,bt)-.5)*.030+(r1(grp,bi,bt+1.)-.5)*.10*step(.5,r1(grp,bi,9.));
  vec2 q=vec2(uv.x+(r1(bi,bt,10.)-.5)*.5*N+shift*.10*burst,uv.y+(1.-bf)*bh+.012+jit+(r1(bi,bt,19.)-.5)*.55*step(.4,r1(bi,bt,20.)));c=split(q,sp);
  c*=mix(1.12,.42+.5*r1(px,bi,11.),t);c=mix(c,vec3(lum(c)),-.25);
 }else if(kind<.80){// rows pulled apart
  vec2 q=vec2(uv.x+shift*.75+(r1(bi,bt,16.)-.5)*.35,uv.y+(r1(bi,bt,17.)-.5)*.5+(r1(row,rt,22.)-.5)*.10);c=split(q,sp*1.6);
  float fine=step(.86,r1(floor(uv.y*uRes.y/(1.5*H)),rt,18.));c=mix(c,fr(vec2(floor(uv.x*24.)/24.,q.y)).gbr,fine*.8);
 }else{// blocks that lost their data and moved with the wrong vector
  vec2 bs=vec2(16.,16.)*H*sz*.8,bl=floor(uv*uRes/bs),cl=floor(bl/vec2(5.,2.));float vt=floor(T*4.)+burst*fast;
  vec2 v=vec2(r1(cl.x,cl.y,vt)-.5,r1(cl.x,cl.y,vt+31.)-.5)*vec2(.62,.26);v+=sign(v)*vec2(.12,.04);vec2 q=uv+v;float e=h1(vec3(bl,vt));
  if(e<.34)q=(bl+.5)*bs/uRes+v+(fract(uv*uRes/bs)-.5)*vec2(.0,.02);c=split(q,sp);
  if(e>.80){vec3 z=vec3(step(.5,h1(vec3(bl,2.))),step(.6,h1(vec3(bl,3.))),step(.45,h1(vec3(bl,4.))));c=mix(c,abs(c-z*.85),.85);}
 }
 // lost signal: hairlines, and now and then a whole row
 float hl=r1(floor(uv.y*uRes.y/(1.3*H)),floor(T*9.),21.);if(hl>1.-.012*N&&fract(uv.x*3.+hl*50.)<.6)c=vec3(1.);
 if(rk>.985)c=vec3(.02);
 c*=1.-.14*N*step(.5,fract(uv.y*uRes.y/(3.*H)));
 c=mix(vec3(lum(c)),c,1.25);c=clamp((c-.42)*1.28+.44,0.,1.);
 o=vec4(c,1);}`;
const COMP = HEAD + `uniform sampler2D uFrame,uG;void main(){vec4 g=texture(uG,uv);o=vec4(mix(texture(uFrame,uv).rgb,g.rgb,g.a),1);}`;
const GRADE = HEAD + `uniform sampler2D uC,uM;uniform int uLook;uniform vec2 uRes;
float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 S(vec3 c,float k){return mix(vec3(L(c)),c,k);}
vec3 C(vec3 c,float k){return clamp((c-.42)*k+.42,0.,1.);}
vec3 split(vec3 c,vec3 lo,vec3 hi){float l=L(c);return c+lo*(1.-smoothstep(0.,.6,l))+hi*smoothstep(.35,1.,l);}
void main(){vec2 d=uv-.5;float ab=uLook==0?0.:.0022;vec2 k=d*dot(d,d)*ab*8.;
 vec3 c=vec3(texture(uC,uv+k).r,texture(uC,uv).g,texture(uC,uv-k).b);
 if(uLook>0){vec3 g=vec3(0);for(int i=3;i<7;i++){vec3 b=textureLod(uC,uv,float(i)).rgb;g+=b*smoothstep(.45,.95,L(b));}g*=.25;
  if(uLook==1){c=S(C(c,1.18),1.35);c=split(c,vec3(-.03,.015,.075),vec3(.05,-.03,.045));c+=g*vec3(.75,.35,.8);}
  if(uLook==2){c=S(C(c,1.12),.55);c=split(c,vec3(-.035,.012,.05),vec3(-.05,.01,.035));c*=vec3(.88,.99,1.08);c+=g*vec3(.3,.55,.75);}
  if(uLook==3){float keep=smoothstep(.45,.7,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)))*smoothstep(.2,.4,texture(uM,uv).r);c=mix(vec3(smoothstep(.02,.88,L(c))+dot(g,vec3(.12))),c,keep);}
  c*=1.-.75*dot(d,d);
  float n=h1(vec3(gl_FragCoord.xy,mod(floor(uTime*24.),61.)))-.5;c+=n*.07*(1.-.6*L(clamp(c,0.,1.)));}
 o=vec4(c,1);}`;

export function createRenderer(canvas, soft = 1) { // soft: how much smaller the glitch itself is drawn
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2');
  const prog = fs => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type];
    }
    return { p, u };
  };
  const P = { mask: prog(MASK), hole: prog(HOLE), glitch: prog(BREAK), comp: prog(COMP), grade: prog(GRADE) };
  const tex = () => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = (w, h, mips) => {
    const t = tex(); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h);
    if (mips) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f, w, h };
  };
  const free = x => { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); };
  const frame = tex(), rawMask = tex();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(2));
  gl.bindVertexArray(gl.createVertexArray());
  let T = {}, W = 0, H = 0;

  const draw = (pr, to, un) => {
    gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null);
    gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
    let unit = 0;
    for (const k in un) {
      if (!pr.u[k]) continue;
      const [loc, type] = pr.u[k], v = un[k];
      if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(loc, unit++); }
      else if (type === gl.INT) gl.uniform1i(loc, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2f(loc, ...v);
      else gl.uniform1f(loc, v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const mip = x => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.generateMipmap(gl.TEXTURE_2D); };

  return {
    resize(w, h) {
      if (w === W && h === H) return;
      for (const v of Object.values(T).flat()) free(v);
      canvas.width = W = w; canvas.height = H = h;
      const q = (d, m) => target(Math.max(1, w / d | 0), Math.max(1, h / d | 0), m);
      T = { m: [q(2)], hole: [q(4, true)], g: [q(soft), q(soft)], c: [q(1, true)] };
    },
    setFrame(src) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frame);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    },
    setMask(data, w, h) { // two bytes a point: glitched or not, and whose it is
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rawMask);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    },
    render(s) {
      const c = { uAspect: W / H, uTime: s.time, uRes: [W, H] };
      draw(P.mask, T.m[0], { ...c, uMask: rawMask });
      const uM = T.m[0].t, g = T.g[1];
      draw(P.hole, T.hole[0], { ...c, uFrame: frame, uM }); mip(T.hole[0]);
      draw(P.glitch, g, { ...c, uRes: [g.w, g.h], uFrame: frame, uM, uWho: rawMask, uHole: T.hole[0].t, uPrev: T.g[0].t, uNoise: s.noise, uSize: s.size }); T.g.reverse();
      draw(P.comp, T.c[0], { ...c, uFrame: frame, uG: g.t });
      if (s.look) mip(T.c[0]);
      draw(P.grade, null, { ...c, uC: T.c[0].t, uM, uLook: s.look });
    },
  };
}
