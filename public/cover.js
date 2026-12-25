// The loading screen: people walking at night, modelled in a shader once, then melted, torn and corrupted like a damaged tape.
const VS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const HEAD = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform vec2 uRes;uniform float uTime;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(float x,float s){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(vec3(i,s,1.)),h1(vec3(i+1.,s,1.)),f);}
`;
const FIGURE = HEAD + `
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cap(vec3 p,vec3 a,vec3 b,float r,float q){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r,q,h);}
float ell(vec3 p,vec3 r){float k=length(p/r);return k*(k-1.)/length(p/(r*r));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
// one person, 1.75 tall, feet at 0; g = stride
float body(vec3 p,float g){
 float far=length(p.xz)-.62;if(far>.2)return far; // skip people who are nowhere near this ray
 p.x+=.03*sin(p.y*2.);
 float d=ell(p-vec3(.02,1.60,.03),vec3(.082,.115,.098));
 d=sm(d,ell(p-vec3(.02,1.535,.075),vec3(.052,.06,.05)),.05);
 d=sm(d,cap(p,vec3(.015,1.40,-.01),vec3(.02,1.52,.01),.056,.05),.05);
 d=sm(d,ell(p-vec3(0,1.26,0.),vec3(.175,.17,.112)),.09);
 d=sm(d,cap(p,vec3(-.15,1.375,0),vec3(.16,1.375,0),.058,.058),.08);
 d=sm(d,ell(p-vec3(0,1.05,.01),vec3(.128,.17,.092)),.1);
 d=sm(d,ell(p-vec3(0,.90,-.01),vec3(.158,.12,.115)),.1);
 vec3 kl=vec3(-.095,.50,.20*g+.05),kr=vec3(.095,.50,-.10*g+.04);
 d=sm(d,cap(p,vec3(-.085,.86,0),kl,.088,.058),.06);d=sm(d,cap(p,vec3(.085,.86,0),kr,.088,.058),.06);
 vec3 fl=vec3(-.10,.07,.30*g),fr=vec3(.10,.12,-.42*g);
 d=sm(d,cap(p,kl,fl,.056,.034),.04);d=sm(d,cap(p,kr,fr,.056,.034),.04);
 d=sm(d,cap(p,fl,fl+vec3(-.01,-.035,.14),.036,.026),.03);d=sm(d,cap(p,fr,fr+vec3(.01,-.07,.10),.036,.026),.03);
 vec3 el=vec3(-.25,1.10,-.14*g),er=vec3(.26,1.11,.10*g);
 d=sm(d,cap(p,vec3(-.185,1.36,0),el,.048,.038),.05);d=sm(d,cap(p,vec3(.19,1.36,0),er,.048,.038),.05);
 d=sm(d,cap(p,el,vec3(-.23,.88,.02),.037,.026),.03);d=sm(d,cap(p,er,vec3(.20,.93,.30*g),.037,.026),.03);
 return d;}
float map(vec3 p){float d=1e3;
 for(int i=0;i<5;i++){vec4 w=i==0?vec4(-.27,0.,.35,1.):i==1?vec4(.62,-1.3,-.3,-.9):i==2?vec4(-1.05,-2.3,2.8,.8):i==3?vec4(1.42,-3.4,.15,1.):vec4(.10,-4.2,3.3,-.8);
  vec3 q=p-vec3(w.x,0.,w.y);q.xz=rot(w.z)*q.xz;d=min(d,body(q,w.w));}return d;}
float shade(vec3 s,vec3 n,vec3 L){float sh=1.,k=.03;for(int i=0;i<22;i++){float d=map(s+n*.008+L*k);sh=min(sh,8.*d/k);k+=clamp(d,.02,.16);if(sh<.02)break;}return clamp(sh,0.,1.);}
void main(){float asp=uRes.x/uRes.y;vec2 p=(uv-.5)*vec2(asp,1.);if(asp>1.)p.x-=.36;
 vec3 ro=vec3(0,1.3,8.2),rd=normalize(vec3(p.x*.86,p.y*.86-.075,-2.35)),L=normalize(vec3(.8,.75,.35));float t=6.6;bool hit=false;
 for(int i=0;i<110;i++){float d=map(ro+rd*t);if(d<.0016){hit=true;break;}t+=d*.85;if(t>14.)break;}
 if(!hit){float l=.0;if(rd.y<0.){float f=ro.y/-rd.y;vec3 s=ro+rd*f;if(f<30.)l+=.13*exp(-max(0.,f-7.)*.25)*(.25+.75*shade(s,vec3(0,1,0),L));}o=vec4(vec3(l),1);return;}
 vec3 s=ro+rd*t;vec2 e=vec2(.0025,0);
 vec3 n=normalize(vec3(map(s+e.xyy)-map(s-e.xyy),map(s+e.yxy)-map(s-e.yxy),map(s+e.yyx)-map(s-e.yyx)));
 float ao=clamp(map(s+n*.07)/.07,0.,1.),l=.06+1.0*max(dot(n,L),0.)*shade(s,n,L)*(.5+.5*ao)+.42*pow(1.-max(dot(n,-rd),0.),3.)*ao+.16*ao*max(dot(n,normalize(vec3(-.8,.2,.5))),0.);
 l*=exp(-max(0.,t-8.)*.12);o=vec4(vec3(pow(l,.82)),1.);}`;
const TAPE = HEAD + `uniform sampler2D uFig,uText;
float env(float y,float t){return smoothstep(.45,.8,vn(y*2.6+t*.5,3.));}
float wave(vec2 p,float t){float e=env(p.y,t);
 return ((vn(p.y*13.+t*.9+p.x*1.6,5.)-.5)*1.5+(vn(p.y*31.-t*1.3+p.x*3.,6.)-.5)*.55)*(e*.21+.012);}
void main(){float t=uTime,asp=uRes.x/uRes.y;float f12=floor(t*9.);
 vec2 k=vec2(min(1.,1./asp),1.);
 float ln=floor(uv.y*uRes.y/2.);
 // figures
 float dx=wave(uv,t)*k.x;float tb=floor(uv.y*26.);if(h1(vec3(tb,floor(t*2.),2.))>.9)dx+=(h1(vec3(tb,f12,3.))-.5)*.16*k.x;
 float l=texture(uFig,uv+vec2(dx,0)).r;
 l+=texture(uFig,uv+vec2(dx*1.7+.03*k.x,.004)).r*.22*env(uv.y,t);
 l=smoothstep(0.,.92,l);
 l+=(h1(vec3(gl_FragCoord.xy,mod(f12*2.,97.)))-.5)*(.05+.20*l);
 // dust on black
 l+=.05*vn(uv.x*9.+vn(uv.y*7.,8.)*4.,9.);
 // one walker held on a single line and dragged down, as a standing slab
 float st=floor(t*.45),who=h1(vec3(st,6.,6.));vec2 at=who<.5?vec2(.62,-1.3):who<.8?vec2(-.27,0.):vec2(1.42,-3.4);float sc=2.35/(8.2-at.y)/.86;
 vec2 bc=vec2((at.x*sc+(asp>1.?.36:0.))/asp+.5,(.86-1.3)*sc+.587),bh=vec2(.34*sc/asp,.90*sc);
 float edge=bc.y+bh.y+.012*step(.5,h1(vec3(floor(uv.x*uRes.x/7.),2.,floor(t*3.))));
 if(abs(uv.x-bc.x)<bh.x&&uv.y<edge&&uv.y>bc.y-bh.y){float cx=floor(uv.x*uRes.x/2.);float b=h1(vec3(floor(cx/3.),4.,st))*.6+h1(vec3(cx,5.,st))*.5;
  float held=texture(uFig,vec2(uv.x,bc.y+.12)).r;b=pow(b,2.)*(.40+1.0*held+.5*vn(uv.x*6.+t*.2,4.));l=mix(l*.15,b,.93);
  if(uv.y>edge-.016&&h1(vec3(floor(gl_FragCoord.xy/vec2(5.,3.)),f12))>.8)l=1.;}
 // white dropouts
 float hl=h1(vec3(ln,floor(t*4.),11.));float near=smoothstep(.35,.8,vn(uv.y*5.-t*.15,12.));
 if(hl>.992-.05*near){float s=vn(uv.x*7./k.x+hl*90.,13.);l=max(l,smoothstep(.62,.72,s)*(.45+.55*h1(vec3(floor(uv.x*uRes.x/3.),ln,1.))));}
 vec3 c=vec3(clamp(l,0.,1.));
 // letters: legible, but melting on their edges
 float tw=(vn(uv.y*24.+t*.8,21.)-.5)*.075*k.x*(.05+env(uv.y*1.4+.17,t*.8+3.));
 vec2 q=uv+vec2(tw,0);if(h1(vec3(floor(uv.y*60.),floor(t*3.),22.))>.955)q.x+=(h1(vec3(floor(uv.y*60.),f12,23.))-.5)*.09*k.x;
 float tx=texture(uText,q).r;c=mix(c,vec3(1),tx);
 // corrupted colour: bands of small blocks
 for(int i=0;i<4;i++){float fi=float(i);float y0=i==0?.642:i==1?.30:i==2?h1(vec3(floor(t*.5),8.,31.))*.5+.2:h1(vec3(floor(t*.7),fi,31.))*.7+.2,th=i==0?.011:i==1?.024:i==2?.017:.006;
  float bx=i==1?4.:7.;vec2 b=floor(gl_FragCoord.xy/vec2(bx,bx*.6));
  float ins=step(abs(uv.y-y0-(h1(vec3(floor(b.x/6.),fi,floor(t*2.)))-.5)*th*(i==2?1.4:.5)),th);
  float cl=vn(uv.x*6./k.x+fi*17.+floor(t*1.5)*.7,32.);float r=h1(vec3(b,f12+fi*13.)),g=h1(vec3(floor(b/vec2(5.,2.)),floor(t*4.)+fi*7.));
  if(ins*step(r,cl*1.25-.12)>.5){vec3 z=vec3(step(.45,h1(vec3(g*91.,1.,2.))),step(.62,h1(vec3(g*57.,3.,4.))),step(.5,h1(vec3(g*33.,5.,6.))));
   z=mix(z,vec3(step(.5,r)),step(.8,h1(vec3(b,3.))));c=mix(z*(.25+.85*h1(vec3(b,9.))),c,.12);}}
 c*=.93+.07*step(.5,fract(gl_FragCoord.y/3.));
 o=vec4(c,1);}`;

export function createCover(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('WebGL2'); // app.js then shows the title as plain type
  const prog = fs => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p); return p;
  };
  const figure = prog(FIGURE), tape = prog(TAPE), fig = gl.createTexture(), txt = gl.createTexture(), fb = gl.createFramebuffer();
  for (const t of [fig, txt]) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.bindVertexArray(gl.createVertexArray());
  const set = (p, n, ...v) => { const l = gl.getUniformLocation(p, n); if (l) gl['uniform' + v.length + 'f'](l, ...v); };
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let W = 0, H = 0, last = -1e9, on = true;

  function letters() {
    const c = document.createElement('canvas'), x = c.getContext('2d'), k = Math.min(2, 1600 / Math.max(W, H)); c.width = W * k; c.height = H * k; x.scale(k, k);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
    const tall = H > W, room = tall ? W * .90 : W * .47, left = tall ? W * .05 : W * .045;
    x.textAlign = 'left'; x.font = '700 100px "Helvetica Neue", Helvetica, Arial, sans-serif';
    // two solid lines, each set to the full width
    let y = tall ? H * .085 : H * .22;
    for (const word of ['GLITCH', 'CAMERA']) {
      const m = x.measureText(word), kx = room / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft), ky = H * (tall ? .118 : .235) / 73;
      x.save(); x.translate(left, y + 73 * ky); x.scale(kx, Math.max(kx, ky)); x.fillText(word, m.actualBoundingBoxLeft, 0); x.restore(); y += 73 * Math.max(kx, ky) + H * .02;
    }
    gl.bindTexture(gl.TEXTURE_2D, txt); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2), k = Math.min(d, 1300 / Math.max(innerWidth, innerHeight));
    const w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (w === W && h === H) return false;
    canvas.width = W = w; canvas.height = H = h; letters();
    const a = Math.min(1, 900 / Math.max(W, H)), fw = Math.round(W * a), fh = Math.round(H * a);
    gl.bindTexture(gl.TEXTURE_2D, fig); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fig, 0);
    gl.viewport(0, 0, fw, fh); gl.useProgram(figure); set(figure, 'uRes', fw, fh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
  function frame(t) {
    if (!on) return;
    requestAnimationFrame(frame);
    if (t - last < 40) return;
    last = t; if (!size() && still.matches) return;
    paint(t);
  }
  function paint(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(tape);
    set(tape, 'uRes', W, H); set(tape, 'uTime', still.matches ? 4 : t / 1000 % 600);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fig); gl.uniform1i(gl.getUniformLocation(tape, 'uFig'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, txt); gl.uniform1i(gl.getUniformLocation(tape, 'uText'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
  }
  requestAnimationFrame(frame);
  // The camera needs the memory: the last picture stays as a plain image, the WebGL context goes.
  return { close() {
    if (!on) return; on = false;
    const c = document.createElement('canvas'); c.id = canvas.id; c.width = W || 1; c.height = H || 1;
    if (W) { paint(last); c.getContext('2d').drawImage(canvas, 0, 0); }
    canvas.replaceWith(c); gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.width = canvas.height = 1;
  } };
}
