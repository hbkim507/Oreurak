import { useRouteAnalysis } from '../hooks/useRouteAnalysis'
import { osrmProvider } from '../providers/osrmProvider'
import { nominatimGeocoder } from '../lib/geocode'
import { OsmRouteMap } from '../components/osm/OsmRouteMap'
import { AnalysisSidebar } from '../components/AnalysisSidebar'
import { SearchPanel } from '../components/SearchPanel'

export function OsmPage() {
  const ra = useRouteAnalysis(osrmProvider)

  return (
    <div className="page">
      <div className="map-area">
        <OsmRouteMap
          start={ra.start}
          end={ra.end}
          analysis={ra.analysis}
          onMapClick={ra.handleMapClick}
        />
      </div>
      <AnalysisSidebar
        ra={ra}
        search={
          <SearchPanel
            geocoder={nominatimGeocoder}
            onSelect={(kind, place) => ra.setPoint(kind, place.lngLat)}
          />
        }
      />
    </div>
  )
}
