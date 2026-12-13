# 개발 계획 및 오류 방지 설계

## 1. 배포 환경 제약
- 정적 호스팅: GitHub Pages
- 앱 주소: https://yjh31415.github.io/AdaptiveOptics7/
- 빌드 도구: Vite 7.3.8
- Vite base: /AdaptiveOptics7/
- 서버 API, 비밀키, 서버 전용 파일 시스템을 사용하지 않는다.
- 외부 API 키가 필요한 천체 데이터는 브라우저에 비밀키를 넣지 말고, 공개 데이터 또는 별도 서버가 필요한지 먼저 판단한다.
- GitHub Pages 설정에서 Source를 GitHub Actions로 지정해야 한다.

## 2. PC 화면 기준
- 최소 지원 너비: 1100px
- 권장 해상도: 1440 × 900 이상
- 메인 콘텐츠 최대 너비: 1440px
- 넓은 데스크톱 화면에서 2~3열로 구성한다.
- 모바일 전용 레이아웃은 이번 범위에서 제외한다.
- Three.js pixel ratio는 2 이하로 제한하고, 창 크기 변경 시 renderer와 camera aspect를 함께 갱신한다.

## 3. 권장 최종 디렉터리 구조
현재 초기 버전은 빠른 화면 검증을 위해 src/main.ts에 화면과 데모 동작을 모아 두었다. 기능을 추가하기 전 아래처럼 분리한다.

```text
src/
  app/ (main.ts, state.ts, events.ts)
  astronomy/ (stellarium-adapter.ts, time-sync.ts, horizon.ts, object-model.ts)
  optics/ (turbulence-screen.ts, pupil.ts, psf.ts, image-formation.ts)
  ao/ (shack-hartmann.ts, interaction-matrix.ts, reconstructor.ts, controller.ts, deformable-mirror.ts)
  render/ (image-panels.ts, surface-view.ts, matrix-view.ts)
  ui/ (settings.ts, object-info.ts, simulation-controls.ts)
  tests/ (time-sync.test.ts, horizon.test.ts, matrix.test.ts, psf.test.ts)
```

## 4. 단일 상태 모델
관측 상태를 여러 DOM 요소에서 각각 읽어오지 않는다. 하나의 상태 객체가 기준 데이터(source of truth)가 된다.
- site: 위도, 경도, 고도(선택)
- observationTimeUtc: ISO 8601 UTC 시각
- view: 방위각, 고도각, 시야각 또는 FOV
- selectedObject: 천체 식별자와 종류
- optics: 파장, 망원경 구경, 중앙 차폐 여부
- atmosphere: r0, L0, wind speed, phase-screen seed
- ao: enabled, loop rate, latency, actuator state
UI 입력은 상태 변경 함수로 전달하고, Stellarium·광학 계산·시각화는 상태 변경 이벤트를 구독한다. 같은 값을 각 모듈에서 따로 계산하거나 저장하지 않는다.

## 5. 시간과 천체 좌표
- datetime-local 값은 시간대 정보가 없는 문자열이므로 즉시 UTC로 오해하면 안 된다.
- 브라우저 로컬 시간대로 해석한 뒤 UTC ISO 문자열로 변환한다.
- 내부 계산과 Stellarium API 전달은 UTC 기준으로 통일한다.
- 화면 표시는 Intl.DateTimeFormat과 사용자의 시간대로 처리한다.
- 위치·시간·천체 변경 시 이전 비동기 요청은 취소하거나 오래된 결과를 무시한다.
- 지평선 판정은 천체 고도각이 0° 미만인지 확인한다. 대기 굴절 적용 시 기하학적 고도와 겉보기 고도를 구분한다.
- 고도 0° 이상은 수학적 지평선 위라는 뜻이지 건물·산·구름을 포함한 실제 관측 가능성을 보장하지 않는다.
- Stellarium 선택·시간·시야 API는 통합 전에 해당 버전의 공식 API와 예제로 확인한다. iframe 내부 DOM을 직접 읽거나 조작하지 않는다.

## 6. 광학 계산 원칙
### 별
- 망원경 분해능보다 각지름이 충분히 작은 별은 점광원으로 근사한다.
- 스펙트럼 또는 색지수와 센서 파장 감도를 사용해 RGB 입력을 결정한다.
- 겉보기 등급은 상대 광자 플럭스로 변환한다. 색상과 밝기는 별도 속성으로 관리한다.
### 행성·달
- 확장 광원으로 취급한다.
- 각지름, 위상, 조명, 회전 방향을 반영한 텍스처 기반 입력 영상을 사용한다.
- 텍스처 원본 출처, 해상도, 라이선스, 적용 좌표계를 기록한다.
- 입력 영상의 각도 스케일과 PSF 픽셀 스케일을 일치시킨다.
### 대기와 PSF
- 난류 위상 화면은 임의 흐림 필터가 아니라 Kolmogorov 또는 von Kármán 공간 주파수 스펙트럼을 기반으로 생성한다.
- Fried parameter r0는 파장에 의존하며 r0 ∝ λ^(6/5) 관계를 반영한다.
- 망원경 동공 마스크를 적용하고 복소 진폭 P(x,y) exp(i φ(x,y))를 구성한다.
- PSF는 pupil function의 Fourier transform 절댓값 제곱으로 계산한다.
- 이상적 PSF도 망원경 구경과 파장에 따른 회절 한계를 포함한다.
- 보정 후 PSF는 보정 잔여 위상으로 계산한다. 이상적 PSF와 같게 강제로 만들지 않는다.

## 7. 적응 광학 제어 모델
- Shack–Hartmann 센서는 각 렌즈렛의 spot centroid 이동을 측정한다.
- 센서 벡터는 x/y 기울기 측정값으로 구성한다.
- 영향 행렬 A는 각 거울 액추에이터가 센서에 만드는 기울기 응답으로부터 만든다.
- 제어용 재구성 행렬은 정규화된 의사역행렬 또는 SVD 기반 방법으로 계산한다.
- 단순화한 제어식 예: u[k+1] = u[k] - g R s[k]
- 실제 부호와 단위는 센서 좌표계·거울 좌표계 및 광학 경로 정의를 통해 검증한다.
- 반사형 거울은 표면 변위가 광학 경로 차이에 2배로 반영된다.
- 제어 지연, 측정 노이즈, 액추에이터 stroke, 포화, dead actuator를 단계적으로 추가한다.
- 행렬 화면은 실제 계산 결과와 설명용 예시 데이터를 명확히 구분한다.

## 8. 오류 방지 및 성능
1. TypeScript strict 모드를 유지한다.
2. 사용자 입력값은 계산 전에 범위와 유한수 여부를 검사한다.
3. 0으로 나누기, 행렬 차원 불일치, singular matrix를 방어한다.
4. 비동기 작업에는 AbortController 또는 요청 ID를 사용한다.
5. Three.js renderer 생성은 try/catch로 감싸고 WebGL 미지원 메시지를 표시한다.
6. ResizeObserver는 컴포넌트 제거 시 disconnect한다.
7. requestAnimationFrame은 중복 생성하지 않고 중단 시 cancel한다.
8. WebGL 리소스는 폐기 시 dispose한다.
9. 난류 화면은 seed를 고정할 수 있어 같은 조건에서 재현 가능해야 한다.
10. FFT·PSF 계산은 Web Worker로 옮겨 UI 스레드 정지를 방지한다.
11. 고해상도 계산은 저해상도 미리보기 후 정밀 계산한다.
12. 렌더링 오류가 발생해도 관측 설정과 텍스트 정보는 계속 사용할 수 있어야 한다.

## 9. 자동 검사와 배포 게이트
GitHub Actions는 Node.js 설치 → 의존성 설치 → npm audit --audit-level=high → npm run typecheck → npm run build → Pages artifact 업로드 → Pages 배포 순서로 실행한다.
빌드나 보안 검사가 실패하면 배포 단계로 진행하지 않는다. GitHub Pages가 저장소 Settings에서 활성화되어 있어야 deploy-pages 작업이 성공한다.

## 10. 단계별 완료 기준
### 단계 A — UI 기반
- PC 화면에서 모든 패널이 정상 표시
- 슬라이더·버튼·천체 선택 반응
- 3D 미지원 시에도 앱 전체가 중단되지 않음
### 단계 B — Stellarium
- 시간과 위치 변경이 Stellarium 화면에 반영
- Stellarium 시간과 앱 시간이 일치
- 클릭한 천체가 화면 중앙으로 이동
- 천체 이름·좌표·고도·방위각이 선택 정보와 일치
- 고도 0° 미만 천체 선택 차단
### 단계 C — 광학
- 같은 seed와 조건에서 재현 가능한 난류 화면
- 이상적 PSF가 Airy pattern과 일치하는 기준 테스트
- 보정 전/후 PSF가 잔여 위상에 따라 계산
- Strehl ratio가 계산된 PSF로부터 산출
### 단계 D — 적응 광학
- 센서 기울기 측정이 입력 위상 변화에 반응
- 영향 행렬과 재구성 행렬의 차원이 일치
- 폐루프에서 RMS wavefront error가 수렴하는 조건 확인
- 포화·지연·노이즈가 성능에 미치는 영향 확인
### 단계 E — 확장 천체 및 발표
- 별의 색과 등급 보존
- 행성·달의 각크기·위상·표면 텍스처 처리
- 모든 이미지의 픽셀 스케일과 표시 범위 통일
- 시뮬레이션이 근사 모델인지 실제 관측 데이터인지 명시

## 11. Stellarium Web Engine 통합 상세 계획 (2026-12-13 재분석)

### 11.1 통합 방식과 배포 제약
- 공식 엔진 저장소: https://github.com/Stellarium/stellarium-web-engine
- 공식 저장소는 웹 임베드용 JavaScript/WebGL 엔진을 제공하지만, 저장소의 일반적인 사용 절차는 Emscripten으로 `stellarium-web-engine.js`와 `stellarium-web-engine.wasm`을 직접 빌드하는 방식이다.
- 공식 저장소에 npm 의존성으로 바로 설치할 수 있는 안정 배포 패키지 또는 공식 범용 CDN 엔드포인트가 확인되지 않았다. 임의의 제3자 prebuilt 바이너리를 운영 배포에 사용하지 않는다.
- 구현에서 공식 엔진 커밋 `e7ed3c82f3deefc22fc9ad830c0b03f18cfb7c10`을 고정하고 Emscripten 3.1.64/SCons로 빌드하도록 GitHub Actions를 구성했다.
- GitHub Actions에서 공식 저장소의 검토된 커밋을 checkout하고 Emscripten/SCons로 엔진을 빌드한 뒤, 생성된 JS/WASM을 사이트의 정적 배포 산출물에 포함하는 방식을 우선 검토한다.
- 엔진 소스와 빌드 산출물은 AGPL-3.0 및 저작권 고지를 보존한다. 통합·배포 전 라이선스 의무를 확인한다.
- 엔진의 skydata는 엔진 바이너리와 별도다. 공식 프런트엔드가 사용하는 skydata 경로/데이터 라이선스와 CORS 정책을 검토하고 필요한 데이터 소스를 명시적으로 등록한다.

### 11.2 어댑터 경계
- `src/astronomy/stellarium-adapter.ts`에서 엔진 로딩, 초기화, 공식 skydata 소스 등록, 선택 감시, 종료 처리를 캡슐화한다.
- 현재 구현은 `StelWebEngine({wasmFile, canvas, onReady})` 초기화, MJD 변환, 위도·경도·고도, yaw/pitch/FOV 갱신, 선택 객체 좌표 변환을 포함한다.
- 애플리케이션의 나머지 코드가 전역 `StelWebEngine`이나 엔진 내부 객체에 직접 접근하지 않도록 한다.
- 엔진 로딩 실패, WASM fetch 실패, WebGL 미지원, skydata 네트워크 실패를 구분해 화면에 표시한다. 실패 시 기존 관측 정보와 광학 데모는 계속 동작해야 한다.
- 엔진의 비공개 내부 DOM이나 타 웹사이트 iframe을 조작하지 않는다.

### 11.3 상태 동기화
- 애플리케이션 내부 시간 기준은 UTC ISO 8601로 유지한다. Stellarium 엔진의 `core.observer.utc`에 전달할 때 엔진이 사용하는 MJD 시간 단위 변환을 어댑터 내부에서 수행한다.
- 위치는 위도·경도·고도를 하나의 상태로 관리하고, 엔진 observer의 공식 지원 속성/설정 API를 확인한 뒤 반영한다.
- 시야 방향과 FOV는 엔진 observer의 yaw/pitch 및 core.fov 단위(라디안)를 확인해 연결한다.
- 천체 선택은 엔진의 실제 선택 객체 변경 이벤트를 구독한다. 객체명·종류·좌표를 앱의 selectedObject로 전달한다.
- 천체가 지평선 아래인지 판단할 때 화면의 슬라이더 값을 사용하지 않는다. 현재 관측 위치와 시각에서 계산된 실제 천체 고도 정보를 사용한다. 엔진 객체에서 필요한 고도 정보를 안정적으로 얻을 수 없다면, 천체 좌표와 시간·위치로 독립 계산해 교차검증한다.
- 시간·위치 변경 시 앱과 엔진이 동일한 상태를 참조하도록 단방향 상태 갱신 함수를 둔다. 엔진 변경 이벤트가 앱 상태를 다시 덮어쓰는 순환 업데이트를 방지한다.

### 11.4 연결 완료 기준
1. 배포 빌드에 공식 엔진 JS/WASM이 포함되고 브라우저에서 정상 초기화된다.
2. 실제 별·행성·달이 표시되며 데이터 로딩 오류가 구분된다.
3. 앱에서 위치와 관측 시각을 변경하면 엔진 observer에 반영된다.
4. 엔진 시각과 앱 UTC 시각이 변환 오차 범위 내에서 일치한다.
5. 엔진에서 천체를 선택하면 앱에 실제 객체 이름·종류·좌표가 표시된다.
6. 선택 천체가 지평선 아래일 때 관측 불가 상태로 표시되고 광학 시뮬레이션 입력으로 전달되지 않는다.
7. 엔진 초기화 실패 시 기존 UI가 전체 중단되지 않는다.

### 11.5 현재 구현과 구분
- 현재 저장소의 별 5개 선택 목록, CSS 별 배경, Canvas 영상, 센서/제어 행렬, 3D 표면은 데모 구현이다.
- 이들은 Stellarium 연동만으로 물리적으로 정확해지지 않는다. 실제 천체 영상과 광학 PSF·AO 계산 연결은 별도 단계로 검증한다.
- 엔진 빌드 파이프라인과 어댑터 코드는 저장소에 반영했다. 다만 GitHub Actions 빌드 성공, Pages 배포, 실제 브라우저의 WASM 및 skydata 로딩은 아직 검증 전이다. 이를 확인하기 전에는 통합 완료로 판정하지 않는다.



## 12. Stellarium 통합 구현 현황 (2026-12-13)
- 구현 파일: `src/astronomy/stellarium-adapter.ts`.
- 화면: 기존 가상 별 배경 대신 Stellarium 엔진용 canvas를 배치했다.
- 빌드: GitHub Actions가 공식 엔진 소스의 고정 커밋을 Emscripten/SCons로 빌드하고 JS/WASM 및 AGPL 고지를 Pages 산출물에 포함하도록 변경했다.
- 데이터: 공식 Stellarium Web 프런트엔드가 사용하는 `https://stellarium-web.org/skydata/` 경로를 데이터 소스로 등록한다. 브라우저의 네트워크/CORS 허용 및 데이터 경로의 지속 가능성은 실제 배포에서 검증해야 한다.
- 시간: 브라우저 현지 시각으로 입력된 `datetime-local` 값을 Date로 해석한 후 MJD로 변환해 `core.observer.utc`에 설정한다. 엔진 시간 진행은 0으로 설정해 지정 시각을 유지한다.
- 위치: 위도·경도는 도에서 라디안으로 변환하고 고도는 미터 단위로 전달한다.
- 시야: 방위각·고도각은 라디안, FOV는 배율에서 계산한 각도로 전달한다.
- 선택: 엔진의 `core.selection`을 감시하고 ICRF 좌표를 OBSERVED 프레임으로 변환해 방위각·고도를 산출한다. 고도 0° 미만이면 엔진 선택을 해제하고 관측 불가 안내를 유지한다.
- 제한: 광학 영상 패널은 아직 선택 천체의 실제 원시 영상/분광 색/등급을 기반으로 PSF를 생성하지 않는다. 기존 Canvas 영상은 계속 설명용 근사 데모다.
- 완료 판정: CI에서 엔진 빌드와 TypeScript/production build가 통과하고, Pages URL에서 실제 별·행성 렌더링, 위치·시간 동기화, 천체 선택 및 지평선 차단을 직접 확인한 뒤에만 완료로 승격한다.
