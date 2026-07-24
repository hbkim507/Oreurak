import { MAX_WAYPOINTS, useRouteAnalysis } from '../hooks/useRouteAnalysis'
import { osrmProvider } from '../providers/osrmProvider'
import { nominatimGeocoder, nominatimReverseGeocoder } from '../lib/geocode'
import { OsmRouteMap } from '../components/osm/OsmRouteMap'
import { AnalysisSidebar } from '../components/AnalysisSidebar'
import { SearchPanel } from '../components/SearchPanel'

export function OsmPage() {
  const ra = useRouteAnalysis(osrmProvider, { reverseGeocode: nominatimReverseGeocoder })

  return (
    <div className="page">
      <div className="map-area">
        <OsmRouteMap
          start={ra.start}
          end={ra.end}
          waypoints={ra.waypoints}
          pending={ra.pending}
          analysis={ra.analysis}
          canAddWaypoint={ra.waypoints.length < MAX_WAYPOINTS}
          onMapClick={ra.handleMapClick}
          onChoosePending={ra.choosePending}
          onCancelPending={ra.cancelPending}
          onRemoveWaypoint={ra.removeWaypoint}
        />
      </div>
      <AnalysisSidebar
        ra={ra}
        search={
          <SearchPanel
            geocoder={nominatimGeocoder}
            startValue={ra.pointLabels.start}
            endValue={ra.pointLabels.end}
            onSelect={(kind, place) => ra.setPoint(kind, place.lngLat, place.name)}
          />
        }
      />
    </div>
  )
}
