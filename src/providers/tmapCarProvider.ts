import type { LngLat, RouteResult } from '../types'
import { dedupeCoords } from '../lib/geo'

const DIRECT_URL = 'https://apis.openapi.sk.com/tmap/routes?version=1'
// Cloudflare Pages Function 프록시 (functions/api/tmap-route.js) — appKey를 번들에 노출하지 않음
const PROXY_URL = '/api/tmap-route?mode=car'

interface TmapFeature {
  geometry: { type: 'Point' | 'LineString'; coordinates: number[] | [number, number][] }
  properties: {
    totalDistance?: number
    totalTime?: number
    distance?: number
    pointType?: string
  }
}

/**
 * T-map 자동차 경로 단일 호출 (searchOption 0 = 교통최적·추천).
 * 우회 비교는 키워드당 최대 5회 호출되므로 대안 경로 병렬 탐색은 하지 않는다.
 * points: [출발, ...경유(passList, 최대 5), 도착]
 */
export async function getCarRoute(
  points: LngLat[],
  opts?: { signal?: AbortSignal },
): Promise<RouteResult> {
  const start = points[0]
  const end = points[points.length - 1]
  const vias = points.slice(1, -1)

  // 로컬 개발 편의: VITE_TMAP_APP_KEY가 있으면 SK API 직접 호출.
  // 없으면(프로덕션) 같은 도메인의 서버리스 프록시 사용.
  const devKey = import.meta.env.VITE_TMAP_APP_KEY
  const useProxy = !devKey

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (!useProxy) headers.appKey = devKey

  let res: Response
  try {
    res = await fetch(useProxy ? PROXY_URL : DIRECT_URL, {
      method: 'POST',
      headers,
      signal: opts?.signal,
      body: JSON.stringify({
        startX: String(start.lng),
        startY: String(start.lat),
        endX: String(end.lng),
        endY: String(end.lat),
        ...(vias.length
          ? { passList: vias.map((p) => `${p.lng},${p.lat}`).join('_') }
          : {}),
        reqCoordType: 'WGS84GEO',
        resCoordType: 'WGS84GEO',
        searchOption: '0',
        trafficInfo: 'N',
      }),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new Error('T-map 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }

  if (useProxy && (res.status === 404 || res.status === 405)) {
    throw new Error(
      'T-map 프록시(/api/tmap-route)를 찾을 수 없습니다. 로컬에서는 환경변수 ' +
        'VITE_TMAP_APP_KEY를 설정하거나 wrangler pages dev로 실행해 주세요.',
    )
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      useProxy
        ? 'T-map 앱 키가 유효하지 않습니다. Cloudflare Pages의 TMAP_APP_KEY 환경변수를 확인해 주세요.'
        : 'T-map 앱 키가 유효하지 않습니다. 환경변수 VITE_TMAP_APP_KEY를 확인해 주세요.',
    )
  }
  if (!res.ok) {
    let message = ''
    try {
      const body = await res.json()
      message = body?.error?.message ?? ''
    } catch {
      /* JSON 아님 */
    }
    throw new Error(
      message
        ? `자동차 경로 탐색 실패: ${message}`
        : '자동차 경로를 찾을 수 없습니다. 국내 도로에서 접근 가능한 지점인지 확인해 주세요.',
    )
  }

  const data = await res.json()
  const features: TmapFeature[] = data.features ?? []

  // LineString들을 순서대로 이어붙여 전체 경로 구성
  const coords: LngLat[] = []
  for (const f of features) {
    if (f.geometry.type !== 'LineString') continue
    for (const [lng, lat] of f.geometry.coordinates as [number, number][]) {
      coords.push({ lng, lat })
    }
  }
  if (coords.length < 2) {
    throw new Error('자동차 경로를 찾을 수 없습니다. T-map은 국내 도로만 지원합니다.')
  }

  const head = features.find((f) => f.properties.totalDistance != null)?.properties
  const totalDistance =
    head?.totalDistance ??
    features.reduce((sum, f) => sum + (f.properties.distance ?? 0), 0)

  return {
    coords: dedupeCoords(coords),
    distanceMeters: totalDistance,
    durationSeconds: head?.totalTime,
  }
}
