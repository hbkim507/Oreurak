import type { LngLat } from '../types'

export interface TmapRoutePoint {
  name: string
  lngLat: LngLat
}

/**
 * 티맵 앱 경로안내 딥링크(tmap://route) 생성.
 * rSt*(출발)/rV1*(경유)는 티맵 버전에 따라 무시될 수 있으며, 그 경우 티맵이
 * 현재 위치→목적지로 안내한다 (경유 미지원 시 지점을 목적지로 지정하는 폴백은 호출측 처리).
 */
export function buildTmapRouteUrl(opts: {
  start?: TmapRoutePoint
  via?: TmapRoutePoint
  goal: TmapRoutePoint
}): string {
  const params = new URLSearchParams()
  if (opts.start) {
    params.set('rStName', opts.start.name)
    params.set('rStX', String(opts.start.lngLat.lng))
    params.set('rStY', String(opts.start.lngLat.lat))
  }
  if (opts.via) {
    params.set('rV1Name', opts.via.name)
    params.set('rV1X', String(opts.via.lngLat.lng))
    params.set('rV1Y', String(opts.via.lngLat.lat))
  }
  params.set('rGoName', opts.goal.name)
  params.set('rGoX', String(opts.goal.lngLat.lng))
  params.set('rGoY', String(opts.goal.lngLat.lat))
  return `tmap://route?${params.toString()}`
}
