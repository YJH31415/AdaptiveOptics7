export type StellariumSelection = {
  name: string;
  type: string;
  magnitude: number | null;
  ra: string;
  dec: string;
  azimuth: number;
  altitude: number;
};

type SweObject = {
  id?: string;
  model?: string;
  designations?: () => string[];
  getInfo?: (name: string) => unknown;
};
type SweEngine = {
  core: {
    observer: { utc: number; latitude: number; longitude: number; elevation: number; yaw: number; pitch: number };
    time_speed: number;
    fov: number;
    selection?: SweObject | null;
    stars: { addDataSource: (args: {url: string}) => void };
    skycultures: { addDataSource: (args: {url: string; key: string}) => void; current_id: string };
    dsos: { addDataSource: (args: {url: string}) => void };
    planets: { addDataSource: (args: {url: string; key: string}) => void };
    milkyway: { addDataSource: (args: {url: string}) => void };
    landscapes: { addDataSource: (args: {url: string; key: string}) => void; visible: boolean; current_id: string };
    atmosphere: { visible: boolean };
    comets: { addDataSource: (args: {url: string; key: string}) => void };
    minor_planets: { addDataSource: (args: {url: string; key: string}) => void };
  };
  change: (callback: (object: unknown, attribute: string) => void) => void;
  convertFrame: (observer: unknown, from: string, to: string, vector: number[]) => number[];
  c2s: (vector: number[]) => number[];
  a2tf: (angle: number, resolution?: number) => {hours:number;minutes:number;seconds:number;fraction:number};
  a2af: (angle: number, resolution?: number) => {sign:string;degrees:number;arcminutes:number;arcseconds:number;fraction:number};
  setFont?: (weight: string, url: string, size: number) => void;
  pointAndLock?: (object: SweObject) => void;
};
declare global { interface Window { StelWebEngine?: (options: {wasmFile:string;canvas:HTMLCanvasElement;onReady:(engine:SweEngine)=>void;onError?:(error:unknown)=>void})=>void | Promise<unknown> } }

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const base = import.meta.env.BASE_URL;

function dateToMjd(date: Date): number { return date.getTime() / 86400000 + 40587; }
function formatRa(rad: number): string {
  const v = Math.abs(rad) * 12 / Math.PI;
  const h = Math.floor(v), m = Math.floor((v-h)*60), s = Math.round((((v-h)*60)-m)*60);
  return `${String(h).padStart(2,'0')}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`;
}
function formatDec(rad: number): string {
  const sign = rad < 0 ? '-' : '+', v = Math.abs(rad) * RAD;
  const d = Math.floor(v), m = Math.floor((v-d)*60), s = Math.round((((v-d)*60)-m)*60);
  return `${sign}${String(d).padStart(2,'0')}° ${String(m).padStart(2,'0')}′ ${String(s).padStart(2,'0')}″`;
}

export class StellariumAdapter {
  private engine: SweEngine | null = null;
  private pollId = 0;
  private readyTimeoutId = 0;
  private lastSelection = '';
  private onSelection: (selection: StellariumSelection | null) => void;
  private onStatus: (message: string, ready: boolean) => void;

  constructor(private canvas: HTMLCanvasElement, onSelection: (selection: StellariumSelection | null) => void, onStatus: (message: string, ready: boolean) => void) {
    this.onSelection = onSelection; this.onStatus = onStatus;
  }

  async start(): Promise<void> {
    this.onStatus('Stellarium 엔진 파일을 불러오는 중…', false);
    this.readyTimeoutId = window.setTimeout(() => {
      if (!this.engine) this.onStatus('Stellarium 초기화 시간 초과: WASM 실행 또는 WebGL 초기화를 완료하지 못했습니다.', false);
    }, 20000);
    try {
      if (!window.StelWebEngine) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = base + 'stellarium/stellarium-web-engine.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Stellarium JavaScript 파일을 불러오지 못했습니다.'));
          document.head.appendChild(script);
        });
      }
      if (!window.StelWebEngine) throw new Error('Stellarium 엔진 전역 객체가 생성되지 않았습니다.');
      const engineLoad = window.StelWebEngine({
        wasmFile: new URL(base + 'stellarium/stellarium-web-engine.wasm', document.baseURI).href,
        canvas: this.canvas,
        onReady: engine => {
          if (this.readyTimeoutId) window.clearTimeout(this.readyTimeoutId);
          this.readyTimeoutId = 0;
          this.engine = engine,
          // Report readiness before registering optional catalogues. A single bad
          // source must not leave the UI permanently stuck in the loading state.
          this.onStatus('Stellarium 엔진 초기화됨 · 천체/풍경 데이터 연결 중…', false);
          try {
            this.configureDataSources(engine);
            engine.core.landscapes.visible = true;
            engine.core.landscapes.current_id = 'guereins';
            engine.core.atmosphere.visible = true;
            engine.core.time_speed = 0;
            engine.setFont?.('regular', 'https://fonts.gstatic.com/s/roboto/v30/KFOmCnqEu92Fr1Mu4mxK.woff2', 1.38);
            engine.change(() => this.readSelection());
            this.readSelection();
            this.pollId = window.setInterval(() => this.readSelection(), 350);
            this.onStatus('Stellarium 엔진 연결됨 · 하늘을 클릭해 천체를 선택하세요.', true);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.onStatus('Stellarium 데이터 연결 오류: ' + message, false);
            console.error('[Stellarium] onReady configuration failed', error);
          }
        },
        onError: error => this.onStatus('Stellarium 초기화 오류: ' + String(error), false)
      });
      if (engineLoad && typeof (engineLoad as Promise<unknown>).catch === 'function') {
        (engineLoad as Promise<unknown>).catch(error => this.onStatus('Stellarium WASM 로딩 실패: ' + String(error), false));
      }
    } catch (error) {
      this.onStatus(error instanceof Error ? error.message : String(error), false);
    }
  }

  private configureDataSources(engine: SweEngine): void {
    // URLs are relative to the GitHub Pages project root. The HiPS engine reads
    // <source>/properties and <source>/Norder*/... directly; hips_service_url
    // inside properties is intentionally ignored by this pinned engine version.
    const data = new URL(base + 'stellarium/skydata/', document.baseURI).href;
    const core = engine.core;
    const add = (label: string, action: () => void, required = false) => {
      try { action(); }
      catch (error) {
        console.error('[Stellarium] data source failed:', label, error);
        if (required) throw new Error(label + ': ' + (error instanceof Error ? error.message : String(error)));
      }
    };

    add('별 카탈로그', () => core.stars.addDataSource({url:data+'stars'}), true);
    add('별자리', () => {
      core.skycultures.addDataSource({url:data+'skycultures/western',key:'western'});
      core.skycultures.current_id = 'western';
    });
    add('심원천체', () => core.dsos.addDataSource({url:data+'dso'}));
    add('은하수', () => core.milkyway.addDataSource({url:data+'surveys/milkyway'}));
    add('달 텍스처', () => core.planets.addDataSource({url:data+'surveys/sso/moon',key:'moon'}));
    add('태양 텍스처', () => core.planets.addDataSource({url:data+'surveys/sso/sun',key:'sun'}));
    add('기본 행성 텍스처', () => core.planets.addDataSource({url:data+'surveys/sso/moon',key:'default'}));
    add('지평선 풍경', () => {
      core.landscapes.addDataSource({url:data+'landscapes/guereins',key:'guereins'});
      core.landscapes.current_id = 'guereins';
      core.landscapes.visible = true;
    }, true);
    add('소행성', () => core.minor_planets.addDataSource({url:data+'mpcorb.dat',key:'mpc_asteroids'}));
    add('혜성', () => core.comets.addDataSource({url:data+'CometEls.txt',key:'mpc_comets'}));
  }

  setObserver(latitude: number, longitude: number, elevation: number, date: Date): void {
    if (!this.engine || ![latitude,longitude,elevation,date.getTime()].every(Number.isFinite)) return;
    const observer = this.engine.core.observer;
    observer.latitude = latitude * DEG;
    observer.longitude = longitude * DEG;
    observer.elevation = elevation;
    observer.utc = dateToMjd(date);
    this.engine.core.time_speed = 0;
  }

  setView(azimuth: number, altitude: number, fovDegrees: number): void {
    if (!this.engine) return;
    this.engine.core.observer.yaw = azimuth * DEG;
    this.engine.core.observer.pitch = altitude * DEG;
    this.engine.core.fov = Math.max(1, Math.min(120, fovDegrees)) * DEG;
  }

  private readSelection(): void {
    const engine = this.engine;
    if (!engine) return;
    const object = engine.core.selection;
    if (!object) {
      if (this.lastSelection && this.lastSelection !== '__below_horizon__') { this.lastSelection = ''; this.onSelection(null); }
      return;
    }
    try {
      const name = object.designations?.()?.[0] || object.id || '이름 없는 천체';
      const radec = object.getInfo?.('radec');
      if (!Array.isArray(radec) || radec.length < 3) return;
      const observed = engine.convertFrame(engine.core.observer, 'ICRF', 'OBSERVED', radec as number[]);
      const azAlt = engine.c2s(observed);
      const azimuth = ((azAlt[0] * RAD) % 360 + 360) % 360;
      const altitude = azAlt[1] * RAD;
      const mag = object.getInfo?.('vmag');
      const magnitude = typeof mag === 'number' && Number.isFinite(mag) ? mag : null;
      const key = [name,azimuth.toFixed(2),altitude.toFixed(2)].join('|');
      if (key === this.lastSelection) return;
      const cirs = engine.convertFrame(engine.core.observer, 'ICRF', 'CIRS', radec as number[]);
      const angles = engine.c2s(cirs);
      this.onSelection({name,type:object.model || '천체',magnitude,ra:formatRa(angles[0]),dec:formatDec(angles[1]),azimuth,altitude});
      if (altitude < 0) {
        // Reject below-horizon targets while retaining their coordinates for the warning panel.
        this.lastSelection = '__below_horizon__';
        engine.core.selection = null;
        return;
      }
      this.lastSelection = key;
    } catch { /* Ignore transient incomplete engine objects while catalogs load. */ }
  }

  destroy(): void {
    if (this.pollId) window.clearInterval(this.pollId);
    if (this.readyTimeoutId) window.clearTimeout(this.readyTimeoutId);
    this.pollId = 0;
    this.readyTimeoutId = 0;
    this.engine = null;
  }
}
