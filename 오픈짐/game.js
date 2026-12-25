/* 오픈짐 — 와드를 깨면 다음 기구가 열리는 판
   순서: 도구 → 저장 → 장면 → 박스·기구 → 캐릭터 → 운동 4종 → 와드 → 걷기·카메라 → 입력 → 반복 */
{
const $ = id => document.getElementById(id);
if (!window.THREE) { $('enter').textContent = '3D를 불러오지 못했어요. 새로고침해 주세요'; throw new Error('three.js missing'); }
const T = THREE, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
T.ColorManagement.legacyMode = false;

/* ───────── 저장: 이 기기에만 ───────── */
const KEY = 'openGym.v1';
const save = { look: { hair: 0, skin: 1, top: 0, bottom: 0 }, pr: {}, set: { dead: 60, clean: 40, snatch: 30, box: 50, wall: 6, lift: 'dead' }, ver: { n: 1 }, wod: { lv: 0 }, lay: {} };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k in save) Object.assign(save[k], s[k]);
} catch (e) {}
if (save.ver.n < 3) { save.ver.n = 3; delete save.pr.row; } // 로잉이 연타 방식으로 바뀌어 옛 기록과 비교할 수 없음
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

/* ───────── 장면 ───────── */
const SUN = '#f7c548';
const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, preserveDrawingBuffer: location.hash === '#test' });
renderer.outputEncoding = T.sRGBEncoding;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.setClearColor(SUN);
const scene = new T.Scene();
const cam = new T.PerspectiveCamera(30, 1, .5, 140);
scene.add(new T.HemisphereLight('#eaf3ff', '#c79a6a', .72));
const fill = new T.DirectionalLight('#dfe9ff', .28); fill.position.set(8, 6, 6); scene.add(fill);
const sun = new T.DirectionalLight('#fff0cf', 1.25);
sun.position.set(-17, 17, 9); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 13, bottom: -13, near: 1, far: 50 });
sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
scene.add(sun);

const mats = {};
const mat = c => c.isMaterial ? c : (mats[c] = mats[c] || new T.MeshLambertMaterial({ color: c }));
const mesh = (g, c, x, y, z, p = scene) => {
  const m = new T.Mesh(g, mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m;
};
const box = (w, h, d, c, x, y, z, p) => mesh(new T.BoxGeometry(w, h, d), c, x, y, z, p);
const cyl = (r, h, c, x, y, z, p, r2 = r, n = 24) => mesh(new T.CylinderGeometry(r2, r, h, n), c, x, y, z, p);
const ball = (r, c, x, y, z, p) => mesh(new T.SphereGeometry(r, 24, 18), c, x, y, z, p);
const bar = (a, b, r, c, p) => { // 두 점을 잇는 봉
  const m = cyl(r, a.distanceTo(b), c, 0, 0, 0, p, r, 12);
  m.position.copy(a).add(b).multiplyScalar(.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return m;
};
const group = (x, z, yaw = 0) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g); return g; };
const paint = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
  const redo = () => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; }; redo();
  return { t, redo };
};
const sign = (tex, w, h, x, y, z, p) => {
  const m = mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: tex, transparent: true }), x, y, z, p);
  m.castShadow = false; return m;
};

const C = { wall: '#efe9dc', blue: '#2a63bd', steel: '#b9bec6', dark: '#2a2c31', wood: '#d9a566', wood2: '#c08a4c', red: '#d2322b', yellow: '#f2b81f', green: '#2f9a4f' };
const TITLE = { dead: '데드리프트', clean: '클린', snatch: '스내치', box: '박스점프', wall: '월볼', row: '로잉' };
const solid = []; // 못 지나가는 네모 [x0,x1,z0,z1,이름]

/* ───────── 박스 건물 ───────── */
{
  const f = paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#6d7077'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = ['#7f828a', '#5c5f66', '#8f929a', '#4e6f9f'][i % 4];
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = '#55585f'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  });
  f.t.wrapS = f.t.wrapT = T.RepeatWrapping; f.t.repeat.set(6, 14 / 3);
  const floor = mesh(new T.PlaneGeometry(18, 14), new T.MeshLambertMaterial({ map: f.t }), 0, 0, 0);
  floor.rotation.x = -PI / 2; floor.castShadow = false;
  box(18.6, .5, 14.6, '#3c3e44', 0, -.26, 0);
  // 뒷벽
  box(18.6, 5, .3, C.wall, 0, 2.5, -7.15);
  box(18.6, 1.25, .04, C.blue, 0, .625, -6.99).castShadow = false;
  // 왼쪽 벽: 셔터문을 비워 둠
  const L = (z0, z1, y0, y1, c = C.wall, w = .3, x = -9.15) => box(w, y1 - y0, z1 - z0, c, x, (y0 + y1) / 2, (z0 + z1) / 2);
  L(-7.3, -1.8, 0, 5); L(3.8, 7.3, 0, 5); L(-1.8, 3.8, 4.1, 5);
  L(-7, -1.8, 0, 1.25, C.blue, .04, -8.99); L(3.8, 7, 0, 1.25, C.blue, .04, -8.99);
  L(-1.95, -1.8, 0, 4.1, C.dark, .4); L(3.8, 3.95, 0, 4.1, C.dark, .4);
  const roll = cyl(.36, 5.7, C.steel, -8.75, 4.25, 1); roll.rotation.x = PI / 2;
  for (let i = 0; i < 4; i++) box(.05, .13, 5.5, i % 2 ? '#a5abb4' : C.steel, -9, 3.92 - i * .13, 1);
  // 문밖
  box(3.2, .3, 8.6, '#d8cfbd', -10.9, -.2, 1);
  for (const z of [-2.4, 4.4]) {
    cyl(.34, .6, '#b8583a', -10.4, .25, z, scene, .44); cyl(.05, .9, '#80552f', -10.4, .9, z);
    ball(.55, '#4d9a4a', -10.4, 1.6, z).scale.y = 1.15; ball(.36, '#62b058', -10.1, 1.95, z + .2);
  }
  // 천장 트러스 두 줄: 그림자가 바닥에 떨어짐
  for (const y of [4.55, 4.9]) bar(V(-9, y, -6.7), V(9, y, -6.7), .05, C.dark);
}
{ // 파란 잔디 레인
  const t = paint(1024, 128, (g, w, h) => { g.fillStyle = '#2f68bd'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? '#3b77cf' : '#2559a6'; g.fillRect(Math.random() * w, Math.random() * h, 1, 5); }
    g.fillStyle = '#fff'; g.fillRect(0, 5, w, 5); g.fillRect(0, h - 10, w, 5); for (let i = 1; i < 10; i++) g.fillRect(i * w / 10, 5, 5, i === 5 ? h - 10 : 28); });
  const m = mesh(new T.PlaneGeometry(11, 1.4), new T.MeshLambertMaterial({ map: t.t }), 3.2, .006, 2.6); m.rotation.x = -PI / 2; m.castShadow = false;
}
const lettering = paint(1024, 300, g => {
  g.fillStyle = C.blue; g.font = '250px "Black Han Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('오픈짐', 512, 160);
});
sign(lettering.t, 5.4, 1.58, 1.7, 3.95, -6.98);
const clock = paint(512, 160, (g, w, h) => {
  g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff5a43'; g.font = '700 130px "IBM Plex Sans KR",monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const d = new Date(); g.fillText(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), w / 2, h / 2 + 6);
});
sign(clock.t, 1.7, .53, -4.8, 3.9, -6.96);
setInterval(clock.redo, 15000);

/* 화이트보드 */
const fmtTime = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
const REC = [['dead', '데드리프트', v => v + ' kg'], ['clean', '클린', v => v + ' kg'], ['snatch', '스내치', v => v + ' kg'], ['box', '박스점프', v => v + ' cm'], ['row', '로잉 250m', fmtTime], ['wall', '월볼 연속', v => v + '개']];
const board = paint(1024, 640, (g, w, h) => {
  g.fillStyle = '#fbfcfd'; g.fillRect(0, 0, w, h);
  g.textBaseline = 'middle'; g.textAlign = 'left';
  const pen = '"Nanum Pen Script","IBM Plex Sans KR",cursive';
  g.fillStyle = C.red; g.font = '112px ' + pen; g.fillText('내 PR', 60, 82);
  g.textAlign = 'right'; g.fillStyle = '#23252b'; g.font = '72px ' + pen; g.fillText('깬 와드 ' + save.wod.lv + '개', w - 60, 86);
  g.strokeStyle = C.red; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(58, 142); g.quadraticCurveTo(170, 128, 300, 144); g.stroke();
  REC.forEach(([k, n, f], i) => {
    const y = 196 + i * 76; g.textAlign = 'left'; g.fillStyle = '#23252b'; g.font = '72px ' + pen; g.fillText(n, 60, y);
    g.textAlign = 'right'; const v = save.pr[k]; g.fillStyle = v == null ? '#8a8f99' : C.blue; g.fillText(v == null ? '아직' : f(v), w - 60, y);
  });
});
box(3.7, 2.35, .08, C.steel, 1.7, 2, -6.93); sign(board.t, 3.5, 2.19, 1.7, 2, -6.87); box(3, .05, .16, C.steel, 1.7, .84, -6.82);
[C.red, C.blue, C.dark].forEach((c, i) => { cyl(.025, .2, c, 1 + i * .3, .89, -6.8).rotation.z = PI / 2; });

/* ───────── 기구 (뼈대는 자리의 앞쪽 = +z) ───────── */
// 데드리프트
const gDead = group(-4.6, 1.3, 0);
const PLATE = [[25, C.red, .085], [20, C.blue, .075], [15, C.yellow, .06], [10, C.green, .05], [5, '#f2f2ee', .032]];
const lathe = r => { const m = new T.CylinderGeometry(r, r, 1, 32); m.rotateZ(PI / 2); return m; };
const gPlate = lathe(.25), gHub = lathe(.075);
const barbell = new T.Group(); gDead.add(barbell);
{
  cyl(.017, 1.5, C.steel, 0, 0, 0, barbell).rotation.z = PI / 2;
  for (const s of [-1, 1]) { cyl(.03, .5, '#d5d9df', s * .98, 0, 0, barbell).rotation.z = PI / 2; cyl(.045, .03, C.steel, s * .73, 0, 0, barbell).rotation.z = PI / 2; }
}
const plates = new T.Group(); barbell.add(plates);
const load = kg => {
  plates.clear(); let left = (kg - 20) / 2, x = .75;
  for (const [w, c, th] of PLATE) while (left >= w) {
    left -= w;
    for (const s of [-1, 1]) {
      const p = mesh(gPlate, c, s * (x + th / 2), 0, 0, plates); p.scale.x = th * .92;
      const h = mesh(gHub, C.steel, s * (x + th / 2), 0, 0, plates); h.scale.x = th * 1.05;
    }
    x += th;
  }
};
const BAR0 = V(0, .25, .2); barbell.position.copy(BAR0); load(save.set[save.set.lift] || 60);
// 원판 꽂이
{
  const g = group(-3.7, -6.45, PI / 2); box(.9, .08, 1.5, C.dark, 0, .06, 0, g);
  PLATE.slice(0, 4).forEach(([, c], i) => { for (const s of [-1, 1]) { const p = mesh(gPlate, c, s * .2, .35, -.55 + i * .36, g); p.scale.x = .1; p.rotation.y = PI / 2 * .0; } });
  solid.push([-4.5, -2.9, -6.95, -5.95, '원판']);
}
// 박스점프
const gBox = group(3.2, .7, PI / 2), BZ = 1.15;
box(1, .5, .86, C.wood, 0, .25, BZ, gBox);
for (const s of [-1, 1]) { box(1.01, .035, .03, C.wood2, 0, .47, BZ + s * .42, gBox); box(.2, .07, .87, '#4a3017', 0, .36, BZ, gBox).scale.z = 1.004; }
const stack = new T.Group(); gBox.add(stack);
const gStack = new T.CylinderGeometry(.42, .42, .05, 32);
const CM = .011, boxTop = cm => cm === 50 ? .5 : .5 + (cm - 50) * CM; // 1cm = 0.011칸
const pile = cm => {
  stack.clear();
  for (let i = 0, n = (cm - 50) / 5; i < n; i++) { const p = mesh(gStack, [C.red, C.blue, C.yellow, C.green][i % 4], 0, .5 + (i + .5) * .055, BZ, stack); p.scale.y = 1; }
};
pile(save.set.box);
const arc = new T.Group(); gBox.add(arc); arc.visible = false;
const dotM = new T.MeshBasicMaterial({ color: '#ffffff' }), apexM = new T.MeshBasicMaterial({ color: C.red });
for (let i = 0; i < 15; i++) { const d = new T.Mesh(new T.SphereGeometry(i === 7 ? .085 : .036, 12, 10), i === 7 ? apexM : dotM); arc.add(d); }
const band = new T.Mesh(new T.BoxGeometry(1, 1, .9), new T.MeshBasicMaterial({ color: '#3fce69', transparent: true, opacity: .5, depthWrite: false })); arc.add(band);
// 로잉
const gRow = group(0, 4.3, PI / 2);
{
  box(.09, .07, 2.1, C.steel, 0, .36, -.1, gRow); box(.5, .05, .08, C.dark, 0, .04, -1.05, gRow); box(.07, .33, .07, C.dark, 0, .19, -1.05, gRow);
  box(.55, .05, .08, C.dark, 0, .04, 1.05, gRow); box(.09, .35, .09, C.dark, 0, .2, .98, gRow);
  const w = cyl(.38, .2, C.dark, 0, .56, 1.12, gRow); w.rotation.z = PI / 2; const w2 = cyl(.3, .22, '#4a4d55', 0, .56, 1.12, gRow); w2.rotation.z = PI / 2;
  bar(V(0, .8, 1), V(0, 1.2, .88), .025, C.dark, gRow); const m = box(.26, .2, .04, C.dark, 0, 1.25, .86, gRow); m.rotation.x = .2; box(.2, .13, .01, '#bcd3b0', 0, 1.25, .835, gRow).rotation.x = .2;
  for (const s of [-1, 1]) { const p = box(.14, .32, .03, '#4a4d55', s * .15, .42, .5, gRow); p.rotation.x = .75; }
}
const fan = new T.Group(); fan.position.set(.12, .56, 1.12); gRow.add(fan);
for (let i = 0; i < 6; i++) { const b = box(.01, .48, .05, C.steel, 0, 0, 0, fan); b.rotation.x = i * PI / 6; b.castShadow = false; }
const seat = box(.3, .06, .26, '#17181b', 0, .45, -.3, gRow);
const handle = cyl(.02, .5, '#17181b', 0, .78, .72, gRow); handle.rotation.z = PI / 2;
const chain = box(.012, .012, 1, C.steel, 0, .7, .9, gRow); chain.castShadow = false;
// 월볼
const gWall = group(6.2, -5.65, PI), TZ = 1.28, TY = 3.35;
{
  const t = cyl(.34, .03, C.red, 0, TY, TZ + .02, gWall); t.rotation.x = PI / 2; const u = cyl(.25, .035, '#fff', 0, TY, TZ + .015, gWall); u.rotation.x = PI / 2; const v = cyl(.12, .04, C.red, 0, TY, TZ + .01, gWall); v.rotation.x = PI / 2;
}
const makeBall = (p, x, y, z, c = '#23252a') => { const g = new T.Group(); g.position.set(x, y, z); p.add(g); ball(.185, c, 0, 0, 0, g); const r = mesh(new T.TorusGeometry(.184, .012, 8, 32), C.yellow, 0, 0, 0, g); r.rotation.x = PI / 2; return g; };
const wb = makeBall(gWall, 0, .185, .5);
{ // 공 선반
  const g = group(8.5, 4.3, -PI / 2);
  box(1.7, .05, .42, C.dark, 0, .3, 0, g); box(1.7, .05, .42, C.dark, 0, .9, 0, g);
  for (const x of [-.82, .82]) box(.06, 1.3, .42, C.dark, x, .65, 0, g);
  [-.5, 0, .5].forEach((x, i) => { makeBall(g, x, .51, 0, [C.dark, C.blue, C.dark][i]); if (i < 2) makeBall(g, x + .2, 1.11, 0, [C.red, C.dark][i]); });
  solid.push([8.25, 8.8, 3.4, 5.2, '공 선반']);
}
// 창문 두 개
for (const x of [-1.2, 8.05]) {
  box(1.5, 2.1, .06, C.dark, x, 2.65, -6.98); const p = mesh(new T.PlaneGeometry(1.36, 1.96), new T.MeshBasicMaterial({ color: '#bfe6fb' }), x, 2.65, -6.94); p.castShadow = false;
  const q = mesh(new T.PlaneGeometry(1.36, .55), new T.MeshBasicMaterial({ color: '#8cc98a' }), x, 1.95, -6.938); q.castShadow = false;
  box(.05, 1.96, .05, C.dark, x, 2.65, -6.93); box(1.36, .05, .05, C.dark, x, 2.65, -6.93); box(1.6, .06, .2, C.wood, x, 1.57, -6.9);
}
/* 다음 단계 기구들: 모형만 */
{ // 풀업 철봉
  const R = '#24262b', y = 2.75;
  for (const x of [-7.2, -4.8, -2.4]) { box(.11, y + .1, .11, R, x, y / 2, -5.3); bar(V(x, y, -7), V(x, y, -5.3), .045, R); solid.push([x - .1, x + .1, -5.4, -5.2, '철봉']); }
  bar(V(-7.2, y, -5.3), V(-2.4, y, -5.3), .03, C.steel); bar(V(-7.2, y - .25, -6.3), V(-2.4, y - .25, -6.3), .03, C.steel);
  for (const [x, c] of [[-6.6, C.red], [-6.3, C.green], [-3.2, C.yellow]]) { const t = mesh(new T.TorusGeometry(.42, .022, 8, 30), c, x, y - .45, -5.3); t.scale.x = .16; }
}
{ // 에어바이크
  const g = group(4.2, 4.5, PI / 2 + .25); box(.6, .05, .08, C.dark, 0, .04, -.5, g); box(.6, .05, .08, C.dark, 0, .04, .6, g); box(.1, .1, 1.1, C.dark, 0, .14, .05, g);
  const w = cyl(.42, .12, C.dark, 0, .58, .5, g); w.rotation.z = PI / 2; const w2 = cyl(.34, .14, C.steel, 0, .58, .5, g); w2.rotation.z = PI / 2; const w3 = cyl(.08, .18, C.red, 0, .58, .5, g); w3.rotation.z = PI / 2;
  bar(V(0, .15, -.2), V(0, .9, -.34), .035, C.dark, g); box(.24, .08, .3, '#17181b', 0, .95, -.36, g);
  for (const s of [-1, 1]) { bar(V(s * .2, .35, .3), V(s * .22, 1.35, .08 + s * .12), .02, C.steel, g); bar(V(s * .22, 1.35, .08 + s * .12), V(s * .22, 1.36, -.06 + s * .12), .028, '#17181b', g); }
  solid.push([3.5, 5, 4.1, 4.9, '에어바이크']);
}
{ // 케틀벨
  [[C.blue, .15], [C.yellow, .17], [C.green, .19], [C.red, .21]].forEach(([c, r], i) => {
    const z = -6 + i * .62; ball(r, C.dark, -8.4, r * .92, z); const b = cyl(r * 1.02, .05, c, -8.4, r, z); const h = mesh(new T.TorusGeometry(r * .62, .028, 8, 24), C.dark, -8.4, r * 1.95, z); h.scale.y = .9; h.rotation.y = PI / 2;
  }); solid.push([-8.7, -8.1, -6.3, -3.9, '케틀벨']);
}
for (const [i, c] of [C.red, C.dark, C.blue].entries()) { // 줄넘기
  const z = 6.1 + i * .33; cyl(.025, .2, C.steel, -8.9, 2.3, z).rotation.z = PI / 2;
  const t = mesh(new T.TorusGeometry(.4, .013, 6, 30), c, -8.86, 1.88, z); t.rotation.y = PI / 2; t.scale.x = .32;
}
{ // 초크통, 스피커, 벤치
  cyl(.27, .5, '#e8e8e4', -2.2, .25, -.6, scene, .32); cyl(.29, .03, '#fff', -2.2, .5, -.6); box(.17, .1, .12, '#fff', -2.13, .56, -.55).rotation.y = .5; solid.push([-2.5, -1.9, -.9, -.3, '초크통']);
  const SX = 8.2; box(.62, .06, .5, C.wood, SX, .62, -6.55); for (const a of [-1, 1]) for (const b of [-1, 1]) box(.05, .6, .05, C.wood2, SX + a * .26, .3, -6.55 + b * .2);
  box(.52, .75, .4, '#17181b', SX, 1.03, -6.55); for (const [y, r] of [[.87, .17], [1.22, .09]]) { const p = cyl(r, .03, '#565a63', SX, y, -6.34); p.rotation.x = PI / 2; } solid.push([7.85, 8.55, -6.9, -6.2, '스피커']);
  box(2, .07, .5, C.wood, -3.8, .46, 6.4); for (const a of [-1, 1]) box(.08, .44, .42, C.dark, -3.8 + a * .75, .22, 6.4); solid.push([-4.8, -2.8, 6.1, 6.7, '벤치']);
  cyl(.06, .26, '#49a4c9', -4.4, .63, 6.4); box(.5, .05, .4, '#fff', -3.4, .52, 6.4);
  cyl(.05, .26, C.red, -1.6, .13, 5.4);
}

/* ───────── 캐릭터: 관절 위치를 계산해서 어떤 기구든 손발이 닿게 ───────── */
const LOOK = {
  hair: ['짧은 머리', '포니테일', '단발', '똥머리', '밴드'],
  skin: ['#ffdcc2', '#f2bf98', '#d99a6c', '#a56a43', '#6b4129'],
  top: ['#ffffff', '#d2322b', '#f2b81f', '#2f9a4f', '#2a63bd', '#26282d'],
  bottom: ['#26282d', '#5d6673', '#2a63bd', '#7a3b8f', '#d9673a', '#e9e3d4'],
};
const M = { skin: new T.MeshLambertMaterial(), top: new T.MeshLambertMaterial(), bottom: new T.MeshLambertMaterial(), hair: new T.MeshLambertMaterial({ color: '#3a251a', side: T.DoubleSide }) };
const me = new T.Group(); scene.add(me);
const cap = (r, l, m) => mesh(new T.CapsuleGeometry(r, l, 6, 16), m, 0, 0, 0, me);
const UA = .31, LA = .31, TH = .42, SH = .4;
const body = new T.Group(); me.add(body); // 원점 = 골반
{ const t = mesh(new T.CapsuleGeometry(.215, .3, 8, 20), M.top, 0, .3, 0, body); t.scale.set(1.18, 1, .92); const h = mesh(new T.SphereGeometry(.225, 20, 16), M.bottom, 0, .03, 0, body); h.scale.set(1.16, .85, .98); }
const head = new T.Group(); body.add(head);
ball(.29, M.skin, 0, 0, 0, head).scale.set(1, .97, .96);
const eyes = [-1, 1].map(s => { const e = ball(.034, '#1d1e22', s * .1, .01, .268, head); e.scale.set(1, 1.35, .5); e.castShadow = false; const c = ball(.045, '#f08a7a', s * .17, -.075, .222, head); c.scale.set(1, .6, .3); c.castShadow = false; ball(.05, M.skin, s * .285, -.02, 0, head); return e; });
const mouth = ball(.03, '#8a3a30', 0, -.1, .262, head); mouth.scale.set(1.3, .45, .3); mouth.castShadow = false;
const hairs = LOOK.hair.map((_, i) => {
  const g = new T.Group(); head.add(g);
  const shell = (r, to, tilt, y = .012) => { const m = mesh(new T.SphereGeometry(r, 28, 18, 0, PI * 2, 0, to), M.hair, 0, y, -.01, g); m.rotation.x = tilt; return m; };
  if (i < 4) shell(.315, PI * .5, -.42);
  if (i === 0) { shell(.31, PI * .56, -.75); const f = ball(.13, M.hair, .07, .27, .13, g); f.scale.set(1.5, .5, .8); }
  if (i === 1) { ball(.07, C.red, 0, .16, -.31, g); const t = mesh(new T.CapsuleGeometry(.085, .26, 6, 14), M.hair, 0, -.02, -.4, g); t.rotation.x = .28; }
  if (i === 2) { const b = mesh(new T.CylinderGeometry(.312, .335, .3, 28, 1, true, PI * .34, PI * 1.32), M.hair, 0, -.1, -.01, g); b.castShadow = true; }
  if (i === 3) { ball(.14, M.hair, 0, .34, -.1, g); }
  if (i === 4) { shell(.302, PI * .46, -.35, .005); const t = mesh(new T.TorusGeometry(.292, .035, 8, 32), C.red, 0, .1, 0, g); t.rotation.x = PI / 2 - .14; t.scale.z = 1.3; }
  return g;
});
const limbs = [-1, 1].map(s => ({ s, ua: cap(.068, UA, M.skin), sl: cap(.092, .12, M.top), la: cap(.06, LA, M.skin), hand: ball(.082, M.skin, 0, 0, 0, me), th: cap(.098, TH, M.skin), sh: cap(.122, .17, M.bottom), shin: cap(.078, SH, M.skin),
  shoe: (() => { const g = new T.Group(); me.add(g); const a = mesh(new T.CapsuleGeometry(.092, .15, 6, 14), '#f4f4f0', 0, 0, .05, g); a.rotation.x = PI / 2; a.scale.y = 1.05; box(.18, .04, .32, C.red, 0, -.065, .05, g); return g; })() }));
const dress = () => {
  const l = save.look; for (const k of ['skin', 'top', 'bottom']) M[k].color.set(LOOK[k][l[k]] || LOOK[k][0]);
  hairs.forEach((h, i) => h.visible = i === l.hair);
};
dress();
const UP = V(0, 1, 0), tv = V(), tw = V(), kn = V();
const between = (m, a, b, k = .5) => { tv.subVectors(b, a); m.position.copy(a).addScaledVector(tv, k); m.quaternion.setFromUnitVectors(UP, tv.normalize()); };
const joint = (a, b, l1, l2, pole, out) => { // 두 마디 관절: b는 닿는 거리로 당겨짐
  tw.subVectors(b, a); let d = tw.length(); const mx = (l1 + l2) * .999; if (d > mx) { b.copy(a).addScaledVector(tw, mx / d); d = mx; } tw.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  out.copy(pole).addScaledVector(tw, -pole.dot(tw)).normalize().multiplyScalar(h).add(a).addScaledVector(tw, x);
};
// 자세 = 숫자 배열: 골반 y,z, 숙임, 고개, 왼손xyz, 오른손xyz, 왼발xyz, 오른발xyz, 팔꿈치 방향 y,z
const pose = (py, pz, lean, nod, hl, hr, fl, fr, ey = -.3, ez = -1) => [py, pz, lean, nod, ...hl, ...hr, ...fl, ...fr, ey, ez];
const FL = [-.17, .1, 0], FR = [.17, .1, 0];
const both = (x, y, z) => [[-x, y, z], [x, y, z]];
let now = pose(.86, 0, 0, 0, ...both(.38, .82, .04), FL, FR);
const setPose = (to, k) => { now = now.map((v, i) => mix(v, to[i], k)); };
const A = V(), B = V(), H = V(), P = V();
let reach = 1, lieK = 0; // lieK: 0 서 있음 → 1 바닥에 대자로 뻗음
const LIE = pose(.19, 0, -1.5, .05, ...both(.78, .1, -.72), [-.36, .1, .76], [.36, .1, .76], 0, -.4);
const drawBody = () => {
  const stay = now; if (lieK > 0) { const k = ease(lieK), puffing = k * Math.sin(clockT * 7) * .012; now = now.map((v, i) => mix(v, LIE[i], k)); now[0] += puffing; }
  const [py, pz, lean, nod] = now;
  body.position.set(0, py, pz); body.rotation.x = lean;
  head.position.set(0, .85, .02); head.rotation.x = nod;
  for (const [i, L] of limbs.entries()) {
    const s = L.s, h = 4 + i * 3, f = 10 + i * 3;
    A.set(s * .27, .49, 0).applyAxisAngle(V(1, 0, 0), lean).add(body.position);
    H.set(now[h], now[h + 1], now[h + 2]); P.set(s * .45, now[16], now[17]).normalize(); joint(A, H, UA * reach, LA * reach, P, kn); L.ua.scale.y = L.la.scale.y = reach;
    between(L.ua, A, kn); between(L.sl, A, kn, .26); between(L.la, kn, H); L.hand.position.copy(H);
    A.set(s * .125, 0, 0).add(body.position); B.set(now[f], now[f + 1], now[f + 2]); P.set(s * .3, .15, 1).normalize(); joint(A, B, TH, SH, P, kn);
    between(L.th, A, kn); between(L.sh, A, kn, .3); between(L.shin, kn, B); L.shoe.position.copy(B); L.shoe.rotation.set(lieK > .5 ? -1.2 : now[f + 1] > .13 && !work ? .3 : 0, s * (lieK > .5 ? .5 : .12), 0);
  }
  now = stay;
};
const stand = t => vit.hr > 150 ? pose(.8 + Math.sin(t * 6) * .012, -.05, .42 + Math.sin(t * 6) * .03, .05, ...both(.24, .68, .17), FL, FR, .2, -.2) : pose(.86 + Math.sin(t * 2.2) * .008, 0, .02, 0, ...both(.37, .84, .05), FL, FR);
const walk = (p, k) => { const a = Math.sin(p) * .27 * k, u = Math.max(0, Math.cos(p)) * .13 * k, w = Math.max(0, -Math.cos(p)) * .13 * k;
  return pose(.84 + Math.abs(Math.sin(p)) * -.03 + .01, 0, .1 * k, -.05, [-.36, .88, -a * 1.1 + .06], [.36, .88, a * 1.1 + .06], [-.13, .1 + u, a], [.13, .1 + w, -a]); };
const squat = (d, hands, lean = .62, ey, ez) => pose(mix(.86, .43, d), mix(0, -.24, d), mix(.02, lean, d), -mix(0, .4, d), ...hands, [-.22, .1, 0], [.22, .1, 0], ey, ez);
const tired = t => pose(.72, -.12, .75, .1, ...both(.24, .62, .2), [-.22, .1, 0], [.22, .1, 0], .2, -.2);
const cheer = t => pose(.86 + Math.abs(Math.sin(t * 9)) * .07, 0, -.06, -.15, ...both(.5, 1.88, .05), FL, FR, -.2, .3);

/* ───────── 가루·땀·축하 조각 ───────── */
const bits = Array.from({ length: 70 }, () => { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial()); m.visible = false; m.life = 0; m.v = V(); scene.add(m); return m; });
let bi = 0;
const puff = (at, n, colors, { up = 2, out = 1.4, size = .07, life = .7 } = {}) => {
  if (calm) n = Math.min(n, 4);
  for (let i = 0; i < n; i++) { const b = bits[bi++ % bits.length], a = Math.random() * PI * 2, o = out * (.4 + Math.random() * .6);
    b.position.copy(at); b.v.set(Math.cos(a) * o, up * (.5 + Math.random() * .7), Math.sin(a) * o); b.material.color.set(colors[i % colors.length]); b.scale.setScalar(size * (.6 + Math.random() * .8)); b.life = life * (.7 + Math.random() * .6); b.visible = true; }
};
const DUST = ['#fff', '#e6e2d8'], PARTY = [C.red, C.blue, C.yellow, C.green, '#fff'];
let shake = 0;

/* ───────── 화면 글 ───────── */
let sayT;
const say = (t, pr) => { const e = $('say'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on' + (pr ? ' pr' : '') + (wod ? ' w' : ''); };
const gauge = (kind, zones = [], notes = '') => { const g = $('gauge'); g.hidden = !kind; if (!kind) return; g.className = kind; g.innerHTML = '<i></i><i class="r"></i><u></u>' + notes;
  const is = g.querySelectorAll('i'); is.forEach((e, i) => { const z = zones[i]; e.hidden = !z; if (z) { const lo = z[0] * 100 + '%', sz = (z[1] - z[0]) * 100 + '%'; kind === 'v' ? (e.style.bottom = lo, e.style.height = sz) : (e.style.left = lo, e.style.width = sz); } }); };
const mark = v => { const u = $('gauge').querySelector('u'); if (u) u.style[$('gauge').className === 'v' ? 'bottom' : 'left'] = clamp(v) * 100 + '%'; };
const record = (k, v, less) => { const o = save.pr[k]; if (o != null && (less ? v >= o : v <= o)) return false; save.pr[k] = v; store(); board.redo(); puff(me.getWorldPosition(V()).add(V(0, 2.1, 0)), 40, PARTY, { up: 4, out: 2.4, size: .1, life: 1.4 }); return true; };
const setText = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
const showVal = () => { if (wod) { setText('val', work.k === 'row' ? Math.min(task().n, Math.floor(wod.done)) + ' / ' + task().n + ' m' : wod.done + ' / ' + task().n + '개'); setText('best', task().w ? task().w + UNIT[task().k] + (BARS.includes(work.k) ? ' · ' + FEEL(work.hard()) : '') : '빠를수록 좋아요'); return; } setText('val', work.val()); const r = REC.find(r => r[0] === work.k), v = save.pr[work.k]; setText('best', (BARS.includes(work.k) ? FEEL(work.hard()) + ' · ' : '') + (v == null ? '아직 기록이 없어요' : '내 PR ' + r[2](v))); if (work.step) { $('less').disabled = work.cur() <= work.min; $('more').disabled = work.cur() >= work.max; } };

/* ───────── 운동 4종 ───────── */
let wod = null, work = null, held = false, st = {}, clockT = 0;
const world = (g, x, y, z) => g.localToWorld(V(x, y, z));
const root = (g, x = 0, y = 0, z = 0) => { me.position.copy(world(g, x, y, z)); me.rotation.set(0, g.rotation.y, 0); };

// 바벨 공통: 무게가 무거울수록 1에 가까움 → 칸이 좁아지고, 버티는 구간이 길어지고, 떨림이 커짐
const LIFT = { dead: [40, 250], clean: [40, 160], snatch: [30, 120] }, BARS = Object.keys(LIFT);
const heavyAt = (k, kg) => clamp((kg - LIFT[k][0]) / (LIFT[k][1] - LIFT[k][0]));
const FEEL = k => k < .2 ? '가벼움' : k < .45 ? '묵직함' : k < .7 ? '무거움' : '한계 무게';
const change = function (d) { if (wod || st.ph !== 'ready') return; save.set[this.k] = clamp(save.set[this.k] + d, this.min, this.max); store(); load(save.set[this.k]); this.ready(); };
const shiver = k => Math.sin(clockT * 55) * .02 * Math.max(0, k - .15);
const pullPose = (h, y, over = 0) => pose(mix(.55, .87, h), mix(-.32, -.02, h), mix(1.0, -.05, h) - over, mix(-.55, -.02, h), ...both(.37, y, mix(.24, .2, h)), [-.18, .1, 0], [.18, .1, 0]);
const sweat = (dt, k) => { if (Math.random() < dt * 9 * k) puff(world(gDead, 0, 1.7, .1), 1, ['#bfe4f5'], { up: 1.6, out: 1, size: .045, life: .5 }); };
const dropBar = (w, dt, k) => { // 내려놓기·놓침
  st.vy = (st.vy || 0) - 13 * dt; let y = barbell.position.y + st.vy * dt;
  if (y < .25) { if (st.vy < -1.2) { puff(world(gDead, -.9, .05, .2), 7, DUST); puff(world(gDead, .9, .05, .2), 7, DUST); shake = .05 + .1 * k; } y = .25; st.vy *= -.28; if (Math.abs(st.vy) < .4) st.vy = 0; }
  barbell.position.set(0, y, mix(barbell.position.z, .32, Math.min(1, dt * 8))); reach = mix(reach, 1, Math.min(1, dt * 10));
  setPose(st.ph === 'down' ? cheer(clockT) : tired(clockT), Math.min(1, dt * 9));
  if (st.t * pace() > (wod ? (st.ph === 'down' ? 1.05 : 1) : 1.15)) { if (!wod && st.ph === 'down' && save.set[w.k] < w.max) { save.set[w.k] += 10; store(); load(save.set[w.k]); } reach = 1; w.ready(); showVal(); }
};
/* 심박수와 악력: 기구를 옮겨도 이어짐. 비용은 동작을 시작할 때 냄 */
const HR0 = 80, HRMAX = 190, HRBACK = 130, GRIPBACK = 40, GRIPS = ['dead', 'clean', 'snatch', 'row'];
const vit = { hr: HR0, grip: 100, gas: false, slip: false, busy: false };
const fit = () => 1 - .45 * clamp((vit.hr - 150) / 25);          // 150부터 타이밍 칸이 짧아짐
const pace = () => vit.hr > 175 ? .65 : 1;                        // 175부터 다음 동작 준비가 느려짐
const pay = (hr, grip = 0) => {
  vit.hr = Math.min(HRMAX, vit.hr + hr); if (vit.hr >= HRMAX && !vit.gas) { vit.gas = true; say('숨차서 뻗었어요!'); }
  if (grip) { vit.grip = Math.max(0, vit.grip - grip); if (vit.grip <= 0 && !vit.slip) { vit.slip = true; say('악력이 풀렸어요'); } }
};
const stuck = k => lieK > .3 && !vit.gas ? '일어나는 중이에요' : vit.gas ? '아직 숨차요' : vit.slip && GRIPS.includes(k) ? '손에 힘이 없어요' : '';
const recover = dt => {
  vit.hr = Math.max(HR0, vit.hr - dt * (vit.hr - 60) / 22 * (lieK > .5 ? 1.2 : 1));
  const holding = mode === 'work' && GRIPS.includes(work.k) && !['ready', 'fail', 'down', 'done'].includes(st.ph) && !(work.k === 'row' && st.r < .4);
  if (!holding) vit.grip = Math.min(100, vit.grip + dt * (mode === 'work' && GRIPS.includes(work.k) ? 4 : 5.5));
  if (vit.gas && vit.hr <= HRBACK) { vit.gas = false; say('일어났어요, 다시!'); }
  if (vit.slip && vit.grip >= GRIPBACK) { vit.slip = false; if (!vit.gas) say('다시 잡을 수 있어요'); }
};
const LIEAT = { dead: [0, -.95], clean: [0, -.95], snatch: [0, -.95], box: [0, -.35], row: [1, 0], wall: [0, -.35] }; // 기구에서 비켜 눕는 자리
const lieTick = dt => {
  const down = vit.gas && (mode === 'walk' || mode === 'work' && (['ready', 'hold'].includes(st.ph) || work.k === 'row')); lieK = clamp(lieK + dt * (down ? 3 : -2.6));
  if (lieK > 0 && mode === 'work') { const k = ease(lieK), [x, z] = LIEAT[work.k], [wx, wz] = turned(work.g, x, z), [ox, oz] = turned(work.g, 0, 0); me.position.x += (wx - ox) * k; me.position.z += (wz - oz) * k; if (me.position.y > 0) me.position.y *= 1 - k; if (work.k === 'wall') wb.position.lerp(V(0, .185, .6), k); }
  if (down && lieK > .95 && !vit.thud) { vit.thud = 1; shake = .05; puff(me.position.clone(), 8, DUST); } if (!down) vit.thud = 0;
};
const refit = w => { if (Math.abs(fit() - st.fit) > .05) w.ready(); }; // 쉬는 동안 칸이 다시 넓어짐
/* 터치앤고: 든 바벨이 내려오는 동안 다시 누르고 있으면 바닥을 찍고 바로 이어짐. 하나씩보다 빠르지만 심박수·악력을 더 씀 */
const TNG = { hr: 1.5, grip: 2.2 };
const relift = () => { if (st.ph === 'lock' || st.ph === 'catch' || st.ph === 'down' && barbell.position.y > .45) { st.go = true; return true; } return false; };
const lower = (w, dt, z = .24) => { // 바벨을 쥔 채 내림
  if (st.y1 == null) st.y1 = barbell.position.y; const D = .22 + st.y1 * .17, u = Math.min(1, st.t / D), y = mix(st.y1, .25, u * u); barbell.position.set(0, y, mix(barbell.position.z, .24, Math.min(1, dt * 14))); reach = mix(reach, 1, Math.min(1, dt * 14));
  const h = clamp((y - .25) / .53); setPose(pullPose(h, y), .55); now.splice(4, 6, -.37, y, barbell.position.z, .37, y, barbell.position.z);
  if (u < 1) return; const n = (st.n || 1) + 1; shake = .03; puff(world(gDead, 0, .05, .3), 5, DUST, { up: .8 }); w.ready(); reach = 1;
  if (held && !stuck(w.k) && !(wod && wod.pend)) { w.lift(TNG); st.v = .1; st.n = n; say('터치앤고 ' + n); }
};
const dead = {
  k: 'dead', name: '데드리프트', g: gDead, at: [-4.6, .9], r: 1.8, out: [-4.6, .55], look: [0, .85, 0], dist: 7.6,
  tip: '꾹 눌러 초록 칸에서 떼요. 내려올 때 바로 또 누르면 터치앤고!', btn: '당기기', step: 10, min: 40, max: 250,
  cur: () => save.set.dead, val: () => save.set.dead + ' kg',
  change, hard: () => heavyAt('dead', save.set.dead),
  ready() { const w = mix(.2, .04, this.hard()) * fit(); st = { ph: 'ready', fit: fit(), t: 0, v: 0, z: [.93 - w, .93] }; gauge('v', [st.z]); mark(0); },
  start() { this.ready(); },
  press() { if (st.ph === 'ready') this.lift(); else relift(); },
  lift(m = { hr: 1, grip: 1 }) { const k = this.hard(); st.ph = 'pull'; st.v = 0; pay(8 * (1 + .6 * k) * m.hr, (4 + 6 * k) * m.grip); },
  release() { if (st.ph !== 'pull') return; const [a, b] = st.z; st.t = 0;
    if (st.v < a) { st.ph = 'fail'; say(st.v < .25 ? '더 길게 꾹!' : '조금만 더!'); }
    else if (st.v <= b) { st.ph = 'lock'; const kg = save.set.dead; const pr = record('dead', kg); say(pr ? '신기록 ' + kg + ' kg!' : '성공!', pr); count(1); showVal(); }
    else this.over(); },
  over() { st.ph = 'fail'; st.t = 0; say('너무 젖혔어요'); },
  tick(dt) { const k = this.hard(); st.t += dt; let h = 0; if (st.ph === 'ready') refit(this); if (st.ph === 'pull' && vit.slip && st.v > .35) { st.ph = 'fail'; st.t = 0; st.vy = 0; }
    if (st.ph === 'pull') { // 무릎쯤에서 버티다가 넘어가면 빨라짐
      const v = st.v, stickP = Math.exp(-(((v - .42) / .13) ** 2)); st.v += dt * mix(.85, .72, k) * (1 - .72 * k * stickP) * (v > .58 ? 1 + .95 * k : 1);
      mark(st.v + shiver(k)); if (st.v >= 1) this.over(); }
    h = ease(Math.min(1, st.v / st.z[0]));
    const shake1 = st.ph === 'pull' ? Math.sin(clockT * 55) * .006 * (.3 + k) : 0;
    if (st.ph === 'down' && st.go) { st.ph = 'lower'; st.go = false; st.t = 0; }
    if (st.ph === 'lower') lower(this, dt); else if (st.ph === 'pull' || st.ph === 'ready' || st.ph === 'lock') {
      if (st.go && (st.ph === 'down' || st.t > .12) && st.ph !== 'pull') { st.ph = 'lower'; st.go = false; st.t = 0; }
      else if (st.ph === 'lock' && st.t > (wod ? .4 : .8)) { st.ph = 'down'; st.t = 0; st.fall = 0; st.y = barbell.position.y; }
      const y = mix(.25, .76, h), over = st.ph === 'pull' && st.v > st.z[1] ? .15 : 0; barbell.position.set(shake1, y, mix(.24, .2, h));
      setPose(st.ph === 'ready' && stuck('dead') ? tired(clockT) : pullPose(h, y, over), st.ph === 'ready' ? Math.min(1, dt * 12) : 1); if (st.ph === 'pull') sweat(dt, k);
    } else dropBar(this, dt, k);
    root(gDead); eyesShut(st.ph === 'pull'); },
  stop() { barbell.position.copy(BAR0); reach = 1; },
};
/* 클린·스내치: 당기기를 꾹 눌러 끌다가 1번 칸에서 떼고, 바벨이 떠오르면 2번 칸에서 받기 */
const olympic = (k, o) => ({
  k, name: TITLE[k], g: gDead, at: dead.at, r: 1.8, out: dead.out, look: [0, 1.05, 0], dist: 8.2, btn: '당기기', step: 10, min: LIFT[k][0], max: LIFT[k][1], tip: o.tip,
  cur: () => save.set[k], val: () => save.set[k] + ' kg', change, hard: () => heavyAt(k, save.set[k]),
  ready() { const h = this.hard(), a = mix(...o.w1, h) / 2 * fit(), b = mix(...o.w2, h) / 2 * fit(); st = { ph: 'ready', fit: fit(), t: 0, v: 0, z: [o.c1 - a, o.c1 + a], z2: [o.c2 - b, o.c2 + b] };
    gauge('v', [st.z, st.z2], `<span style="bottom:${o.c1 * 100}%">떼기</span><span style="bottom:${o.c2 * 100}%">${o.taps ? '톡톡' : '받기'}</span>`); mark(0); },
  start() { this.ready(); },
  miss(t) { st.ph = 'fail'; st.t = 0; st.vy = 0; say(t); },
  press() { if (st.ph === 'ready') this.lift(); else relift(); },
  lift(m = { hr: 1, grip: 1 }) { const h = this.hard(); st.ph = 'pull'; pay(11 * (1 + .5 * h) * m.hr, (4 + 6 * h) * m.grip); },
  release() { if (st.ph !== 'pull') return; if (st.v < st.z[0]) this.miss(st.v < .2 ? '더 길게 꾹!' : '너무 일찍 뗐어요'); else { st.ph = 'fly'; st.t = 0; st.y0 = barbell.position.y; st.v0 = st.v; } },
  window: () => mix(.38, .2, heavyAt(k, save.set[k])),
  press2() { if (st.ph === 'pull') return this.miss('당기기부터 떼요'); if (st.ph === 'tap') { st.ph = 'catch'; st.t = 0; return; } if (st.ph !== 'fly') return; if (st.v < st.z2[0]) this.miss('너무 일찍 받았어요'); else { st.ph = o.taps ? 'tap' : 'catch'; st.t = 0; } },
  tick(dt) { const h = this.hard(); st.t += dt; root(gDead); const b = barbell.position; if (st.ph === 'ready') refit(this);
    if (st.go && (st.ph === 'down' || st.ok && st.t > .4 + .3 + .3 * h)) { st.ph = 'lower'; st.go = false; st.t = 0; }
    if (st.ph === 'lower') { lower(this, dt); eyesShut(false); return; }
    if (st.ph === 'pull' && vit.slip && st.v > st.z[0] * .6) { st.ph = 'fail'; st.t = 0; st.vy = 0; }
    if (st.ph === 'ready' || st.ph === 'pull') {
      if (st.ph === 'pull') { const g = Math.exp(-(((st.v - o.c1 * .5) / .09) ** 2)); st.v += dt * mix(...o.s1, h) * (1 - .6 * h * g); mark(st.v + shiver(h)); sweat(dt, h); if (st.v > st.z[1]) return this.miss('너무 오래 당겼어요'); }
      const u = ease(Math.min(1, st.v / st.z[0])), y = mix(.25, .8, u); b.set(st.ph === 'pull' ? Math.sin(clockT * 55) * .006 * (.3 + h) : 0, y, mix(.24, .2, u)); setPose(st.ph === 'ready' && stuck(k) ? tired(clockT) : pullPose(u, y), st.ph === 'ready' ? Math.min(1, dt * 12) : 1);
    } else if (st.ph === 'fly') { // 온몸을 펴서 바벨을 띄움
      st.v += dt * mix(...o.s2, h); mark(st.v); if (st.v > st.z2[1]) return this.miss('늦게 받았어요');
      const u = clamp((st.v - st.v0) / (o.c2 - st.v0)); b.set(0, mix(st.y0, o.top, 1 - (1 - u) ** 2), .26); reach = mix(1, o.reach, u); setPose(pose(.93, 0, -.08, -.1, ...both(o.grip, b.y, b.z), [-.17, .13, 0], [.17, .13, 0], .7, -.5), .5); this.hold(b);
    } else if (st.ph === 'tap') { // 스내치: 바로 이어서 한 번 더 눌러야 함
      if (st.t > this.window()) return this.miss('톡톡! 두 번 이어서 눌러요'); b.y += dt * .12; setPose(squat(st.t * .8, both(o.grip, b.y, b.z), .1, o.ey, o.ez), .5); this.hold(b);
    } else if (st.ph === 'catch') { // 밑으로 들어가 받고 일어섬
      const up = .3 + .3 * h, d = st.t < .18 ? ease(st.t / .18) * .85 : .85 * (1 - ease((st.t - .3) / up)), p = squat(d, both(o.grip, 1, .2), .2, o.ey, o.ez), sy = p[0] + .49 * Math.cos(p[2]), sz = p[1] + .49 * Math.sin(p[2]), q = Math.min(1, dt * 26);
      b.set(st.t > .3 && d > .05 ? Math.sin(clockT * 50) * .01 * h : 0, mix(b.y, sy + o.up, q), mix(b.z, sz + o.fwd, q)); setPose(p, q); this.hold(b); if (st.t > .3) sweat(dt, h);
      if (st.t > .34 + up && !st.ok) { st.ok = 1; const kg = save.set[k], pr = record(k, kg); say(pr ? '신기록 ' + kg + ' kg!' : TITLE[k] + ' 성공!', pr); count(1); showVal(); }
      if (st.t > .34 + up + (wod ? .3 : .8)) { st.ph = 'down'; st.t = 0; st.vy = 0; }
    } else dropBar(this, dt, h);
    eyesShut(st.ph === 'pull' || st.ph === 'catch' && !st.ok); },
  hold(b) { now.splice(4, 6, -o.grip, b.y, b.z, o.grip, b.y, b.z); },
  stop() { barbell.position.copy(BAR0); reach = 1; },
});
const clean = olympic('clean', { tip: '당기기를 꾹 눌러 초록 칸에서 떼고, 파란 칸에서 받기! 일어서며 또 당기면 터치앤고.', c1: .5, w1: [.17, .055], s1: [.66, .56], c2: .83, w2: [.19, .072], s2: [.88, 1.2], top: 1.28, reach: 1, grip: .34, up: .05, fwd: .2, ey: .1, ez: 1 });
const snatch = olympic('snatch', { taps: 2, tip: '더 길게 끌고 초록 칸에서 떼요. 파란 칸에서 받기 톡톡! 터치앤고도 돼요.', c1: .64, w1: [.15, .055], s1: [.6, .5], c2: .91, w2: [.16, .08], s2: [1.05, 1.35], top: 1.9, reach: 1.4, grip: .56, up: .76, fwd: .0, ey: -.2, ez: -.6 });

const boxj = {
  k: 'box', name: '박스점프', g: gBox, at: [3.4, .7], r: 1.75, out: [3, .7], look: [0, .95, .6], dist: 8,
  tip: '누르면 빨간 점이 올라가요. 초록 띠에 들어올 때 떼요.', btn: '점프', step: 5, min: 50, max: 130,
  cur: () => save.set.box, val: () => save.set.box + ' cm',
  change(d) { if (wod || st.ph !== 'ready') return; save.set.box = clamp(save.set.box + d, this.min, this.max); store(); pile(save.set.box); this.ready(); },
  ready() { const h = boxTop(save.set.box), k = (save.set.box - 50) / 80; st = { ph: 'ready', fit: fit(), t: 0, p: 0, h, lo: h + .12, hi: h + .12 + mix(.42, .15, k) * fit() }; this.arc(.1); arc.visible = true; },
  arcAt(a, u) { const h = st.h, end = a < h ? 0 : h, y = u < .5 ? a * (1 - (1 - u * 2) ** 2) : end + (a - end) * (1 - (u * 2 - 1) ** 2); return [y, BZ * u ** 1.25]; },
  arc(a) { arc.children.forEach((d, i) => { if (i < 15) { const [y, z] = this.arcAt(a, i / 14); d.position.set(0, y + .05, z); } }); const [, z] = this.arcAt(a, .5); band.scale.set(.8, st.hi - st.lo, .12); band.position.set(0, (st.hi + st.lo) / 2 + .05, z); },
  start() { gauge(''); this.ready(); },
  press() { if (st.ph === 'ready') { st.ph = 'load'; st.t = 0; } },
  release() { if (st.ph !== 'load') return; const a = st.a; st.ph = 'air'; st.t = 0; arc.visible = false; pay(11);
    st.r = a < st.lo ? 'low' : a > st.hi ? 'high' : 'ok'; puff(world(gBox, 0, .05, 0), 6, DUST, { up: 1 }); },
  tick(dt) { if (st.ph === 'ready') { refit(this); arc.visible = !vit.gas; } st.t += dt; const h = st.h;
    if (st.ph === 'ready') { root(gBox); setPose(stuck('box') ? tired(clockT) : squat(.12, both(.36, .8, .1)), Math.min(1, dt * 12)); }
    else if (st.ph === 'load') { const c = st.t * .85 % 2, p = c < 1 ? c : 2 - c; st.a = .1 + p * 2.05; this.arc(st.a); root(gBox); setPose(squat(.2 + p * .55, both(.36, .75 - p * .1, -.1 - p * .3), .8), 1); }
    else if (st.ph === 'air') { const D = .5 + st.a * .13, u = Math.min(1, st.t / D);
      if (st.r === 'low' && u > .52) { st.ph = 'trip'; st.t = 0; say('조금 낮았어요'); shake = .05; puff(world(gBox, 0, h * .8, BZ - .45), 6, DUST); return; }
      const [y, z] = this.arcAt(st.a, u); root(gBox, 0, y, z); const tuck = Math.sin(u * PI);
      setPose(pose(.86 - tuck * .14, -.04, .1 + tuck * .38, -.1, ...both(.42, 1.1 + tuck * .45, .3), [-.17, .1 + tuck * .3, .08 * tuck], [.17, .1 + tuck * .3, .08 * tuck], -.4, -.6), 1);
      if (u >= 1) { st.t = 0; if (st.r === 'ok') { st.ph = 'top'; const cm = save.set.box, pr = record('box', cm); say(pr ? '신기록 ' + cm + ' cm!' : '착지 성공!', pr); count(1); showVal(); puff(world(gBox, 0, h, BZ), 6, DUST, { up: .8 }); } else { st.ph = 'topple'; say('힘이 넘쳤어요'); } } }
    else if (st.ph === 'top') { root(gBox, 0, h, BZ); setPose(st.t < .3 ? squat(.7, both(.4, .9, .35)) : cheer(clockT), Math.min(1, dt * 14)); if (st.t * pace() > (wod ? .5 : 1.35)) { if (!wod && save.set.box < this.max) { save.set.box += 5; store(); } pile(save.set.box); this.ready(); showVal(); } }
    else { const u = Math.min(1, st.t / .5), hi = st.ph === 'topple'; // 앞으로 넘침 / 정강이 걸림
      root(gBox, 0, (hi ? h : h * .75) * (1 - u * u), hi ? BZ + u * .95 : mix(BZ * .5, -.25, u)); if (hi && u === 1 && !st.hit) { st.hit = 1; shake = .08; puff(me.position.clone(), 8, DUST); }
      setPose(u < 1 ? pose(.75, 0, hi ? .5 : -.35, .1, [-.6, 1.3, .3], [.6, 1.3, .3], [-.2, .18, .12], [.2, .1, -.1], -.2, -.4) : pose(.24, 0, -.25, .15, ...both(.34, .1, -.25), [-.24, .1, .62], [.24, .1, .62]), Math.min(1, dt * 14));
      if (st.t > (wod ? 1.1 : 1.35)) this.ready(); }
    eyesShut(st.ph === 'trip' || st.ph === 'topple'); },
  stop() { arc.visible = false; },
};

const row = {
  k: 'row', name: '로잉 250m', g: gRow, at: [-.2, 4.3], r: 1.75, out: [-.3, 3.45], look: [0, .7, 0], dist: 7.6,
  tip: '버튼을 연타해요. 초록 칸 빠르기를 지키면 오래 버텨요.', btn: '연타!', mash: true,
  val: () => Math.min(250, Math.floor(st.m)) + ' m · ' + fmtTime(st.time),
  start() { st = { ph: 'go', m: 0, time: 0, v: 0, s: 0, cyc: 0, r: 0, run: false, t: 0 }; gauge('h', [[3 / 9, 4.7 / 9]], '<span style="left:0">천천히</span><span style="left:43%;transform:translateX(-50%)">버틸 만함</span><span style="right:0">무리</span>'); mark(0); },
  press() { if (st.ph === 'done') { if (st.t > 1.5) this.start(); return; } st.run = true; st.r += 1.25; st.v += .5; pay(0, .35); if (vit.slip) st.r = 0; }, // r = 1초에 누르는 횟수
  release() {},
  tick(dt) { st.t += dt; st.r *= Math.exp(-dt / .8);
    if (st.ph === 'go') { // 빨리 눌러도 속도는 덜 오르고 심박수는 훨씬 빨리 오름
      if (vit.gas) st.r = 0; const want = 16 * (1 - Math.exp(-st.r / 3.6)) * (vit.hr > 175 ? .85 : 1); st.v += (want - st.v) * Math.min(1, dt * (st.r > 1 ? 4 : 1.2)); pay(.85 * st.r ** 1.5 * dt);
      if (st.run) st.time += dt; st.m += st.v * dt; if (wod) count(st.v * dt); mark(st.r / 9); fan.rotation.x += dt * st.v * 5;
      st.cyc = (st.cyc + dt * (st.v > .3 ? .35 + st.v * .07 : 0)) % 1; st.s = st.cyc < .4 ? ease(st.cyc / .4) : 1 - ease((st.cyc - .4) / .6);
      if (!wod && st.m >= 250) { st.ph = 'done'; st.t = 0; const s = Math.round(st.time * 10) / 10, pr = record('row', s, true); say((pr ? '신기록 ' : '완주 ') + fmtTime(s), pr); gauge(''); }
      showVal(); }
    else { st.s = Math.max(0, st.s - dt); fan.rotation.x += dt * 5 * Math.exp(-st.t); }
    const s = st.s, leg = ease(s / .6), back = ease((s - .3) / .5), arm = ease((s - .5) / .5), pz = mix(-.08, -.4, leg), lean = mix(.5, -.35, back), rest = st.ph === 'done' || !!stuck('row') && st.v < 1;
    const hz = mix(pz + .49 * Math.sin(lean) + .56, pz + .49 * Math.sin(lean) + .2, arm), hy = mix(.82, .9, arm);
    seat.position.z = pz; handle.position.set(0, rest ? .78 : hy, rest ? .72 : hz + .03); const e = 1.0 - handle.position.z; chain.scale.z = e; chain.position.set(0, handle.position.y - .03, handle.position.z + e / 2);
    root(gRow); setPose(pose(.6, pz, rest ? .55 + Math.sin(st.t * 5) * .05 : lean, rest ? .3 : -lean * .5, ...(rest ? both(.25, .75, .1) : both(.19, hy, hz)), [-.15, .47, .4], [.15, .47, .4], -.7, -.5), rest ? Math.min(1, dt * 7) : 1); eyesShut(false);
    const lab = st.ph === 'done' ? '한 번 더' : '연타!'; if (!$('act').textContent.startsWith(lab)) actLabel(lab); },
  stop() { seat.position.z = -.3; handle.position.set(0, .78, .72); chain.scale.z = .28; chain.position.set(0, .75, .86); },
};

const wall = {
  k: 'wall', name: '월볼', g: gWall, at: [6.5, -5.5], r: 1.8, out: [6.5, -5], look: [0, 1.75, .3], dist: 9.4,
  tip: '누르면 앉아요. 초록 깊이에서 떼면 과녁에 맞아요.', btn: '앉기',
  step: 3, min: 3, max: 12, cur: () => save.set.wall, val: () => save.set.wall + ' kg · ' + (st.n || 0) + '개', hard: () => (save.set.wall - 3) / 9,
  change(d) { if (wod || st.ph !== 'hold') return; save.set.wall = clamp(save.set.wall + d, this.min, this.max); store(); this.start(); },
  zone() { const w = Math.max(.1, mix(.29, .15, this.hard()) - st.n * .006) * fit(), c = mix(.55, .82, st.n ? Math.random() : .6); st.fit = fit(); st.z = [c - w / 2, c + w / 2]; gauge('v', [[1 - st.z[1], 1 - st.z[0]]]); mark(1); },
  start() { st = { ph: 'hold', n: 0, d: 0, t: 0 }; this.zone(); },
  press() {}, release() { if (st.ph === 'sit') { st.from = st.d; st.r = st.d < st.z[0] ? 'low' : st.d > st.z[1] ? 'high' : 'ok'; st.ph = 'up'; st.t = 0; pay(9.5 * mix(.9, 1.25, this.hard())); } },
  tick(dt) { st.t += dt; root(gWall); const hy = d => mix(1.25, .86, d), hz = d => mix(.36, .3, d);
    const hold = d => { wb.position.set(0, hy(d), hz(d)); setPose(squat(d, both(.17, hy(d) - .04, hz(d) - .04), .4, -1, -.1), st.t < .2 && st.ph === 'hold' ? .4 : 1); };
    if (st.ph === 'hold') { hold(0); if (Math.abs(fit() - st.fit) > .05) this.zone(); if (held && !stuck('wall')) { st.ph = 'sit'; st.d = 0; } }
    else if (st.ph === 'sit') { st.d = Math.min(1, st.d + dt * Math.min(1.8, mix(.78, 1.1, this.hard()) + st.n * .025)); mark(1 - st.d); hold(st.d); }
    else if (st.ph === 'up') { const u = Math.min(1, st.t / .2); st.d = st.from * (1 - u); hold(st.d); if (u === 1) { st.ph = 'fly'; st.t = 0; st.y0 = wb.position.y; } }
    else if (st.ph === 'fly') { const top = st.r === 'ok' ? TY : st.r === 'low' ? TY - .95 : TY + .95, UPT = .48, DN = .52;
      if (st.t < UPT) { const u = st.t / UPT; wb.position.set(0, mix(st.y0, top, 1 - (1 - u) ** 2), mix(.36, TZ - .2, u)); }
      else { if (!st.hit) { st.hit = 1; puff(wb.getWorldPosition(V()), st.r === 'ok' ? 9 : 4, st.r === 'ok' ? [C.yellow, '#fff'] : DUST, { up: 1 });
          if (st.r === 'ok') { st.n++; const pr = st.n > (st.best0 ??= save.pr.wall || 0); if (st.n > (save.pr.wall || 0)) { save.pr.wall = st.n; store(); board.redo(); } if (pr && !st.told && st.best0) { st.told = 1; say('신기록 ' + st.n + '개!', true); puff(world(gWall, 0, 2.2, 0), 30, PARTY, { up: 4, out: 2.4, size: .1, life: 1.3 }); } else say(st.n + '개!'); }
          else say(st.r === 'low' ? '더 깊이 앉아요' : '너무 깊었어요'); if (st.r === 'ok') count(1); showVal(); }
        const u = (st.t - UPT) / DN, end = st.r === 'ok' ? 1.25 : .185; wb.position.set(0, mix(top, end, Math.min(1, u) ** 2), mix(TZ - .2, st.r === 'ok' ? .36 : .75, Math.min(1, u)));
        if (u >= 1) { if (st.r === 'ok') { st.ph = 'hold'; st.hit = 0; st.t = 0; this.zone(); } else { st.ph = 'miss'; st.t = 0; puff(wb.getWorldPosition(V()), 6, DUST); shake = .04; } } }
      wb.rotation.x += dt * 5; const u = clamp(st.t / .16); setPose(pose(.9, 0, -.04, -.45, ...both(.24, mix(1.4, 1.82, st.t < .6 ? u : clamp((1 - st.t) / .35)), .28), FL, FR, -1, .1), Math.min(1, dt * 22)); }
    else { const b = Math.abs(Math.sin(Math.min(1, st.t / .8) * PI * 2)) * .35 * (1 - Math.min(1, st.t / .8)); wb.position.set(0, .185 + b, mix(.75, .5, Math.min(1, st.t))); setPose(tired(clockT), Math.min(1, dt * 8)); if (st.t > 1.1) { this.start(); showVal(); } }
    eyesShut(st.ph === 'miss'); },
  stop() { wb.position.set(0, .185, .5); },
};
const boardSpot = { k: 'board', name: '화이트보드', g: null, at: [1.7, -5.9], r: 1.5, out: [1.7, -5.6], view: [V(1.7, 2, -6.9), 6.2] };
const PLAY = [dead, boxj, row, wall, clean, snatch], is = (s, k) => !!s.w && (s.ks || [s.w.k]).includes(k);
const SPOTS = [...PLAY.slice(0, 4).map(w => ({ w, ks: w === dead ? BARS : null, name: w === dead ? '바벨' : w.name.replace(' 250m', ''), at: w.at, r: w.r, tag: world(w.g, 0, w === wall ? 2.5 : 1.75, w === boxj ? BZ : .2), btn: '운동하기' })),
  { w: boardSpot, name: '화이트보드', at: boardSpot.at, r: 1.5, tag: V(1.7, 3.35, -6.8), btn: '기록 보기' },
  ...[['풀업', -4.8, -5.3, 1.7, 3.1], ['에어바이크', 4.2, 4.5, 1.6, 1.7], ['케틀벨', -8.3, -5, 1.6, .95], ['줄넘기', -8.4, 6.3, 1.3, 2.6], ['초크', -2.2, -.6, 1.1, .95], ['스피커', 8.2, -6, 1.2, 1.7]]
    .map(([name, x, z, r, y]) => ({ name, at: [x, z], r, tag: V(x, y, z), soon: true }))];
for (const s of SPOTS) { s.el = document.createElement('span'); s.el.hidden = true; $('tags').append(s.el); }
/* ───────── 기구 배치: 동선을 직접 짬 ───────── */
const LAY = { // 기준 자리, 돌릴 수 있는 방향, 기구 기준 좌표: 차지하는 네모·부딪히는 네모·하는 자리·나오는 자리
  dead: { home: [-4.6, 1.3, 0], turns: [0, 1, 2, 3], foot: [-1.35, 1.35, -.8, .8], hit: [-1.25, 1.25, 0, .42], at: [0, -.4], out: [0, -.75], tag: [0, 1.75, .2] },
  box: { home: [3.2, .7, 1], turns: [0, 1, 3], foot: [-.55, .55, -.55, 1.65], hit: [-.5, .5, .72, 1.58], at: [0, .2], out: [0, -.2], tag: [0, 1.75, BZ] },
  row: { home: [0, 4.3, 1], turns: [0, 1, 2, 3], foot: [-.36, .36, -1.15, 1.55], hit: [-.3, .3, -1.15, 1.55], at: [0, -.2], out: [.85, -.3], tag: [0, 1.75, .2] },
  wall: { home: ['b', 6.2], foot: [-.6, .6, -.75, 1.34], at: [0, -.15], out: [0, -.65], tag: [0, 2.5, .2] },
};
const NOWALL = { // 월볼을 못 붙이는 벽: b = 뒷벽(x), l = 왼쪽 벽(z)
  b: [[-9, -2.25, '철봉'], [-2.1, -.3, '창문'], [-.2, 3.6, '칠판'], [7.15, 9, '창문']],
  l: [[-7, -3.95, '케틀벨'], [-1.95, 3.95, '셔터문'], [5.85, 7, '줄넘기']],
};
const HOME = {}, layNow = {}, LNAME = { ...TITLE, dead: '바벨' };
const turned = (g, x, z) => { const c = Math.round(Math.cos(g.rotation.y)), n = Math.round(Math.sin(g.rotation.y)); return [g.position.x + x * c + z * n, g.position.z - x * n + z * c]; };
const rect = (g, [a, b, c, d]) => { const [x0, z0] = turned(g, a, c), [x1, z1] = turned(g, b, d); return [Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]; };
const gOf = k => PLAY.find(p => p.k === k).g, foot = k => rect(gOf(k), LAY[k].foot);
for (const k in LAY) if (LAY[k].hit) { LAY[k].solid = [0, 0, 0, 0, LNAME[k]]; LAY[k].solid.mine = true; solid.push(LAY[k].solid); }
const put = (k, v) => {
  const L = LAY[k], w = PLAY.find(p => p.k === k), g = w.g; layNow[k] = v;
  if (k === 'wall') { const [side, t] = v; g.position.set(side === 'b' ? t : -7.65, 0, side === 'b' ? -5.65 : t); g.rotation.y = side === 'b' ? PI : -PI / 2; }
  else { g.rotation.y = v[2] * PI / 2; g.position.set(v[0], 0, v[1]); // 벽 밖으로 나가면 안쪽으로 당김
    const [a, b, c, d] = foot(k); g.position.x += Math.max(0, -8.75 - a) - Math.max(0, b - 8.8); g.position.z += Math.max(0, -6.8 - c) - Math.max(0, d - 6.8); layNow[k] = [g.position.x, g.position.z, v[2]]; }
  g.updateMatrixWorld(true); w.at.splice(0, 2, ...turned(g, ...L.at)); w.out.splice(0, 2, ...turned(g, ...L.out)); if (L.solid) L.solid.splice(0, 4, ...rect(g, L.hit));
  const s = SPOTS.find(s => s.w === w); s.tag.copy(world(g, ...L.tag));
};
const clash = k => { // 못 두는 까닭, 없으면 ''
  if (k === 'wall') { const [side, t] = layNow.wall; for (const [a, b, n] of NOWALL[side]) if (t + .5 > a && t - .5 < b) return n + ' 자리에는 월볼을 붙일 수 없어요'; }
  const [a, b, c, d] = foot(k), over = ([e, f, g, h]) => a < f && b > e && c < h && d > g;
  for (const o in LAY) if (o !== k && over(foot(o))) return LNAME[o] + ' 자리와 겹쳐요';
  for (const o of solid) if (!o.mine && over(o)) return o[4] + ' 자리와 겹쳐요';
  return '';
};
const layHome = () => { for (const k in LAY) put(k, LAY[k].home.slice()); };
layHome(); for (const w of PLAY) HOME[w.k] = { at: w.at.slice(), out: w.out.slice() };
try { for (const k in save.lay) if (LAY[k]) put(k, save.lay[k]); if (Object.keys(LAY).some(k => clash(k) || !gOf(k).position.toArray().every(Number.isFinite))) layHome(); } catch (e) { layHome(); }
const pads = {}; for (const k in LAY) { const m = pads[k] = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: .45, depthWrite: false })); m.rotation.x = -PI / 2; m.visible = false; scene.add(m); }
const bans = new T.Group(); scene.add(bans); bans.visible = false;
for (const side in NOWALL) for (const [a, b] of NOWALL[side]) { const m = new T.Mesh(new T.PlaneGeometry(b - a, 3.9), new T.MeshBasicMaterial({ color: C.red, transparent: true, opacity: .4, depthWrite: false, side: T.DoubleSide })); side === 'b' ? m.position.set((a + b) / 2, 1.96, -6.75) : (m.position.set(-8.7, 1.96, (a + b) / 2), m.rotation.y = PI / 2); bans.add(m); }
let sel = null, grab = null, back = null, fromCard = false;
const ray = new T.Raycaster(), hitP = V(), PLANE = { f: new T.Plane(V(0, 1, 0), 0), b: new T.Plane(V(0, 0, 1), 7), l: new T.Plane(V(1, 0, 0), 9) };
const pick = e => { // 화면 위치 → 바닥 또는 벽의 자리
  ray.setFromCamera({ x: e.clientX / W * 2 - 1, y: 1 - e.clientY / Hh * 2 }, cam); if (!ray.ray.intersectPlane(PLANE.f, hitP)) return null;
  if (hitP.z < -7 || hitP.x < -9) for (const s of ['b', 'l']) { const q = ray.ray.intersectPlane(PLANE[s], V()); if (q && q.y >= 0 && q.y < 5.2 && q.x > -9.1 && q.z > -7.1) return [q.x, q.z]; }
  return [clamp(hitP.x, -9, 9), clamp(hitP.z, -7, 7)];
};
const layPads = () => { for (const k in pads) { const m = pads[k], [a, b, c, d] = foot(k); m.visible = mode === 'edit'; m.position.set((a + b) / 2, .09, (c + d) / 2); m.scale.set(b - a, d - c, 1); m.material.color.set(k !== sel ? '#ffffff' : clash(k) ? C.red : '#3fce69'); m.material.opacity = k === sel ? .6 : .28; } bans.visible = mode === 'edit' && sel === 'wall'; };
const layText = t => { setText('layhint', t || (sel === 'wall' ? '월볼은 벽에 붙어요. 빨간 벽에는 둘 수 없어요.' : sel ? LNAME[sel] + ': 끌어서 옮기고, 돌리기로 방향을 바꿔요.' : '기구를 끌어서 옮겨요.')); $('turn').disabled = !sel || sel === 'wall'; layPads(); };
const layDown = e => { const p = pick(e); if (!p) return; let b = null, bd = 1.3; for (const k in LAY) { const [x0, x1, z0, z1] = foot(k), d = Math.hypot(Math.max(x0 - p[0], 0, p[0] - x1), Math.max(z0 - p[1], 0, p[1] - z1)); if (d < bd) { bd = d; b = k; } }
  sel = b; if (b) { back = layNow[b].slice(); grab = b === 'wall' ? [0, 0] : [layNow[b][0] - p[0], layNow[b][1] - p[1]]; } layText(); };
const layMove = e => { if (!grab) return; const p = pick(e); if (!p) return; const r = v => Math.round(v * 10) / 10;
  if (sel === 'wall') put('wall', p[0] + 9 < p[1] + 7 ? ['l', r(clamp(p[1], -6.3, 6.3))] : ['b', r(clamp(p[0], -8.3, 8.3))]); else put(sel, [r(p[0] + grab[0]), r(p[1] + grab[1]), layNow[sel][2]]);
  layText(clash(sel)); };
const layUp = () => { if (!grab) return; grab = null; const why = clash(sel); if (why) { put(sel, back); layText(why + '. 원래 자리로 돌려놨어요.'); } else { save.lay[sel] = layNow[sel].slice(); store(); layText(); } };
const layTurn = () => { if (!sel || sel === 'wall' || grab) return; const L = LAY[sel], was = layNow[sel].slice(); let i = L.turns.indexOf(was[2]);
  for (let n = 1; n < L.turns.length; n++) { put(sel, [was[0], was[1], L.turns[(i + n) % L.turns.length]]); if (!clash(sel)) { save.lay[sel] = layNow[sel].slice(); store(); layText(); return; } }
  put(sel, was); layText('여기서는 돌릴 자리가 없어요. 넓은 데로 옮겨 보세요.'); };
const layOpen = card => { fromCard = card; mode = 'edit'; sel = null; near = null; ui(); layText(); for (const s of SPOTS) if (s.w) { s.el.textContent = s.name; s.el.className = ''; } };
const layDone = () => { layUp(); mode = 'walk'; sel = null; layPads(); retag(); if (fromCard) wodCard(); else ui(); };

const ring = new T.Mesh(new T.RingGeometry(.42, .5, 40), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9 })); ring.rotation.x = -PI / 2; ring.position.y = .075; ring.visible = false; scene.add(ring);
let mode = 'start';
let blink = 2, shut = false;
const eyesShut = b => { shut = b; };

/* ───────── 와드: 열린 기구 안에서 매번 새로 뽑고, 제한 시간 안에 깨면 다음 기구가 열림 ───────── */
const ORDER = ['dead', 'box', 'clean', 'wall', 'row', 'snatch'], UNIT = { dead: ' kg', clean: ' kg', snatch: ' kg', wall: ' kg', box: ' cm' };
const openCount = (lv = save.wod.lv) => Math.min(ORDER.length, 2 + lv);
const isOpen = k => ORDER.indexOf(k) < openCount();
const task = () => wod.moves[wod.i % wod.moves.length], roundNo = () => Math.floor(wod.i / wod.moves.length);
const ends = () => wod.i % wod.moves.length === wod.moves.length - 1; // 라운드의 마지막 운동인지
const blocked = s => !!s.soon || (wod ? wod.cd > 0 || wod.rest || !is(s, task().k) : s.w !== boardSpot && !isOpen(s.w.k));
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), by = (v, s) => Math.round(v / s) * s;
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const amount = t => (t.w ? t.w + UNIT[t.k] + ' × ' : '') + t.n + (t.k === 'row' ? ' m' : '개');
// 실수 없이 했을 때 걸리는 시간(초). 제한 시간의 바탕
const ideal = t => {
  if (t.k === 'dead') { const k = heavyAt('dead', t.w); return t.n * (mix(1.15, 2, k) + 1.05); }
  if (t.k === 'clean' || t.k === 'snatch') { const k = heavyAt(t.k, t.w); return t.n * ((t.k === 'clean' ? mix(1.15, 1.45, k) : mix(1.45, 1.9, k)) + 1.5 + .3 * k); }
  if (t.k === 'box') { const lo = boxTop(t.w) + .3; return t.n * ((lo - .1) / 2.05 / .85 + .5 + lo * .13 + .75); }
  return t.k === 'wall' ? t.n * 2 : 1.5 + t.n / 10;
};
// 한 라운드에 걸리는 시간: 운동 + 다음 기구까지 걷기
const roundTime = moves => moves.reduce((sum, m, i) => { const a = HOME[moves[(i || moves.length) - 1].k].out, b = HOME[m.k].at; return sum + ideal(m) + Math.hypot(b[0] - a[0], b[1] - a[1]) / 4.1 + 1; }, 0);
const TYPE = { time: 'For Time', amrap: 'AMRAP', emom: 'EMOM' };
/* time : 정해진 라운드를 제한 시간 안에 끝내기
   amrap: 정해진 시간 동안 계속 돌기, 목표 라운드를 넘기면 성공
   emom : 1분마다 정해진 양을 끝내고 남은 시간은 휴식, 한 번이라도 못 끝내면 실패 */
const MOST = 5, MOSTROW = 150; // 한 운동을 한 번에 가장 많이 하는 양
const makeWod = (lv, type = 'time') => {
  const open = ORDER.slice(0, openCount(lv)), fresh = lv > 0 && lv <= ORDER.length - 2 ? open[open.length - 1] : null; // 막 열린 기구는 꼭 넣음
  const rounds = type === 'amrap' ? rnd(3, 4) : type === 'emom' ? (lv < 3 ? 2 : 3) : 2 + (lv > 1 ? rnd(0, 1) : 0) + (lv > 5 ? 1 : 0);
  const size = Math.min(open.length, lv === 0 ? 2 : type === 'time' && rounds > 3 ? 2 : rnd(2, 3) + (type === 'emom' && lv > 2 ? 1 : 0));
  let pick = open.slice().sort(() => Math.random() - .5); if (fresh) pick = [fresh, ...pick.filter(k => k !== fresh)];
  let bars = 0; pick = pick.filter(k => !BARS.includes(k) || ++bars < 3).slice(0, size); for (let i = pick.length; i > 1;) { const j = Math.floor(Math.random() * i--); [pick[i], pick[j]] = [pick[j], pick[i]]; }
  const slack = Math.max(1.12, 1.16 - lv * .02 + (lv > 2 ? .08 : 0) + (type === 'time' && lv > 1 ? .1 : 0)), N = (a, b) => rnd(a, b);
  const moves = pick.map(k => k === 'dead' ? { k, n: N(3, MOST), w: by(Math.min(170, 70 + lv * 12 + rnd(-1, 2) * 10), 10) }
    : k === 'clean' ? { k, n: N(3, 5), w: by(Math.min(130, 45 + lv * 8 + rnd(0, 2) * 10), 10) } : k === 'snatch' ? { k, n: N(2, 4), w: by(Math.min(100, 16 + lv * 6 + rnd(0, 2) * 10), 10) }
    : k === 'box' ? { k, n: N(3, MOST), w: by(Math.min(105, 55 + lv * 5 + rnd(0, 3) * 5), 5) }
    : k === 'wall' ? { k, n: N(4, MOST), w: lv < 3 ? 6 : lv < 7 ? [6, 9][rnd(0, 1)] : [9, 12][rnd(0, 1)] } : { k, n: rnd(8, 15) * 10 });
  let cap;
  if (type === 'emom') { // 1분이 빠듯하게 차도록 개수를 맞춤
    const goal = 60 / (slack + .16), unit = m => m.k === 'row' ? 10 : 1, most = m => m.k === 'row' ? MOSTROW : MOST;
    const fitMinute = () => { for (let i = 0; i < 80; i++) { const t = roundTime(moves), m = moves[i % moves.length], add = ideal({ ...m, n: m.n + unit(m) }) - ideal(m); if (t + add <= goal && m.n < most(m)) m.n += unit(m); else if (t > goal && m.n > 2 * unit(m)) m.n -= unit(m); } };
    fitMinute(); if (moves.length === 2 && roundTime(moves) < goal * .85) { moves.push(...moves.map(m => ({ ...m, n: m.k === 'row' ? 60 : 2 }))); fitMinute(); } // 두 종목뿐이면 번갈아 두 번
    cap = 60;
  } else cap = roundTime(moves) * rounds * slack;
  if (type === 'amrap') cap = Math.ceil(cap / 5) * 5;
  return { type, moves, rounds, cap: Math.ceil(cap), i: 0, done: 0, min: 0, rest: false, cd: 3.4, pend: 0, left: 0 };
};
const sig = w => w.type + w.rounds + w.moves.map(m => m.k + m.n + '/' + m.w).join();
let nextWod = null, lastSig = '', cardGo = null;
let lastType = '';
const freshWod = () => { const types = ['time', 'amrap', 'emom'].filter(t => t !== lastType); lastType = lastType ? types[rnd(0, 1)] : 'time'; do nextWod = makeWod(save.wod.lv, lastType); while (sig(nextWod) === lastSig); lastSig = sig(nextWod); };
const fillList = (id, items) => $(id).replaceChildren(...items.map(([a, b, c]) => { const li = document.createElement('li'); if (c) li.className = c; for (const t of [a, b]) { const s = document.createElement('span'); s.textContent = t + (id === 'wlist' ? ' ' : ''); li.append(s); } return li; }));
const card = (title, note, rows, capName, cap, gift, go, free, fn) => {
  setText('ctitle', title); setText('cnote', note); $('cnote').hidden = !note; fillList('clist', rows); $('clist').hidden = !rows.length; setText('capname', capName); setText('captime', cap); setText('gift', gift); setText('cgo', go); setText('cfree', free); cardGo = fn;
  mode = 'card'; near = null; ui(); $('cgo').focus({ preventScroll: true });
};
const wodCard = () => {
  if (!nextWod) freshWod(); const w = nextWod, next = ORDER[openCount()];
  const how = { time: w.rounds > 1 ? '순서대로 ' + w.rounds + '라운드를 제한 시간 안에 끝내요.' : '순서대로 제한 시간 안에 끝내요.', amrap: '시간이 끝날 때까지 계속 돌아요. 목표는 ' + w.rounds + '라운드예요.', emom: '1분마다 아래를 끝내요. 남는 시간은 쉬어요.' }[w.type];
  card(TYPE[w.type], '와드 ' + (save.wod.lv + 1) + '. ' + how, w.moves.map(m => [TITLE[m.k], amount(m)]), { time: '제한 시간', amrap: '운동 시간', emom: '총 시간' }[w.type], mmss(w.type === 'emom' ? w.rounds * 60 : w.cap),
    '목표를 채우면 ' + (next ? TITLE[next] + '이 열려요' : '다음 와드로 넘어가요'), '시작', '먼저 연습할게요', startWod);
};
const startWod = () => {
  wod = nextWod; nextWod = null; wod.left = wod.cap; wod.keep = { ...save.set }; pos.set(.6, 0, -1.6); yaw = .5; mode = 'walk'; Object.assign(vit, { hr: HR0, grip: 100, gas: false, slip: false }); lieK = 0; arm(); ui(); wodHud();
};
const arm = () => { const t = task(); if (BARS.includes(t.k)) load(t.w); if (t.k === 'box') pile(t.w); if (t.w) save.set[t.k] = t.w; retag(); };
const wodHud = () => {
  if (!wod) return; const at = wod.i % wod.moves.length, r = roundNo();
  setText('wround', TYPE[wod.type] + (wod.type === 'time' ? (wod.rounds > 1 ? ' · ' + (r + 1) + '/' + wod.rounds + '라운드' : '') : wod.type === 'amrap' ? ' · 목표 ' + r + '/' + wod.rounds + '라운드' : ' · ' + (wod.min + 1) + '/' + wod.rounds + '분째' + (wod.rest ? ' 휴식' : '')));
  fillList('wlist', wod.moves.map((m, i) => [TITLE[m.k], amount(m), wod.rest || i < at ? 'ok' : i === at ? 'on' : '']));
  setText('giveup', met() ? '끝내기' : '포기');
};
const met = () => wod && wod.type === 'amrap' && roundNo() >= wod.rounds;
const count = n => { if (!wod || wod.pend || wod.rest) return; wod.done += n; if (wod.done >= task().n) { wod.pend = .55; wod.last = wod.type !== 'amrap' && ends() && (wod.type === 'time' ? roundNo() : wod.min) === wod.rounds - 1; if (wod.type === 'emom' && ends()) wod.rest = true; } };
// 한 운동을 마침 → 다음 운동, 또는 휴식
const advance = () => {
  const full = ends(); wod.pend = 0; wod.i++; wod.done = 0; if (mode === 'work') leave(); arm(); wodHud(); ui();
  if (wod.rest) say('휴식!'); else if (full && wod.type === 'amrap') say(roundNo() === wod.rounds ? '목표 달성! 더 해봐요' : roundNo() + '라운드 완료', roundNo() === wod.rounds); else say('다음: ' + TITLE[task().k]);
};
const score = w => Math.floor(w.i / w.moves.length) + '라운드' + (w.i % w.moves.length ? ' + 운동 ' + w.i % w.moves.length + '개' : '');
const endWod = () => { const w = wod; if (mode === 'work') leave(); wod = null; Object.assign(save.set, w.keep); store(); load(save.set[save.set.lift]); pile(save.set.box); retag(); return w; };
const winWod = () => {
  const before = openCount(), w = endWod(); save.wod.lv++; store(); board.redo(); retag();
  const got = openCount() > before ? ORDER[openCount() - 1] : null; puff(me.position.clone().add(V(0, 2.1, 0)), 60, PARTY, { up: 5, out: 3, size: .11, life: 1.7 });
  const [n, v, g] = { time: ['걸린 시간', fmtTime(w.cap - w.left), w.left.toFixed(1) + '초 남기고 성공'], amrap: ['내 기록', score(w), '목표 ' + w.rounds + '라운드 달성'], emom: ['버틴 시간', w.rounds + '분', w.rounds + '분 모두 성공'] }[w.type];
  card(TYPE[w.type] + ' 성공!', got ? '새 기구를 쓸 수 있어요.' : '더 어려운 와드가 기다려요.', [], n, v, got ? TITLE[got] + ' 열림' : g, '다음 와드', got ? TITLE[got] + ' 연습하기' : '자유롭게 놀기', wodCard);
};
const loseWod = why => {
  const w = wod, at = w.i % w.moves.length, lines = [];
  if (w.type === 'amrap') lines.push(['목표', w.rounds + '라운드'], ['내 기록', score(w)]);
  else w.moves.slice(at).forEach((t, i) => lines.push([TITLE[t.k], i ? amount(t) : Math.ceil(t.n - w.done) + (t.k === 'row' ? ' m' : '개') + ' 남음']));
  const note = w.type === 'amrap' ? '목표를 못 채워서 실패예요.' : w.type === 'emom' ? w.min + 1 + '분째에 못 끝낸 운동이에요.' : (w.rounds > 1 ? roundNo() + 1 + '라운드에 ' : '') + '못 끝낸 운동이에요.';
  endWod(); card(why, note, lines, w.type === 'emom' ? '1분마다' : '제한 시간', mmss(w.cap), openCount() < ORDER.length ? TITLE[ORDER[openCount()]] + '은 아직 잠겨 있어요' : '와드는 새로 바뀌어요', '새 와드 도전', '연습할게요', wodCard);
};
let showVit = false;
const vitTick = dt => {
  recover(dt); const on = mode === 'work' || vit.hr > 100 || vit.grip < 95; if (on !== showVit) { showVit = on; ui(); }
  const hr = Math.round(vit.hr), z = vit.gas || hr > 175 ? 3 : hr > 150 ? 2 : 1;
  setText('hrn', String(hr)); setText('gpn', String(Math.round(vit.grip))); $('hrb').style.width = (vit.hr - 60) / 1.3 + '%'; $('gpb').style.width = vit.grip + '%';
  $('hrb').className = 'z' + z; $('gpb').className = vit.slip || vit.grip < 20 ? 'z3' : vit.grip < 40 ? 'z2' : 'z1';
  setText('hrt', vit.gas ? '뻗음' : '심박수'); setText('gpt', vit.slip ? '손 풀림' : '악력');
  $('act').classList.toggle('off', mode === 'work' && !!stuck(work.k) && st.ph !== 'done');
  M.skin.color.set(LOOK.skin[save.look.skin] || LOOK.skin[0]).lerp(HOT, .32 * clamp((vit.hr - 150) / 35));
  if (Math.random() < dt * 5 * clamp((vit.hr - 150) / 40) && mode !== 'edit') puff(me.position.clone().add(V(0, 1.9, 0)), 1, ['#bfe4f5'], { up: 1.3, out: .9, size: .045, life: .5 });
};
const HOT = new T.Color('#e5452f');
const wodTick = dt => {
  if (!wod) return;
  if (wod.cd > 0) { const a = Math.ceil(wod.cd - .4); wod.cd -= dt; const b = Math.ceil(wod.cd - .4); if (b !== a || !wod.said) { wod.said = 1; say(b > 0 ? String(b) : '시작!', b <= 0); } if (wod.cd <= .4) { wod.cd = 0; retag(); } }
  else if (!(wod.pend && wod.last)) wod.left -= dt; // 마지막 개수를 채운 순간 시계가 멈춤
  setText('wtime', mmss(wod.left)); $('wod').classList.toggle('hurry', wod.left < 10 && !wod.rest);
  if (wod.pend) { wod.pend -= dt; if (wod.pend <= 0) { if (wod.last) { wod.pend = 0; return winWod(); } advance(); } if (wod.left > 0 || wod.last) return; }
  if (wod.left > 0) return;
  if (wod.type === 'emom' && wod.rest) { if (wod.pend) advance(); wod.min++; wod.left += 60; wod.rest = false; retag(); wodHud(); ui(); say(wod.min + 1 + '분째!'); }
  else if (wod.type === 'amrap') { if (wod.pend) { wod.i++; wod.done = 0; wod.pend = 0; } met() ? winWod() : loseWod('시간 끝!'); }
  else loseWod('시간 끝!');
};
const retag = () => { for (const s of SPOTS) { const cur = wod && is(s, task().k), lock = !s.soon && s.w !== boardSpot && !isOpen(s.w.k);
  s.base = s.soon ? s.name + ' · 준비 중' : cur ? (wod.rest ? '다음 ' : '') + TITLE[task().k] + ' ' + amount(task()) : wod && s.w !== boardSpot && !lock ? s.name + ' · 지금 차례 아님' : lock ? s.name + ' · 와드 ' + (ORDER.indexOf(s.w.k) - openCount() + 1) + '개 깨면 열려요' : s.name;
  s.el.textContent = s.base; s.el.className = cur ? 'now' : s.soon || lock || wod ? 'soon' : ''; } };

/* ───────── 걷기·모드 ───────── */
let near = null, nearOk = false, phase = 0, moved = 0, yaw = .55;
const pos = V(.6, 0, -1.6), dir = { x: 0, z: 0 }, keys = {};
const actLabel = t => { const a = $('act'); a.textContent = t; const s = document.createElement('small'); s.textContent = '스페이스바'; a.append(s); };
const HINT = matchMedia('(hover:none)').matches ? '화면을 끌어서 걸어요. 기구 앞에 가면 버튼이 나와요.' : '방향키나 WASD로 걸어요. 기구 앞에 가면 버튼이 나와요.';
const ui = () => {
  const w = mode === 'walk', x = mode === 'work', b = mode === 'board';
  $('start').hidden = mode !== 'start'; $('top').hidden = mode === 'start' || mode === 'edit'; $('lay').hidden = mode !== 'edit'; $('dress').hidden = $('wbtn').hidden = $('lbtn').hidden = !w || !!wod; $('giveup').hidden = !w || !wod; $('wod').hidden = !(wod || showVit) || mode === 'start' || mode === 'edit' || mode === 'card' || mode === 'board'; $('wtime').hidden = $('wround').hidden = $('wlist').hidden = !wod; document.body.classList.toggle('inwod', !!wod); $('wod').classList.toggle('small', x); $('veil').hidden = mode !== 'card'; $('quit').hidden = !(x || b); $('quit').textContent = b ? '돌아가기' : '그만하기';
  $('work').hidden = !x; $('clay').hidden = cardGo !== startWod; $('hint').hidden = !(w && !wod && !showVit && moved < 6); setText('hint', HINT); if (!x) gauge('');
  $('act').hidden = !(x || (w && near && !blocked(near))); $('act').classList.remove('down'); const two = x && !!work.press2; $('act2').hidden = !two; $('work').classList.toggle('two', two);
};
const enter = s => {
  if (s.w === boardSpot) { mode = 'board'; ui(); return; }
  const k = wod ? task().k : s.w === dead && isOpen(save.set.lift) ? save.set.lift : s.w.k; begin(PLAY.find(p => p.k === k)); };
const begin = w => {
  work = w; mode = 'work'; near = null; held = false; st = {}; if (BARS.includes(w.k)) load(save.set[w.k]);
  setText('wname', work.name); setText('wtip', work.tip); $('less').hidden = $('more').hidden = !work.step || !!wod; actLabel(work.btn);
  $('tabs').hidden = !!wod || !BARS.includes(work.k); [...$('tabs').children].forEach((b, i) => { const k = BARS[i], o = isOpen(k); b.disabled = !o; b.setAttribute('aria-pressed', k === work.k); b.textContent = TITLE[k].replace('리프트', '') + (o ? '' : ' 잠김'); });
  ui(); work.start(); showVal();
};
BARS.forEach(k => { const b = document.createElement('button'); b.onclick = () => { b.blur(); if (work.k === k || st.ph !== 'ready') return; work.stop(); save.set.lift = k; store(); begin(PLAY.find(p => p.k === k)); }; $('tabs').append(b); });
const leave = () => {
  if (mode === 'work') { work.stop(); pos.set(work.out[0], 0, work.out[1]); yaw = work.g.rotation.y; work = null; eyesShut(false); }
  held = false; near = null; mode = 'walk'; ui();
};
const denied = () => { const why = mode === 'work' && stuck(work.k); if (why && st.ph !== 'done') say(why); return !!why && st.ph !== 'done'; };
const press = () => { if (held && !(work && work.mash)) return; held = true; $('act').classList.add('down');
  if (mode === 'walk' && near && !blocked(near)) { enter(near); held = false; } else if (mode === 'work' && !(wod && wod.pend) && !denied()) work.press(); };
const release = () => { if (!held) return; held = false; $('act').classList.remove('down'); if (mode === 'work') work.release(); };

const press2 = () => { if (mode === 'work' && work.press2 && !(wod && wod.pend)) work.press2(); };

const CAMD = V(.5, .66, .82).normalize(), FWD = V(-CAMD.x, 0, -CAMD.z).normalize(), RGT = V(-FWD.z, 0, FWD.x);
const stroll = dt => {
  let sx = dir.x + (keys.r ? 1 : 0) - (keys.l ? 1 : 0), sy = -dir.z + (keys.u ? 1 : 0) - (keys.d ? 1 : 0); if (wod && wod.cd > 0 || lieK > .2 || vit.gas) sx = sy = 0; const m = Math.hypot(sx, sy), k = Math.min(1, m);
  if (k > .12) {
    sx /= m; sy /= m; const vx = RGT.x * sx + FWD.x * sy, vz = RGT.z * sx + FWD.z * sy, sp = 4.6 * k * dt; pos.x += vx * sp; pos.z += vz * sp;
    const want = Math.atan2(vx, vz); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 12); phase += dt * 10.5 * (.5 + k * .5);
    const was = moved; moved += sp; if (was < 6 && moved >= 6) ui();
    setPose(walk(phase, k), Math.min(1, dt * 18));
  } else setPose(stand(clockT), Math.min(1, dt * 10));
  const R = .32;
  for (const [a, b, c, d] of solid) { const x0 = a - R, x1 = b + R, z0 = c - R, z1 = d + R; if (pos.x > x0 && pos.x < x1 && pos.z > z0 && pos.z < z1) { const e = [pos.x - x0, x1 - pos.x, pos.z - z0, z1 - pos.z], i = e.indexOf(Math.min(...e)); if (i === 0) pos.x = x0; else if (i === 1) pos.x = x1; else if (i === 2) pos.z = z0; else pos.z = z1; } }
  pos.x = clamp(pos.x, -8.55, 8.6); pos.z = clamp(pos.z, -6.5, 6.6);
  me.position.set(pos.x, 0, pos.z); me.rotation.y = yaw;
  let best = null, bd = 9; for (const s of SPOTS) { const d = Math.hypot(pos.x - s.at[0], pos.z - s.at[1]) / s.r; if (d < 1 && d < bd) { bd = d; best = s; } }
  const can = !!best && !blocked(best); if (best !== near || can !== nearOk) { near = best; nearOk = can; if (can) actLabel(near.btn); ui(); }
};

/* ───────── 카메라 ───────── */
let W = 1, Hh = 1; const look = V(.6, 1, -1.6), eye = V(), aim = V(), off = { x: 0, y: 0 }; let dist = 6;
const resize = () => { W = innerWidth; Hh = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, Hh, false); cam.aspect = W / Hh; };
addEventListener('resize', resize); resize();
const camera = (dt, snap) => {
  const as = W / Hh, tall = as < 1, wide = Math.max(1, (1 / as) ** .62); let d = 14.5 * wide, ox = 0, oy = 0; const V0 = CAMD;
  if (mode === 'start') { aim.set(pos.x, 1.08, pos.z); d = tall ? Math.max(8, 2.7 / (2 * Math.tan(PI / 12) * (1 - $('start').offsetHeight / Hh))) : 6.8; if (tall) oy = $('start').offsetHeight / 2; else ox = -$('start').offsetWidth / 2; }
  else if (mode === 'work') { aim.copy(world(work.g, ...work.look)); d = work.dist * (tall ? wide * 1.05 : Math.max(1, 560 / Hh)); oy = tall ? Hh * (work.press2 ? (wod ? .09 : .17) : .05) : 0; ox = tall ? W * .07 : work.press2 ? -W * .07 : 0; if (tall && work.press2) d *= 1.1; }
  else if (mode === 'edit') { aim.set(0, .6, tall ? -.5 : -.3); d = tall ? Math.max(18.5 / (.536 * as), 46) : Math.max(23 / (.536 * as), 36); oy = Hh * (tall ? .07 : .11); }
  else if (mode === 'board') { aim.copy(boardSpot.view[0]); d = Math.max(6.2, 4.4 / (2 * Math.tan(PI / 12) * as)); }
  else aim.set(clamp(pos.x, -6.5, 6), .8, clamp(pos.z, -4.5, 5));
  const k = snap ? 1 : 1 - Math.exp(-dt * 5.5); look.lerp(aim, k); dist = mix(dist, d, k); off.x = mix(off.x, ox, k); off.y = mix(off.y, oy, k);
  eye.lerp(mode === 'board' ? tv.set(0, .06, 1).normalize() : mode === 'start' ? tv.set(.42, .22, .9).normalize() : mode === 'edit' ? (tall ? tv.set(.72, 1, .1) : tv.set(.16, 1, .72)).normalize() : V0, snap ? 1 : k); cam.position.copy(look).addScaledVector(eye, dist);
  if (shake > .002 && !calm) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; } shake *= Math.exp(-dt * 9);
  cam.lookAt(look); cam.setViewOffset(W, Hh, off.x, off.y, W, Hh);
};
const setText2 = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const tags = () => { for (const s of SPOTS) { const on = mode === 'edit' ? s.w && s.w !== boardSpot : mode === 'walk' && (near === s || (wod ? is(s, task().k) : !s.soon)); s.el.hidden = !on; if (!on) continue; tv.copy(s.tag).project(cam); let x = (tv.x * .5 + .5) * W, y = (-tv.y * .5 + .5) * Hh;
  if (mode === 'walk' && wod && is(s, task().k)) { const hw = s.el.offsetWidth / 2 + 22, X = clamp(x, hw, W - hw), Y = clamp(y, 30, Hh - 170), ax = x - X, ay = y - Y; x = X; y = Y; setText2(s.el, Math.abs(ax) + Math.abs(ay) < 1 ? s.base : Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? '← ' + s.base : s.base + ' →') : (ay < 0 ? '↑ ' : '↓ ') + s.base); }
  s.el.hidden = x < -60 || x > W + 60 || y < -30 || y > Hh + 30; s.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; } };

/* ───────── 입력 ───────── */
const KEYS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
addEventListener('keydown', e => {
  if (mode === 'start' || mode === 'card') return;
  if (mode === 'edit') { if (e.code === 'KeyR') layTurn(); if (e.code === 'Escape') layDone(); return; }
  if (KEYS[e.code]) { keys[KEYS[e.code]] = 1; e.preventDefault(); }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); }
  if (/Enter$/.test(e.code) && mode === 'work' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); if (!e.repeat) press2(); }
  if (e.code === 'Escape' && mode !== 'walk') leave();
});
addEventListener('keyup', e => { if (KEYS[e.code]) keys[KEYS[e.code]] = 0; if (e.code === 'Space' && mode !== 'start' && mode !== 'card') { e.preventDefault(); release(); } });
const letGo = () => { for (const k in keys) keys[k] = 0; release(); dir.x = dir.z = 0; $('stick').hidden = true; sid = null; };
addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => document.hidden && letGo());
addEventListener('contextmenu', e => e.preventDefault());
let sid = null, ox = 0, oy = 0; const cv = $('view');
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (mode === 'edit') { layDown(e); return; } if (mode === 'work') { press(); return; } if (mode !== 'walk' || sid !== null) return; sid = e.pointerId; ox = e.clientX; oy = e.clientY; const s = $('stick'); s.style.left = ox + 'px'; s.style.top = oy + 'px'; s.firstElementChild.style.transform = ''; s.hidden = false; });
cv.addEventListener('pointermove', e => { if (mode === 'edit') return layMove(e); if (e.pointerId !== sid) return; let x = (e.clientX - ox) / 48, y = (e.clientY - oy) / 48; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } dir.x = x; dir.z = y; $('stick').firstElementChild.style.transform = `translate(${x * 36}px,${y * 36}px)`; });
const cvUp = e => { if (mode === 'edit') return layUp(); if (e.pointerId === sid) { sid = null; dir.x = dir.z = 0; $('stick').hidden = true; } else if (mode === 'work') release(); };
cv.addEventListener('pointerup', cvUp); cv.addEventListener('pointercancel', cvUp);
$('act').addEventListener('pointerdown', e => { e.preventDefault(); $('act').setPointerCapture(e.pointerId); press(); });
$('act2').addEventListener('pointerdown', e => { e.preventDefault(); $('act2').classList.add('down'); press2(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('act2').addEventListener(t, () => $('act2').classList.remove('down'));
for (const t of ['pointerup', 'pointercancel']) $('act').addEventListener(t, release);
$('quit').onclick = () => { $('quit').blur(); leave(); };
$('dress').onclick = () => { $('dress').blur(); mode = 'start'; near = null; yaw = .5; $('enter').textContent = '다시 운동하러 가기'; ui(); };
$('less').onclick = () => { $('less').blur(); work.change(-work.step); showVal(); };
$('more').onclick = () => { $('more').blur(); work.change(work.step); showVal(); };
const COLOR = { skin: ['아주 밝은', '밝은', '중간', '짙은', '아주 짙은'], top: ['흰색', '빨강', '노랑', '초록', '파랑', '검정'], bottom: ['검정', '회색', '파랑', '보라', '주황', '베이지'] };
for (const k in LOOK) {
  const o = $('o-' + k); LOOK[k].forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; if (k === 'hair') b.textContent = v; else { b.className = 'sw'; b.style.setProperty('--c', v); b.setAttribute('aria-label', COLOR[k][i]); }
    b.onclick = () => { save.look[k] = i; store(); dress(); sel(); }; o.append(b); });
  const sel = () => [...o.children].forEach((b, i) => b.setAttribute('aria-pressed', i === save.look[k])); sel();
}
let greeted = false;
$('enter').onclick = () => { $('enter').blur(); mode = 'walk'; ui(); if (!greeted) { greeted = true; wodCard(); } };
$('wbtn').onclick = () => { $('wbtn').blur(); wodCard(); };
$('lbtn').onclick = () => { $('lbtn').blur(); layOpen(false); };
$('clay').onclick = () => { $('clay').blur(); layOpen(true); };
$('turn').onclick = layTurn; $('ldone').onclick = layDone;
$('lhome').onclick = () => { layHome(); save.lay = {}; store(); sel = null; layText('처음 자리로 돌려놨어요.'); };
$('giveup').onclick = () => { $('giveup').blur(); met() ? winWod() : loseWod('여기까지!'); };
$('cgo').onclick = () => { $('cgo').blur(); cardGo(); };
$('cfree').onclick = () => { $('cfree').blur(); mode = 'walk'; ui(); };

/* ───────── 반복 ───────── */
let last = 0;
const step = dt => {
  clockT += dt;
  wodTick(dt); vitTick(dt);
  if (mode === 'work') work.tick(dt); else if (mode === 'walk') stroll(dt); else { setPose(stand(clockT), Math.min(1, dt * 10)); if (mode === 'start') { me.position.copy(pos); me.rotation.y = yaw + Math.sin(clockT * .7) * .12; } }
  lieTick(dt); drawBody(); me.visible = mode !== 'board' && mode !== 'edit';
  blink -= dt; if (blink < 0) blink = 2 + Math.random() * 3; for (const e of eyes) e.scale.y = shut || blink < .12 ? .3 : 1.35;
  ring.visible = mode === 'walk' && !!near && !blocked(near); if (ring.visible) { ring.position.x = near.at[0]; ring.position.z = near.at[1]; ring.scale.setScalar(1 + Math.sin(clockT * 4) * .06); }
  for (const b of bits) if (b.visible) { b.life -= dt; b.v.y -= 7 * dt; b.position.addScaledVector(b.v, dt); b.rotation.x += dt * 6; b.rotation.y += dt * 4; if (b.position.y < .04) { b.position.y = .04; b.v.set(0, 0, 0); } if (b.life <= 0) b.visible = false; }
};
const loop = t => { const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; step(dt); camera(dt); tags(); renderer.render(scene, cam); requestAnimationFrame(loop); };
const boot = d => {
  if (d && d.on) { pos.set(+d.x || 0, 0, +d.z || 0); moved = 9; mode = 'walk'; greeted = true; }
  retag(); row.stop(); ui(); camera(0, true); $('enter').disabled = false; $('enter').textContent = '박스 들어가기'; requestAnimationFrame(loop);
};
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ on: mode !== 'start', x: pos.x, z: pos.z }));
hot && hot.ready ? hot.ready(boot) : boot(hot && hot.data);
if (document.fonts) Promise.all([document.fonts.load('100px "Black Han Sans"', '오픈짐'), document.fonts.load('80px "Nanum Pen Script"', '내 PR깬와드클린스내치데드리프트박스점프로잉월볼연속아직개'), document.fonts.load('700 80px "IBM Plex Sans KR"', '0:1')]).then(() => { lettering.redo(); board.redo(); clock.redo(); }, () => {});
if (location.hash === '#test') window.gym = { shotLoad() { load(save.set[work.k]); work.ready(); showVal(); }, shot(dt, draw) { step(dt); camera(dt || .001); if (draw) { tags(); renderer.render(scene, cam); } }, save, pos, get st() { return st; }, get mode() { return mode; }, get near() { return near && near.name; }, press, release, press2, vit, get held() { return held; }, stuck, step, BARS, heavyAt, solid, SPOTS, makeWod, ideal, keys, get wod() { return wod; }, task, layNow, put, clash, foot, LAY, cam, layOpen, startWith(t) { nextWod = makeWod(save.wod.lv, t); mode = 'walk'; wodCard(); }, get next() { return nextWod; }, board: boardSpot, info: () => renderer.info.render };
}
