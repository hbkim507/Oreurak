import type { LngLat, RouteProvider, RouteResult } from '../types'
import { dedupeCoords } from '../lib/geo'

const BASE_URL = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot'

export const osrmProvider: RouteProvider = {
  id: 'osrm',
  name: 'OSRM 보행 경로',

  async getRoute(
    start: LngLat,
    end: LngLat,
    opts?: { signal?: AbortSignal },
  ): Promise<RouteResult> {
    const url =
      `${BASE_URL}/${start.lng},${start.lat};${end.lng},${end.lat}` +
      `?overview=full&geometries=geojson&steps=false`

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

    const route = data.routes[0]
    const coords: LngLat[] = route.geometry.coordinates.map(
      ([lng, lat]: [number, number]) => ({ lng, lat }),
    )
    return { coords: dedupeCoords(coords), distanceMeters: route.distance }
  },
}
