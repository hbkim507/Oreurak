import { useEffect } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { LngLat, RouteAnalysis } from '../../types'
import { SLOPE_COLORS, groupSegmentsByBucket } from '../../lib/analysis'

const SEOUL_CENTER: [number, number] = [37.5665, 126.978]

// Vite에서 Leaflet 기본 마커 아이콘 에셋이 깨지는 문제를 피하기 위해
// divIcon 기반 한국어 라벨 마커를 사용한다.
const startIcon = L.divIcon({
  className: '',
  html: '<div class="map-pin start">출발</div>',
  iconSize: [44, 24],
  iconAnchor: [22, 24],
})

const endIcon = L.divIcon({
  className: '',
  html: '<div class="map-pin end">도착</div>',
  iconSize: [44, 24],
  iconAnchor: [22, 24],
})

interface Props {
  start: LngLat | null
  end: LngLat | null
  analysis: RouteAnalysis | null
  onMapClick(p: LngLat): void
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
function FitRoute({ analysis }: { analysis: RouteAnalysis | null }) {
  const map = useMap()
  useEffect(() => {
    if (!analysis || analysis.samples.length < 2) return
    const bounds = L.latLngBounds(analysis.samples.map((s) => [s.lat, s.lng] as [number, number]))
    map.fitBounds(bounds, { padding: [40, 40] })
  }, [analysis, map])
  return null
}

/** (검색 등으로) 지점이 지정되면 해당 위치로 지도 이동 — 분석 전 단계에서만 */
function PanToPoint({
  start,
  end,
  analysis,
}: {
  start: LngLat | null
  end: LngLat | null
  analysis: RouteAnalysis | null
}) {
  const map = useMap()
  useEffect(() => {
    if (analysis) return // 분석 완료 시엔 FitRoute가 담당
    const target = end ?? start
    if (target) map.panTo([target.lat, target.lng])
  }, [start, end, analysis, map])
  return null
}

export function OsmRouteMap({ start, end, analysis, onMapClick }: Props) {
  const runs = analysis ? groupSegmentsByBucket(analysis.segments) : []

  return (
    <MapContainer center={SEOUL_CENTER} zoom={13} className="osm-map">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <ClickHandler onMapClick={onMapClick} />
      <FitRoute analysis={analysis} />
      <PanToPoint start={start} end={end} analysis={analysis} />

      {start && <Marker position={[start.lat, start.lng]} icon={startIcon} />}
      {end && <Marker position={[end.lat, end.lng]} icon={endIcon} />}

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
