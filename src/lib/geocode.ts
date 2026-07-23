import type { LngLat } from '../types'

export interface PlaceResult {
  name: string
  address?: string
  lngLat: LngLat
}

export type Geocoder = (
  query: string,
  opts?: { signal?: AbortSignal },
) => Promise<PlaceResult[]>

/**
 * Nominatim(OpenStreetMap) 장소 검색 — 무료, 키 불필요.
 * 검색 버튼/Enter 시에만 호출해 사용 정책(1req/s)을 지킨다.
 */
export const nominatimGeocoder: Geocoder = async (query, opts) => {
  const url =
    `https://nominatim.openstreetmap.org/search` +
    `?q=${encodeURIComponent(query)}&format=jsonv2&limit=5&accept-language=ko`

  let res: Response
  try {
    res = await fetch(url, { signal: opts?.signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new Error('장소 검색 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
  if (!res.ok) {
    throw new Error('장소 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.')
  }

  const data: { display_name: string; lat: string; lon: string }[] = await res.json()
  return data.map((d) => {
    const [name, ...rest] = d.display_name.split(', ')
    return {
      name,
      address: rest.join(', '),
      lngLat: { lng: parseFloat(d.lon), lat: parseFloat(d.lat) },
    }
  })
}

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Kakao 장소 키워드 검색 — SDK가 libraries=services로 로드된 뒤에만 호출 가능.
 * (JavaScript 키만으로 동작, 별도 REST 키 불필요)
 */
export const kakaoGeocoder: Geocoder = (query) =>
  new Promise((resolve, reject) => {
    const kakao = (window as any).kakao
    if (!kakao?.maps?.services) {
      reject(new Error('Kakao 지도 검색 서비스가 아직 준비되지 않았습니다.'))
      return
    }
    const places = new kakao.maps.services.Places()
    places.keywordSearch(query, (data: any[], status: string) => {
      if (status === kakao.maps.services.Status.OK) {
        resolve(
          data.map((d) => ({
            name: d.place_name,
            address: d.road_address_name || d.address_name || undefined,
            lngLat: { lng: parseFloat(d.x), lat: parseFloat(d.y) },
          })),
        )
      } else if (status === kakao.maps.services.Status.ZERO_RESULT) {
        resolve([])
      } else {
        reject(new Error('장소 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.'))
      }
    })
  })
