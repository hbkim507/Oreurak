import { useEffect, useRef } from 'react'
import type { LngLat, PointKind, RouteAnalysis } from '../../types'
import { SLOPE_COLORS, groupSegmentsByBucket } from '../../lib/analysis'
import { PIN_Y_ANCHOR, SEOUL_CENTER, chooserEl, pinEl } from './overlays'
import { useMyLocationOverlay } from './useMyLocationOverlay'
import { visibleCenterOffset } from '../../lib/mapViewport'

/* Kakao SDK는 전역 객체로 제공되어 타입 정의가 없으므로 any로 다룬다. */
/* eslint-disable @typescript-eslint/no-explicit-any */

interface Props {
  start: LngLat | null
  end: LngLat | null
  waypoints: LngLat[]
  pending: LngLat | null
  analysis: RouteAnalysis | null
  /** 선택되지 않은 대안 경로들 — 회색 보조선으로 표시 */
  altRoutes: LngLat[][]
  canAddWaypoint: boolean
  /** 모바일 바텀시트 접힘 여부 — 보이는 지도 영역 기준으로 경로를 가운데 맞추기 위함 */
  sheetCollapsed: boolean
  onMapClick(p: LngLat): void
  onChoosePending(kind: PointKind): void
  onCancelPending(): void
  onRemoveWaypoint(index: number): void
}

export function KakaoRouteMap({
  start,
  end,
  waypoints,
  pending,
  analysis,
  altRoutes,
  canAddWaypoint,
  sheetCollapsed,
  onMapClick,
  onChoosePending,
  onCancelPending,
  onRemoveWaypoint,
}: Props) {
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

  // 현위치 파란 점 상시 표시 — overlaysRef 재생성 루프와 분리해 관리.
  // 경로·지점이 없을 때(첫 화면)는 첫 위치 fix 시 현위치로 센터링.
  useMyLocationOverlay(mapRef, !start && !end && !analysis, sheetCollapsed)

  // 마커·폴리라인·선택 팝업 다시 그리기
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

    const addPin = (p: LngLat, el: HTMLElement) =>
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(p.lat, p.lng),
          content: el,
          xAnchor: 0.5,
          yAnchor: PIN_Y_ANCHOR,
        }),
      )

    if (start) addPin(start, pinEl('start', '출발'))
    if (end) addPin(end, pinEl('end', '도착'))
    waypoints.forEach((w, i) =>
      addPin(
        w,
        pinEl(
          'waypoint',
          waypoints.length > 1 ? `경유${i + 1}` : '경유',
          () => onRemoveWaypoint(i),
          '클릭하면 경유지가 삭제됩니다',
        ),
      ),
    )

    if (pending) {
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(pending.lat, pending.lng),
          content: chooserEl(
            [
              ['start', '출발'],
              ['waypoint', '경유'],
              ['end', '도착'],
            ],
            onChoosePending,
            onCancelPending,
            canAddWaypoint
              ? undefined
              : {
                  disabled: ['waypoint'],
                  disabledTitle: '경유지는 최대 5개까지 추가할 수 있습니다',
                },
          ),
          xAnchor: 0.5,
          yAnchor: 1,
          zIndex: 10,
        }),
      )
    }

    // 선택되지 않은 대안 경로 — 회색 보조선 (경사 색상 경로보다 먼저 그려 아래에 깔림)
    for (const alt of altRoutes) {
      add(
        new kakao.maps.Polyline({
          path: alt.map((c) => new kakao.maps.LatLng(c.lat, c.lng)),
          strokeWeight: 4,
          strokeColor: '#8a8f98',
          strokeOpacity: 0.5,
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
    }
  }, [
    start,
    end,
    waypoints,
    pending,
    analysis,
    altRoutes,
    canAddWaypoint,
    onChoosePending,
    onCancelPending,
    onRemoveWaypoint,
  ])

  // 지도 이동 — pending(선택 팝업) 변화에는 반응하지 않도록 분리
  useEffect(() => {
    const kakao = (window as any).kakao
    const map = mapRef.current
    if (!map || !kakao?.maps) return

    if (analysis) {
      // 경로 전체가 보이도록 범위 조정 — 플로팅 패널(데스크톱: 좌측 카드,
      // 모바일: 하단 시트)에 가리지 않게 패딩을 준다.
      // 시트가 접히거나 펼쳐지면 그에 맞춰 다시 가운데 정렬.
      if (analysis.samples.length >= 2) {
        const bounds = new kakao.maps.LatLngBounds()
        for (const s of analysis.samples) bounds.extend(new kakao.maps.LatLng(s.lat, s.lng))
        // 대안 경로(회색)도 함께 보이도록 범위에 포함 — 선택 전환 시 지도가 튀지 않음
        for (const alt of altRoutes)
          for (const c of alt) bounds.extend(new kakao.maps.LatLng(c.lat, c.lng))
        if (window.innerWidth > 900) {
          map.setBounds(bounds, 60, 40, 60, 456)
        } else {
          const sheetPx = sheetCollapsed ? 200 : Math.round(window.innerHeight * 0.62)
          map.setBounds(bounds, 40, 40, sheetPx + 16, 40)
        }
      }
    } else {
      // (검색 등으로) 지점만 지정된 단계에서는 해당 위치로 이동
      // — 플로팅 UI에 가리지 않는 가시 영역의 중앙에 오도록 오프셋
      const target = end ?? start
      if (target) {
        map.setCenter(new kakao.maps.LatLng(target.lat, target.lng))
        const { dx, dy } = visibleCenterOffset(sheetCollapsed)
        if (dx || dy) map.panBy(dx, dy)
      }
    }
  }, [start, end, analysis, altRoutes, sheetCollapsed])

  return <div ref={containerRef} className="kakao-map" />
}
