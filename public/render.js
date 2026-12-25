// WebGL2: the camera picture passes through untouched; only the rectangle around each detected person is glitched.
const VS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const HEAD = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform float uAspect,uTime;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
`;
// A rectangle lingers for a moment, so nobody blinks back for a single missed frame.
const MASK = HEAD + `uniform sampler2D uMask,uPrev;void main(){o=vec4(max(texture(uMask,uv).r,texture(uPrev,uv).r*.72-.03),0,0,1);}`;
// The scene without people, remembered. Alpha = how fresh the memory is.
const BACK = HEAD + `uniform sampler2D uFrame,uM,uPrev;
void main(){float m=texture(uM,uv).r;vec4 b=texture(uPrev,uv);vec3 f=texture(uFrame,uv).rgb;
o=m<.12?vec4(mix(b.rgb,f,b.a<.02?1.:.6),1.):vec4(b.rgb,max(0.,b.a-.008));}`;
// Colours of the surroundings, weighted; its mipmaps fill the hole.
const HOLE = HEAD + `uniform sampler2D uFrame,uM;void main(){float w=1.-smoothstep(.08,.25,texture(uM,uv).r);o=vec4(texture(uFrame,uv).rgb*w,w);}`;
const MASH = HEAD + `uniform sampler2D uFrame,uM,uBack,uHole,uPrev;uniform float uNoise,uSize,uMix;uniform vec2 uRes;
float M(vec2 p){return texture(uM,clamp(p,.001,.999)).r;}
vec3 fill(vec2 p){vec3 c=vec3(.05);for(int l=8;l>=0;l--){vec4 s=textureLod(uHole,p,float(l));if(s.a>.02)c=mix(c,s.rgb/s.a,smoothstep(.02,.6,s.a));}return c;}
// Nearest-ish point beside the person that is not a person.
bool outside(vec2 p,float side,float r,out vec2 q){for(int i=0;i<9;i++){float d=(.03+.035*float(i)*(.6+r))*(i%2==0?side:-side);
q=p+vec2(d,(r-.5)*.1);if(q.x>.01&&q.x<.99&&M(q)<.12)return true;}
for(int i=0;i<4;i++){q=vec2(h1(vec3(p*91.,r+float(i))),clamp(p.y+(h1(vec3(p*57.,r-float(i)))-.5)*.5,.02,.98));if(M(q)<.12)return true;}return false;}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
float g01(float x){return smoothstep(0.,.8,x);}
vec3 soft(vec2 q,float l){vec4 s=textureLod(uHole,q,l);return s.a>.05?s.rgb/s.a:fill(q);}
// One sheet of panels: broad, soft planes of the surrounding colours, stacked like shelves.
vec4 panels(vec2 p,float n,float seed){
 float X=p.x*uAspect*n+h1(vec3(seed,1.,2.)),cx=floor(X),w=1.;if(h1(vec3(floor(cx/2.),seed,1.))<.35){cx=floor(cx/2.)*2.;w=2.;}
 float rows=n*(.45+.5*h1(vec3(cx,seed,2.))),off=h1(vec3(cx,seed,3.)),Y=p.y*rows+off,cy=floor(Y);
 float tk=floor(uTime*(1.2+3.*h1(vec3(cx,cy,seed)))+h1(vec3(cy,cx,seed)));vec3 id=vec3(cx+seed*17.,cy,mod(tk,997.));
 vec2 a=vec2((cx-h1(vec3(seed,1.,2.)))/n/uAspect,(cy-off)/rows),z=vec2(w/n/uAspect,1./rows),c=a+z*.5,f=(p-a)/z;
 float r=h1(id+7.),k=h1(id+11.);vec2 q;if(!outside(c,h1(id+13.)<.5?-1.:1.,r,q))return vec4(0);
 float dx=p.x-c.x;
 // the plane itself: a wet gradient between two nearby colours
 float up=h1(id+5.);up=up>.45?(up-.45)*.75:0.; // colour of the signs runs down
 vec3 A=soft(vec2(q.x+dx*.5,min(.98,q.y+up)),2.5),B=soft(vec2(q.x-dx*.4,q.y+(r-.5)*.2),3.8),col=mix(A,B,smoothstep(.1,.9,f.y+.35*(h1(id+3.)-.5)));
 col*=.66+.5*h1(id+17.);float hu=h1(id+41.);col*=mix(vec3(1),hu<.4?vec3(1.05,1.03,.70):hu<.65?vec3(.80,.98,1.12):hu<.8?vec3(.86,1.06,.88):vec3(1.1,.93,.86),.85);
 float al=.45+.5*h1(id+31.);vec2 e=min(f,1.-f)*z*uRes;
 // some hold a sharp piece, stretched downwards
 if(k<.24*g01(uNoise)+.02){vec2 s=vec2(q.x+dx,q.y+(p.y-c.y)*.16);if(M(s)<.12){col=mix(col,texture(uFrame,s).rgb,.85);al=max(al,.8);}}
 // some hold fine upright bars
 else if(k<.48*g01(uNoise)){float px=floor(p.x*uRes.x/mix(1.5,3.,uSize)),b=h1(vec3(px,id.x,id.y)),b2=h1(vec3(floor(px/3.),id.y,id.x));
  float in1=step(.10,f.x)*step(f.x,.9)*step(.12,f.y)*step(f.y,.86);vec3 s=texture(uFrame,clamp(vec2(q.x+(b-.5)*.05,q.y),0.,1.)).rgb;
  col=mix(col,mix(col*.35,s*1.25+.05,step(.5,b*.6+b2*.4)),in1*(.35+.5*h1(id+19.)));al=max(al,.7);}
 // shelves and posts: thin light or dark edges
 vec3 hi=soft(vec2(q.x,q.y+.12),1.5)*1.25+.10;float lw=1.+2.5*h1(id+23.);
 if(e.y<lw&&f.y<.5&&h1(id+25.)<.45)col=mix(col,h1(id+29.)>.45?hi:col*.25,.8);
 if(e.x<lw*.8&&f.x<.5&&h1(id+27.)<.28)col=mix(col,h1(id+33.)>.4?hi*1.1:col*.3,.75);
 float sf=uRes.y/720.;al*=smoothstep(0.,mix(2.,12.,h1(id+35.))*sf,e.x+.5)*smoothstep(0.,mix(1.,9.,h1(id+37.))*sf,e.y+1.);
 return vec4(clamp(col,0.,1.),al);}
void main(){vec3 fr=texture(uFrame,uv).rgb;
 if(M(uv)<.45){o=vec4(fr,0);return;} // not in a rectangle: the camera, unchanged
 float edge=smoothstep(.42,.80,1.-textureLod(uHole,uv,1.6).a);
 vec2 p=uv+vec2(sin(uv.y*61.+uTime)*.0012+sin(uv.y*23.-uTime*.7)*.0016,sin(uv.x*47.+uTime*.6)*.0014)/vec2(uAspect,1.);
 vec4 b=texture(uBack,uv);vec3 c=mix(fill(uv),b.rgb,smoothstep(.0,.9,b.a)*.55);
 float n=mix(26.,8.,uSize),g=smoothstep(0.,.3,uNoise);
 vec4 l=panels(p,n*.55,1.);c=mix(c,l.rgb,l.a*g);
 l=panels(p,n*.95,2.);c=mix(c,l.rgb,l.a*g*.85);
 l=panels(p,n*1.6,3.);c=mix(c,l.rgb,l.a*step(h1(vec3(floor(uv*n*1.1),floor(uTime*1.3))),.38*uNoise));
 // light running down in threads
 float tx=floor(uv.x*uRes.x/2.),t1=h1(vec3(tx,floor(uTime*4.),61.)),ty=floor(uv.y*n*1.5+3.*h1(vec3(floor(tx/5.),62.,1.)));
 vec2 q;if(t1>1.-.34*uNoise&&outside(vec2(uv.x,(ty+.5)/n/1.5),t1>.93?1.:-1.,h1(vec3(tx,63.,1.)),q)){vec3 s=texture(uFrame,q).rgb;c=mix(c,s,.75*smoothstep(.35,.85,lum(s))*step(.35,h1(vec3(tx,ty,64.))));}
 // long posts through several shelves
 float pc=floor(uv.x*uAspect*n*2.6),pr=h1(vec3(pc,floor(uTime*1.1),71.));vec2 pf=vec2(fract(uv.x*uAspect*n*2.6)*uRes.y/(n*2.6),uv.y);
 float py=h1(vec3(pc,floor(uv.y*n*.35),floor(uTime*1.1)));if(pr>1.-.3*uNoise&&py>.35&&pf.x<1.5+2.*pr){vec2 s=vec2(uv.x,uv.y);if(outside(vec2(uv.x,(floor(uv.y*n*.35)+.5)/n/.35),pr>.9?1.:-1.,py,s))c=mix(c,soft(s,1.)*1.2+.06,.6);}
 // wet edges: the last picture stays a little
 vec3 pv=(texture(uPrev,uv+vec2(.0022/uAspect,.001)).rgb+texture(uPrev,uv-vec2(.0022/uAspect,0.)).rgb)*.5;c=mix(c,pv,.45*edge);
 o=vec4(clamp(c,0.,1.),uMix*edge);}`;
const COMP = HEAD + `uniform sampler2D uFrame,uM,uG;void main(){vec4 g=texture(uG,uv);o=vec4(mix(texture(uFrame,uv).rgb,g.rgb,g.a*step(.5,texture(uM,uv).r)),1);}`;
const GRADE = HEAD + `uniform sampler2D uC,uM,uFrame;uniform int uLook;uniform float uBars,uShow;uniform vec2 uRes;
float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 S(vec3 c,float k){return mix(vec3(L(c)),c,k);}
vec3 C(vec3 c,float k){return clamp((c-.42)*k+.42,0.,1.);}
vec3 split(vec3 c,vec3 lo,vec3 hi){float l=L(c);return c+lo*(1.-smoothstep(0.,.6,l))+hi*smoothstep(.35,1.,l);}
void main(){vec2 d=uv-.5;float ab=uLook==0?0.:.0022;vec2 k=d*dot(d,d)*ab*8.;
 vec3 c=vec3(texture(uC,uv+k).r,texture(uC,uv).g,texture(uC,uv-k).b);
 if(uShow>.5)c=mix(texture(uFrame,uv).rgb,vec3(1),smoothstep(.3,.5,texture(uM,uv).r));
 if(uLook>0){vec3 g=vec3(0);for(int i=3;i<7;i++){vec3 b=textureLod(uC,uv,float(i)).rgb;g+=b*smoothstep(.45,.95,L(b));}g*=.25;
  if(uLook==1){c=S(C(c,1.18),1.35);c=split(c,vec3(-.03,.015,.075),vec3(.05,-.03,.045));c+=g*vec3(.75,.35,.8);}
  if(uLook==2){c=S(C(c,1.12),.55);c=split(c,vec3(-.035,.012,.05),vec3(-.05,.01,.035));c*=vec3(.88,.99,1.08);c+=g*vec3(.3,.55,.75);}
  if(uLook==3){float l=L(c);c=mix(c,vec3(1.18,.6,.2)*pow(l,.92)*1.15,.72);c=C(c,1.08);c+=g*vec3(.8,.35,.08)+vec3(.035,.014,0.);}
  if(uLook==4){float l=L(C(c,1.2));c=mix(c,vec3(.32,1.02,.62)*l,.8);c+=g*vec3(.1,.6,.3)+vec3(0.,.018,.01);c*=.93+.07*sin(uv.y*uRes.y*1.5708);}
  if(uLook==5){float keep=smoothstep(.45,.7,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)))*smoothstep(.2,.4,texture(uM,uv).r);c=mix(vec3(smoothstep(.02,.88,L(c))+dot(g,vec3(.12))),c,keep);}
  c*=1.-.75*dot(d,d);
  float n=h1(vec3(gl_FragCoord.xy,mod(floor(uTime*24.),61.)))-.5;c+=n*.07*(1.-.6*L(clamp(c,0.,1.)));}
 if(uBars>.5&&abs(d.y)>uAspect/2.39*.5)c=vec3(0);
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
  const P = { mask: prog(MASK), back: prog(BACK), hole: prog(HOLE), mash: prog(MASH), comp: prog(COMP), grade: prog(GRADE) };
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
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
  gl.bindVertexArray(gl.createVertexArray());
  let T = {}, W = 0, H = 0, blind = true;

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
  const swap = k => T[k].reverse();

  return {
    resize(w, h) {
      if (w === W && h === H) return;
      for (const v of Object.values(T).flat()) free(v);
      canvas.width = W = w; canvas.height = H = h;
      const q = (d, m) => target(Math.max(1, w / d | 0), Math.max(1, h / d | 0), m);
      T = { m: [q(2), q(2)], b: [q(2), q(2)], hole: [q(4, true)], g: [q(soft), q(soft)], c: [q(1, true)] };
    },
    setFrame(src) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frame);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    },
    setMask(data, w, h) {
      // the first real mask: forget the background seen so far, people were still in it
      if (w < 2) blind = true;
      else if (blind && T.b) { blind = false; for (const x of T.b) { gl.bindFramebuffer(gl.FRAMEBUFFER, x.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rawMask);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    },
    render(s) {
      const c = { uAspect: W / H, uTime: s.time, uRes: [W, H] };
      draw(P.mask, T.m[1], { ...c, uMask: rawMask, uPrev: T.m[0].t }); swap('m');
      const uM = T.m[0].t;
      draw(P.back, T.b[1], { ...c, uFrame: frame, uM, uPrev: T.b[0].t }); swap('b');
      draw(P.hole, T.hole[0], { ...c, uFrame: frame, uM }); mip(T.hole[0]);
      const g = T.g[1];
      draw(P.mash, g, { ...c, uRes: [g.w, g.h], uFrame: frame, uM, uBack: T.b[0].t, uHole: T.hole[0].t, uPrev: T.g[0].t, uNoise: s.noise, uSize: s.size, uMix: s.mix }); swap('g');
      draw(P.comp, T.c[0], { ...c, uFrame: frame, uM, uG: T.g[0].t });
      if (s.look) mip(T.c[0]);
      draw(P.grade, null, { ...c, uC: T.c[0].t, uM, uFrame: frame, uLook: s.look, uBars: +s.bars, uShow: +s.mask });
    },
  };
}
