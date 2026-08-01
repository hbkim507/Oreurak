export type LngLat = { lng: number; lat: number }

/** 지도 클릭 시 선택하는 지점 종류 */
export type PointKind = 'start' | 'waypoint' | 'end'

export interface RouteResult {
  /** 출발→도착 전체 경로 좌표 (연속 중복 제거됨) */
  coords: LngLat[]
  /** 라우팅 제공자가 보고한 거리 (m) */
  distanceMeters: number
  /** 라우팅 제공자가 보고한 소요 시간 (초) — 자동차 경로(totalTime)에서만 제공 */
  durationSeconds?: number
}

/** 탐색 전략을 달리해 얻은 대안 경로 (완만한 길 비교용) */
export interface RouteVariant {
  /** 변형 식별자 (T-map searchOption 값 등) */
  key: string
  /** 비교 카드에 표시할 이름 (예: 추천, 최단, 계단 회피) */
  label: string
  route: RouteResult
}

export interface RouteProvider {
  id: 'osrm' | 'tmap'
  /** 에러 메시지 등에 쓰이는 표시 이름 */
  name: string
  /** points: [출발, ...경유, 도착] — 최소 2개 */
  getRoute(points: LngLat[], opts?: { signal?: AbortSignal }): Promise<RouteResult>
  /**
   * 서로 다른 탐색 전략으로 대안 경로들을 구한다 (완만한 길 비교용).
   * 미구현 시 getRoute 단일 경로만 사용된다.
   */
  getRouteVariants?(points: LngLat[], opts?: { signal?: AbortSignal }): Promise<RouteVariant[]>
}

export interface SamplePoint {
  lng: number
  lat: number
  /** 출발점부터 누적 거리 (m) */
  cumDist: number
  /** DEM 원본 고도 (m) */
  rawElevation: number
  /** 평활화된 고도 (m) — 모든 통계의 기준 */
  elevation: number
}

export type SlopeBucket = 'flat' | 'moderate' | 'steep' | 'verySteep'

export interface SlopeSegment {
  from: SamplePoint
  to: SamplePoint
  /** 수평 거리 (m) */
  distance: number
  /** 부호 있는 고도 변화 (m) */
  rise: number
  /** 부호 있는 경사 (%) */
  slopePercent: number
  /** 부호 있는 경사 (도) */
  slopeDegrees: number
  /** |경사%| 기준 분류 */
  bucket: SlopeBucket
}

export type DifficultyLevel = 0 | 1 | 2 | 3 | 4

/** 이용 유형 — 유형별 난이도 판정 대상 */
export type Persona = 'wheelchair' | 'stroller' | 'running'

/** 이용 유형별 3단계 등급 */
export type PersonaGradeLevel = 'ok' | 'caution' | 'hard'

export interface PersonaGrade {
  level: PersonaGradeLevel
  /** 가능 / 주의 / 어려움 */
  label: string
  /** 판정 근거 — 가장 나쁜 기준과 측정값 (예: '지속 경사 9.2%') */
  reason: string
}

export interface RouteAnalysis {
  samples: SamplePoint[]
  segments: SlopeSegment[]
  totalDistance: number
  /** 양의 고도 변화 합 (m) */
  totalAscent: number
  /** 음의 고도 변화 절댓값 합 (m) */
  totalDescent: number
  maxSlopePercent: number
  maxSlopeDegrees: number
  /** 거리 가중 평균 |경사| */
  avgSlopePercent: number
  avgSlopeDegrees: number
  /** 100m 이상 롤링 윈도우 최대 평균 |경사%| — 난이도 판정용 */
  maxSustainedSlopePercent: number
  minElevation: number
  maxElevation: number
  /** Tobler 도보 함수 기반 예상 소요 시간 (초) */
  estimatedSeconds: number
  difficulty: { level: DifficultyLevel; label: string }
  /** 휠체어/유모차/러닝 이용 유형별 3단계 등급 */
  personaGrades: Record<Persona, PersonaGrade>
  /** 한국어 사용자 안내 (예: 장거리 표본 간격 경고) */
  warnings: string[]
}
