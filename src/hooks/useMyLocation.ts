import { useEffect, useState } from 'react'
import type { LngLat } from '../types'

export interface MyLocation {
  point: LngLat
  /** 측위 정확도 반경 (m) */
  accuracy: number
}

/**
 * 현위치 지속 추적 (watchPosition).
 * 마운트 시 바로 시작하므로 첫 방문이면 이 시점에 브라우저 권한 프롬프트가 뜬다.
 * 거부·미지원·오류 시 null 유지 — 호출부는 마커만 그리지 않으면 된다.
 */
export function useMyLocation(): MyLocation | null {
  const [loc, setLoc] = useState<MyLocation | null>(null)

  useEffect(() => {
    if (!navigator.geolocation) return
    const watchId = navigator.geolocation.watchPosition(
      (pos) =>
        setLoc({
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          accuracy: pos.coords.accuracy,
        }),
      () => setLoc(null),
      // 상시 표시 용도라 저전력 측위로 충분 — GPS 상시 가동을 피한다.
      { enableHighAccuracy: false, maximumAge: 10_000, timeout: 30_000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  return loc
}
