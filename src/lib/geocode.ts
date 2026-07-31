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

/** 좌표 → 주소 텍스트 변환 (실패 시 null — 호출측은 좌표 표시로 폴백) */
export type ReverseGeocoder = (p: LngLat) => Promise<string | null>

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

/**
 * Nominatim 역지오코딩 — 지도 클릭 지점을 주소로 변환해 검색 필드에 표시.
 * display_name은 "작은 단위 → 큰 단위" 순서의 긴 주소라 앞쪽 3개 요소만 사용.
 */
export const nominatimReverseGeocoder: ReverseGeocoder = async (p) => {
  const url =
    `https://nominatim.openstreetmap.org/reverse` +
    `?lat=${p.lat}&lon=${p.lng}&format=jsonv2&accept-language=ko&zoom=17`
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const data: { display_name?: string } = await res.json()
    return data.display_name?.split(', ').slice(0, 3).join(' ') || null
  } catch {
    return null
  }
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

/** 코리도 검색 후보 — 여러 앵커 검색 결과를 id로 중복 제거하기 위해 id 보존 */
export interface CandidatePlace extends PlaceResult {
  id: string
}

/**
 * Kakao 키워드 검색을 중심점+반경으로 제한한 버전 (경로 코리도 검색용).
 * SDK 콜백은 abort할 수 없으므로 호출측에서 결과 수신 후 signal을 확인해 폐기한다.
 */
export function kakaoKeywordSearchNear(
  query: string,
  center: LngLat,
  radiusM: number,
): Promise<CandidatePlace[]> {
  return new Promise((resolve, reject) => {
    const kakao = (window as any).kakao
    if (!kakao?.maps?.services) {
      reject(new Error('Kakao 지도 검색 서비스가 아직 준비되지 않았습니다.'))
      return
    }
    const places = new kakao.maps.services.Places()
    places.keywordSearch(
      query,
      (data: any[], status: string) => {
        if (status === kakao.maps.services.Status.OK) {
          resolve(
            data.map((d) => ({
              id: String(d.id),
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
      },
      {
        location: new kakao.maps.LatLng(center.lat, center.lng),
        radius: Math.min(Math.round(radiusM), 20000),
      },
    )
  })
}

/** Kakao 역지오코딩(coord2Address) — 도로명 주소 우선, 실패 시 null */
export const kakaoReverseGeocoder: ReverseGeocoder = (p) =>
  new Promise((resolve) => {
    const kakao = (window as any).kakao
    if (!kakao?.maps?.services) {
      resolve(null)
      return
    }
    const geocoder = new kakao.maps.services.Geocoder()
    geocoder.coord2Address(p.lng, p.lat, (result: any[], status: string) => {
      if (status === kakao.maps.services.Status.OK && result?.[0]) {
        resolve(result[0].road_address?.address_name || result[0].address?.address_name || null)
      } else {
        resolve(null)
      }
    })
  })
