// WebGL2: the camera picture passes through untouched; only the rectangle around each detected person is glitched.
const VS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const HEAD = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform float uAspect,uTime;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
`;
// A rectangle lingers for a moment, so nobody blinks back for a single missed frame.
const MASK = HEAD + `uniform sampler2D uMask,uPrev;void main(){o=vec4(max(texture(uMask,uv).r,texture(uPrev,uv).r*.72-.03),0,0,1);}`;
// Colours of the surroundings, weighted; its mipmaps fill the hole.
const HOLE = HEAD + `uniform sampler2D uFrame,uM;void main(){float w=1.-smoothstep(.08,.25,texture(uM,uv).r);o=vec4(texture(uFrame,uv).rgb*w,w);}`;
const MASH = HEAD + `uniform sampler2D uFrame,uM,uHole;uniform float uNoise,uSize,uMix,uErase;uniform vec2 uRes;
float M(vec2 p){return texture(uM,clamp(p,.001,.999)).r;}
// Nearest-ish point beside the person that is not a person.
bool outside(vec2 p,float side,float r,out vec2 q){for(int i=0;i<9;i++){float d=(.03+.035*float(i)*(.6+r))*(i%2==0?side:-side);
q=p+vec2(d,(r-.5)*.1);if(q.x>.01&&q.x<.99&&M(q)<.12)return true;}
for(int i=0;i<4;i++){q=vec2(h1(vec3(p*91.,r+float(i))),clamp(p.y+(h1(vec3(p*57.,r-float(i)))-.5)*.5,.02,.98));if(M(q)<.12)return true;}return false;}
vec4 layer(vec2 p,float n,float ratio,float seed){
 // uneven columns, each cut into uneven blocks
 float X=p.x*uAspect*n,cx=floor(X),w=1.;if(h1(vec3(floor(cx/3.),seed,1.))<.4){cx=floor(cx/3.)*3.;w=3.;}
 float rows=n*ratio*(.5+h1(vec3(cx,seed,2.))*1.3),Y=p.y*rows+h1(vec3(cx,seed,3.)),cy=floor(Y);
 float rate=1.5+9.*pow(h1(vec3(cx,cy,seed+4.)),3.),tk=floor(uTime*rate+h1(vec3(cy,cx,seed)));
 vec3 id=vec3(cx+seed*17.,cy,mod(tk,997.));
 vec2 a=vec2(cx/n/uAspect,(cy-h1(vec3(cx,seed,3.)))/rows),z=vec2(w/n/uAspect,1./rows),c=a+z*.5,f=(p-a)/z;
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
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
float vn(float x,float s){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(vec3(i,s,1.)),h1(vec3(i+1.,s,1.)),f);}
float env(float y){return smoothstep(.38,.72,vn(y*3.1+uTime*.45,3.));}
// the body melts sideways, in slow bands
float wave(vec2 p){float k=mix(1.7,.6,uSize);
 return ((vn(p.y*14.*k+uTime*.9+p.x*1.6,5.)-.5)*1.5+(vn(p.y*33.*k-uTime*1.4+p.x*3.,6.)-.5)*.55)*(env(p.y)*.13+.012)*uNoise/max(uAspect,.56);}
void main(){vec3 fr=texture(uFrame,uv).rgb;float tk=mod(floor(uTime*10.),911.);
 vec2 p=uv+vec2(wave(uv),0.);float tb=floor(uv.y*28.);
 if(h1(vec3(tb,floor(uTime*2.5),2.))>1.-.16*uNoise)p.x+=(h1(vec3(tb,tk,3.))-.5)*.2*uNoise;
 // not in a rectangle: the camera, unchanged
 if(M(uv)<.5){o=vec4(fr,1);return;}
 // the body itself: silver, hard, grainy
 float l=smoothstep(.02,.86,lum(texture(uFrame,p).rgb));
 l=mix(l,smoothstep(.02,.86,lum(texture(uFrame,p+vec2(wave(p)*.8,.004)).rgb)),.25*env(uv.y));
 l+=(h1(vec3(floor(gl_FragCoord.xy/1.5),tk))-.5)*(.06+.2*l);
 // eaten away by the surroundings
 float n=mix(30.,8.,uSize);vec4 l2=layer(p,n*1.3,.3,2.),l3=layer(p,n*4.5,.1,3.);
 l=mix(l,lum(l2.rgb),l2.a*step(h1(vec3(floor(p.x*n*1.3),floor(p.y*5.),7.)),uErase));l=mix(l,lum(l3.rgb),l3.a*uErase*.8);
 vec3 c=vec3(l);
 // one line held and dragged down
 float hy=uv.y*5.+vn(floor(uTime*.8),41.)*3.,hb=floor(hy);
 if(h1(vec3(hb,floor(uTime*.9),42.))>1.-.34*uNoise){float cx=floor(uv.x*uRes.x/2.),r=h1(vec3(cx,hb,43.))*.55+h1(vec3(floor(cx/4.),hb,44.))*.6;
  float held=lum(texture(uFrame,vec2(uv.x+(r-.5)*.03,uv.y+(1.-fract(hy))/5.)).rgb);c=mix(c,vec3(pow(r,1.8)*(.3+1.5*held)),.9);}
 // white dropouts
 float ln=floor(uv.y*uRes.y/2.5),hl=h1(vec3(ln,floor(uTime*5.),11.));
 if(hl>1.-(.012+.05*smoothstep(.4,.8,vn(uv.y*6.-uTime*.2,12.)))*uNoise*1.6&&vn(uv.x*9./max(uAspect,.5)*uAspect+hl*90.,13.)>.42)c=vec3(.7+.3*h1(vec3(floor(uv.x*uRes.x/3.),ln,1.)));
 // corrupted colour in small blocks
 float cy=floor(uv.y*24.+vn(floor(uTime*1.7),51.)*5.);
 if(h1(vec3(cy,floor(uTime*1.7),52.))>1.-.26*uNoise){float s=mix(4.,11.,uSize);vec2 q=floor(gl_FragCoord.xy/vec2(s,s*.6));
  float cl=vn(uv.x*uAspect*11.+cy*7.+floor(uTime*2.),53.),r=h1(vec3(q,tk)),g=h1(vec3(floor(q/vec2(4.,2.)),floor(uTime*5.)));
  if(r<cl*1.4-.15){vec3 z=vec3(step(.45,h1(vec3(g*91.,1.,2.))),step(.62,h1(vec3(g*57.,3.,4.))),step(.5,h1(vec3(g*33.,5.,6.))));
   c=mix(z,vec3(step(.5,r)),step(.8,h1(vec3(q,3.))))*(.25+.85*h1(vec3(q,9.)));}}
 o=vec4(mix(fr,clamp(c,0.,1.),uMix),1);}`;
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

export function createRenderer(canvas) {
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
  const P = { mask: prog(MASK), hole: prog(HOLE), mash: prog(MASH), grade: prog(GRADE) };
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
  const swap = k => T[k].reverse();

  return {
    resize(w, h) {
      if (w === W && h === H) return;
      for (const v of Object.values(T).flat()) free(v);
      canvas.width = W = w; canvas.height = H = h;
      const q = (d, m) => target(Math.max(1, w / d | 0), Math.max(1, h / d | 0), m);
      T = { m: [q(2), q(2)], hole: [q(4, true)], c: [q(1, true), q(1, true)] };
    },
    setFrame(src) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frame);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    },
    setMask(data, w, h) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rawMask);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    },
    render(s) {
      const c = { uAspect: W / H, uTime: s.time, uRes: [W, H] };
      draw(P.mask, T.m[1], { ...c, uMask: rawMask, uPrev: T.m[0].t }); swap('m');
      const uM = T.m[0].t;
      draw(P.hole, T.hole[0], { ...c, uFrame: frame, uM }); mip(T.hole[0]);
      draw(P.mash, T.c[1], { ...c, uFrame: frame, uM, uHole: T.hole[0].t, uNoise: s.noise, uSize: s.size, uMix: s.mix, uErase: s.erase }); swap('c');
      mip(T.c[0]);
      draw(P.grade, null, { ...c, uC: T.c[0].t, uM, uFrame: frame, uLook: s.look, uBars: +s.bars, uShow: +s.mask });
    },
  };
}
