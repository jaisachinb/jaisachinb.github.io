// The 3D scene behind the page. One canvas; scrolling moves it from state to state.
import * as THREE from './three.module.min.js';
import land from './land.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const small = () => innerWidth < 860;
const de = () => document.documentElement.lang === 'de';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const canvas = $('#scene');
let gl;
try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
if (gl) start();

function start() {
document.documentElement.classList.add('gl');
const BG = 0x0b0a10, HOT = new THREE.Color('#ff7a59'), OK = new THREE.Color('#86e3d2');
gl.setClearColor(BG, 1);
gl.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 60);
cam.position.set(0, 0, 11);

/* ---------- light: a few soft boxes, baked into an environment map ---------- */
{
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const lamp = (c, i, x, y, z, w, h, d) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  s.background = new THREE.Color('#08070c');
  lamp('#ffffff', 9, 0, 7, 1, 5, .1, 3); lamp('#a9b8ff', 6, -7, 1, 0, .1, 4, 5); lamp('#ffb9a0', 5, 7, 0, -2, .1, 3, 4); lamp('#e39be0', 3, 0, 1, -8, 7, 1.2, .1);
  const p = new THREE.PMREMGenerator(gl); scene.environment = p.fromScene(s, .03).texture; p.dispose();
}
const key = new THREE.DirectionalLight('#fff', 1.6); key.position.set(3, 6, 5); scene.add(key);

/* ---------- chip ---------- */
const chip = new THREE.Group(); scene.add(chip);
const FILM = `vec3 film(float t){return .5+.5*cos(6.28318*(t*vec3(1.,1.18,1.42)+vec3(.02,.36,.62)));}`;
function tex(w, draw, srgb) { const c = document.createElement('canvas'); c.width = c.height = w; draw(c.getContext('2d'), w); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function traces(g, w, n) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = Math.round(rnd() * 64) * w / 64, y = Math.round(rnd() * 64) * w / 64, d = Math.floor(rnd() * 4) * 2;
    g.lineWidth = w * (rnd() < .15 ? .005 : .0022); g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { const l = (2 + rnd() * 9) * w / 64, a = d * Math.PI / 4; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); d = (d + (rnd() < .5 ? 1 : 7)) % 8; }
    g.stroke(); g.beginPath(); g.arc(x, y, w * .0045, 0, 7); g.fill();
  }
}
const parts = {};
const body = new THREE.MeshStandardMaterial({ color: '#17151d', roughness: .42, metalness: .35 });
const gold = new THREE.MeshStandardMaterial({ color: '#b87f3a', roughness: .34, metalness: 1 });
function slab(name, w, h, mat, y, order) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat); chip.add(m); parts[name] = { m, y, order }; return m; }

const base = slab('base', 4.3, .2, body, -.2, -1);
{ // leads
  const n = 18, im = new THREE.InstancedMesh(new THREE.BoxGeometry(.11, .05, .42), gold, n * 8), o = new THREE.Object3D(); let k = 0;
  for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) for (let part = 0; part < 2; part++) {
    const a = s * Math.PI / 2, u = (i - (n - 1) / 2) * .215, r = part ? 2.55 : 2.28;
    o.position.set(Math.cos(a) * u + Math.sin(a) * r, part ? -.17 : -.02, -Math.sin(a) * u + Math.cos(a) * r); o.rotation.set(0, a, 0); o.scale.set(1, 1, part ? .85 : .7); o.updateMatrix(); im.setMatrixAt(k++, o.matrix);
  } base.add(im);
}
// routing layers
const routeTints = ['#8fa8ff', '#e58bd6', '#ffb38a'];
routeTints.forEach((c, i) => {
  const t = tex(1024, (g, w) => { g.strokeStyle = g.fillStyle = '#fff'; traces(g, w, 130); g.lineWidth = 6; g.strokeRect(10, 10, w - 20, w - 20); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.5 - i * .25, 3.5 - i * .25), new THREE.MeshBasicMaterial({ color: c, alphaMap: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 }));
  m.rotation.x = -Math.PI / 2; const h = new THREE.Group(); h.add(m); chip.add(h); parts['r' + i] = { m: h, y: -.08 + i * .035, order: -.55 + i * .35, mat: m.material };
});
// die with thin-film colour, the way light breaks on bare silicon
const plan = tex(1024, (g, w) => {
  g.fillStyle = '#777'; g.fillRect(0, 0, w, w);
  const split = (x, y, a, b, d) => {
    if (d === 0 || (d < 3 && rnd() < .18)) {
      const v = 60 + rnd() * 170 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 3, y + 3, a - 6, b - 6);
      if (rnd() < .55) { g.fillStyle = 'rgba(0,0,0,.32)'; const p = 6 + rnd() * 8; for (let i = x + 6; i < x + a - 6; i += p) g.fillRect(i, y + 6, p * .42, b - 12); }
      else { g.fillStyle = 'rgba(255,255,255,.22)'; const p = 9 + rnd() * 9; for (let j = y + 6; j < y + b - 6; j += p) g.fillRect(x + 6, j, a - 12, p * .35); } return;
    }
    const r = .3 + rnd() * .4; if (a > b) { split(x, y, a * r, b, d - 1); split(x + a * r, y, a * (1 - r), b, d - 1); } else { split(x, y, a, b * r, d - 1); split(x, y + b * r, a, b * (1 - r), d - 1); }
  };
  split(20, 20, w - 40, w - 40, 6);
});
const dieMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: plan }, uT: { value: 0 }, uOpen: { value: 0 } },
  vertexShader: `varying vec2 vUv;varying vec3 vN,vP;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform sampler2D map;uniform float uT,uOpen;varying vec2 vUv;varying vec3 vN,vP;${FILM}
  void main(){vec3 v=normalize(cameraPosition-vP);float c=abs(dot(vN,v));float m=texture2D(map,vUv).r;
  vec3 r=reflect(-v,vN);float spec=pow(max(0.,dot(r,normalize(vec3(.25,.8,.45)))),7.);
  vec3 f=film(.55+m*.55+c*.95+vUv.x*.28+vUv.y*.18+uT*.012);
  vec3 col=f*(.16+.5*m)*(.55+.75*(1.-c)+spec*1.5)+vec3(1.,.95,.92)*spec*.22*m;
  float sweep=smoothstep(.09,0.,abs(fract(uT*.16)*1.8-.4-vUv.x));col+=vec3(.52,.89,.82)*sweep*uOpen*.55*m;
  gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}`
});
slab('die', 2.35, .1, [body, body, dieMat, body, body, body], .06, .55);
// eight key cells along the front of the die
const cells = new THREE.Group(), cell = []; chip.add(cells); parts.cells = { m: cells, y: .15, order: .55 };
for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.2, .12, .36), new THREE.MeshStandardMaterial({ color: '#221f2a', emissive: '#86e3d2', emissiveIntensity: 1, roughness: .4 })); m.position.set((i - 3.5) * .272, 0, .86); cells.add(m); cell.push(m); }
// real and decoy gates for the countermeasure chapter
const gates = (n, r) => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, .1, .13), new THREE.MeshStandardMaterial({ color: '#7f93e6', emissive: '#8fa8ff', emissiveIntensity: .35, roughness: .3 }), n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { o.position.set((Math.floor(rnd() * 15) - 7) * .21, 0, (Math.floor(rnd() * 15) - 7) * .21); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } const g = new THREE.Group(); g.add(im); chip.add(g); parts[r] = { m: g, y: 0, order: .15 }; return g; };
const realG = gates(22, 'real'), decoyG = gates(70, 'decoy');
// lid
const lidTex = tex(1024, (g, w) => { g.fillStyle = '#1b1922'; g.fillRect(0, 0, w, w); g.fillStyle = '#b9b3c6'; g.font = '600 76px "Mona Sans",Arial'; g.fillText('JAI SACHIN BASKAR', 90, 470, 850); g.font = '400 46px "Mona Sans",Arial'; g.fillText('Saarbrücken 2026', 90, 560); g.beginPath(); g.arc(120, 900, 26, 0, 7); g.fill(); }, true);
const lidTop = new THREE.MeshStandardMaterial({ map: lidTex, roughness: .38, metalness: .5 });
const lid = slab('lid', 3.55, .16, [body, body, lidTop, body, body, body], .24, 1.35);
document.fonts && document.fonts.load('600 76px "Mona Sans"').then(() => { const g = lidTex.image.getContext('2d'), w = 1024; g.fillStyle = '#1b1922'; g.fillRect(0, 0, w, w); g.fillStyle = '#b9b3c6'; g.font = '600 76px "Mona Sans",Arial'; g.fillText('JAI SACHIN BASKAR', 90, 470, 850); g.font = '400 46px "Mona Sans",Arial'; g.fillText('Saarbrücken 2026', 90, 560); g.beginPath(); g.arc(120, 900, 26, 0, 7); g.fill(); lidTex.needsUpdate = true; }).catch(() => {});

/* ---------- power trace ---------- */
const wave = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.5), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uR: { value: 0 }, uA: { value: 0 } },
  vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 v;uniform float uT,uR,uA;float h(float n){return fract(sin(n*127.1)*43758.5);}
  float n(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
  float y(float x){float p=x*9.+uT*.5;float bit=step(.45,h(floor(p)));float s=pow(max(0.,sin(3.14159*fract(p))),14.)*(.22+.5*bit);float clean=.12+s;float r=.12+.72*n(x*55.+uT*4.)*n(x*23.-uT*2.+9.)+.2*s;return mix(clean,r,uR);}
  void main(){float e=.004;float a=y(v.x),b=y(v.x+e);float d=abs(v.y-a)/sqrt(1.+pow((b-a)/e*.234,2.));float l=smoothstep(.028,.008,d)+.22*smoothstep(.16,0.,d);
  float edge=smoothstep(0.,.1,v.x)*smoothstep(1.,.9,v.x);vec3 c=mix(vec3(1.,.48,.35),vec3(.53,.89,.82),uR);gl_FragColor=vec4(c,l*edge*uA);}`
}));
scene.add(wave);

/* ---------- 12,000 points: loose dust that gathers into the globe ---------- */
const N = 12000, R = 2.35, dust = new Float32Array(N * 3), glob = new Float32Array(N * 3), ra = new Float32Array(N * 3);
const ll = (lo, la, r = 1) => { const a = lo * Math.PI / 180, b = la * Math.PI / 180; return new THREE.Vector3(Math.cos(b) * Math.sin(a) * r, Math.sin(b) * r, Math.cos(b) * Math.cos(a) * r); };
const bin = atob(land), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i); const pts = new Int16Array(raw.buffer);
for (let i = 0; i < N; i++) {
  dust.set([(rnd() - .5) * 17, (rnd() - .5) * 10, (rnd() - .5) * 12 - 3], i * 3); ra.set([rnd(), rnd(), rnd()], i * 3);
  ll(pts[2 * i] / 100, pts[2 * i + 1] / 100, R).toArray(glob, i * 3);
}
const pg = new THREE.BufferGeometry();
pg.setAttribute('position', new THREE.BufferAttribute(dust, 3)); pg.setAttribute('aGlobe', new THREE.BufferAttribute(glob, 3)); pg.setAttribute('aR', new THREE.BufferAttribute(ra, 3));
const pu = { uG: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 }, uGR: { value: new THREE.Matrix4() }, uP: { value: new THREE.Vector2() } };
const points = new THREE.Points(pg, new THREE.ShaderMaterial({
  uniforms: pu, transparent: true, depthWrite: false,
  vertexShader: `attribute vec3 aGlobe,aR;uniform float uG,uT,uPx;uniform mat4 uGR;uniform vec2 uP;varying vec4 vC;
  void main(){
    vec3 d=position;d.x+=sin(uT*.1+aR.x*6.28)*.3;d.y+=cos(uT*.08+aR.y*6.28)*.3;d.xy+=uP*(.15+aR.z*.4);
    float g=smoothstep(0.,1.,clamp(uG*1.5-aR.x*.5,0.,1.));
    vec4 mv=viewMatrix*vec4(mix(d,(uGR*vec4(aGlobe,1.)).xyz,g),1.);gl_Position=projectionMatrix*mv;
    gl_PointSize=max(1.,mix(.012+.02*aR.y,.029,g)*uPx/-mv.z);vC=vec4(mix(vec3(.8,.8,.93),vec3(.72,.74,.98),g),mix(.17,.95,g));}`,
  fragmentShader: `varying vec4 vC;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.36,d);if(a<.02)discard;gl_FragColor=vec4(vC.rgb,vC.a*a);\n#include <colorspace_fragment>\n}`
})); points.frustumCulled = false; scene.add(points);

/* ---------- chip signals: key bits going in, data coming out ---------- */
const spot = tex(64, (g, w) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.35, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
const bitS = Array.from({ length: 8 }, () => { const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot, transparent: true, depthWrite: false })); b.scale.setScalar(.36); b.visible = false; chip.add(b); return b; });
const M = 16 * 9, sigP = new Float32Array(M * 3), sigC = new Float32Array(M * 3), sigG = new THREE.BufferGeometry(); sigG.setAttribute('position', new THREE.BufferAttribute(sigP, 3)); sigG.setAttribute('color', new THREE.BufferAttribute(sigC, 3));
const sig = new THREE.Points(sigG, new THREE.PointsMaterial({ size: .21, map: spot, vertexColors: true, transparent: true, depthWrite: false })); sig.frustumCulled = false; chip.add(sig);

/* ---------- two stores, every square is 1% of the apps found in both (87% conflict) ---------- */
const phones = new THREE.Group(); scene.add(phones);
const same = new Set(); while (same.size < 13) same.add(Math.floor(rnd() * 100));
let cmp = 0;
const PH = 3.5, PW = 1.75;
const shape = (w, h, q) => { const p = new THREE.Shape(); p.moveTo(-w / 2 + q, -h / 2); p.lineTo(w / 2 - q, -h / 2); p.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + q); p.lineTo(w / 2, h / 2 - q); p.quadraticCurveTo(w / 2, h / 2, w / 2 - q, h / 2); p.lineTo(-w / 2 + q, h / 2); p.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - q); p.lineTo(-w / 2, -h / 2 + q); p.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + q, -h / 2); return p; };
const phoneGeo = new THREE.ExtrudeGeometry(shape(PW + .1, PH + .1, .2), { depth: .12, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3, curveSegments: 12 });
const phone = [0, 1].map(k => {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 700; c.height = 1400; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const b = new THREE.Mesh(phoneGeo, new THREE.MeshStandardMaterial({ color: '#3a3646', roughness: .3, metalness: .8 })); b.position.z = -.16;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); f.position.z = .001 + .0; g.add(b, f); g.position.x = k ? 1.26 : -1.26; phones.add(g); return { g, c, t };
});
const mixC = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], t))).join() + ')';
function drawPhones() {
  const d = de(); phone.forEach(({ c, t }, k) => {
    const g = c.getContext('2d'), w = 700, h = 1400; g.fillStyle = '#f1eff5'; g.fillRect(0, 0, w, h); g.fillStyle = '#16131d'; g.font = '700 66px "Mona Sans",Arial'; g.fillText(k ? 'App Store' : 'Google Play', 50, 190);
    g.fillStyle = '#625c6c'; g.font = '400 42px "Mona Sans",Arial'; g.fillText(d ? 'Angaben zum Datenschutz' : 'Privacy labels', 50, 258);
    for (let i = 0; i < 100; i++) {
      const x = 50 + (i % 10) * 60.6, y = 360 + Math.floor(i / 10) * 92, q = ease(clamp(cmp * 2 - (i % 10) * .07 - Math.floor(i / 10) * .035)), ok = same.has(i);
      g.save(); g.translate(x + 27, y + 27); if (!ok) g.rotate(q * (k ? .5 : -.5)); g.fillStyle = mixC([176, 170, 190], ok ? [38, 150, 130] : [232, 86, 52], q); g.beginPath(); g.roundRect(-24, -24, 48, 48, 11); g.fill(); g.restore();
    }
    t.needsUpdate = true;
  });
}
drawPhones(); document.fonts && document.fonts.load('700 46px "Mona Sans"').then(drawPhones).catch(() => {});

/* ---------- globe ---------- */
const globe = new THREE.Group(); scene.add(globe);
const ball = new THREE.Mesh(new THREE.SphereGeometry(R * .985, 64, 48), new THREE.ShaderMaterial({ transparent: true, uniforms: { uA: { value: 0 } },
  vertexShader: `varying vec3 n,p;void main(){n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);p=m.xyz;gl_Position=projectionMatrix*m;}`,
  fragmentShader: `varying vec3 n,p;uniform float uA;${FILM}void main(){float f=1.-abs(dot(normalize(n),normalize(-p)));vec3 c=vec3(.009,.008,.016)+mix(vec3(.62,.6,.85),film(.4+f*.9+n.x*.25),.6)*pow(f,3.6)*.6;gl_FragColor=vec4(c,uA);\n#include <colorspace_fragment>\n}` }));
ball.renderOrder = -1; globe.add(ball);
const PLACES = window.PLACES, V = PLACES.map(p => ll(p.lon, p.lat)), arcs = [], pins = [];
const dot = tex(128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.22, '#fff'); r.addColorStop(.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
V.forEach((v, i) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: i ? '#ffffff' : '#86e3d2', transparent: true, depthWrite: false })); s.position.copy(v).multiplyScalar(R * 1.012); s.scale.setScalar(.24); globe.add(s); pins.push(s);
  if (!i) return;
  const a = V[0], ang = a.angleTo(v), c = []; for (let k = 0; k <= 40; k++) { const t = k / 40, q = a.clone().multiplyScalar(Math.sin((1 - t) * ang)).add(v.clone().multiplyScalar(Math.sin(t * ang))).divideScalar(Math.sin(ang)); c.push(q.multiplyScalar(R * (1.01 + Math.sin(Math.PI * t) * Math.min(.42, ang * .2)))); }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uD: { value: 0 }, uOn: { value: 0 }, uT: { value: i * .17 }, uA: { value: 0 } },
    vertexShader: `varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float u;uniform float uD,uOn,uT,uA;${FILM}void main(){if(u>uD)discard;float p=fract(uT*.35);float pulse=smoothstep(.09,0.,abs(u-p));vec3 c=mix(vec3(.55,.53,.68),film(.25+u*.75)*.8+.3,uOn);gl_FragColor=vec4(c+pulse*uOn,uA*(.35+.65*uOn));\n#include <colorspace_fragment>\n}` });
  const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 80, .0105, 6), m); globe.add(t); arcs[i] = m;
});
let active = 0, tour = !still, tourAt = 0, spin = { x: .5, y: -.4 }, goal = { x: .5, y: -.4 };
function focus(i) {
  active = i; const v = i ? V[0].clone().lerp(V[i], .58).normalize() : V[0];
  goal.x = Math.asin(v.y) * .8; let y = -Math.atan2(v.x, v.z); while (y - spin.y > Math.PI) y -= 2 * Math.PI; while (y - spin.y < -Math.PI) y += 2 * Math.PI; goal.y = y;
  $$('#places button').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
}
$$('#places button').forEach((b, i) => b.addEventListener('click', () => { tour = false; focus(i); if (small()) $('#map').scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); }));
const tag = $('#tag'), tagHome = $('#tagHome'), stage = $('#globeStage');
let drag = null;
stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, gx: goal.x, gy: goal.y }; tour = false; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => { if (!drag) return; goal.y = drag.gy + (e.clientX - drag.x) * .006; if (e.pointerType === 'mouse') goal.x = clamp(drag.gx + (e.clientY - drag.y) * .005, -1.1, 1.1); });
['pointerup', 'pointercancel'].forEach(t => stage.addEventListener(t, () => drag = null));

/* ---------- demos ---------- */
const KEY = [1, 0, 1, 1, 0, 0, 1, 0], bits = [1, 0, 0, 1, 0, 1, 1, 0], held = Array(8).fill(null), bitB = $$('#bits button'), keyMsg = $('#keyMsg');
let phase = 'idle', sentAt = 0, shake = 0; // idle, sending, bad, ok
const STEP = .2, FLY = .75;
function drawKey() {
  const d = de(); bitB.forEach((b, i) => { b.textContent = bits[i]; b.setAttribute('aria-pressed', !!bits[i]); b.setAttribute('aria-label', 'Bit ' + (i + 1) + ': ' + bits[i]); });
  keyMsg.className = 'msg ' + (phase === 'ok' ? 'ok' : phase === 'bad' ? 'bad' : '');
  keyMsg.textContent = { idle: d ? 'Gesperrt. Der Chip wartet auf den Schlüssel.' : 'Locked. The chip is waiting for the key.', sending: d ? 'Der Schlüssel wird über UART übertragen.' : 'The key is sent over UART.', bad: d ? 'Falscher Schlüssel. Der Versuch wird in Echtzeit gemeldet.' : 'Wrong key. The attempt is reported in real time.', ok: d ? 'Schlüssel authentifiziert. Das Design ist entsperrt.' : 'Key authenticated. The design is unlocked.' }[phase];
}
function send() { held.fill(null); phase = 'sending'; sentAt = 0; drawKey(); }
bitB.forEach((b, i) => b.addEventListener('click', () => { bits[i] ^= 1; held.fill(null); phase = 'idle'; drawKey(); }));
$('#keySend').addEventListener('click', send);
$('#keyLoad').addEventListener('click', () => { KEY.forEach((b, i) => bits[i] = b); send(); });
let cmpOn = false; const cmpB = $('#cmp');
function drawCmp() { cmpB.setAttribute('aria-pressed', cmpOn); $('#cmpMsg').textContent = cmpOn ? (de() ? '87 % haben widersprüchliche Labels.' : '87% have conflicting labels.') : (de() ? 'Jedes Quadrat steht für 1 % der Apps, die es in beiden Stores gibt.' : 'Each square stands for 1% of the apps found in both stores.'); }
cmpB.addEventListener('click', () => { cmpOn = !cmpOn; drawCmp(); });
const sw = { decoy: false, power: false }, swMsg = $('#swMsg');
function drawSw() {
  ['decoy', 'power'].forEach(k => $('#sw-' + k).setAttribute('aria-pressed', sw[k])); const d = de();
  swMsg.textContent = [sw.decoy ? (d ? 'Täuschgatter sehen aus wie echte.' : 'Decoy gates look the same as real ones.') : (d ? 'Nur echte Gatter sind sichtbar.' : 'Only the real gates are visible.'), sw.power ? (d ? 'Die Stromkurve verrät kein Muster mehr.' : 'The power trace no longer shows a pattern.') : (d ? 'Die Stromkurve folgt den Schlüsselbits.' : 'The power trace follows the key bits.')].join(' ');
}
['decoy', 'power'].forEach(k => $('#sw-' + k).addEventListener('click', () => { sw[k] = !sw[k]; drawSw(); }));
new MutationObserver(() => { drawKey(); drawSw(); drawCmp(); drawPhones(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
drawKey(); drawSw(); drawCmp();

/* ---------- scroll states ---------- */
// chip: scale, rotation x and y, explode, lid lift, height; g: globe
const S = {
  hero:   { s: .86, rx: .74, ry: .62, ex: .62, lid: 2.1, y: -.35, g: 0 },
  about:  { s: .84, rx: .5,  ry: 1.3, ex: .95, lid: 1.25,y: -.1,  g: 0 },
  key:    { s: .93, rx: 1.02,ry: .22, ex: .1,  lid: 5,   y: 0,    g: 0 },
  cost:   { s: .92, rx: .36, ry: .8,  ex: 1.15,lid: 1.05,y: .35,  g: 0 },
  labels: { s: 0,   rx: .36, ry: 1.6, ex: 1.6, lid: 1.05,y: .35,  g: 0 },
  map:    { s: 0,   rx: .5,  ry: 1.6, ex: 1.6, lid: 1,   y: 0,    g: 1 },
  end:    { s: .86, rx: .82, ry: -.5, ex: .45, lid: 2.5, y: -.3,  g: 0 }
};
const secs = $$('[data-scene]').map(el => ({ el, k: el.dataset.scene, st: S[el.dataset.scene] })), rec = $('#record');
const cur = { s: 0, rx: .62, ry: .2, ex: 0, lid: 1, y: 0, g: 0, km: 0, cm: 0, pr: 0 };
function target() {
  const vh = innerHeight, mid = vh * (small() ? .35 : .5); let i = 0, t = 0;
  const box = secs.map(o => { const r = o.el.getBoundingClientRect(); return [r.top, r.bottom]; });
  // hold each state while its section covers the middle, blend across the joins
  for (let k = 0; k < box.length; k++) if (box[k][0] <= mid) i = k;
  if (i < box.length - 1) { const j = box[i + 1][0]; t = clamp(1 - (j - mid) / (vh * .42)); t = box[i][0] > j - vh * .42 ? 0 : t; }
  t = ease(t); const a = secs[i], b = secs[Math.min(i + 1, secs.length - 1)], o = {};
  for (const k of ['s', 'rx', 'ry', 'ex', 'lid', 'y', 'g']) o[k] = lerp(a.st[k], b.st[k], t);
  const is = k => (a.k === k ? 1 - t : 0) + (b.k === k && b !== a ? t : 0); o.km = is('key'); o.cm = is('cost'); o.pr = is('labels'); o.end = is('end') + (a.k === 'end' ? t : 0); return o;
}
const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

let W = 0, H = 0;
function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (w === W && h === H) return; W = w; H = h;
  gl.setPixelRatio(Math.min(devicePixelRatio, small() ? 1.5 : 1.75)); gl.setSize(w, h, false); cam.aspect = w / h;
  // keep the subject whole: move back when the free area is narrow
  const free = small() ? w / (h * .46) : w * .53 / h; cam.position.z = small() ? 18.5 * Math.max(1, 1.08 / free) : 11 * Math.max(1, 1.02 / free);
  cam.setViewOffset(w, h, small() ? 0 : -w * .225, small() ? h * .225 : 0, w, h);
  pu.uPx.value = h * gl.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360));
}
const tmp = new THREE.Vector3();
function place(el, i, show) {
  tmp.copy(V[i]).multiplyScalar(R * 1.03).applyEuler(globe.rotation); const front = tmp.z > .35; tmp.project(cam);
  const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * H; el.style.transform = `translate(${x}px,${y}px)`; el.style.opacity = show && front ? 1 : 0;
}

let T = 0, last = performance.now(), fresh = true;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const r = rec.getBoundingClientRect(); if (document.hidden || (r.top <= 0 && r.bottom >= innerHeight)) { tag.style.opacity = tagHome.style.opacity = 0; return; } // covered by the light section
  size(); if (!still) T += dt;
  const g = target(), k = fresh || still ? 1 : 1 - Math.exp(-dt * 5.5); fresh = false;
  for (const n of ['s', 'rx', 'ry', 'ex', 'lid', 'y', 'g', 'km', 'cm', 'pr']) cur[n] = lerp(cur[n], g[n], k);
  const m = still ? 0 : 1; ptr.sx = lerp(ptr.sx, ptr.x * m, k * .6); ptr.sy = lerp(ptr.sy, ptr.y * m, k * .6);

  // chip
  chip.visible = cur.s > .01; chip.scale.setScalar(Math.max(.001, cur.s));
  shake *= Math.exp(-dt * 6); const sh = still ? 0 : Math.sin(now * .06) * shake * .05;
  chip.rotation.set(cur.rx + ptr.sy * .16, cur.ry + ptr.sx * .32 + Math.sin(T * .25) * .1 + sh, 0); chip.position.set(sh, cur.y + Math.sin(T * .7) * .05, 0);
  for (const n in parts) { const p = parts[n]; p.m.position.y = p.y + p.order * cur.ex * (n === 'lid' ? cur.lid : 1); }
  lid.visible = cur.lid < 4.6; const lf = clamp((cur.lid - 2.6) / 2); lid.position.y += lf * 4; lid.scale.setScalar(1 - lf * .6); lid.rotation.y = lf * 1.2;
  const end = g.end > .5, open = phase === 'ok' || end, o = clamp(cur.km + (g.end || 0)); cells.visible = cur.ex < 1.05;
  // the key travels in from the left edge, one bit after another
  if (phase === 'sending') { sentAt += still ? 9 : dt; for (let i = 0; i < 8; i++) if (sentAt > i * STEP + FLY) held[i] = bits[i]; if (sentAt > 7 * STEP + FLY + .35) { phase = bits.every((b, i) => b === KEY[i]) ? 'ok' : 'bad'; if (phase === 'bad') shake = 1; drawKey(); } }
  bitS.forEach((b, i) => { const q = (sentAt - i * STEP) / FLY; b.visible = phase === 'sending' && q > 0 && q < 1; if (!b.visible) return; const p = cell[i].position, h = Math.sin(q * Math.PI) * .5; b.position.set(lerp(-3.3, p.x, ease(q)), cells.position.y + .15 + h, lerp(2.3, p.z, ease(q))); b.material.color.set(bits[i] ? '#ffffff' : '#8fa8ff'); });
  cell.forEach((c, i) => { const v = end ? KEY[i] : held[i], on = v !== null; c.material.emissive.copy(phase === 'bad' && !end ? HOT : open ? OK : c.material.emissive.set('#c9c4ff')); c.material.emissiveIntensity = lerp(c.material.emissiveIntensity, on ? (v ? .95 : .4) : .05, k * 1.5); c.position.y = lerp(c.position.y, on && v ? .06 : -.02, k); });
  // data leaving the pins: scattered while locked, in step once unlocked
  sig.visible = cur.km > .02 || end; if (sig.visible) { sig.material.opacity = end ? .9 : clamp(cur.km); for (let i = 0; i < M; i++) { const l = i % 16, j = (i - l) / 16, side = l < 8 ? 1 : -1, z = ((l % 8) - 3.5) * .4, n = Math.sin(i * 12.9898) * 43758.5453, h = n - Math.floor(n), u = ((open ? j / 9 : h) + T * (open ? .16 : .1 + h * .22)) % 1, wob = open ? 0 : Math.sin(T * (3 + h * 6) + i) * .16; sigP[i * 3] = side * lerp(1.3, 3.5, u); sigP[i * 3 + 1] = parts.die.m.position.y + .07 - u * .1 + (open ? 0 : Math.abs(wob)); sigP[i * 3 + 2] = z + wob; const a = Math.min(1, u * 6, (1 - u) * 5) * (open || Math.sin(T * 9 + i * 7) > -.3 ? 1 : .15), q = open ? OK : HOT; sigC[i * 3] = q.r * a; sigC[i * 3 + 1] = q.g * a; sigC[i * 3 + 2] = q.b * a; } sigG.attributes.position.needsUpdate = sigG.attributes.color.needsUpdate = true; }
  dieMat.uniforms.uT.value = T; dieMat.uniforms.uOpen.value = lerp(dieMat.uniforms.uOpen.value, open ? o : 0, k);
  realG.scale.setScalar(Math.max(.001, cur.cm)); decoyG.scale.setScalar(lerp(decoyG.scale.x, Math.max(.001, sw.decoy ? cur.cm : 0), k)); realG.visible = cur.cm > .02; decoyG.visible = decoyG.scale.x > .02;
  wave.visible = cur.cm > .01; wave.position.set(0, -2.25, 1.2); wave.material.uniforms.uA.value = clamp(cur.cm * 1.6 - .6); wave.material.uniforms.uT.value = T; wave.material.uniforms.uR.value = lerp(wave.material.uniforms.uR.value, sw.power ? 1 : 0, k * .6);

  // points
  pu.uG.value = cur.g; pu.uT.value = T; pu.uP.value.set(ptr.sx * -.5, ptr.sy * .5);
  // label audit
  const one = cur.pr; phones.visible = one > .01;
  if (phones.visible) { const c = still ? +cmpOn : clamp(cmp + (cmpOn ? dt : -dt) * .8); if (c !== cmp) { cmp = c; drawPhones(); } phones.scale.setScalar(one * (small() ? 1.12 : 1.28)); phones.rotation.set(.04 + ptr.sy * .1, -.05 + ptr.sx * .26 + Math.sin(T * .4) * .05, 0); phones.position.y = Math.sin(T * .8) * .04; phone.forEach((p, i) => p.g.rotation.y = i ? -.24 : .24); }
  // globe
  const gw = cur.g; globe.visible = gw > .02;
  if (globe.visible) {
    if (tour && gw > .9 && (tourAt += dt) > 3.6) { tourAt = 0; focus((active + 1) % V.length); }
    const kk = still ? 1 : 1 - Math.exp(-dt * (drag ? 14 : 2.6)); spin.x = lerp(spin.x, goal.x, kk); spin.y = lerp(spin.y, goal.y, kk); globe.rotation.set(spin.x, spin.y, 0);
    pu.uGR.value.makeRotationFromEuler(globe.rotation); const a = clamp(gw * 2.2 - 1.2); ball.material.uniforms.uA.value = a; ball.visible = a > .01;
    arcs.forEach((u, i) => { const q = u.uniforms; q.uA.value = a; q.uT.value += still ? 0 : dt; q.uD.value = still ? a : clamp(q.uD.value + (a > .5 ? dt * .7 : -dt * 3)); q.uOn.value = lerp(q.uOn.value, i === active ? 1 : 0, kk); });
    pins.forEach((p, i) => { p.material.opacity = a; const z = i === active ? .4 + Math.sin(T * 3) * .03 : .22; p.scale.setScalar(lerp(p.scale.x, z, kk)); });
    globe.updateMatrixWorld();
  }
  gl.render(scene, cam);
  const lab = gw > .8; tag.textContent = PLACES[active].n; place(tag, active, lab && active > 0); place(tagHome, 0, lab);
}
focus(0); spin = { ...goal }; requestAnimationFrame(frame);
window.__scene = { S, cur, focus };
}
