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
void main(){float asp=uRes.x/uRes.y,t=uTime;
 float ln=floor(uv.y*uLines),yl=(ln+.5)/uLines;                  // everything is drawn line by line
 float y=uView.x+yl*uView.y,x=(uv.x-.5)*asp*uView.y;
 // calm most of the time; some bands slip, a few are smeared across
 float b=floor(y*11.+vn(floor(t*1.3),3.)*2.),st=floor(t*1.9+h1(vec3(b,1.,2.))),r=h1(vec3(b,st,5.)),slipping=step(.80,r);
 float slip=slipping*(h1(vec3(b,st,6.))-.5)*.34+(vn(y*22.+t*.8,7.)-.5)*.014;
 float smear=smoothstep(.70,1.,vn(y*4.2-t*.22,11.))*mix(1.,.25,smoothstep(1.34,1.44,y));
 vec3 c=vec3(0.);
 for(int i=0;i<3;i++){float f=float(i);                          // red, green, blue leave the outline one after another
  float d=side(vec2(x-slip-(f-1.)*(.013+.045*slipping),y))-.006*f,soft=.010+.012*f+smear*.16;
  float body=d<8.?1.-smoothstep(-soft,soft,d):0.,rim=d<8.?exp(-abs(d)/(.013+.010*f)):0.,halo=d<8.?exp(-max(d,0.)/(.030+.050*f+smear*.40)):0.;
  c[i]=body*(.60+.25*smear)+rim*.62+halo*(.05+.16*f)*(1.+smear);}
 // colour travels up and down the body
 float hue=vn(y*5.+t*.35,21.)*.8+.2*vn(y*19.-t*.6,22.);
 vec3 warm=mix(vec3(1.,.10,.45),vec3(1.,.42,.04),step(.5,h1(vec3(floor(y*5.),4.,4.)))),cold=vec3(.16,.62,1.);
 vec3 tint=mix(vec3(1.,.97,1.),cold,smoothstep(.42,.20,hue));tint=mix(tint,warm,smoothstep(.55,.78,hue));
 c*=mix(tint,vec3(1.),.12);
 // a held line: thin columns, as in the camera
 float hb=step(.88,h1(vec3(b,floor(t*.8+b*.3),31.)));float cl=h1(vec3(floor(x*110.),b,8.));
 c*=mix(1.,.08+1.7*cl*cl,hb*.9);
 // light behind the figure
 c+=vec3(.0,.008,.040)*(1.-smoothstep(0.,.8,abs(x)));c+=vec3(.03,.08,.42)*smear*exp(-abs(x)*2.6)*.8;
 // lost blocks, few and close to the body
 vec2 q=vec2(floor(x*34.),floor(y*30.));float e=h1(vec3(q,floor(t*5.)));float row=uBlocks*step(.945,h1(vec3(q.y,floor(t*1.6),41.)));
 if(row*step(.52,e)*step(abs(x),.34+.1*h1(vec3(q.y,2.,2.)))*step(0.,y)*step(y,1.78)>.5)c=mix(c,vec3(step(.45,h1(vec3(q,1.))),step(.55,h1(vec3(q,2.))),step(.35,h1(vec3(q,3.)))),.92);
 // lines and grain
 float s=fract(uv.y*uLines);c*=.10+.98*pow(sin(s*3.14159),mix(1.3,.55,clamp(dot(c,vec3(.33)),0.,1.)));
 c*=.86+.28*h1(vec3(floor(uv*uRes/max(1.,uRes.y/900.)),mod(floor(t*18.),97.)));
 o=vec4(clamp(pow(c*1.12,vec3(.92)),0.,1.),1.);}`;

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
    const tall = Math.max(2.45, 1.15 * H / W); // the height of the view in metres: a whole person, with room below for the text
    set('uView', -.21 * tall, tall); set('uLines', Math.round(Math.min(innerHeight / 4.4, H / 5)));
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
