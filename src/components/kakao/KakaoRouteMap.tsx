import { useEffect, useRef } from 'react'
import type { LngLat, RouteAnalysis } from '../../types'
import { SLOPE_COLORS, groupSegmentsByBucket } from '../../lib/analysis'

/* Kakao SDK는 전역 객체로 제공되어 타입 정의가 없으므로 any로 다룬다. */
/* eslint-disable @typescript-eslint/no-explicit-any */

const SEOUL_CENTER = { lat: 37.5665, lng: 126.978 }

interface Props {
  start: LngLat | null
  end: LngLat | null
  analysis: RouteAnalysis | null
  onMapClick(p: LngLat): void
}

function pinContent(kind: 'start' | 'end'): string {
  const label = kind === 'start' ? '출발' : '도착'
  return `<div class="kakao-pin-wrap"><div class="map-pin ${kind}">${label}</div></div>`
}

export function KakaoRouteMap({ start, end, analysis, onMapClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const overlaysRef = useRef<any[]>([])
  // 리스너 재등록 없이 항상 최신 핸들러를 쓰기 위한 ref
  const onClickRef = useRef(onMapClick)
  onClickRef.current = onMapClick

  // 지도 생성 (1회)
  useEffect(() => {
    const kakao = (window as any).kakao
    if (!containerRef.current || !kakao?.maps || mapRef.current) return

    const map = new kakao.maps.Map(containerRef.current, {
      center: new kakao.maps.LatLng(SEOUL_CENTER.lat, SEOUL_CENTER.lng),
      level: 5,
    })
    kakao.maps.event.addListener(map, 'click', (e: any) => {
      onClickRef.current({ lat: e.latLng.getLat(), lng: e.latLng.getLng() })
    })
    mapRef.current = map
  }, [])

  // 마커·폴리라인 다시 그리기
  useEffect(() => {
    const kakao = (window as any).kakao
    const map = mapRef.current
    if (!map || !kakao?.maps) return

    // 기존 오버레이 제거
    for (const o of overlaysRef.current) o.setMap(null)
    overlaysRef.current = []

    const add = (overlay: any) => {
      overlay.setMap(map)
      overlaysRef.current.push(overlay)
    }

    if (start) {
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(start.lat, start.lng),
          content: pinContent('start'),
        }),
      )
    }
    if (end) {
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(end.lat, end.lng),
          content: pinContent('end'),
        }),
      )
    }

    if (analysis) {
      for (const run of groupSegmentsByBucket(analysis.segments)) {
        add(
          new kakao.maps.Polyline({
            path: run.coords.map((c) => new kakao.maps.LatLng(c.lat, c.lng)),
            strokeWeight: 6,
            strokeColor: SLOPE_COLORS[run.bucket],
            strokeOpacity: 0.9,
          }),
        )
      }

      // 경로 전체가 보이도록 범위 조정
      if (analysis.samples.length >= 2) {
        const bounds = new kakao.maps.LatLngBounds()
        for (const s of analysis.samples) bounds.extend(new kakao.maps.LatLng(s.lat, s.lng))
        map.setBounds(bounds)
      }
    } else {
      // (검색 등으로) 지점만 지정된 단계에서는 해당 위치로 이동
      const target = end ?? start
      if (target) map.panTo(new kakao.maps.LatLng(target.lat, target.lng))
    }
  }, [start, end, analysis])

  return <div ref={containerRef} className="kakao-map" />
}
