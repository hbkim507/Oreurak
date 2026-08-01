import { useMemo, useState } from 'react'
import { MAX_WAYPOINTS, useRouteAnalysis } from '../hooks/useRouteAnalysis'
import { useRouteUrlSync } from '../hooks/useRouteUrlSync'
import { osrmProvider } from '../providers/osrmProvider'
import { nominatimGeocoder, nominatimReverseGeocoder } from '../lib/geocode'
import { OsmRouteMap } from '../components/osm/OsmRouteMap'
import { AnalysisSidebar } from '../components/AnalysisSidebar'
import { SearchPanel } from '../components/SearchPanel'
import { SlopeLegend } from '../components/SlopeLegend'
import { PersonaControl } from '../components/PersonaControl'

export function OsmPage() {
  const ra = useRouteAnalysis(osrmProvider, { reverseGeocode: nominatimReverseGeocoder })
  useRouteUrlSync(ra)
  // 모바일 바텀시트 접힘 상태 — 지도 fit 패딩과 연동
  const [sheetCollapsed, setSheetCollapsed] = useState(false)
  // 선택되지 않은 대안 경로 — 회색 보조선으로 표시
  const altRoutes = useMemo(
    () => ra.variants.filter((_, i) => i !== ra.selectedVariant).map((v) => v.route.coords),
    [ra.variants, ra.selectedVariant],
  )

  return (
    <div className="page">
      <div className="map-area">
        <OsmRouteMap
          start={ra.start}
          end={ra.end}
          waypoints={ra.waypoints}
          pending={ra.pending}
          analysis={ra.analysis}
          altRoutes={altRoutes}
          canAddWaypoint={ra.waypoints.length < MAX_WAYPOINTS}
          sheetCollapsed={sheetCollapsed}
          onMapClick={ra.handleMapClick}
          onChoosePending={ra.choosePending}
          onCancelPending={ra.cancelPending}
          onRemoveWaypoint={ra.removeWaypoint}
        />
        <div className="map-legend-float">
          <SlopeLegend />
        </div>
        <div className="map-persona-float">
          <PersonaControl selected={ra.persona} onSelect={ra.setPersona} />
        </div>
      </div>
      <AnalysisSidebar
        ra={ra}
        collapsed={sheetCollapsed}
        onToggleCollapsed={() => setSheetCollapsed((c) => !c)}
        search={
          <SearchPanel
            geocoder={nominatimGeocoder}
            startValue={ra.pointLabels.start}
            endValue={ra.pointLabels.end}
            onLocate={(p) => ra.setPoint('start', p, '📍 현재 위치')}
            onSelect={(kind, place) => ra.setPoint(kind, place.lngLat, place.name)}
          />
        }
      />
    </div>
  )
}
