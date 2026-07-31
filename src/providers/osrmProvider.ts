import type { LngLat, RouteProvider, RouteResult, RouteVariant } from '../types'
import { dedupeCoords } from '../lib/geo'

const BASE_URL = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot'

async function requestRoutes(
  points: LngLat[],
  opts?: { signal?: AbortSignal },
  alternatives = false,
): Promise<RouteResult[]> {
  // OSRM은 세미콜론으로 구분한 좌표열로 경유지를 지원한다
  const coordPath = points.map((p) => `${p.lng},${p.lat}`).join(';')
  const url =
    `${BASE_URL}/${coordPath}?overview=full&geometries=geojson&steps=false` +
    (alternatives ? '&alternatives=3' : '')

  let res: Response
  try {
    res = await fetch(url, { signal: opts?.signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new Error('경로 서버(OSRM)에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
  if (!res.ok) {
    throw new Error('경로 서버(OSRM)에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }

  const data = await res.json()
  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error(
      '보행자 경로를 찾을 수 없습니다. (물을 건너거나 도로가 없는 구간일 수 있어요)',
    )
  }

  return data.routes.map(
    (route: { geometry: { coordinates: [number, number][] }; distance: number }) => ({
      coords: dedupeCoords(
        route.geometry.coordinates.map(([lng, lat]: [number, number]) => ({ lng, lat })),
      ),
      distanceMeters: route.distance,
    }),
  )
}

export const osrmProvider: RouteProvider = {
  id: 'osrm',
  name: 'OSRM 보행 경로',

  async getRoute(points: LngLat[], opts?: { signal?: AbortSignal }): Promise<RouteResult> {
    return (await requestRoutes(points, opts))[0]
  },

  /** OSRM alternatives — 경유지 없는 요청에서만 대안 경로를 제공한다 */
  async getRouteVariants(
    points: LngLat[],
    opts?: { signal?: AbortSignal },
  ): Promise<RouteVariant[]> {
    const routes = await requestRoutes(points, opts, points.length === 2)
    return routes.map((route, i) => ({
      key: String(i),
      label: i === 0 ? '기본' : `대안 ${i}`,
      route,
    }))
  },
}
