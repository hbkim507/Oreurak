import { useRouteAnalysis } from '../hooks/useRouteAnalysis'
import { useKakaoLoader } from '../hooks/useKakaoLoader'
import { tmapProvider } from '../providers/tmapProvider'
import { kakaoGeocoder } from '../lib/geocode'
import { KakaoRouteMap } from '../components/kakao/KakaoRouteMap'
import { ApiKeyGuide } from '../components/kakao/ApiKeyGuide'
import { AnalysisSidebar } from '../components/AnalysisSidebar'
import { SearchPanel } from '../components/SearchPanel'
import type { LngLat } from '../types'

export function TmapPage() {
  const kakaoStatus = useKakaoLoader()
  const hasTmapKey = Boolean(import.meta.env.VITE_TMAP_APP_KEY)
  const ra = useRouteAnalysis(tmapProvider)

  // Kakao 키 자체가 없으면 지도를 띄울 수 없으므로 전체 안내 페이지
  if (kakaoStatus === 'no-key') {
    return <ApiKeyGuide missingKakao missingTmap={!hasTmapKey} />
  }

  if (kakaoStatus === 'failed') {
    return (
      <div className="api-key-guide">
        <h2>Kakao 지도를 불러오지 못했습니다</h2>
        <section>
          <ol>
            <li>VITE_KAKAO_MAP_KEY가 올바른 JavaScript 키인지 확인해 주세요.</li>
            <li>
              Kakao Developers의 <strong>플랫폼 → Web</strong>에{' '}
              <code>http://localhost:5173</code> 도메인이 등록되어 있는지 확인해 주세요.
            </li>
            <li>수정 후 dev 서버를 재시작하고 새로고침해 주세요.</li>
          </ol>
        </section>
      </div>
    )
  }

  if (kakaoStatus === 'loading') {
    return (
      <div className="page">
        <div className="map-area" />
        <aside className="sidebar">
          <div className="status-loading">
            <div className="spinner" />
            <span>Kakao 지도 불러오는 중...</span>
          </div>
        </aside>
      </div>
    )
  }

  // T-map 키가 없으면 지도는 보이되 경로 탐색 클릭은 비활성화
  const handleClick = (p: LngLat) => {
    if (!hasTmapKey) return
    ra.handleMapClick(p)
  }

  return (
    <div className="page">
      <div className="map-area">
        <KakaoRouteMap
          start={ra.start}
          end={ra.end}
          analysis={ra.analysis}
          onMapClick={handleClick}
        />
      </div>
      <AnalysisSidebar
        ra={ra}
        search={
          <SearchPanel
            geocoder={kakaoGeocoder}
            disabled={!hasTmapKey}
            onSelect={(kind, place) => ra.setPoint(kind, place.lngLat)}
          />
        }
        banner={
          !hasTmapKey ? (
            <div className="guide-warning-banner">
              T-map 앱 키(VITE_TMAP_APP_KEY)가 없어 경로 탐색이 비활성화되어 있습니다.{' '}
              <code>.env.local</code>에 키를 추가하고 dev 서버를 재시작해 주세요. (
              <a href="https://openapi.sk.com" target="_blank" rel="noreferrer">
                openapi.sk.com
              </a>
              에서 발급)
            </div>
          ) : undefined
        }
      />
    </div>
  )
}
