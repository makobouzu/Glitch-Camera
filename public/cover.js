// The loading screen and the icon: a person made of nothing but lines of light, breaking the way the camera breaks people.
const VS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const FS = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform vec2 uRes,uView;uniform float uTime,uLines,uBlocks;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(float x,float s){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(vec3(i,s,1.)),h1(vec3(i+1.,s,1.)),f);}
// distance to the outline of a standing person, measured sideways only; y in metres
float ramp(float y,float a,float b){return smoothstep(a,b,y);}
float side(vec2 p){float x=abs(p.x),y=p.y,d=9.;
 float k=(y-1.605)/.145;if(abs(k)<1.)d=x-.102*sqrt(1.-k*k);
 if(y>1.36&&y<1.53)d=min(d,x-.05);
 if(y<1.465&&y>.80){float w=mix(.150,.128,ramp(y,1.30,1.08));w=mix(w,.165,ramp(y,1.06,.90));
if(y>1.24){float u=clamp((1.465-y)/.17,0.,1.);w=max(mix(w,.236,step(1.30,y)),0.);w=.05+.19*pow(1.-(1.-u)*(1.-u),.72);w=mix(mix(.150,.128,ramp(y,1.30,1.08)),w,step(1.295,y));}d=min(d,x-w);}
 if(y<1.33&&y>.74){float c=mix(.194,.250,ramp(y,1.36,.86)),r=mix(.047,.030,ramp(y,1.3,.80));r*=sqrt(clamp((y-.74)/.05,0.,1.));d=min(d,abs(x-c)-r);}
 if(y<=.86&&y>.0){float c=mix(.082,.098,ramp(y,.8,.1)),r=mix(.078,.040,ramp(y,.84,.12));r+=.018*(1.-ramp(y,.0,.05));d=min(d,abs(x-c)-r);}
 return d;}
// the person as light: red, green and blue leave the outline one after another
vec3 person(vec2 p){float x=p.x,y=p.y,t=uTime;
 float b=floor(y*15.+vn(floor(t*1.3),3.)*2.),st=floor(t*1.9+h1(vec3(b,1.,2.))),r=h1(vec3(b,st,5.)),slipping=step(.80,r);
 float slip=slipping*(h1(vec3(b,st,6.))-.5)*.26+(vn(y*26.+t*.8,7.)-.5)*.012;
 float smear=smoothstep(.70,1.,vn(y*4.2-t*.22,11.))*mix(1.,.25,smoothstep(1.34,1.44,y));
 vec3 c=vec3(0.);
 for(int i=0;i<3;i++){float f=float(i);
  float d=side(vec2(x-slip-(f-1.)*(.009+.034*slipping),y))-.005*f,soft=.007+.009*f+smear*.13;
  float body=d<8.?1.-smoothstep(-soft,soft,d):0.,rim=d<8.?exp(-abs(d)/(.010+.008*f)):0.,halo=d<8.?exp(-max(d,0.)/(.026+.044*f+smear*.40)):0.;
  c[i]=body*(.60+.25*smear)+rim*.62+halo*(.05+.16*f)*(1.+smear);}
 float hue=vn(y*5.+t*.35,21.)*.8+.2*vn(y*19.-t*.6,22.);
 vec3 warm=mix(vec3(1.,.10,.45),vec3(1.,.42,.04),step(.5,h1(vec3(floor(y*5.),4.,4.)))),cold=vec3(.16,.62,1.);
 vec3 tint=mix(vec3(1.,.97,1.),cold,smoothstep(.42,.20,hue));tint=mix(tint,warm,smoothstep(.55,.78,hue));
 c*=mix(tint,vec3(1.),.12);
 c+=vec3(.0,.008,.040)*(1.-smoothstep(0.,.8,abs(x)));c+=vec3(.03,.08,.42)*smear*exp(-abs(x)*2.6)*.8;
 return c;}
vec3 prim(vec3 k){return vec3(step(.45,h1(k+1.)),step(.5,h1(k+2.)),step(.42,h1(k+3.)));}
// the rectangle the camera puts over people: z = left, bottom, right, top. a = is this point part of it
vec4 broken(vec2 p,vec4 z,float id){float t=floor(uTime*3.+id*7.),W=z.z-z.x,H=z.w-z.y;vec2 f=(p-z.xy)/vec2(W,H);
 float cut=.52,px=floor(p.x/.0042);
 // threads hanging from the lower edge
 if(f.y<0.){float g=floor(px/7.),hang=step(.45,h1(vec3(g,id,t+3.)))*(.25+.75*h1(vec3(px,id,4.)))*H*.62*h1(vec3(g,id,8.));
  if(f.x>0.&&f.x<1.&&z.y-p.y<hang)return vec4(person(vec2(p.x,z.y+.02))*(.25+.9*h1(vec3(px,5.,id))),1.);return vec4(0);}
 float row=floor(p.y/.0052),rk=h1(vec3(row,id,t)),out_=rk>.90?(h1(vec3(row,id,9.))-.2)*.30*W:0.;
 if(f.y>1.||f.x<min(0.,-abs(out_)/W)||f.x>1.+max(0.,out_/W))return vec4(0);
 if(f.x<0.||f.x>1.)return vec4(person(vec2(z.x+W*.5,p.y))*(.4+.6*step(.5,h1(vec3(row,2.,id)))),1.);
 vec3 c;
 if(f.y>cut){// blocks that lost their data, each showing another part of the person
  vec2 big=floor(p/vec2(.046,.020)),sm=floor(p/vec2(.0118,.0100));float e=h1(vec3(big,t+id)),q=h1(vec3(sm,t+id*3.));
  vec2 v=vec2((e-.5)*.34,1.33+.24*h1(vec3(big,id+5.)));
  c=e<.20?vec3(.01):person(vec2(v.x+(p.x-big.x*.046)*.8,v.y+(p.y-big.y*.02)))*(.55+.75*h1(vec3(big,7.)));
  if(e>.62)c=person(vec2(v.x,v.y))*vec3(1.15,.95,.8);
  if(q>.80)c=prim(vec3(sm,id));
 }else{// threads and rows woven through each other
  float cx=floor(p.x/.0062),cy=floor(p.y/.0058),wide_=floor(cx/6.);
  vec3 a=person(vec2((h1(vec3(cx,id,t))-.5)*.42,1.30+.3*h1(vec3(wide_,id,t+1.)))),h=mix(vec3(1.,.72,.05),vec3(.25,1.,.12),step(.55,h1(vec3(wide_,3.,id))));h=mix(h,vec3(1.,.12,.06),step(.66,h1(vec3(wide_,4.,id))));h=mix(h,vec3(1.,.95,1.),step(.86,h1(vec3(floor(p/vec2(.040,.022)),id))));
  c=(a*.45+.55*h)*h*(.30+1.0*h1(vec3(cx,floor(cy/3.),id)))*(.45+.8*h1(vec3(floor(cx/3.),cy,id+2.)));
  if(h1(vec3(cx,cy,t))>.955)c=prim(vec3(cx,cy,id));}
 if(rk<.045)c=vec3(.01);if(rk>.045&&rk<.085&&fract(f.x*1.7+rk*60.)<.55)c=vec3(1.);
 return vec4(c,1.);}
void main(){float asp=uRes.x/uRes.y;float yl=(floor(uv.y*uLines)+.5)/uLines;
 vec2 at=vec2((uv.x-.5)*asp,uv.y)*uView.y+vec2(0.,uView.x),p=vec2(at.x,uView.x+yl*uView.y);
 vec3 c=person(p);float s=fract(uv.y*uLines);
 c*=.10+.98*pow(sin(s*3.14159),mix(1.3,.55,clamp(dot(c,vec3(.33)),0.,1.)));
 vec4 g=vec4(0.);
 if(uBlocks<.5)g=broken(at,vec4(-.150,1.505,.165,1.672),3.);
 else for(int i=0;i<2;i++){float fi=float(i),k=uTime*(.55+.2*fi)+fi*.5,n=floor(k),on=step(fract(k),.72)*step(.12,h1(vec3(n,fi,1.)));
  float cy=i==0?1.50+.12*h1(vec3(n,fi,2.)):1.10+.20*h1(vec3(n,fi,2.)),hh=.05+.07*h1(vec3(n,fi,3.)),cx=(h1(vec3(n,fi,4.))-.5)*.10,ww=.14+.08*h1(vec3(n,fi,5.))+.06*fi;
  vec4 q=broken(at,vec4(cx-ww,cy-hh,cx+ww,cy+hh),n+fi*13.);g=mix(g,q,q.a*on);}
 c=mix(c,g.rgb*(.80+.20*step(.4,s)),g.a);
 c*=.90+.20*h1(vec3(floor(uv*uRes/max(1.,uRes.y/900.)),mod(floor(uTime*18.),97.)));
 o=vec4(clamp(pow(max(c,0.)*1.12,vec3(.92)),0.,1.),1.);}`;

export function createCover(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('WebGL2'); // app.js then shows the title alone
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p); gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const set = (n, ...v) => gl['uniform' + v.length + 'f'](gl.getUniformLocation(p, n), ...v);
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let W = 0, H = 0, last = -1e9, on = true;
  set('uBlocks', 1);

  function size() {
    const k = Math.min(devicePixelRatio || 1, 2, 1400 / Math.max(innerWidth, innerHeight)), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (w === W && h === H) return false;
    canvas.width = W = w; canvas.height = H = h; gl.viewport(0, 0, W, H); set('uRes', W, H);
    const tall = Math.max(1.22, .56 * H / W); // the height of the view in metres: head to hips, close up
    set('uView', 1.93 - tall, tall); set('uLines', Math.round(Math.min(innerHeight / 4.4, H / 5)));
    return true;
  }
  function paint(t) { set('uTime', still.matches ? 16.2 : t / 1000 % 600 + 5); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function frame(t) {
    if (!on) return;
    requestAnimationFrame(frame);
    if (t - last < 40) return;
    last = t; if (!size() && still.matches) return;
    paint(t);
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
