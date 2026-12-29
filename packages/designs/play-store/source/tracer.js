// A small path tracer (WebGL2): real light, soft shadows and reflections for the store images.
// A scene is a list of objects; each becomes a line of the distance function. 1 unit = 100 px at z = 0 (or the scene's own `unit`).
const f = (n) => { const s = Number(n).toFixed(5); return s; };
const v3 = (a) => `vec3(${a.map(f).join(",")})`;
export const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
// Euler degrees (x, then y, then z) to a column-major mat3.
function mat([x = 0, y = 0, z = 0]) {
  const [a, b, c] = [x, y, z].map((d) => (d * Math.PI) / 180), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [[cc * cb, sc * cb, -sb], [cc * sb * sa - sc * ca, sc * sb * sa + cc * ca, cb * sa], [cc * sb * ca + sc * sa, sc * sb * ca - cc * sa, cb * ca]];
}
const m3 = (r) => `mat3(${mat(r).flat().map(f).join(",")})`;

// ---- Extruded shapes: a canvas drawing becomes a distance field.
const INF = 1e12;
function edt1(src, n, out, v, z) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (src[q] + q * q - src[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
  k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; out[q] = (q - v[k]) ** 2 + src[v[k]]; }
}
function edt(grid, n) {
  const a = new Float64Array(n), b = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) a[y] = grid[y * n + x]; edt1(a, n, b, v, z); for (let y = 0; y < n; y++) grid[y * n + x] = b[y]; }
  for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) a[x] = grid[y * n + x]; edt1(a, n, b, v, z); for (let x = 0; x < n; x++) grid[y * n + x] = b[x]; }
}
// draw(ctx, n) paints the shape in black on an n x n canvas; distances come back in canvas widths.
export function field(draw, n = 768) {
  const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); draw(x, n);
  const px = x.getImageData(0, 0, n, n).data, out = new Float64Array(n * n), inn = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) { const a = px[i * 4 + 3] / 255; out[i] = a > 0.996 ? 0 : a < 0.004 ? INF : Math.max(0, 0.5 - a) ** 2; inn[i] = a > 0.996 ? INF : a < 0.004 ? 0 : Math.max(0, a - 0.5) ** 2; }
  edt(out, n); edt(inn, n);
  const d = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { const k = y * n + i; d[(n - 1 - y) * n + i] = (Math.sqrt(out[k]) - Math.sqrt(inn[k])) / n; }
  // A light blur takes out the pixel steps, which would show as ridges on the shape's sides.
  const g = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((k) => Math.exp(-k * k / 8)), sum = g.reduce((a, b) => a + b), t = new Float32Array(n * n), at = (v) => Math.min(n - 1, Math.max(0, v));
  for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { let a = 0; for (let k = -5; k <= 5; k++) a += g[k + 5] * d[y * n + at(i + k)]; t[y * n + i] = a / sum; }
  for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { let a = 0; for (let k = -5; k <= 5; k++) a += g[k + 5] * t[at(y + k) * n + i]; d[y * n + i] = a / sum; }
  return { d, n };
}

export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 O; uniform sampler2D P; uniform int N; uniform vec2 R;
uniform sampler2D T0,T1,T2,T3,T4,T5,T6,T7,F0,F1,F2,F3;
uint s; float rnd(){ s=s*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return float((w>>22u)^w)/4294967296.; }
float ex(float d2,float z,float h,float e){ vec2 w=vec2(d2+e,abs(z)-h+e); return min(max(w.x,w.y),0.)+length(max(w,0.))-e; }
float rr(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
// Phone corners: a superellipse, softer than a plain arc, as real phones have.
float sq(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r,m=max(q,1e-5); return pow(pow(m.x,2.4)+pow(m.y,2.4),1./2.4)+min(max(q.x,q.y),0.)-r; }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 u=p-a,v=b-a; float h=clamp(dot(u,v)/dot(v,v),0.,1.); return length(u-v*h)-mix(r1,r2,h); }
vec2 mn(vec2 a,vec2 b){ return a.x<b.x?a:b; }
// Phone: a neutral Android phone, 7.74 x 16.79 x .8, sized around the captures' own 1080 x 2408 screen. ids: +0 metal, +1 glass, +2 antenna band
vec2 phone(vec3 p,float id){
  float bb=box(p,vec3(4.0,8.46,.5)); if(bb>.6) return vec2(bb,id);
  float d=ex(sq(p.xy,vec2(3.87,8.395),.98),p.z,.37,.14); vec2 h=vec2(d,id);
  if((abs(abs(p.y)-7.05)<.045&&abs(p.x)>3.3)||(abs(abs(p.x)-2.5)<.045&&abs(p.y)>7.8)) h.y=id+2.;
  h=mn(h,vec2(ex(sq(p.xy,vec2(3.79,8.315),.91),p.z-.30,.09,.028),id+1.));
  float b=1e9; vec3 q=p; q.x=p.x-3.9; b=min(ex(rr(q.yz-vec2(3.55,0),vec2(.95,.12),.115),q.x,.05,.03),ex(rr(q.yz-vec2(1.35,0),vec2(.55,.12),.115),q.x,.05,.03)); // volume and power, on the right
  return mn(h,vec2(b,id)); }
// A cubic B-spline over the field: the graphics chip's own filter is too coarse and leaves ridges on smooth sides.
float smooth4(sampler2D F,vec2 uv){ int n=textureSize(F,0).x; vec2 q=uv*float(n)-.5,i=floor(q),f=q-i; vec4 X=vec4(-1,0,1,2),wx,wy;
  for(int k=0;k<4;k++){ vec2 a=abs(f-X[k]); vec2 w=mix(pow(2.-a,vec2(3))/6.,2./3.-a*a+a*a*a*.5,lessThan(a,vec2(1))); wx[k]=w.x; wy[k]=w.y; }
  float s=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++) s+=wx[x]*wy[y]*texelFetch(F,clamp(ivec2(i)+ivec2(x-1,y-1),0,n-1),0).r; return s; }
float glyph(sampler2D F,vec3 p,float w,float h,float e){ float bb=box(p,vec3(w*.5,w*.5,h)); if(bb>.4) return bb;
  float d=smooth4(F,clamp(p.xy/w+.5,0.,1.))*w; return max(ex(d,p.z,h,e)*.9,bb-.02); }
`;

export function compile(scene) {
  const map = [], mats = [], S = scene.scale ?? 1; let id = 1;
  const surf = (o, extra = "") => `if(m==${id}){ A=${v3(lin(o.color ?? "#FFFFFF"))}; metal=${f(o.metal ?? 0)}; rough=${f(o.rough ?? 0.4)}; coat=${f(o.coat ?? 1)}; E=${o.emit ? v3(o.emit) : "vec3(0)"}; ${extra} }`;
  for (const o of scene.objects) {
    const k = o.scale ?? 1, q = `((p-${v3(o.at)})*${m3(o.rot ?? [])}/${f(k)})`;
    if (o.type === "phone") {
      map.push(`h=mn(h,phone(${q},${f(id)})*vec2(${f(k)},1.));`);
      mats.push(surf({ color: o.frame ?? "#8C8F96", metal: 0.5, rough: 0.33 })); id++;
      mats.push(surf({ color: "#000000", rough: 0.03 }, `vec3 l=${q}; if(l.z>.3&&n0.z>.0){ vec2 u=l.xy/vec2(7.36,16.41)+.5; float a=1.-smoothstep(-.012,.004,sq(l.xy,vec2(3.68,8.205),.8)); vec3 c=pow(texture(T${o.tex},vec2(u.x,1.-u.y)).rgb,vec3(2.2)); E=c*a*${f(o.glow ?? 0.8)}; A=c*a*${f(1 - (o.glow ?? 0.8))}; coat=${f(o.coat ?? 0.55)}; }`)); id++;
      mats.push(surf({ color: o.band ?? "#5E6066", metal: 0.2, rough: 0.5 })); id++;
      continue;
    }
    if (o.type === "card") {
      const h = o.h, w = o.w, t = o.t ?? 0.09, r = o.r ?? 0.5, face = o.tex === undefined ? "" : `vec3 l=${q}; if(l.z>${f(t - 0.03)}){ vec2 u=l.xy/vec2(${f(w)},${f(h)})+.5; vec4 x=texture(T${o.tex},vec2(u.x,1.-u.y)); vec3 c=pow(x.rgb,vec3(2.2)); E=c*${f(o.glow ?? 0.62)}; A=c*${f(1 - (o.glow ?? 0.62))}; coat=.35; }`;
      map.push(`{ vec3 q=${q}; float b=box(q,vec3(${f(w / 2)},${f(h / 2)},${f(t)})); if(b<.4) b=ex(rr(q.xy,vec2(${f(w / 2)},${f(h / 2)}),${f(r)}),q.z,${f(t)},${f(Math.min(0.05, t * 0.6))}); h=mn(h,vec2(b*${f(k)},${f(id)})); }`);
      mats.push(surf({ color: "#F4F3F0", rough: 0.25, coat: 0.6, ...o }, face));
    } else if (o.type === "glyph") { map.push(`h=mn(h,vec2(glyph(F${o.field},${q},${f(o.w)},${f(o.h)},${f(o.e ?? 0.12)})*${f(k)},${f(id)}));`); mats.push(surf(o)); }
    else if (o.type === "rod") { map.push(`h=mn(h,vec2(cap(${q},${v3(o.a)},${v3(o.b)},${f(o.r1)},${f(o.r2 ?? o.r1)})*${f(k)}*.95,${f(id)}));`); mats.push(surf(o)); }
    else if (o.type === "ball") { map.push(`h=mn(h,vec2((length(${q})-${f(o.r)})*${f(k)},${f(id)}));`); mats.push(surf(o)); }
    else if (o.type === "sdf") { map.push(`{ vec3 q=${q}; h=mn(h,vec2((${o.glsl})*${f(k)},${f(id)})); }`); mats.push(surf(o)); }
    id++;
  }
  // Backdrop: a wall, or a floor meeting a far wall in a smooth curve.
  const wall = scene.floor === undefined ? `p.z-(${f(scene.wallZ ?? -4)})` : `smin(p.z-(${f(scene.wallZ ?? -30)}),p.y-(${f(scene.floor)}),${f(scene.cove ?? 6)})`;
  map.push(`h=mn(h,vec2(${wall},0.));`);
  const bg = `if(m==0){ A=${v3(lin(scene.color))}; metal=0.; rough=${f(scene.floorRough ?? 0.5)}; coat=${f(scene.floorCoat ?? 0)}; E=vec3(0); ${scene.wallGlsl ?? ""} }`;
  const L = scene.lights, nL = L.length;
  // Rectangle lights: centre, two half-edges, colour. They light the set but stay out of frame.
  const lights = L.map((l) => { const n = l.at.map((c, i) => (l.to ?? [0, 0, 0])[i] - c), nn = n.map((c) => c / Math.hypot(...n)), up = Math.abs(nn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const u = cr(up, nn), ul = Math.hypot(...u), U = u.map((c) => (c / ul) * l.size[0] / 2), V = cr(nn, u.map((c) => c / ul)).map((c) => c * l.size[1] / 2); return { c: l.at, U, V, n: nn, e: l.power }; });
  const arr = (key) => `vec3[${nL}](${lights.map((l) => v3(l[key])).join(",")})`;
  const cam = scene.cam ?? 60, W = scene.size[0] / (scene.unit ?? 100) / S, H = scene.size[1] / (scene.unit ?? 100) / S;
  return COMMON + `
const vec3 LC[${nL}]=${arr("c")},LU[${nL}]=${arr("U")},LV[${nL}]=${arr("V")},LN[${nL}]=${arr("n")},LE[${nL}]=${arr("e")};
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec2 map(vec3 p){ vec2 h=vec2(1e9,0.); ${map.join("\n")} return h; }
vec3 nrm(vec3 p){ vec2 e=vec2(1,-1)*.0016; return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x); }
float march(vec3 o,vec3 d,float tm,out int m){ float t=.004; vec2 h; for(int i=0;i<420;i++){ h=map(o+d*t); if(h.x<.0007+.00002*t){ m=int(h.y+.5); return t; } t+=h.x; if(t>tm) return -1.; } m=int(h.y+.5); return t; } // out of steps while grazing a side: count it as a hit
bool seen(vec3 o,vec3 d,float tm){ float t=.006; for(int i=0;i<80;i++){ float h=map(o+d*t).x; if(h<.0007) return false; t+=h; if(t>tm) return true; } return true; }
void mat(int m,vec3 p,vec3 n0,out vec3 A,out float metal,out float rough,out float coat,out vec3 E){ A=vec3(.5);metal=0.;rough=.4;coat=1.;E=vec3(0); ${bg} ${mats.join("\n")} }
vec3 env(vec3 d){ float u=d.y*.5+.5; return mix(${v3(scene.envLow ?? [0.12, 0.12, 0.13])},${v3(scene.envHigh ?? [0.42, 0.42, 0.44])},u*u); }
void basis(vec3 n,out vec3 a,out vec3 b){ a=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))); b=cross(n,a); }
vec3 ggx(vec3 n,vec3 v,float r){ float a=r*r,u=rnd(),w=rnd()*6.2831853; float ct=sqrt((1.-u)/(1.+(a*a-1.)*u)),st=sqrt(max(0.,1.-ct*ct)); vec3 x,y; basis(n,x,y); vec3 h=x*cos(w)*st+y*sin(w)*st+n*ct; return reflect(-v,h); }
vec3 trace(vec3 o,vec3 d){ vec3 L=vec3(0),T=vec3(1); bool spec=true;
  for(int b=0;b<6;b++){ int m=-1; float t=march(o,d,170.,m);
    if(spec&&b>0) for(int i=0;i<${nL};i++){ float dn=dot(d,LN[i]); if(dn>=0.) continue; float tl=dot(LC[i]-o,LN[i])/dn; if(tl<0.||(t>0.&&tl>t)) continue; }
    if(b>0&&spec){ float best=t>0.?t:1e9; int bi=-1; for(int i=0;i<${nL};i++){ float dn=dot(d,LN[i]); if(dn>-1e-4&&dn<1e-4) continue; float tl=dot(LC[i]-o,LN[i])/dn; if(tl<=0.||tl>=best||dn>0.) continue; vec3 q=o+d*tl-LC[i]; if(abs(dot(q,LU[i]))<dot(LU[i],LU[i])&&abs(dot(q,LV[i]))<dot(LV[i],LV[i])){ best=tl; bi=i; } } if(bi>=0){ L+=min(T*LE[bi],vec3(6.)); break; } }
    if(t<0.){ L+=T*env(d); break; }
    vec3 p=o+d*t,n=nrm(p),v=-d,A,E; if(dot(n,v)<0.) n=normalize(n-1.02*dot(n,v)*v); float metal,rough,coat; mat(m,p,n,A,metal,rough,coat,E);
    L+=min(T*E,vec3(b==0?20.:4.));
    float fr=pow(1.-max(dot(n,v),0.),5.),F=coat*(.04+.96*fr*(1.-rough*.7)); float ps=clamp(F,0.,1.);
    o=p+n*.003;
    if(rnd()<metal){ vec3 r=ggx(n,v,rough); if(dot(r,n)<=0.) break; T*=A+(1.-A)*fr*.6; d=r; spec=true; }
    else if(rnd()<ps){ vec3 r=ggx(n,v,rough); if(dot(r,n)<=0.) break; d=r; spec=true; }
    else { T*=A; if(max(T.x,max(T.y,T.z))<.004) break;
      int i=int(rnd()*${f(nL)}); i=min(i,${nL - 1}); vec3 q=LC[i]+LU[i]*(rnd()*2.-1.)+LV[i]*(rnd()*2.-1.)-o; float r2=dot(q,q),r=sqrt(r2); q/=r; float cl=-dot(q,LN[i]),cn=dot(q,n);
      if(cl>0.&&cn>0.&&seen(o,q,r-.02)){ float area=4.*length(LU[i])*length(LV[i]); L+=min(T*LE[i]*cl*cn*area/(r2*3.14159265)*${f(nL)},vec3(b==0?20.:3.)); }
      vec3 x,y; basis(n,x,y); float u=rnd(),w=rnd()*6.2831853,s1=sqrt(u); d=normalize(x*cos(w)*s1+y*sin(w)*s1+n*sqrt(1.-u)); spec=false; }
    if(b>2){ float c=clamp(max(T.x,max(T.y,T.z)),.05,1.); if(rnd()>c) break; T/=c; }
  } return L; }
void main(){ ivec2 I=ivec2(gl_FragCoord.xy); s=uint(I.x)*1973u+uint(I.y)*9277u+uint(N)*26699u+7u; rnd(); rnd();
  float a=rnd()+rnd()-1.,b=rnd()+rnd()-1.; vec2 u=((gl_FragCoord.xy+vec2(a,b)*.75)/R-.5)*vec2(${f(W)},${f(H)})+vec2(${f((scene.shift ?? [0, 0])[0])},${f((scene.shift ?? [0, 0])[1])});
  vec3 o=${v3(scene.eye ?? [0, 0, cam])},tgt=vec3(u,0.); vec3 d=normalize(tgt-o); ${scene.dof ? `{ float w=rnd()*6.2831853,r=sqrt(rnd())*${f(scene.dof)}; vec3 fp=o+d*((${f(scene.focus ?? 0)}-o.z)/d.z); o.xy+=vec2(cos(w),sin(w))*r; d=normalize(fp-o); }` : ""}
  float sk=max(0.,(${f(scene.near ?? 9)}-o.z)/d.z); vec3 c=trace(o+d*sk,d); if(!(c.x+c.y+c.z<1e6)) c=vec3(0);
  vec4 h=texelFetch(P,I,0); O=N==0?vec4(c,1.):h+vec4(c,1.); }`;
}

const SHOW = `#version 300 es
precision highp float; out vec4 O; uniform sampler2D P; uniform float X;
void main(){ vec4 h=texelFetch(P,ivec2(gl_FragCoord.xy),0); vec3 c=h.rgb/h.a*X;
  c=mix(c,.78+.22*(1.-exp(-(c-.78)/.22)),step(.78,c)); // keeps the app's colours exact; only bright highlights roll off
  c=mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));
  float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); O=vec4(c+(g-.5)*.008,1.); }`;

export async function render(canvas, scene, textures, fields, spp, log = () => {}) {
  const [w, h] = scene.size; canvas.width = w; canvas.height = h;
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false }); if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("no float WebGL2");
  gl.getExtension("OES_texture_float_linear");
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const VS = "#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }";
  const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const pt = prog(scene.glsl ?? compile(scene)), show = prog(SHOW); let unit = 1; const bind = {};
  const tex = (name, up, filt) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); up(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); bind[name] = unit++; };
  textures.forEach((c, i) => tex("T" + i, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c), gl.LINEAR));
  fields.forEach((g, i) => tex("F" + i, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, g.n, g.n, 0, gl.RED, gl.FLOAT, g.d), gl.LINEAR));
  gl.activeTexture(gl.TEXTURE0);
  const buf = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, b }; });
  gl.bindVertexArray(gl.createVertexArray()); gl.viewport(0, 0, w, h); gl.useProgram(pt);
  gl.uniform1i(gl.getUniformLocation(pt, "P"), 0); gl.uniform2f(gl.getUniformLocation(pt, "R"), w, h); for (const k in bind) { const u = gl.getUniformLocation(pt, k); if (u) gl.uniform1i(u, bind[k]); }
  // Unused samplers must not point at the buffer being written.
  for (let i = 0; i < 8; i++) if (bind["T" + i] === undefined) { const u = gl.getUniformLocation(pt, "T" + i); if (u) gl.uniform1i(u, 1); }
  const uN = gl.getUniformLocation(pt, "N"), px = new Float32Array(4), tile = 360, t0 = performance.now();
  gl.enable(gl.SCISSOR_TEST);
  for (let n = 0; n < spp; n++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buf[n & 1].b); gl.bindTexture(gl.TEXTURE_2D, buf[(n + 1) & 1].t); gl.uniform1i(uN, n);
    for (let y = 0; y < h; y += tile) { for (let x = 0; x < w; x += tile) { gl.scissor(x, y, tile, tile); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.flush(); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); // small tiles and a wait each pass keep the computer responsive
    if (n % 16 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(show); gl.bindTexture(gl.TEXTURE_2D, buf[(spp - 1) & 1].t); gl.uniform1i(gl.getUniformLocation(show, "P"), 0); gl.uniform1f(gl.getUniformLocation(show, "X"), scene.exposure ?? 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (gl.getError()) throw new Error("WebGL error"); log(`${spp} passes in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
