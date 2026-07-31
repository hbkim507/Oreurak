import type { LngLat, RouteProvider, RouteResult, RouteVariant } from '../types'
import { dedupeCoords } from '../lib/geo'

const DIRECT_URL = 'https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1'
// Cloudflare Pages Function 프록시 (functions/api/tmap-route.js) — appKey를 번들에 노출하지 않음
const PROXY_URL = '/api/tmap-route'

interface TmapFeature {
  geometry: { type: 'Point' | 'LineString'; coordinates: number[] | [number, number][] }
  properties: { totalDistance?: number; distance?: number; pointType?: string }
}

/** 완만한 길 비교를 위해 병렬 호출하는 T-map 보행자 탐색 전략(searchOption) */
const SEARCH_OPTIONS = [
  { key: 'recommend', label: '추천', option: '0' },
  { key: 'wide', label: '큰길 우선', option: '4' },
  { key: 'shortest', label: '최단', option: '10' },
  { key: 'no-stairs', label: '계단 회피', option: '30' },
] as const

async function requestRoute(
  points: LngLat[],
  searchOption: string,
  opts?: { signal?: AbortSignal },
): Promise<RouteResult> {
  const start = points[0]
  const end = points[points.length - 1]
  // T-map 경유지: "lng,lat_lng,lat" 형식의 passList (최대 5개)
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
        searchOption,
        // T-map 필수 파라미터 (URL 인코딩된 UTF-8 요구)
        startName: encodeURIComponent('출발지'),
        endName: encodeURIComponent('도착지'),
      }),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new Error('T-map 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }

  if (useProxy && (res.status === 404 || res.status === 405)) {
    throw new Error(
      'T-map 프록시(/api/tmap-route)를 찾을 수 없습니다. 로컬에서는 .env.local에 ' +
        'VITE_TMAP_APP_KEY를 설정하거나 wrangler pages dev로 실행해 주세요.',
    )
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      useProxy
        ? 'T-map 앱 키가 유효하지 않습니다. Cloudflare Pages의 TMAP_APP_KEY 환경변수를 확인해 주세요.'
        : 'T-map 앱 키가 유효하지 않습니다. .env.local의 VITE_TMAP_APP_KEY를 확인해 주세요.',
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
        ? `T-map 경로 탐색 실패: ${message}`
        : 'T-map 경로를 찾을 수 없습니다. 국내 보행 가능 지점인지 확인해 주세요.',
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
    throw new Error(
      'T-map 보행자 경로를 찾을 수 없습니다. T-map은 국내 보행 경로만 지원합니다.',
    )
  }

  // 총 거리: 첫 피처(SP)의 totalDistance, 없으면 세그먼트 합
  const totalDistance =
    features.find((f) => f.properties.totalDistance != null)?.properties.totalDistance ??
    features.reduce((sum, f) => sum + (f.properties.distance ?? 0), 0)

  return { coords: dedupeCoords(coords), distanceMeters: totalDistance }
}

export const tmapProvider: RouteProvider = {
  id: 'tmap',
  name: 'T-map 보행자 경로',

  getRoute(points: LngLat[], opts?: { signal?: AbortSignal }): Promise<RouteResult> {
    return requestRoute(points, SEARCH_OPTIONS[0].option, opts)
  },

  /** 탐색 전략(searchOption)별 병렬 요청 — 일부 실패는 무시, 전부 실패면 첫 오류 전파 */
  async getRouteVariants(
    points: LngLat[],
    opts?: { signal?: AbortSignal },
  ): Promise<RouteVariant[]> {
    const settled = await Promise.allSettled(
      SEARCH_OPTIONS.map(
        async (o): Promise<RouteVariant> => ({
          key: o.key,
          label: o.label,
          route: await requestRoute(points, o.option, opts),
        }),
      ),
    )
    const ok = settled
      .filter((s): s is PromiseFulfilledResult<RouteVariant> => s.status === 'fulfilled')
      .map((s) => s.value)
    if (ok.length === 0) throw (settled[0] as PromiseRejectedResult).reason
    return ok
  },
}
