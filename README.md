# 적응 광학 시뮬레이션

대기 난류에 의한 파면 왜곡과 적응 광학 보정 과정을 시각화하는 교육용 웹 시뮬레이터입니다.

## 현재 구현 범위

- 반응형 관측 대시보드 UI
- 관측 위치·날짜·시간 입력 UI
- 광학 파면의 교육용 난류 모델
- Shack–Hartmann 서브어퍼처 기울기 측정의 단순 모델
- 5×5 가우스 영향 함수 기반 변형 거울 피팅
- FFT 기반 점광원 PSF 계산
- 보정 전·후·이상적 PSF 비교
- 센서 측정 행렬 및 액추에이터 명령 행렬
- Three.js 기반 3D 파면/거울 표면 시각화
- GitHub Pages 배포 워크플로

## 로컬 실행

Node.js 20 이상을 권장합니다.

```bash
npm install
npm run dev
```

프로덕션 빌드:

```bash
npm run build
npm run preview
```

## Stellarium Web Engine 설치 및 연결

이 저장소는 Stellarium Web Engine을 공식 저장소의 브라우저 빌드 방식으로 연결하도록 어댑터를 준비했습니다. 엔진의 JS/WASM 빌드와 천문 데이터는 저장소에 아직 포함되어 있지 않습니다. 파일이 없을 때는 실제 엔진이 실행 중인 것처럼 표시하지 않고 연결 대기 상태를 보여줍니다.

공식 프로젝트: https://github.com/Stellarium/stellarium-web-engine

공식 저장소의 빌드 안내에 따라 브라우저용 빌드를 생성한 뒤, 다음 파일을 배치해야 합니다.

```text
public/
└── vendor/
    └── stellarium/
        ├── stellarium-web-engine.js
        ├── stellarium-web-engine.wasm
        └── skydata/   # 엔진 빌드와 호환되는 별·행성·지형 데이터
```

주의:
- JS와 WASM은 반드시 동일한 엔진 빌드에서 가져와야 합니다.
- 별 데이터, 행성 텍스처, landscape 등의 데이터 소스 경로를 공식 예제와 데이터 번들에 맞춰 설정해야 합니다.
- 엔진 초기화만 성공했다고 별·행성·지면 데이터가 모두 준비된 것은 아닙니다. 데이터 소스 로딩 완료를 별도로 확인해야 합니다.
- 현재 `src/astronomy/stellarium-engine.js`는 초기화 어댑터의 시작점입니다. 시간·위치·시야·선택 천체 API는 고정한 엔진 빌드의 API에 맞춰 다음 단계에서 연결해야 합니다.

Stellarium Web Engine은 AGPL-3.0 또는 상업용 라이선스 조건을 따릅니다. 배포 전에 공식 저장소의 라이선스와 배포 의무를 확인하세요.

## 과학 모델 및 한계

현재 광학 모듈은 **교육용 프로토타입**입니다.

- 대기 위상 화면: 유한 개의 공간 푸리에 모드를 이용한 Kolmogorov 스펙트럼 형태의 근사 모델입니다. 정식 von Kármán/Kolmogorov 위상 화면 생성기(저주파 subharmonic, frozen-flow 다중층 포함)는 아닙니다.
- 센서: 4×4 서브어퍼처 위치에서 위상 기울기를 샘플링하는 단순 모델입니다. 실제 Shack–Hartmann 렌즈렛 초점 이동 및 광자/검출기 노이즈는 아직 구현하지 않았습니다.
- 변형 거울: 5×5 가우스 영향 함수의 좌표 하강 피팅입니다. 실제 장치의 보정된 영향 함수나 동역학 모델은 아닙니다.
- 영상: 원형 동공의 복소 파면을 2D FFT하여 점광원 PSF를 계산합니다. 현재 UI의 별 광원은 실제 선택한 천체가 아닌 테스트 광원입니다.
- 행성·달의 확장 광원 텍스처 합성곱, 색/분광 정보, 실제 천체 선택과 고도 검증, 시간·관측자 동기화는 후속 작업입니다.
- 현재 Strehl 표시는 계산된 정규화 PSF peak의 근사 지표입니다. 정식 Strehl Ratio 검증은 동일한 pupil sampling, normalization, peak alignment 조건에서 별도 테스트해야 합니다.

발표에서는 구현된 기능과 근사/미구현 기능을 구분해서 설명하세요.

## GitHub Pages

저장소의 Settings → Pages에서 Source를 **GitHub Actions**로 설정합니다. `.github/workflows/deploy.yml`이 main 브랜치의 변경을 빌드하고 배포합니다.

배포 주소:
https://yjh31415.github.io/AdaptiveOptics8/

## 라이선스

프로젝트 코드의 라이선스를 명시하기 전에 Stellarium Web Engine의 AGPL-3.0 조건과 외부 라이브러리 라이선스를 검토하세요. Stellarium 엔진 및 데이터 파일을 이 저장소에 복사할 경우 해당 파일의 라이선스 고지도 함께 포함해야 합니다.
