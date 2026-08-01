import type {
  DifficultyLevel,
  LngLat,
  Persona,
  PersonaGrade,
  PersonaGradeLevel,
  RouteAnalysis,
  SamplePoint,
  SlopeBucket,
  SlopeSegment,
} from '../types'

/** 경사 버킷별 지도/범례 색상 */
export const SLOPE_COLORS: Record<SlopeBucket, string> = {
  flat: '#22a559',
  moderate: '#f2b90d',
  steep: '#f07f13',
  verySteep: '#e0342b',
}

export const SLOPE_BUCKET_LABELS: Record<SlopeBucket, string> = {
  flat: '완만·내리막 (<2%)',
  moderate: '오르막 보통 (2–8%)',
  steep: '오르막 가파름 (8–15%)',
  verySteep: '오르막 매우 가파름 (>15%)',
}

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  0: '평지',
  1: '쉬움',
  2: '보통',
  3: '힘듦',
  4: '매우 힘듦',
}

export const DIFFICULTY_COLORS: Record<DifficultyLevel, string> = {
  0: '#22a559',
  1: '#7cb342',
  2: '#f2b90d',
  3: '#f07f13',
  4: '#e0342b',
}

export const PERSONAS: Persona[] = ['wheelchair', 'stroller', 'running']

export const PERSONA_LABELS: Record<Persona, string> = {
  wheelchair: '휠체어',
  stroller: '유모차',
  running: '러닝',
}

export const PERSONA_ICONS: Record<Persona, string> = {
  wheelchair: '♿',
  stroller: '👶',
  running: '🏃',
}

export const PERSONA_GRADE_LABELS: Record<PersonaGradeLevel, string> = {
  ok: '가능',
  caution: '주의',
  hard: '어려움',
}

export const PERSONA_GRADE_COLORS: Record<PersonaGradeLevel, string> = {
  ok: '#22a559',
  caution: '#f2b90d',
  hard: '#e0342b',
}

/** 기준별 [가능 상한, 주의 상한) — 상한 이상이면 다음 단계 */
interface PersonaThresholds {
  sustained: [number, number]
  maxSlope: [number, number]
  ascent: [number, number]
}

/**
 * 휠체어 지속 경사 5%는 ADA/BF 인증 접근로 한계, 8% ≈ 경사로 최대 기준(1/12).
 * 유모차는 그 중간, 러닝 15%는 기존 verySteep 버킷 경계와 정렬.
 */
export const PERSONA_THRESHOLDS: Record<Persona, PersonaThresholds> = {
  wheelchair: { sustained: [5, 8], maxSlope: [8, 12], ascent: [20, 60] },
  stroller: { sustained: [6, 10], maxSlope: [12, 18], ascent: [40, 100] },
  running: { sustained: [10, 15], maxSlope: [18, 25], ascent: [150, 400] },
}

function gradeLevel(value: number, [okMax, cautionMax]: [number, number]): PersonaGradeLevel {
  if (value < okMax) return 'ok'
  if (value < cautionMax) return 'caution'
  return 'hard'
}

const GRADE_ORDER: Record<PersonaGradeLevel, number> = { ok: 0, caution: 1, hard: 2 }

export function gradeForPersona(
  m: { maxSustainedSlopePercent: number; maxSlopePercent: number; totalAscent: number },
  persona: Persona,
): PersonaGrade {
  const t = PERSONA_THRESHOLDS[persona]
  const criteria: { level: PersonaGradeLevel; reason: string }[] = [
    {
      level: gradeLevel(m.maxSustainedSlopePercent, t.sustained),
      reason: `지속 경사 ${m.maxSustainedSlopePercent.toFixed(1)}%`,
    },
    {
      level: gradeLevel(m.maxSlopePercent, t.maxSlope),
      reason: `최대 경사 ${m.maxSlopePercent.toFixed(1)}%`,
    },
    {
      level: gradeLevel(m.totalAscent, t.ascent),
      reason: `총 오르막 ${Math.round(m.totalAscent)}m`,
    },
  ]
  // 가장 나쁜 기준이 최종 등급이자 판정 근거
  const worst = criteria.reduce((a, b) => (GRADE_ORDER[b.level] > GRADE_ORDER[a.level] ? b : a))
  return { level: worst.level, label: PERSONA_GRADE_LABELS[worst.level], reason: worst.reason }
}

function gradeAllPersonas(m: {
  maxSustainedSlopePercent: number
  maxSlopePercent: number
  totalAscent: number
}): Record<Persona, PersonaGrade> {
  return {
    wheelchair: gradeForPersona(m, 'wheelchair'),
    stroller: gradeForPersona(m, 'stroller'),
    running: gradeForPersona(m, 'running'),
  }
}

export function classifySlope(slopePercent: number): SlopeBucket {
  // 진행 방향(직전 지점 기준) 오르막만 경사 단계로 구분하고,
  // 내리막(음수 경사)은 항상 '완만'(초록)으로 표시한다.
  if (slopePercent < 2) return 'flat'
  if (slopePercent < 8) return 'moderate'
  if (slopePercent < 15) return 'steep'
  return 'verySteep'
}

/**
 * 중앙 이동평균 평활화. Open-Meteo의 DEM(~90m 해상도)을 40m 간격으로
 * 샘플링하면 계단형 노이즈가 생겨 가짜 급경사가 나타나므로,
 * DEM 셀 ~2배 폭(창 5표본 ≈ 160–200m)으로 평활화한다.
 */
export function smoothElevations(raw: number[], windowRadius = 2): number[] {
  return raw.map((_, i) => {
    const lo = Math.max(0, i - windowRadius)
    const hi = Math.min(raw.length - 1, i + windowRadius)
    let sum = 0
    for (let j = lo; j <= hi; j++) sum += raw[j]
    return sum / (hi - lo + 1)
  })
}

/** Tobler 도보 함수: v(km/h) = 6·exp(−3.5·|s+0.05|), s = 경사(무차원) */
function toblerSpeedKmh(gradient: number): number {
  return 6 * Math.exp(-3.5 * Math.abs(gradient + 0.05))
}

/** 100m 이상 롤링 윈도우의 최대 평균 |경사%| — 단발 스파이크로 인한 난이도 오판 방지 */
function maxSustainedSlope(segments: SlopeSegment[], windowMeters = 100): number {
  let best = 0
  for (let i = 0; i < segments.length; i++) {
    let dist = 0
    let rise = 0
    for (let j = i; j < segments.length; j++) {
      dist += segments[j].distance
      rise += segments[j].rise
      if (dist >= windowMeters) {
        best = Math.max(best, Math.abs(rise / dist) * 100)
        break
      }
    }
  }
  return best
}

function gradeByAscent(ascent: number): DifficultyLevel {
  if (ascent < 10) return 0
  if (ascent < 50) return 1
  if (ascent < 150) return 2
  if (ascent < 300) return 3
  return 4
}

function gradeBySlope(sustainedPercent: number): DifficultyLevel {
  if (sustainedPercent < 3) return 0
  if (sustainedPercent < 6) return 1
  if (sustainedPercent < 10) return 2
  if (sustainedPercent < 15) return 3
  return 4
}

export function analyzeRoute(
  points: LngLat[],
  cumDists: number[],
  rawElevations: number[],
  opts?: { stepUsed?: number },
): RouteAnalysis {
  const smoothed = smoothElevations(rawElevations)

  const samples: SamplePoint[] = points.map((p, i) => ({
    lng: p.lng,
    lat: p.lat,
    cumDist: cumDists[i],
    rawElevation: rawElevations[i],
    elevation: smoothed[i],
  }))

  const segments: SlopeSegment[] = []
  for (let i = 1; i < samples.length; i++) {
    const from = samples[i - 1]
    const to = samples[i]
    const distance = to.cumDist - from.cumDist
    if (distance <= 0) continue
    const rise = to.elevation - from.elevation
    const slopePercent = (rise / distance) * 100
    segments.push({
      from,
      to,
      distance,
      rise,
      slopePercent,
      slopeDegrees: (Math.atan2(rise, distance) * 180) / Math.PI,
      bucket: classifySlope(slopePercent),
    })
  }

  const totalDistance = samples.length > 0 ? samples[samples.length - 1].cumDist : 0
  let totalAscent = 0
  let totalDescent = 0
  let maxAbsPercent = 0
  let weightedAbsPercentSum = 0
  let estimatedSeconds = 0

  for (const seg of segments) {
    if (seg.rise > 0) totalAscent += seg.rise
    else totalDescent += -seg.rise
    maxAbsPercent = Math.max(maxAbsPercent, Math.abs(seg.slopePercent))
    weightedAbsPercentSum += Math.abs(seg.slopePercent) * seg.distance
    const speedMs = (toblerSpeedKmh(seg.rise / seg.distance) * 1000) / 3600
    estimatedSeconds += seg.distance / speedMs
  }

  const avgSlopePercent = totalDistance > 0 ? weightedAbsPercentSum / totalDistance : 0
  const sustained = maxSustainedSlope(segments)

  let level = Math.max(gradeByAscent(totalAscent), gradeBySlope(sustained)) as DifficultyLevel
  if (totalDistance > 10_000 && level < 4) level = (level + 1) as DifficultyLevel

  const elevations = samples.map((s) => s.elevation)
  const warnings: string[] = []
  if ((opts?.stepUsed ?? 0) > 60) {
    warnings.push(
      '경로가 길어 고도 표본 간격이 넓어졌습니다. 경사 정확도가 다소 낮을 수 있습니다.',
    )
  }

  return {
    samples,
    segments,
    totalDistance,
    totalAscent,
    totalDescent,
    maxSlopePercent: maxAbsPercent,
    maxSlopeDegrees: (Math.atan(maxAbsPercent / 100) * 180) / Math.PI,
    avgSlopePercent,
    avgSlopeDegrees: (Math.atan(avgSlopePercent / 100) * 180) / Math.PI,
    maxSustainedSlopePercent: sustained,
    minElevation: elevations.length ? Math.min(...elevations) : 0,
    maxElevation: elevations.length ? Math.max(...elevations) : 0,
    estimatedSeconds,
    difficulty: { level, label: DIFFICULTY_LABELS[level] },
    personaGrades: gradeAllPersonas({
      maxSustainedSlopePercent: sustained,
      maxSlopePercent: maxAbsPercent,
      totalAscent,
    }),
    warnings,
  }
}

/**
 * 같은 버킷의 연속 세그먼트를 하나의 폴리라인 런으로 묶는다.
 * (지도에 ~300개 대신 <30개의 폴리라인만 그리기 위함)
 */
export function groupSegmentsByBucket(
  segments: SlopeSegment[],
): { bucket: SlopeBucket; coords: LngLat[] }[] {
  const runs: { bucket: SlopeBucket; coords: LngLat[] }[] = []
  for (const seg of segments) {
    const last = runs[runs.length - 1]
    if (last && last.bucket === seg.bucket) {
      last.coords.push({ lng: seg.to.lng, lat: seg.to.lat })
    } else {
      runs.push({
        bucket: seg.bucket,
        coords: [
          { lng: seg.from.lng, lat: seg.from.lat },
          { lng: seg.to.lng, lat: seg.to.lat },
        ],
      })
    }
  }
  return runs
}
