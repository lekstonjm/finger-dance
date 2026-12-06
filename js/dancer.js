/* Finger Dance — scène pixel 8-bit en shader (WebGL, raymarching).
 * Un petit danseur 3D sur une réplique du tapis : ses pieds suivent tes doigts.
 * Rendu en basse résolution, palette réduite + tramage Bayer pour l'aspect 8 bits,
 * mais avec un vrai éclairage : ombres douces, occlusion ambiante, lumière émise
 * par les dalles, faisceaux de projecteurs volumétriques, boule à facettes.
 */
(function () {
  const FD = window.FD;
  const { clamp } = FD;

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime, uBeat, uPulse, uFade;
uniform vec3 uJ[15];
uniform vec3 uTile[9];
uniform vec3 uGrid; // cols, rows, taille d'une dalle

#define CYAN vec3(0.16,0.78,1.0)
#define MAG  vec3(1.0,0.19,0.70)

float sdCap(vec3 p, vec3 a, vec3 b, float r){
  vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  return length(pa-ba*h)-r;
}
float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float sdBox(vec3 p, vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }

vec3 padHalf(){ return vec3(uGrid.x*uGrid.z*.5+.08, .035, uGrid.y*uGrid.z*.5+.08); }
const vec3 BALL = vec3(0., 2.25, -1.3);

float gD, gM, gR;
void add(float d, float m, float k){
  gD=smin(gD,d,k);
  if(d<gR){ gR=d; gM=m; }
}

/* matériaux : 1 peau 2 maillot 3 pantalon 4 chaussure G 5 chaussure D 6 cheveux 7 lunettes
   10 tapis 11 sol 12 boule 13 mur */
float map(vec3 p){
  gD = p.y; gM = 11.;
  float pad = sdBox(p-vec3(0.,.035,0.), padHalf());
  if(pad<gD){ gD=pad; gM=10.; }
  float ball = length(p-BALL)-.22;
  if(ball<gD){ gD=ball; gM=12.; }
  float wall = p.z+4.6;
  if(wall<gD){ gD=wall; gM=13.; }
  // danseur (boîte englobante)
  vec3 c = uJ[0];
  float bb = length((p-c-vec3(0.,.25,0.))*vec3(1.,.62,1.))-.85;
  if(bb < gD){
    float D0=gD, M0=gM;
    gD = 1e5;
    float d;
    d=sdCap(p,uJ[0],uJ[1],.135); gD=d; gR=d; gM=2.;
    add(sdCap(p,uJ[3],uJ[6],.10), 3., .05);
    add(sdCap(p,uJ[3],uJ[4],.078), 3., .03);
    add(sdCap(p,uJ[4],uJ[5],.062), 3., .02);
    add(sdCap(p,uJ[6],uJ[7],.078), 3., .03);
    add(sdCap(p,uJ[7],uJ[8],.062), 3., .02);
    add(sdCap(p,uJ[5]+vec3(0.,-.02,-.05),uJ[5]+vec3(0.,-.02,.10),.058), 4., .015);
    add(sdCap(p,uJ[8]+vec3(0.,-.02,-.05),uJ[8]+vec3(0.,-.02,.10),.058), 5., .015);
    add(sdCap(p,uJ[1],uJ[2],.05), 1., .03);
    add(length(p-uJ[2]-vec3(0.,.1,0.))-.125, 1., .03);
    add(sdCap(p,uJ[9],uJ[10],.052), 2., .03);
    add(sdCap(p,uJ[10],uJ[11],.043), 1., .02);
    add(length(p-uJ[11])-.055, 1., .02);
    add(sdCap(p,uJ[12],uJ[13],.052), 2., .03);
    add(sdCap(p,uJ[13],uJ[14],.043), 1., .02);
    add(length(p-uJ[14])-.055, 1., .02);
    // cheveux en banane + lunettes
    vec3 h = p-uJ[2]-vec3(0.,.1,0.);
    if(gM==1. && length(h)<.16){
      if(h.y > .03 - h.z*.5) gM=6.;
      else if(abs(h.y-.0)<.03 && h.z>.05) gM=7.;
    }
    if(D0<gD){ gD=D0; gM=M0; }
  }
  return gD;
}

vec3 nor(vec3 p){
  const vec2 e=vec2(.0015,-.0015);
  return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
}
float shadow(vec3 ro, vec3 rd){
  float r=1., t=.03;
  for(int i=0;i<22;i++){
    float h=map(ro+rd*t);
    r=min(r,10.*h/t);
    t+=clamp(h,.03,.25);
    if(r<.02||t>4.) break;
  }
  return clamp(r,0.,1.);
}
float ao(vec3 p, vec3 n){
  float o=0., s=1.;
  for(int i=1;i<=4;i++){ float h=.05*float(i); o+=(h-map(p+n*h))*s; s*=.6; }
  return clamp(1.-2.2*o,0.,1.);
}

vec3 tileCenter(int i){
  float fi=float(i);
  float r=floor(fi/uGrid.x), c=fi-r*uGrid.x;
  return vec3((c-(uGrid.x-1.)*.5)*uGrid.z, .07, (r-(uGrid.y-1.)*.5)*uGrid.z);
}

vec3 padColor(vec3 p, out vec3 emit){
  emit=vec3(0.);
  vec2 q = vec2(p.x/uGrid.z + uGrid.x*.5, p.z/uGrid.z + uGrid.y*.5);
  vec2 cell = floor(q), f = fract(q);
  bool inside = cell.x>=0. && cell.y>=0. && cell.x<uGrid.x && cell.y<uGrid.y;
  float edge = min(min(f.x,1.-f.x),min(f.y,1.-f.y));
  if(!inside || edge<.06 || p.y<.06) return vec3(.22,.23,.27);
  int idx = int(cell.y*uGrid.x+cell.x+.5);
  vec3 e=vec3(0.);
  for(int i=0;i<9;i++){ if(i==idx) e=uTile[i]; }
  float v = 1.-.5*length(f-.5)*1.4; // vignetage de la dalle
  emit = e*(.35+v*1.2);
  return vec3(.06,.07,.1);
}

vec3 wallColor(vec3 p){
  // mur d'égaliseur LED
  vec2 uv = p.xy*vec2(1.,1.)+vec2(8.,0.);
  vec2 cell = floor(uv/.22), f=fract(uv/.22);
  float col = cell.x;
  float lvl = 4. + 5.*abs(sin(col*1.7+uBeat*1.5707))*(.4+.6*uPulse) + 3.*hash(vec2(col,floor(uBeat*2.)));
  float on = step(cell.y, lvl) * step(0.,cell.y);
  float dotm = step(.18,f.x)*step(f.x,.82)*step(.18,f.y)*step(f.y,.82);
  vec3 c = mix(CYAN, MAG, clamp(cell.y/11.,0.,1.));
  if(cell.y>9.) c=vec3(1.,.85,.3);
  float far = smoothstep(4.5,1.5,abs(p.x));
  return (dotm*(on*c*.3 + (1.-on)*vec3(.035,.02,.06)) + vec3(.015,.01,.03))*far;
}

float beam(vec3 p, vec3 src, vec3 tgt){
  vec3 a = normalize(tgt-src);
  vec3 v = p-src;
  float ca = dot(normalize(v),a);
  return smoothstep(.965,.992,ca) * smoothstep(9.,2.,length(v));
}

float bayer2(vec2 a){ a=floor(a); return fract(dot(a, vec2(.5, a.y*.75))); }
float bayer4(vec2 a){ return bayer2(.5*a)*.25+bayer2(a); }

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag-.5*uRes)/uRes.y;
  float asp = uRes.x/uRes.y;
  float sway = sin(uTime*.25)*.7;
  vec3 ro = vec3(sway, 1.75, 6.2);
  vec3 ta = vec3(sway*.2, 1.08, 0.);
  vec3 ww = normalize(ta-ro), uu=normalize(cross(ww,vec3(0.,1.,0.))), vv=cross(uu,ww);
  float zoom = 2.05 * min(1., asp/.95);
  vec3 rd = normalize(uv.x*uu+uv.y*vv+zoom*ww);

  vec3 sL = vec3(-3.2,3.6,1.2), sR=vec3(3.2,3.6,1.2);
  vec3 tL = uJ[0]+vec3(.25,-.8,0.), tR=uJ[0]+vec3(-.25,-.8,0.);

  float t=0.; float m=-1.; float bL=0., bR=0.;
  for(int i=0;i<90;i++){
    vec3 p=ro+rd*t;
    float h=map(p);
    float st = clamp(h,.02,.3);
    bL += beam(p,sL,tL)*st; bR += beam(p,sR,tR)*st;
    if(h<.0015){ m=gM; break; }
    t+=h;
    if(t>14.) break;
  }

  vec3 col = vec3(.02,.015,.05) + vec3(.03,.01,.06)*(1.-uv.y);
  if(m>0.){
    vec3 p=ro+rd*t;
    vec3 n=nor(p);
    vec3 alb=vec3(.5); vec3 emit=vec3(0.); float spec=.2;
    if(m<1.5) alb=vec3(.95,.7,.52);
    else if(m<2.5){ alb = mix(vec3(.95,.95,1.), vec3(1.,.82,.2), step(.5,fract(p.y*9.))); }
    else if(m<3.5) alb=vec3(.12,.15,.42);
    else if(m<4.5){ alb=CYAN; emit=CYAN*.25; spec=.8; }
    else if(m<5.5){ alb=MAG; emit=MAG*.25; spec=.8; }
    else if(m<6.5) alb=vec3(.85,.18,.55);
    else if(m<7.5){ alb=vec3(.02); spec=1.5; }
    else if(m<10.5) alb=padColor(p, emit);
    else if(m<11.5){
      vec2 ck=floor(p.xz*2.5);
      alb = mix(vec3(.05,.04,.08),vec3(.08,.06,.12),mod(ck.x+ck.y,2.));
    }
    else if(m<12.5){
      // boule à facettes
      vec3 q=normalize(p-BALL);
      float th=atan(q.z,q.x)+uTime*.6, ph=acos(q.y);
      th=floor(th*7.)/7.+.07; ph=floor(ph*6.)/6.+.09;
      n=normalize(vec3(sin(ph)*cos(th-uTime*.6),cos(ph),sin(ph)*sin(th-uTime*.6)));
      alb=vec3(.55); spec=4.;
      emit=vec3(.8,.85,1.)*step(.93,hash(vec2(th,ph)+floor(uTime*6.)))*(.6+uPulse);
    }
    else { col = wallColor(p)*.8; m=99.; }

    if(m<99.){
      vec3 key=normalize(vec3(-.5,.9,.7));
      float sh=shadow(p+n*.01,key);
      float oc=ao(p,n);
      float dif=max(dot(n,key),0.)*sh;
      vec3 lin = vec3(1.,.95,.88)*dif*1.1;
      lin += vec3(.15,.12,.25)*oc*.9;
      // projecteurs colorés
      for(int k=0;k<2;k++){
        vec3 sp = k==0?sL:sR; vec3 sc = k==0?CYAN:MAG;
        vec3 ld = sp-p; float dd=length(ld); ld/=dd;
        lin += sc*max(dot(n,ld),0.)*(1.4+uPulse*2.)/(1.+dd*dd*.15);
        vec3 hv = normalize(ld-rd);
        lin += sc*pow(max(dot(n,hv),0.),24.)*spec*.6;
      }
      // lumière des dalles qui éclaire le danseur par en dessous
      for(int i=0;i<9;i++){
        if(float(i)>=uGrid.x*uGrid.y) break;
        vec3 tc=tileCenter(i); vec3 ld=tc-p; float dd=dot(ld,ld);
        lin += uTile[i]*max(dot(n,normalize(ld)),0.)*.22/(.08+dd);
      }
      float rim=pow(1.-max(dot(n,-rd),0.),3.);
      lin += mix(CYAN,MAG,.5+.5*sin(uBeat*3.1416))*rim*.35*oc;
      col = alb*lin + emit;
      col = mix(col, vec3(.03,.02,.06), 1.-exp(-.006*t*t));
    }
  }
  // faisceaux volumétriques
  col += CYAN*bL*(.07+.08*uPulse) + MAG*bR*(.07+.08*uPulse);

  // tonemapping doux puis quantification 8 bits avec tramage ordonné
  col = 1.-exp(-col*1.6);
  col = pow(col, vec3(.85));
  float L = 7.;
  col = floor(col*L + .5 + (bayer4(frag)-.5)*.6) / L;
  float a = smoothstep(0., .14, frag.y/uRes.y) * uFade;
  gl_FragColor = vec4(col*a, a);
}`;

  function ik(a, target, l1, l2, bend) {
    // résout un membre à 2 segments : renvoie la position du coude/genou
    let dx = target[0] - a[0], dy = target[1] - a[1], dz = target[2] - a[2];
    let d = Math.hypot(dx, dy, dz) || 1e-4;
    const dc = Math.min(d, l1 + l2 - 1e-3);
    dx /= d; dy /= d; dz /= d;
    const along = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const k = bend[0] * dx + bend[1] * dy + bend[2] * dz;
    let px = bend[0] - dx * k, py = bend[1] - dy * k, pz = bend[2] - dz * k;
    const pl = Math.hypot(px, py, pz) || 1;
    px /= pl; py /= pl; pz /= pl;
    return [a[0] + dx * along + px * h, a[1] + dy * along + py * h, a[2] + dz * along + pz * h];
  }

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const lerp = (a, b, t) => a + (b - a) * t;

  class Dancer {
    constructor(cv) {
      this.cv = cv;
      this.ok = false;
      const gl = (this.gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }));
      if (!gl) return;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      try {
        const pr = (this.pr = gl.createProgram());
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
        gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      } catch (e) {
        console.warn('Scène désactivée :', e.message);
        cv.style.display = 'none';
        return;
      }
      const gl2 = gl;
      const buf = gl2.createBuffer();
      gl2.bindBuffer(gl2.ARRAY_BUFFER, buf);
      gl2.bufferData(gl2.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl2.STATIC_DRAW);
      gl2.useProgram(this.pr);
      const loc = gl2.getAttribLocation(this.pr, 'p');
      gl2.enableVertexAttribArray(loc);
      gl2.vertexAttribPointer(loc, 2, gl2.FLOAT, false, 0, 0);
      this.u = {};
      for (const n of ['uRes', 'uTime', 'uBeat', 'uPulse', 'uFade', 'uJ', 'uTile', 'uGrid']) this.u[n] = gl2.getUniformLocation(this.pr, n);
      this.joints = new Float32Array(45);
      this.tiles = new Float32Array(27);
      this.feet = {
        L: { x: -0.25, z: 0, fx: -0.25, fz: 0, tx: -0.25, tz: 0, k: 1, lift: 0 },
        R: { x: 0.25, z: 0, fx: 0.25, fz: 0, tx: 0.25, tz: 0, k: 1, lift: 0 },
      };
      this.pel = [0, 0.9, 0];
      this.ok = true;
      this.resize();
    }

    resize() {
      if (!this.ok) return;
      const r = this.cv.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) { this.visible = false; return; }
      this.visible = true;
      const px = clamp(r.width / 128, 2.8, 6); // taille d'un "gros pixel" à l'écran
      this.cv.width = Math.max(32, Math.round(r.width / px));
      this.cv.height = Math.max(24, Math.round(r.height / px));
      this.gl.viewport(0, 0, this.cv.width, this.cv.height);
    }

    tilePos(lay, tile, T) {
      const c = tile % lay.cols, r = Math.floor(tile / lay.cols);
      return [(c - (lay.cols - 1) / 2) * T, (r - (lay.rows - 1) / 2) * T];
    }

    /* info : { lay, feet:{L:{tile,down},R:{...}}, liftable, beat, pulse, fall, tiles:[[r,g,b]...] } */
    render(dt, info) {
      if (!this.ok || !this.visible) return;
      const gl = this.gl, lay = info.lay;
      const T = 0.42;
      const start = FD.startTiles(lay);
      const beat = info.beat, ph = beat - Math.floor(beat);

      // --- pieds ---
      const fp = {};
      for (const k of ['L', 'R']) {
        const f = this.feet[k], src = info.feet[k];
        const tile = src.tile >= 0 && src.tile < lay.cols * lay.rows ? src.tile : start[k];
        const [tx, tz] = this.tilePos(lay, tile, T);
        if (Math.abs(tx - f.tx) > 1e-3 || Math.abs(tz - f.tz) > 1e-3) {
          f.fx = f.x; f.fz = f.z; f.tx = tx; f.tz = tz; f.k = 0;
        }
        f.k = Math.min(1, f.k + dt / 0.11);
        const e = f.k * f.k * (3 - 2 * f.k);
        f.x = lerp(f.fx, f.tx, e);
        f.z = lerp(f.fz, f.tz, e);
        const lifted = info.liftable && src.tile >= 0 && !src.down;
        f.lift += ((lifted ? 1 : 0) - f.lift) * Math.min(1, dt * 14);
        const arc = Math.sin(Math.PI * f.k) * 0.16;
        // un pied posé reste légèrement écarté pour ne pas croiser l'autre
        const side = k === 'L' ? -0.07 : 0.07;
        fp[k] = [f.x + side * 0.5, 0.11 + arc + f.lift * 0.3, f.z + f.lift * 0.12];
      }

      // --- bassin, buste, tête ---
      const fall = info.fall < 1.3 ? Math.sin((info.fall / 1.3) * Math.PI) : 0;
      const bothUp = this.feet.L.lift > 0.5 && this.feet.R.lift > 0.5;
      const bob = 0.07 * Math.exp(-ph * 5) * (0.4 + info.pulse);
      const tx = (fp.L[0] + fp.R[0]) / 2, tz = (fp.L[2] + fp.R[2]) / 2 - 0.02;
      let ty = 0.98 - bob - fall * 0.42 + (bothUp ? 0.12 : 0);
      for (const k of ['L', 'R']) {
        const hx = tx + (k === 'L' ? -0.1 : 0.1);
        const dh = Math.hypot(fp[k][0] - hx, fp[k][2] - tz);
        ty = Math.min(ty, fp[k][1] + Math.sqrt(Math.max(0.01, 0.875 * 0.875 - dh * dh)));
      }
      const pk = Math.min(1, dt * 12);
      this.pel[0] += (tx - this.pel[0]) * pk;
      this.pel[1] += (ty - this.pel[1]) * Math.min(1, dt * 20);
      this.pel[2] += (tz - this.pel[2]) * pk;
      const pel = this.pel;
      const sway = 0.06 * Math.sin(beat * Math.PI);
      const chest = add(pel, [sway, 0.46 - fall * 0.05, -0.02 - fall * 0.25]);
      const head = add(chest, [sway * 0.4, 0.2 - 0.03 * Math.exp(-ph * 5), -fall * 0.1]);
      const hipL = add(pel, [-0.1, 0, 0]), hipR = add(pel, [0.1, 0, 0]);
      const kneeL = ik(hipL, fp.L, 0.44, 0.44, [-0.25, 0, 1]);
      const kneeR = ik(hipR, fp.R, 0.44, 0.44, [0.25, 0, 1]);

      // --- bras : chorégraphie qui change toutes les 4 mesures ---
      const shL = add(chest, [-0.19, -0.03, 0]), shR = add(chest, [0.19, -0.03, 0]);
      const move = Math.floor(beat / 16) % 3;
      let hL, hR;
      const up = Math.exp(-ph * 4);
      if (fall > 0.05) {
        hL = add(shL, [-0.35, 0.3 * fall, 0.1]); hR = add(shR, [0.35, 0.3 * fall, 0.1]);
      } else if (move === 0) {
        const even = Math.floor(beat) % 2 === 0;
        hL = add(shL, [-0.12, even ? 0.45 * up - 0.1 : -0.3, 0.12]);
        hR = add(shR, [0.12, !even ? 0.45 * up - 0.1 : -0.3, 0.12]);
      } else if (move === 1) {
        const s = Math.sin(beat * Math.PI);
        hL = add(shL, [-0.12, -0.25 + 0.1 * Math.abs(s), 0.3 * s]);
        hR = add(shR, [0.12, -0.25 + 0.1 * Math.abs(s), -0.3 * s]);
      } else {
        const b4 = (beat % 4) / 4;
        const pt = b4 < 0.5 ? 1 : 0;
        hR = pt ? add(shR, [0.3, 0.42, 0.12]) : add(shR, [-0.2, -0.3, 0.2]);
        hL = add(shL, [0.05, -0.32, 0.06]);
      }
      const elL = ik(shL, hL, 0.27, 0.26, [-1, -0.4, -0.3]);
      const elR = ik(shR, hR, 0.27, 0.26, [1, -0.4, -0.3]);

      const J = [pel, chest, head, hipL, kneeL, fp.L, hipR, kneeR, fp.R, shL, elL, hL, shR, elR, hR];
      J.forEach((v, i) => this.joints.set(v, i * 3));

      for (let i = 0; i < 9; i++) {
        const c = info.tiles[i] || [0, 0, 0];
        this.tiles[i * 3] = c[0]; this.tiles[i * 3 + 1] = c[1]; this.tiles[i * 3 + 2] = c[2];
      }

      gl.useProgram(this.pr);
      gl.uniform2f(this.u.uRes, this.cv.width, this.cv.height);
      gl.uniform1f(this.u.uTime, performance.now() / 1000);
      gl.uniform1f(this.u.uBeat, beat);
      gl.uniform1f(this.u.uPulse, info.pulse);
      gl.uniform1f(this.u.uFade, info.fade == null ? 1 : info.fade);
      gl.uniform3fv(this.u.uJ, this.joints);
      gl.uniform3fv(this.u.uTile, this.tiles);
      gl.uniform3f(this.u.uGrid, lay.cols, lay.rows, T);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  FD.Dancer = Dancer;
})();
