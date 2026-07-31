import { useEffect, useRef } from 'react'
import type { LngLat } from '../types'

/** 동기화에 필요한 최소 형태 — useRouteAnalysis/useDetourAnalysis 결과 모두 만족 */
interface RoutePointsState {
  start: LngLat | null
  end: LngLat | null
  waypoints: LngLat[]
  restorePoints(s: LngLat | null, e: LngLat | null, wps: LngLat[]): void
}

const fmt = (p: LngLat) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`

function parsePoint(text: string | null): LngLat | null {
  if (!text) return null
  const [lat, lng] = text.split(',').map(Number)
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}

/**
 * 지점 구성을 URL 쿼리(?s=위도,경도&w=…|…&e=…)와 동기화한다.
 * - 첫 마운트: URL → 상태 복원 (공유 링크·북마크·새로고침 지원)
 * - 이후: 상태 → URL. react-router 대신 history.replaceState를 직접 써서
 *   히스토리를 오염시키지 않고 라우터 리렌더 루프도 피한다.
 */
export function useRouteUrlSync(ra: RoutePointsState) {
  const restorePoints = ra.restorePoints
  const restored = useRef(false)

  // URL → 상태 (첫 마운트 1회)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    const params = new URLSearchParams(window.location.search)
    const s = parsePoint(params.get('s'))
    const e = parsePoint(params.get('e'))
    const wps = (params.get('w') ?? '')
      .split('|')
      .map(parsePoint)
      .filter((p): p is LngLat => p !== null)
    if (s || e || wps.length) restorePoints(s, e, wps)
  }, [restorePoints])

  // 상태 → URL
  const skippedFirst = useRef(false)
  useEffect(() => {
    // 마운트 직후는 복원 전 빈 상태이므로 건너뛰어 기존 쿼리를 지우지 않는다
    if (!skippedFirst.current) {
      skippedFirst.current = true
      return
    }
    const params = new URLSearchParams()
    if (ra.start) params.set('s', fmt(ra.start))
    if (ra.waypoints.length) params.set('w', ra.waypoints.map(fmt).join('|'))
    if (ra.end) params.set('e', fmt(ra.end))
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname)
  }, [ra.start, ra.end, ra.waypoints])
}
