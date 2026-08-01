import { useEffect, useRef } from 'react'
import type { LngLat } from '../../types'
import type { RankedCandidate } from '../../hooks/useDetourAnalysis'
import { PIN_Y_ANCHOR, SEOUL_CENTER, chooserEl, pinEl, swallowMapEvents } from './overlays'
import { useMyLocationOverlay } from './useMyLocationOverlay'
import { visibleCenterOffset } from '../../lib/mapViewport'

/* Kakao SDK는 전역 객체로 제공되어 타입 정의가 없으므로 any로 다룬다. */
/* eslint-disable @typescript-eslint/no-explicit-any */

const BASE_ROUTE_COLOR = '#2563eb'
const VIA_ROUTE_COLOR = '#16a34a'

interface Props {
  start: LngLat | null
  end: LngLat | null
  pending: LngLat | null
  /** 출발→도착 기준 자동차 경로 */
  baseRoute: LngLat[] | null
  /** 선택한 후보를 경유하는 경로 — 있으면 기준 경로는 감쇠 표시 */
  viaRoute: LngLat[] | null
  candidates: RankedCandidate[]
  selectedCandidate: number
  /** 모바일 바텀시트 접힘 여부 — 보이는 지도 영역 기준으로 경로를 가운데 맞추기 위함 */
  sheetCollapsed: boolean
  onMapClick(p: LngLat): void
  onChoosePending(kind: 'start' | 'end'): void
  onCancelPending(): void
  onSelectCandidate(index: number): void
}

/** 순위 밖 후보용 작은 회색 점 마커 */
function dotEl(name: string, onClick: () => void): HTMLElement {
  const el = document.createElement('div')
  el.className = 'map-dot-candidate'
  el.title = name
  swallowMapEvents(el)
  el.onclick = (e) => {
    e.stopPropagation()
    onClick()
  }
  return el
}

/** 차량 페이지 지도 — 기준/경유 경로와 후보 지점 마커 (경사 분석 없음) */
export function DriveMap({
  start,
  end,
  pending,
  baseRoute,
  viaRoute,
  candidates,
  selectedCandidate,
  sheetCollapsed,
  onMapClick,
  onChoosePending,
  onCancelPending,
  onSelectCandidate,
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
  useMyLocationOverlay(mapRef, !start && !end && !baseRoute, sheetCollapsed)

  // 마커·폴리라인·선택 팝업 다시 그리기
  useEffect(() => {
    const kakao = (window as any).kakao
    const map = mapRef.current
    if (!map || !kakao?.maps) return

    for (const o of overlaysRef.current) o.setMap(null)
    overlaysRef.current = []

    const add = (overlay: any) => {
      overlay.setMap(map)
      overlaysRef.current.push(overlay)
    }

    const addPin = (p: LngLat, el: HTMLElement, zIndex?: number) =>
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(p.lat, p.lng),
          content: el,
          xAnchor: 0.5,
          yAnchor: PIN_Y_ANCHOR,
          ...(zIndex != null ? { zIndex } : {}),
        }),
      )

    // 기준 경로 — 경유 경로 표시 중에는 감쇠
    if (baseRoute) {
      add(
        new kakao.maps.Polyline({
          path: baseRoute.map((c) => new kakao.maps.LatLng(c.lat, c.lng)),
          strokeWeight: 6,
          strokeColor: BASE_ROUTE_COLOR,
          strokeOpacity: viaRoute ? 0.35 : 0.9,
        }),
      )
    }
    if (viaRoute) {
      add(
        new kakao.maps.Polyline({
          path: viaRoute.map((c) => new kakao.maps.LatLng(c.lat, c.lng)),
          strokeWeight: 6,
          strokeColor: VIA_ROUTE_COLOR,
          strokeOpacity: 0.95,
        }),
      )
    }

    // 후보 마커 — 순위권(경유 경로 보유)은 숫자핀, 나머지는 회색 점
    candidates.forEach((c, i) => {
      if (c.route) {
        const el = pinEl(
          `candidate${i === selectedCandidate ? ' selected' : ''}`,
          String(i + 1),
          () => onSelectCandidate(i),
          c.place.name,
        )
        addPin(c.place.lngLat, el, i === selectedCandidate ? 5 : 3)
      } else {
        add(
          new kakao.maps.CustomOverlay({
            position: new kakao.maps.LatLng(c.place.lngLat.lat, c.place.lngLat.lng),
            content: dotEl(c.place.name, () => onSelectCandidate(i)),
            xAnchor: 0.5,
            yAnchor: 0.5,
          }),
        )
      }
    })

    if (start) addPin(start, pinEl('start', '출발'), 4)
    if (end) addPin(end, pinEl('end', '도착'), 4)

    if (pending) {
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(pending.lat, pending.lng),
          content: chooserEl(
            [
              ['start', '출발'],
              ['end', '도착'],
            ],
            (kind) => onChoosePending(kind as 'start' | 'end'),
            onCancelPending,
          ),
          xAnchor: 0.5,
          yAnchor: 1,
          zIndex: 10,
        }),
      )
    }
  }, [
    start,
    end,
    pending,
    baseRoute,
    viaRoute,
    candidates,
    selectedCandidate,
    onChoosePending,
    onCancelPending,
    onSelectCandidate,
  ])

  // 지도 이동 — pending(선택 팝업) 변화에는 반응하지 않도록 분리
  useEffect(() => {
    const kakao = (window as any).kakao
    const map = mapRef.current
    if (!map || !kakao?.maps) return

    if (baseRoute && baseRoute.length >= 2) {
      const bounds = new kakao.maps.LatLngBounds()
      for (const c of baseRoute) bounds.extend(new kakao.maps.LatLng(c.lat, c.lng))
      if (viaRoute) for (const c of viaRoute) bounds.extend(new kakao.maps.LatLng(c.lat, c.lng))
      // 순위권 후보도 함께 보이도록 — 후보 전환 시 지도가 튀지 않음
      for (const c of candidates) {
        if (c.route) bounds.extend(new kakao.maps.LatLng(c.place.lngLat.lat, c.place.lngLat.lng))
      }
      if (window.innerWidth > 900) {
        map.setBounds(bounds, 60, 40, 60, 456)
      } else {
        const sheetPx = sheetCollapsed ? 200 : Math.round(window.innerHeight * 0.62)
        map.setBounds(bounds, 40, 40, sheetPx + 16, 40)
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
  }, [start, end, baseRoute, viaRoute, candidates, sheetCollapsed])

  return <div ref={containerRef} className="kakao-map" />
}
