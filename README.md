# 적응 광학 시뮬레이션

PC 브라우저용 교육 시뮬레이터. 대기 난류에 의한 별빛 PSF 변화와 적응 광학 보정 개념을 시각화합니다.

## 상세 개발 설계
세부 디렉터리 구조, 시간 동기화, 광학 모델, 적응 광학 제어, 오류 방지, 검증 기준은 [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md)를 참고하세요.

## 현재 구현 상태
- Vite + TypeScript 기반 정적 웹 앱
- PC 중심 단일 페이지 UI
- Stellarium Web Engine 캔버스 통합 코드 및 공식 소스 빌드 워크플로 추가
- 관측 위치·시간·방위각·고도·시야각 동기화 코드 추가
- Stellarium에서 선택한 천체의 이름·좌표·고도·등급 표시 코드 추가
- 지평선 아래 천체 선택 차단 코드 추가
- 난류 강도·보정 효율 조절
- 보정 전/후/이상적 영상 개념 비교
- 센서·제어·거울 구동 행렬 데모 표시
- Three.js 3D 파면 및 변형 거울 표면 데모
- GitHub Pages 배포 워크플로
- 아직 검증되지 않음: 브라우저에서 공식 엔진 초기화 및 skydata 로딩, 실제 선택 이벤트·시간 동기화 동작
- 미구현: Kolmogorov 위상 화면, Shack–Hartmann 측정, 영향 행렬 기반 폐루프 제어, 행성·달의 물리적 영상 처리

**과학적 주의:** 현재 이미지는 검증된 광학 시뮬레이션이 아니라 UI와 처리 흐름을 확인하기 위한 근사 데모입니다. 행렬 또한 실제 센서 측정·보정 결과가 아닙니다.

## 기술 스택
- TypeScript 5.9
- Vite 7.3.8
- Three.js 0.170
- GitHub Actions + GitHub Pages

## 로컬 실행
Node.js 20 이상 권장.
1. npm install
2. npm run dev
3. 터미널에 표시된 로컬 주소를 PC 브라우저에서 엽니다.

검사: npm run typecheck / npm run build / npm run preview

## GitHub Pages
저장소: https://github.com/YJH31415/AdaptiveOptics7
1. Settings → Pages로 이동
2. Build and deployment의 Source를 GitHub Actions로 설정
3. main 브랜치에 push하면 deploy.yml이 빌드 및 배포
4. 배포 주소: https://yjh31415.github.io/AdaptiveOptics7/

Vite base는 /AdaptiveOptics7/로 고정되어 있습니다. 저장소 이름을 변경하면 vite.config.ts도 변경해야 합니다.

## 오류 방지
- 외부 API, 광학 계산, 렌더링, UI를 별도 모듈로 분리
- 내부 시각은 UTC로 정규화하고 UI에서 현지 시간 표시
- 천체 고도 판정은 위치·UTC·천체 좌표가 동기화된 뒤 수행
- 수치의 단위와 데이터 출처를 명시
- 각 물리 모듈에 입력 범위·단위·수치 안정성 테스트 추가
- 렌더링 오류가 나도 나머지 UI는 유지
- PR/push마다 타입 검사와 production build 수행

## 로드맵
1. 기반: UI, PC 레이아웃, 접근성, 자동 배포
2. 천문: Stellarium API·라이선스 검토, 위치·시간·시야 동기화, 천체 선택
3. 광학: 별 스펙트럼 색상, 망원경 구경·파장·회절, 대기 위상 화면과 PSF
4. 제어: Shack–Hartmann, 영향 행렬, 제어 행렬, 변형 거울, 지연을 포함한 폐루프
5. 검증: 달·행성 각크기·위상, Strehl ratio·RMS WFE·FWHM, 기준 사례와 단위 테스트

## 라이선스 및 데이터
Stellarium Web Engine은 공식 소스의 고정 커밋을 GitHub Actions에서 빌드하며, AGPL-3.0 라이선스 고지와 라이선스 파일을 배포 산출물에 포함합니다. skydata는 공식 Stellarium Web 서비스의 정적 데이터 엔드포인트를 사용합니다. 천체 이미지·텍스처는 원 출처의 라이선스와 출처 표시 조건을 각각 확인합니다.
