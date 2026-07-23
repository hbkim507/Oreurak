import type { LngLat } from '../types'

const EARTH_RADIUS_M = 6371008.8

const toRad = (deg: number) => (deg * Math.PI) / 180

export function haversineMeters(a: LngLat, b: LngLat): number {
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

/** 연속 중복(0m) 정점 제거 */
export function dedupeCoords(coords: LngLat[]): LngLat[] {
  const out: LngLat[] = []
  for (const c of coords) {
    const prev = out[out.length - 1]
    if (!prev || prev.lng !== c.lng || prev.lat !== c.lat) out.push(c)
  }
  return out
}

export interface ResampleResult {
  points: LngLat[]
  /** 각 포인트의 출발점 기준 누적 거리 (m) */
  cumDists: number[]
  /** 실제 사용된 표본 간격 (m) */
  stepUsed: number
}

/**
 * 폴리라인을 일정 간격으로 리샘플링한다.
 * step = max(targetStepMeters, total / (maxPoints - 1)) 로 포인트 수를 제한하고,
 * 마지막 점은 항상 정확히 포함한다.
 */
export function resamplePolyline(
  coords: LngLat[],
  targetStepMeters = 40,
  maxPoints = 300,
): ResampleResult {
  const pts = dedupeCoords(coords)
  if (pts.length < 2) {
    return { points: pts, cumDists: pts.map(() => 0), stepUsed: targetStepMeters }
  }

  // 각 정점의 누적 거리
  const vertexCum: number[] = [0]
  for (let i = 1; i < pts.length; i++) {
    vertexCum.push(vertexCum[i - 1] + haversineMeters(pts[i - 1], pts[i]))
  }
  const total = vertexCum[vertexCum.length - 1]
  if (total === 0) {
    return { points: [pts[0]], cumDists: [0], stepUsed: targetStepMeters }
  }

  const step = Math.max(targetStepMeters, total / (maxPoints - 1))
  const points: LngLat[] = []
  const cumDists: number[] = []

  let segIdx = 0
  // 마지막 정점 직전의 극소(<step/2) 세그먼트가 생기지 않도록 순회 범위를 제한
  for (let d = 0; d < total - step / 2; d += step) {
    while (segIdx < pts.length - 2 && vertexCum[segIdx + 1] <= d) segIdx++
    const segStart = vertexCum[segIdx]
    const segLen = vertexCum[segIdx + 1] - segStart
    const t = segLen === 0 ? 0 : (d - segStart) / segLen
    points.push({
      lng: pts[segIdx].lng + (pts[segIdx + 1].lng - pts[segIdx].lng) * t,
      lat: pts[segIdx].lat + (pts[segIdx + 1].lat - pts[segIdx].lat) * t,
    })
    cumDists.push(d)
  }
  // 마지막 점은 항상 포함
  points.push(pts[pts.length - 1])
  cumDists.push(total)

  return { points, cumDists, stepUsed: step }
}
