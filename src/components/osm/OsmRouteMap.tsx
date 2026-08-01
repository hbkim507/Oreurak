import { useEffect, useRef } from 'react'
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { LngLat, PointKind, RouteAnalysis } from '../../types'
import { SLOPE_COLORS, groupSegmentsByBucket } from '../../lib/analysis'
import { useMyLocation } from '../../hooks/useMyLocation'
import { visibleCenterOffset } from '../../lib/mapViewport'

const SEOUL_CENTER: [number, number] = [37.5665, 126.978]

// 핀 구조: 라벨(24px) + 스템(5px) + 위치 점(12px) = 총 41px.
// 점의 중심(y=35)이 실제 좌표에 오도록 앵커를 잡는다.
const PIN_SIZE: [number, number] = [44, 41]
const PIN_ANCHOR: [number, number] = [22, 35]

// Vite에서 Leaflet 기본 마커 아이콘 에셋이 깨지는 문제를 피하기 위해
// divIcon 기반 한국어 라벨 마커를 사용한다.
function pinIcon(kind: PointKind, label: string, title?: string) {
  return L.divIcon({
    className: '',
    html:
      `<div class="map-pin-wrap"${title ? ` title="${title}"` : ''}>` +
      `<div class="map-pin ${kind}">${label}</div>` +
      `<div class="map-pin-stem ${kind}"></div>` +
      `<div class="map-pin-dot ${kind}"></div>` +
      `</div>`,
    iconSize: PIN_SIZE,
    iconAnchor: PIN_ANCHOR,
  })
}

const startIcon = pinIcon('start', '출발')
const endIcon = pinIcon('end', '도착')

const myLocationIcon = L.divIcon({
  className: '',
  html: '<div class="my-location-dot"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
})

/**
 * 현위치 파란 점 + 정확도 원.
 * centerOnFirstFix가 참이면(경로·지점이 없는 첫 화면) 첫 위치 fix 시 현위치로
 * 센터링한다. 판단은 첫 fix 한 번만 — 이후 갱신은 카메라를 건드리지 않고,
 * 경로 표시 후에는 FitRoute/PanToPoint가 카메라를 담당한다.
 */
function MyLocationMarker({
  centerOnFirstFix,
  sheetCollapsed,
}: {
  centerOnFirstFix: boolean
  sheetCollapsed: boolean
}) {
  const myLoc = useMyLocation()
  const map = useMap()
  const allowCenterRef = useRef(centerOnFirstFix)
  allowCenterRef.current = centerOnFirstFix
  const sheetCollapsedRef = useRef(sheetCollapsed)
  sheetCollapsedRef.current = sheetCollapsed
  const centerDecidedRef = useRef(false)

  useEffect(() => {
    if (!myLoc || centerDecidedRef.current) return
    centerDecidedRef.current = true
    if (allowCenterRef.current) {
      // 플로팅 UI에 가리지 않는 가시 영역의 중앙에 현위치가 오도록 오프셋
      const { dx, dy } = visibleCenterOffset(sheetCollapsedRef.current)
      const zoom = 15
      const target = map.project([myLoc.point.lat, myLoc.point.lng], zoom).add([dx, dy])
      map.setView(map.unproject(target, zoom), zoom)
    }
  }, [myLoc, map])

  if (!myLoc) return null
  return (
    <>
      <Circle
        center={[myLoc.point.lat, myLoc.point.lng]}
        radius={Math.min(myLoc.accuracy, 150)}
        pathOptions={{ color: '#1a73e8', weight: 1, opacity: 0.35, fillOpacity: 0.12 }}
        interactive={false}
      />
      <Marker
        position={[myLoc.point.lat, myLoc.point.lng]}
        icon={myLocationIcon}
        interactive={false}
        zIndexOffset={-1000}
      />
    </>
  )
}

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

function ClickHandler({ onMapClick }: { onMapClick(p: LngLat): void }) {
  useMapEvents({
    click(e) {
      onMapClick({ lng: e.latlng.lng, lat: e.latlng.lat })
    },
  })
  return null
}

/** 분석 완료 시 경로 전체가 보이도록 지도 범위 조정 */
function FitRoute({
  analysis,
  altRoutes,
  sheetCollapsed,
}: {
  analysis: RouteAnalysis | null
  altRoutes: LngLat[][]
  sheetCollapsed: boolean
}) {
  const map = useMap()
  useEffect(() => {
    if (!analysis || analysis.samples.length < 2) return
    const bounds = L.latLngBounds(analysis.samples.map((s) => [s.lat, s.lng] as [number, number]))
    // 대안 경로(회색)도 함께 보이도록 범위에 포함 — 선택 전환 시 지도가 튀지 않음
    for (const alt of altRoutes) for (const c of alt) bounds.extend([c.lat, c.lng])
    // 플로팅 패널(데스크톱: 좌측 카드, 모바일: 하단 시트)에 가리지 않게 패딩.
    // 시트가 접히거나 펼쳐지면 그에 맞춰 다시 가운데 정렬.
    const sheetPx = sheetCollapsed ? 200 : Math.round(window.innerHeight * 0.62)
    map.fitBounds(
      bounds,
      window.innerWidth > 900
        ? { paddingTopLeft: [456, 60], paddingBottomRight: [40, 60] }
        : { paddingTopLeft: [40, 40], paddingBottomRight: [40, sheetPx + 16] },
    )
  }, [analysis, altRoutes, sheetCollapsed, map])
  return null
}

/** (검색 등으로) 지점이 지정되면 해당 위치로 지도 이동 — 분석 전 단계에서만 */
function PanToPoint({
  start,
  end,
  analysis,
  sheetCollapsed,
}: {
  start: LngLat | null
  end: LngLat | null
  analysis: RouteAnalysis | null
  sheetCollapsed: boolean
}) {
  const map = useMap()
  useEffect(() => {
    if (analysis) return // 분석 완료 시엔 FitRoute가 담당
    const target = end ?? start
    if (!target) return
    // 플로팅 UI에 가리지 않는 가시 영역의 중앙에 지점이 오도록 오프셋
    const { dx, dy } = visibleCenterOffset(sheetCollapsed)
    const pt = map.project([target.lat, target.lng]).add([dx, dy])
    map.panTo(map.unproject(pt))
  }, [start, end, analysis, sheetCollapsed, map])
  return null
}

export function OsmRouteMap({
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
  const runs = analysis ? groupSegmentsByBucket(analysis.segments) : []

  return (
    <MapContainer center={SEOUL_CENTER} zoom={13} className="osm-map">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <ClickHandler onMapClick={onMapClick} />
      <FitRoute analysis={analysis} altRoutes={altRoutes} sheetCollapsed={sheetCollapsed} />
      <PanToPoint start={start} end={end} analysis={analysis} sheetCollapsed={sheetCollapsed} />
      <MyLocationMarker
        centerOnFirstFix={!start && !end && !analysis}
        sheetCollapsed={sheetCollapsed}
      />

      {start && <Marker position={[start.lat, start.lng]} icon={startIcon} />}
      {end && <Marker position={[end.lat, end.lng]} icon={endIcon} />}
      {waypoints.map((w, i) => (
        <Marker
          key={`${w.lat},${w.lng}`}
          position={[w.lat, w.lng]}
          icon={pinIcon(
            'waypoint',
            waypoints.length > 1 ? `경유${i + 1}` : '경유',
            '클릭하면 경유지가 삭제됩니다',
          )}
          eventHandlers={{ click: () => onRemoveWaypoint(i) }}
        />
      ))}

      {pending && (
        <Popup
          position={[pending.lat, pending.lng]}
          closeOnClick={false}
          autoClose={false}
          className="point-chooser-popup"
          eventHandlers={{ remove: onCancelPending }}
        >
          <div className="point-chooser">
            <button className="chooser-btn start" onClick={() => onChoosePending('start')}>
              출발
            </button>
            <button
              className="chooser-btn waypoint"
              disabled={!canAddWaypoint}
              title={canAddWaypoint ? undefined : '경유지는 최대 5개까지 추가할 수 있습니다'}
              onClick={() => onChoosePending('waypoint')}
            >
              경유
            </button>
            <button className="chooser-btn end" onClick={() => onChoosePending('end')}>
              도착
            </button>
          </div>
        </Popup>
      )}

      {/* 선택되지 않은 대안 경로 — 회색 보조선 (경사 색상 경로보다 먼저 그려 아래에 깔림) */}
      {altRoutes.map((alt, i) => (
        <Polyline
          key={`alt-${i}`}
          positions={alt.map((c) => [c.lat, c.lng] as [number, number])}
          pathOptions={{ color: '#8a8f98', weight: 4, opacity: 0.5 }}
        />
      ))}

      {runs.map((run, i) => (
        <Polyline
          key={i}
          positions={run.coords.map((c) => [c.lat, c.lng] as [number, number])}
          pathOptions={{ color: SLOPE_COLORS[run.bucket], weight: 6, opacity: 0.9 }}
        />
      ))}
    </MapContainer>
  )
}
