# 미리길 (Mirigil)

> '미리 보는 길' — 걷기 경로의 오르내림과 차량 경유지를 출발 전에 미리 알려주는 서비스

지도에서 출발지 → 도착지를 클릭하거나 장소를 검색하면 도보 경로를 탐색하고, 그 길이
얼마나 평지인지 · 오르막이 얼마나 힘든지를 분석해 보여주는 웹앱입니다.

- **경사 색상 지도**: 경로를 경사도에 따라 색으로 구분 (완만 초록 → 매우 가파름 빨강)
- **고도 프로필 차트**: 거리-고도 그래프로 오르막/내리막 시각화
- **요약 통계**: 총 거리, 총 오르막/내리막, 최대·평균 경사(도/%), 난이도, 예상 소요
  시간(Tobler 도보 공식 — 경사가 반영된 속도)

## 두 가지 지도 페이지

| 경로 | 스택 | API 키 |
|---|---|---|
| `/osm` | Leaflet + OpenStreetMap + OSRM 도보 라우팅 + Open-Meteo 고도 | **불필요** — 바로 사용 가능 |
| `/tmap` | Kakao 지도 + T-map 보행자 경로 + Open-Meteo 고도 | 필요 (`.env.local`) |

## 실행

```bash
npm install
npm run dev
# http://localhost:5173 → /osm 으로 리다이렉트
```

## `/tmap` 페이지용 API 키 설정 (선택)

`.env.example`을 `.env.local`로 복사한 뒤 채워 넣고 dev 서버를 재시작하세요.

```
VITE_KAKAO_MAP_KEY=   # developers.kakao.com > JavaScript 키 (Web 플랫폼에 http://localhost:5173 등록)
VITE_TMAP_APP_KEY=    # openapi.sk.com > T-map API appKey
```

키가 없으면 `/tmap` 접속 시 발급 안내 페이지가 표시됩니다.

## 사용법

두 가지 방법으로 출발지/도착지를 지정할 수 있습니다 (섞어서 사용 가능):

**지도 클릭**
1. 지도를 클릭해 **출발지** 선택
2. 다시 클릭해 **도착지** 선택 → 자동으로 경로 탐색 + 고도 분석
3. 분석 완료 후 다시 클릭하면 그 지점이 새 출발지가 됩니다

**장소 검색**
1. 사이드바 검색창에 장소 이름 입력 (예: "명동역") 후 Enter 또는 `검색`
2. 결과 목록에서 선택 → 출발지/도착지가 모두 정해지면 자동 분석
   - `/osm`은 Nominatim(OSM), `/tmap`은 Kakao 장소 검색 사용

사이드바에서 `초기화` / `출발 ↔ 도착 바꾸기` 사용 가능

## 배포 (Cloudflare Pages)

프로덕션: https://oreurak-cvl.pages.dev/

- 빌드 명령: `npm run build`, 출력 디렉토리: `dist`
- **환경변수 설정** (Cloudflare 대시보드 > Pages 프로젝트 > Settings > Environment variables):
  - `VITE_KAKAO_MAP_KEY` — 빌드 시 번들에 포함됨 (Kakao JS 키는 도메인 제한으로 보호되는
    공개용 키라 노출되어도 안전). 설정 후 **재배포 필요**
  - `TMAP_APP_KEY` (Secret) — `functions/api/tmap-route.js` 프록시가 서버에서만 사용.
    `VITE_` 접두사 **없이** 등록해야 번들에 노출되지 않음
- **Kakao Developers > 플랫폼 > Web**에 배포 도메인(`https://oreurak-cvl.pages.dev`) 등록 필요
- SPA 라우팅: Cloudflare Pages는 404.html이 없으면 자동으로 index.html 폴백을 제공하므로
  별도 설정 불필요 (`/tmap` 새로고침 정상 동작)
- `functions/` 폴더는 배포 시 자동으로 서버리스 함수(`/api/tmap-route`)로 인식됨

### T-map 키 동작 방식

| 환경 | 방식 |
|---|---|
| 프로덕션 | 프론트 → `/api/tmap-route` 프록시 → SK API (키는 서버 Secret) |
| 로컬 `npm run dev` | `.env.local`의 `VITE_TMAP_APP_KEY`로 직접 호출 |
| 로컬 `wrangler pages dev` | 프록시 포함 전체 스택 로컬 실행 (`TMAP_APP_KEY`는 `.dev.vars`에) |

## 분석 방식 요약

- 경로를 약 40m 간격(최대 300 표본)으로 리샘플링 후 Open-Meteo 고도 API 조회
- DEM(~90m 해상도) 계단 노이즈 제거를 위해 이동평균 평활화(창 ≈ 160–200m) 적용
- 경사 버킷: `<3%` 완만 / `3–8%` 보통 / `8–15%` 가파름 / `>15%` 매우 가파름
- 난이도: 총 상승량 등급과 100m 지속 경사 등급의 최댓값 (10km 초과 시 +1)
- 소요 시간: Tobler's hiking function `v = 6·e^(−3.5·|s+0.05|)` km/h
