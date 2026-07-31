import type { LngLat } from '../types'
import { pointToPolylineMeters, resamplePolyline } from './geo'
import { kakaoKeywordSearchNear, type CandidatePlace } from './geocode'

/** 경로에서 이 거리(m)를 초과하는 후보는 제외 */
export const CORRIDOR_MAX_DIST_M = 2000
/** 경로당 Kakao 검색 호출 상한 (앵커 수) */
export const MAX_ANCHORS = 6

export interface CorridorCandidate {
  place: CandidatePlace
  /** 기준 경로 폴리라인까지의 최단거리 (m) */
  distToRouteM: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * 경로 폴리라인을 따라 앵커 지점 <=MAX_ANCHORS개를 뽑아 각 앵커 주변에서
 * 키워드 검색을 병렬 수행한 뒤, 경로에서 CORRIDOR_MAX_DIST_M 이내의 후보만
 * 가까운 순으로 반환한다. (실제 경유 라우팅 전의 기하학적 사전 필터)
 */
export async function searchAlongRoute(
  keyword: string,
  routeCoords: LngLat[],
  opts?: { signal?: AbortSignal },
): Promise<CorridorCandidate[]> {
  const signal = opts?.signal

  // 총거리 기반 앵커 간격: 짧은 경로는 800m 간격, 긴 경로는 MAX_ANCHORS개로 제한
  // (resamplePolyline은 마지막 점을 항상 포함하므로 maxPoints=MAX_ANCHORS면 앵커 <=6개)
  const { points: anchors, cumDists } = resamplePolyline(routeCoords, 800, MAX_ANCHORS)
  const total = cumDists[cumDists.length - 1] ?? 0
  const step = Math.max(total / (MAX_ANCHORS - 1), 800)
  // 앵커 간 커버리지가 끊기지 않도록 반경은 간격의 절반 + 여유
  const radius = clamp(step / 2 + 500, 1500, 10000)

  const settled = await Promise.allSettled(
    anchors.map((a) => kakaoKeywordSearchNear(keyword, a, radius)),
  )
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError')

  const byId = new Map<string, CandidatePlace>()
  let firstError: unknown = null
  let okCount = 0
  for (const s of settled) {
    if (s.status === 'fulfilled') {
      okCount++
      for (const place of s.value) {
        if (!byId.has(place.id)) byId.set(place.id, place)
      }
    } else if (firstError == null) {
      firstError = s.reason
    }
  }
  if (okCount === 0 && firstError != null) throw firstError

  return [...byId.values()]
    .map((place) => ({
      place,
      distToRouteM: pointToPolylineMeters(place.lngLat, routeCoords).meters,
    }))
    .filter((c) => c.distToRouteM <= CORRIDOR_MAX_DIST_M)
    .sort((a, b) => a.distToRouteM - b.distToRouteM)
}
