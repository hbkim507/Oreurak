import { useMemo, useState } from 'react'
import { MAX_WAYPOINTS, useRouteAnalysis } from '../hooks/useRouteAnalysis'
import { useRouteUrlSync } from '../hooks/useRouteUrlSync'
import { useKakaoLoader } from '../hooks/useKakaoLoader'
import { tmapProvider } from '../providers/tmapProvider'
import { kakaoGeocoder, kakaoReverseGeocoder } from '../lib/geocode'
import { KakaoRouteMap } from '../components/kakao/KakaoRouteMap'
import { ApiKeyGuide } from '../components/kakao/ApiKeyGuide'
import { AnalysisSidebar } from '../components/AnalysisSidebar'
import { SearchPanel } from '../components/SearchPanel'
import { SlopeLegend } from '../components/SlopeLegend'
import { PersonaControl } from '../components/PersonaControl'

export function TmapPage() {
  const kakaoStatus = useKakaoLoader()
  const ra = useRouteAnalysis(tmapProvider, { reverseGeocode: kakaoReverseGeocoder })
  useRouteUrlSync(ra)
  // 모바일 바텀시트 접힘 상태 — 지도 fit 패딩과 연동
  const [sheetCollapsed, setSheetCollapsed] = useState(false)
  // 선택되지 않은 대안 경로 — 회색 보조선으로 표시
  const altRoutes = useMemo(
    () => ra.variants.filter((_, i) => i !== ra.selectedVariant).map((v) => v.route.coords),
    [ra.variants, ra.selectedVariant],
  )

  // 로컬 vite dev에서 VITE_TMAP_APP_KEY가 없으면 직접 호출도, 프록시(/api)도 없을 수 있어 안내만 표시.
  // 프로덕션(Cloudflare Pages)에서는 서버리스 프록시가 키를 대신 들고 있으므로 항상 활성화.
  const devWithoutTmapKey = import.meta.env.DEV && !import.meta.env.VITE_TMAP_APP_KEY

  // Kakao 키 자체가 없으면 지도를 띄울 수 없으므로 전체 안내 페이지
  if (kakaoStatus === 'no-key') {
    return <ApiKeyGuide missingKakao missingTmap={devWithoutTmapKey} />
  }

  if (kakaoStatus === 'failed') {
    return (
      <div className="api-key-guide">
        <h2>Kakao 지도를 불러오지 못했습니다</h2>
        <section>
          <h3>원인 확인 방법</h3>
          <ol>
            <li>
              브라우저 개발자도구(F12) → Network 탭에서 <code>sdk.js</code> 요청의 상태
              코드와 <strong>Response 본문 메시지</strong>를 확인하세요.
            </li>
            <li>
              <code>domain mismatched</code>: 현재 접속 도메인이 Kakao 콘솔의{' '}
              <strong>Web 도메인 목록</strong>에 없는 것입니다. 접속 주소(프로토콜·호스트·
              포트)와 등록값이 정확히 일치해야 하며, 콘솔 개편 후에는 등록 메뉴 위치가
              바뀌었을 수 있습니다.
            </li>
            <li>
              <code>invalid app key</code>: VITE_KAKAO_MAP_KEY가 JavaScript 키가 맞는지,
              공백 없이 들어갔는지 확인 후 dev 서버를 재시작하세요.
            </li>
            <li>
              <code>disabled ... service</code>: 콘솔에서 카카오맵 사용 설정을 ON 하세요.
            </li>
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

  return (
    <div className="page">
      <div className="map-area">
        <KakaoRouteMap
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
            geocoder={kakaoGeocoder}
            startValue={ra.pointLabels.start}
            endValue={ra.pointLabels.end}
            onLocate={(p) => ra.setPoint('start', p, '📍 현재 위치')}
            onSelect={(kind, place) => ra.setPoint(kind, place.lngLat, place.name)}
          />
        }
        banner={
          devWithoutTmapKey ? (
            <div className="guide-warning-banner">
              로컬 개발 중이며 T-map 키가 없습니다. <code>.env.local</code>에
              VITE_TMAP_APP_KEY를 설정하거나, <code>wrangler pages dev</code>로 실행해
              프록시(/api/tmap-route)를 사용하세요.
            </div>
          ) : undefined
        }
      />
    </div>
  )
}
