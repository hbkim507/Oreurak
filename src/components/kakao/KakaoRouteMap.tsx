import { useEffect, useRef } from 'react'
import type { LngLat, PointKind, RouteAnalysis } from '../../types'
import { SLOPE_COLORS, groupSegmentsByBucket } from '../../lib/analysis'

/* Kakao SDK는 전역 객체로 제공되어 타입 정의가 없으므로 any로 다룬다. */
/* eslint-disable @typescript-eslint/no-explicit-any */

const SEOUL_CENTER = { lat: 37.5665, lng: 126.978 }

// 핀 구조: 라벨(24px) + 스템(5px) + 위치 점(12px) = 총 41px.
// 점의 중심(y=35)이 실제 좌표에 오도록 yAnchor를 잡는다.
const PIN_Y_ANCHOR = 35 / 41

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

/**
 * 오버레이 내부에서 시작된 이벤트가 지도 click으로 이어지지 않게 한다.
 * Kakao 지도는 click을 mousedown/mouseup으로 자체 합성하므로 DOM
 * stopPropagation만으로는 막히지 않고, preventMap() 호출이 필요하다.
 * (막지 않으면 팝업 버튼을 눌러도 지도 click이 먼저 발생해 pending이
 *  갱신되고, 그 리렌더로 버튼이 제거되어 선택이 무시된다.)
 */
function swallowMapEvents(el: HTMLElement) {
  for (const type of ['mousedown', 'touchstart']) {
    el.addEventListener(type, (e) => {
      e.stopPropagation()
      ;(window as any).kakao?.maps?.event?.preventMap?.()
    })
  }
}

function pinEl(kind: PointKind, label: string, onClick?: () => void): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'map-pin-wrap'
  swallowMapEvents(wrap)
  wrap.innerHTML =
    `<div class="map-pin ${kind}">${label}</div>` +
    `<div class="map-pin-stem ${kind}"></div>` +
    `<div class="map-pin-dot ${kind}"></div>`
  if (onClick) {
    wrap.style.cursor = 'pointer'
    wrap.title = '클릭하면 경유지가 삭제됩니다'
    wrap.onclick = (e) => {
      e.stopPropagation()
      onClick()
    }
  }
  return wrap
}

function chooserEl(
  canAddWaypoint: boolean,
  onChoose: (kind: PointKind) => void,
  onCancel: () => void,
): HTMLElement {
  const el = document.createElement('div')
  el.className = 'point-chooser kakao-chooser'
  el.onclick = (e) => e.stopPropagation()
  swallowMapEvents(el)

  const items: Array<[PointKind, string]> = [
    ['start', '출발'],
    ['waypoint', '경유'],
    ['end', '도착'],
  ]
  for (const [kind, label] of items) {
    const btn = document.createElement('button')
    btn.className = `chooser-btn ${kind}`
    btn.textContent = label
    if (kind === 'waypoint' && !canAddWaypoint) {
      btn.disabled = true
      btn.title = '경유지는 최대 5개까지 추가할 수 있습니다'
    }
    btn.onclick = (e) => {
      e.stopPropagation()
      onChoose(kind)
    }
    el.appendChild(btn)
  }

  const close = document.createElement('button')
  close.className = 'chooser-close'
  close.textContent = '✕'
  close.onclick = (e) => {
    e.stopPropagation()
    onCancel()
  }
  el.appendChild(close)
  return el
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
        pinEl('waypoint', waypoints.length > 1 ? `경유${i + 1}` : '경유', () =>
          onRemoveWaypoint(i),
        ),
      ),
    )

    if (pending) {
      add(
        new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(pending.lat, pending.lng),
          content: chooserEl(canAddWaypoint, onChoosePending, onCancelPending),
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
      const target = end ?? start
      if (target) map.panTo(new kakao.maps.LatLng(target.lat, target.lng))
    }
  }, [start, end, analysis, altRoutes, sheetCollapsed])

  return <div ref={containerRef} className="kakao-map" />
}
