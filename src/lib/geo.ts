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

/**
 * 점→폴리라인 최단거리(m). 위도 기준 등장방형(equirectangular) 근사로
 * 각 세그먼트에 투영해 계산 — 수 km 스케일에서 오차 무시 가능.
 */
export function pointToPolylineMeters(
  p: LngLat,
  line: LngLat[],
): { meters: number; segIndex: number } {
  if (line.length === 0) return { meters: Infinity, segIndex: -1 }
  if (line.length === 1) return { meters: haversineMeters(p, line[0]), segIndex: 0 }

  const cosLat = Math.cos(toRad(p.lat))
  const mPerDegLat = (Math.PI / 180) * EARTH_RADIUS_M
  const mPerDegLng = mPerDegLat * cosLat
  const toXY = (c: LngLat) => ({
    x: (c.lng - p.lng) * mPerDegLng,
    y: (c.lat - p.lat) * mPerDegLat,
  })

  let best = Infinity
  let bestSeg = 0
  let a = toXY(line[0])
  for (let i = 1; i < line.length; i++) {
    const b = toXY(line[i])
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lenSq = dx * dx + dy * dy
    // 원점(=p)을 세그먼트에 투영
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lenSq))
    const px = a.x + dx * t
    const py = a.y + dy * t
    const dist = Math.hypot(px, py)
    if (dist < best) {
      best = dist
      bestSeg = i - 1
    }
    a = b
  }
  return { meters: best, segIndex: bestSeg }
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
