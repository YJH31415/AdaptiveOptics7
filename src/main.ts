import './style.css';
import * as THREE from 'three';
import { StellariumAdapter, type StellariumSelection } from './astronomy/stellarium-adapter';

type Star = { name: string; spectral: string; color: string; magnitude: number; ra: string; dec: string };
const stars: Star[] = [
  { name: '베가 (Vega)', spectral: 'A0V', color: '#dce8ff', magnitude: 0.03, ra: '18h 36m 56s', dec: '+38° 47′ 01″' },
  { name: '시리우스 (Sirius)', spectral: 'A1V', color: '#dce8ff', magnitude: -1.46, ra: '06h 45m 09s', dec: '-16° 42′ 58″' },
  { name: '베텔게우스 (Betelgeuse)', spectral: 'M1-M2 Ia-ab', color: '#ffad72', magnitude: 0.42, ra: '05h 55m 10s', dec: '+07° 24′ 25″' },
  { name: '아크투루스 (Arcturus)', spectral: 'K1.5 III', color: '#ffc27e', magnitude: -0.05, ra: '14h 15m 40s', dec: '+19° 10′ 57″' },
  { name: '리겔 (Rigel)', spectral: 'B8 Ia', color: '#b9d5ff', magnitude: 0.13, ra: '05h 14m 32s', dec: '-08° 12′ 06″' }
];
const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('앱 루트 요소를 찾을 수 없습니다.');
root.innerHTML = [
'<header class="topbar"><div><div class="eyebrow">ASTRONOMY × OPTICS</div><h1>적응 광학 시뮬레이션</h1><p>대기 난류에 의한 별빛 왜곡과 적응 광학 보정</p></div><div class="status">● PC 교육용 시뮬레이션</div></header>',
'<main>',
'<section class="panel"><div class="heading"><div><small>01 / OBSERVATION</small><h2>관측 환경</h2></div></div><div class="settings"><label>관측 지역<input id="location" value="서울, 대한민국"></label><label>위도<input id="latitude" type="number" value="37.5665" step="0.0001"></label><label>경도<input id="longitude" type="number" value="126.9780" step="0.0001"></label><label>날짜와 시간<input id="datetime" type="datetime-local"></label><button id="now-button" class="secondary">현재 시간</button></div><p class="notice">현재 버전은 UI와 광학 데모입니다. Stellarium 실시간 천체 선택 및 시간 동기화는 아직 연결되지 않았습니다.</p></section>',
'<section class="panel"><div class="heading"><div><small>02 / SKY VIEW</small><h2>천체 선택</h2></div><span class="tag">데모 천체 목록</span></div><div class="sky-layout"><div class="sky"><canvas id="stellarium-canvas" aria-label="Stellarium 실제 하늘 화면"></canvas><div id="engine-status" class="engine-status">Stellarium 엔진 연결을 준비하고 있습니다…</div><span class="sky-label">STELLARIUM WEB ENGINE</span></div><div class="object"><label>대상 천체<select id="star-select"></select></label><h3 id="object-name"></h3><div id="object-meta" class="meta"></div><label>방위각 <output id="azimuth-value">180°</output><input id="azimuth" type="range" min="0" max="359" value="180"></label><label>고도각 <output id="altitude-value">45°</output><input id="altitude" type="range" min="-10" max="90" value="45"></label><label>확대 배율 <output id="zoom-value">3.0×</output><input id="zoom" type="range" min="1" max="8" value="3" step="0.5"></label><div id="visibility" class="visibility"></div></div></div></section>',
'<section class="panel"><div class="heading"><div><small>03 / IMAGE FORMATION</small><h2>광학 영상 비교</h2></div><span class="muted">동일한 표시 크기</span></div><div class="images"><article><h3>보정 전</h3><canvas id="before" width="320" height="210"></canvas><p>난류 영향 PSF 근사</p></article><article class="selected"><h3>보정 후</h3><canvas id="after" width="320" height="210"></canvas><p>잔여 오차 모델</p></article><article><h3>이상적 이미지</h3><canvas id="ideal" width="320" height="210"></canvas><p>회절 한계 기준 개념도</p></article></div><div class="metrics"><div>Strehl 전 <b id="strehl-before">—</b></div><div>Strehl 후 <b id="strehl-after">—</b></div><div>난류 <b id="strength-label">보통</b></div></div></section>',
'<section class="panel"><div class="heading"><div><small>04 / CONTROL SYSTEM</small><h2>센서 및 제어 행렬</h2></div></div><div class="matrices"><div><h3>센서 측정값</h3><pre id="sensor-matrix"></pre></div><div><h3>제어 행렬</h3><pre id="control-matrix"></pre></div><div><h3>거울 구동값</h3><pre id="mirror-matrix"></pre></div></div><p class="notice">행렬은 현재 원리 설명용 데모 값이며 실제 Shack–Hartmann 측정·보정 결과가 아닙니다.</p></section>',
'<section class="panel"><div class="heading"><div><small>05 / 3D OPTICS</small><h2>파면과 변형 거울</h2></div><span class="muted">마우스로 회전 · 휠로 확대</span></div><div class="three-grid"><div><h3>대기 난류 파면</h3><div id="wavefront" class="three-view"></div></div><div><h3>변형 거울 표면</h3><div id="mirror" class="three-view"></div></div></div></section>',
'<section class="panel"><div class="heading"><div><small>06 / SIMULATION</small><h2>시뮬레이션 제어</h2></div></div><div class="controls"><label>난류 강도 <output id="strength-value">중간 · r₀ = 0.10 m</output><input id="strength" type="range" min="1" max="3" value="2"></label><label>보정 효율 <output id="correction-value">75%</output><input id="correction" type="range" min="0" max="95" value="75"></label><label class="check"><input id="ao" type="checkbox" checked> 적응 광학 보정 활성화</label><div><button id="run" class="primary">실행</button><button id="pause" class="secondary">일시정지</button><button id="reset" class="secondary">초기화</button></div></div><p class="notice">과학적 범위: 현재는 광학 처리 흐름을 확인하는 초기 근사 데모입니다. 검증된 Kolmogorov 위상 화면, 센서 영향 행렬, 폐루프 제어, 파장별 행성 영상은 후속 단계입니다.</p></section>',
'</main><footer>AdaptiveOptics7 · Educational scientific visualization · GitHub Pages</footer>'
].join('');
const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error('필수 요소 누락: ' + id);
  return node as T;
};
const select = el<HTMLSelectElement>('star-select');
stars.forEach((s, i) => select.add(new Option(s.name, String(i))));
let chosen = stars[0], strength = 2, correction = 75, ao = true, running = true;
let selectedAltitude: number | null = null;
let adapter: StellariumAdapter;
const renderCanvas = (id: string, blur: number) => {
  const c = el<HTMLCanvasElement>(id), ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#050d19'; ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 42; i++) { ctx.fillStyle = 'rgba(170,200,240,.28)'; ctx.fillRect((i * 71 + 13) % c.width, (i * 43 + 27) % c.height, 1.5, 1.5); }
  const x = c.width / 2, y = c.height / 2, r = 5 + blur * 17;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, chosen.color); g.addColorStop(.18, 'rgba(150,190,255,.6)'); g.addColorStop(1, 'rgba(80,130,220,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = chosen.color; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
};
const renderImages = () => {
  const turbulence = [0.18, 0.38, 0.62][strength - 1];
  const residual = ao ? turbulence * (1 - correction / 100) : turbulence;
  renderCanvas('before', turbulence); renderCanvas('after', residual); renderCanvas('ideal', .025);
  el('strehl-before').textContent = Math.exp(-Math.pow(2 * Math.PI * turbulence * .16, 2)).toFixed(3);
  el('strehl-after').textContent = Math.exp(-Math.pow(2 * Math.PI * residual * .16, 2)).toFixed(3);
  el('strength-label').textContent = ['약함', '보통', '강함'][strength - 1];
};
const matrix = (rows: number[][]) => rows.map(r => r.map(v => v.toFixed(2).padStart(6)).join('  ')).join('\\n');
const renderMatrices = () => {
  const t = strength * .12, sensor = [[t, -t * .4, .08], [-t * .6, t * .8, -.05], [.04, -t * .3, t * .5]];
  const control = [[.8, -.2, .1], [-.1, .9, -.2], [.2, -.1, .7]];
  el('sensor-matrix').textContent = matrix(sensor); el('control-matrix').textContent = matrix(control);
  el('mirror-matrix').textContent = matrix(sensor.map(r => r.map(v => -v * correction / 100)));
};
const syncStellarium = () => {
  if (!adapter) return;
  const dateValue = el<HTMLInputElement>('datetime').value;
  const observationDate = dateValue ? new Date(dateValue) : new Date();
  adapter.setObserver(Number(el<HTMLInputElement>('latitude').value), Number(el<HTMLInputElement>('longitude').value), 0, observationDate);
  adapter.setView(Number(el<HTMLInputElement>('azimuth').value), Number(el<HTMLInputElement>('altitude').value), 60 / Number(el<HTMLInputElement>('zoom').value));
};
adapter = new StellariumAdapter(
  el<HTMLCanvasElement>('stellarium-canvas'),
  (selection: StellariumSelection | null) => {
    if (!selection) { selectedAltitude = null; return; }
    selectedAltitude = selection.altitude;
    chosen = { name: selection.name, spectral: selection.type, color: '#dce8ff', magnitude: selection.magnitude ?? 0, ra: selection.ra, dec: selection.dec };
    renderObject();
  },
  (message: string, ready: boolean) => {
    const status = el<HTMLDivElement>('engine-status');
    status.textContent = message;
    status.classList.toggle('ready', ready);
    if (ready) syncStellarium();
  }
);
const renderObject = () => {
  el('object-name').textContent = chosen.name;
  el('object-meta').textContent = '분광형 ' + chosen.spectral + ' · 적경 ' + chosen.ra + ' · 적위 ' + chosen.dec + ' · 등급 ' + chosen.magnitude;
  const below = selectedAltitude !== null ? selectedAltitude < 0 : Number(el<HTMLInputElement>('altitude').value) < 0;
  el('visibility').textContent = selectedAltitude === null ? (below ? '화면 중심 방향이 지평선 아래입니다.' : '하늘 화면에서 실제 천체를 선택하세요.') : (below ? '선택 천체가 지평선 아래에 있습니다. 관측 대상으로 사용할 수 없습니다.' : '실제 Stellarium 천체 선택됨 · 고도 ' + selectedAltitude.toFixed(2) + '°');
  el('visibility').classList.toggle('warning', below);
  renderImages();
};
select.addEventListener('change', () => { chosen = stars[Number(select.value)] ?? stars[0]; renderObject(); });
(['azimuth', 'altitude', 'zoom'] as const).forEach(id => el<HTMLInputElement>(id).addEventListener('input', () => {
  const value = el<HTMLInputElement>(id).value;
  el(id + '-value').textContent = id === 'zoom' ? Number(value).toFixed(1) + '×' : value + '°';
  if (id === 'altitude') renderObject();
  syncStellarium();
}));
el<HTMLInputElement>('strength').addEventListener('input', e => { strength = Number((e.target as HTMLInputElement).value); el('strength-value').textContent = ['약함 · r₀ = 0.20 m', '중간 · r₀ = 0.10 m', '강함 · r₀ = 0.05 m'][strength - 1]; renderImages(); renderMatrices(); });
el<HTMLInputElement>('correction').addEventListener('input', e => { correction = Number((e.target as HTMLInputElement).value); el('correction-value').textContent = correction + '%'; renderImages(); renderMatrices(); });
el<HTMLInputElement>('ao').addEventListener('change', e => { ao = (e.target as HTMLInputElement).checked; renderImages(); });
el('run').addEventListener('click', () => { running = true; });
el('pause').addEventListener('click', () => { running = false; });
el('reset').addEventListener('click', () => { strength = 2; correction = 75; ao = true; running = true; el<HTMLInputElement>('strength').value = '2'; el<HTMLInputElement>('correction').value = '75'; el<HTMLInputElement>('ao').checked = true; renderImages(); renderMatrices(); });
el('now-button').addEventListener('click', () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); el<HTMLInputElement>('datetime').value = d.toISOString().slice(0, 16); syncStellarium(); });
el<HTMLInputElement>('datetime').addEventListener('change', syncStellarium);
['latitude','longitude'].forEach(id => el<HTMLInputElement>(id).addEventListener('change', syncStellarium));
const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset()); el<HTMLInputElement>('datetime').value = now.toISOString().slice(0, 16);

function createSurface(containerId: string, mirror: boolean) {
  const container = el<HTMLDivElement>(containerId), scene = new THREE.Scene();
  scene.background = new THREE.Color('#071321');
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 100); camera.position.set(2.8, 3.2, 4.2);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setSize(container.clientWidth || 500, 280); container.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffffff, 1.4));
  const light = new THREE.DirectionalLight(0xffffff, 2); light.position.set(2, 4, 3); scene.add(light);
  const geometry = new THREE.PlaneGeometry(3.4, 3.4, 48, 48); geometry.rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), w = Math.sin(x * 2.3) * Math.cos(z * 2.1) * .12 + Math.sin((x + z) * 3.1) * .05;
    p.setY(i, mirror ? -w * correction / 100 : w * strength / 2);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: mirror ? '#d6b56f' : '#3e91c9', side: THREE.DoubleSide, metalness: mirror ? .6 : .1, roughness: .4 }));
  scene.add(mesh); const grid = new THREE.GridHelper(4, 16, '#35516d', '#20364c'); grid.position.y = -.35; scene.add(grid);
  let dragging = false, lastX = 0, lastY = 0;
  renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointerup', () => { dragging = false; });
  renderer.domElement.addEventListener('pointermove', e => { if (!dragging) return; mesh.rotation.y += (e.clientX - lastX) * .008; mesh.rotation.x += (e.clientY - lastY) * .008; lastX = e.clientX; lastY = e.clientY; });
  renderer.domElement.addEventListener('wheel', e => { camera.position.multiplyScalar(e.deltaY > 0 ? 1.08 : .92); camera.position.clampLength(2, 12); }, { passive: true });
  const resize = () => { const w = container.clientWidth || 500; camera.aspect = w / 280; camera.updateProjectionMatrix(); renderer.setSize(w, 280); };
  new ResizeObserver(resize).observe(container);
  const animate = () => { requestAnimationFrame(animate); if (running) mesh.rotation.y += .001; renderer.render(scene, camera); }; animate();
}
renderObject(); renderMatrices();
adapter.start();
try {
  createSurface('wavefront', false);
  createSurface('mirror', true);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  for (const id of ['wavefront', 'mirror']) {
    const panel = el<HTMLDivElement>(id);
    panel.replaceChildren();
    const notice = document.createElement('p');
    notice.style.cssText = 'padding:18px;color:#ffcf91;font-size:12px;line-height:1.6';
    notice.textContent = '이 브라우저에서 3D WebGL 화면을 초기화하지 못했습니다. 나머지 시뮬레이션은 계속 사용할 수 있습니다. 오류: ' + message;
    panel.appendChild(notice);
  }
}
root.dataset.appStarted = 'true';
