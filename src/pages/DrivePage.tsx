import { useState } from 'react'
import { useDetourAnalysis } from '../hooks/useDetourAnalysis'
import { useRouteUrlSync } from '../hooks/useRouteUrlSync'
import { useKakaoLoader } from '../hooks/useKakaoLoader'
import { kakaoGeocoder, kakaoReverseGeocoder } from '../lib/geocode'
import { buildTmapRouteUrl } from '../lib/tmapDeepLink'
import { formatDistance, formatDuration } from '../lib/format'
import { DriveMap } from '../components/kakao/DriveMap'
import { ApiKeyGuide } from '../components/kakao/ApiKeyGuide'
import { SearchPanel } from '../components/SearchPanel'
import { DetourPanel } from '../components/DetourPanel'

export function DrivePage() {
  const kakaoStatus = useKakaoLoader()
  const da = useDetourAnalysis({ reverseGeocode: kakaoReverseGeocoder })
  useRouteUrlSync(da)
  // 모바일 바텀시트 접힘 상태 — 지도 fit 패딩과 연동
  const [sheetCollapsed, setSheetCollapsed] = useState(false)

  // 로컬 vite dev에서 VITE_TMAP_APP_KEY가 없으면 직접 호출도, 프록시(/api)도 없을 수 있어 안내만 표시.
  const devWithoutTmapKey = import.meta.env.DEV && !import.meta.env.VITE_TMAP_APP_KEY

  if (kakaoStatus === 'no-key') {
    return <ApiKeyGuide missingKakao missingTmap={devWithoutTmapKey} />
  }

  if (kakaoStatus === 'failed') {
    return (
      <div className="api-key-guide">
        <h2>Kakao 지도를 불러오지 못했습니다</h2>
        <p>
          걷기 탭의 안내를 참고해 Kakao JavaScript 키와 허용 도메인 설정을 확인해
          주세요.
        </p>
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

  const selected = da.candidates[da.selectedCandidate] ?? null
  const tmapUrl =
    selected?.route && da.end
      ? buildTmapRouteUrl({
          start: da.start
            ? { name: da.pointLabels.start ?? '출발지', lngLat: da.start }
            : undefined,
          via: { name: selected.place.name, lngLat: selected.place.lngLat },
          goal: { name: da.pointLabels.end ?? '도착지', lngLat: da.end },
        })
      : null

  return (
    <div className="page">
      <div className="map-area">
        <DriveMap
          start={da.start}
          end={da.end}
          pending={da.pending}
          baseRoute={da.baseRoute?.coords ?? null}
          viaRoute={selected?.route?.coords ?? null}
          candidates={da.candidates}
          selectedCandidate={da.selectedCandidate}
          sheetCollapsed={sheetCollapsed}
          onMapClick={da.handleMapClick}
          onChoosePending={da.choosePending}
          onCancelPending={da.cancelPending}
          onSelectCandidate={da.selectCandidate}
        />
      </div>
      <aside className={`sidebar${sheetCollapsed ? ' collapsed' : ''}`}>
        <button
          className="sheet-handle"
          onClick={() => setSheetCollapsed((c) => !c)}
          aria-label="패널 접기/펼치기"
        >
          <span />
        </button>

        {devWithoutTmapKey && (
          <div className="guide-warning-banner">
            로컬 개발 중이며 T-map 키가 없습니다. 환경변수 VITE_TMAP_APP_KEY를
            설정하거나, <code>wrangler pages dev</code>로 실행해
            프록시(/api/tmap-route)를 사용하세요.
          </div>
        )}

        <SearchPanel
          geocoder={kakaoGeocoder}
          startValue={da.pointLabels.start}
          endValue={da.pointLabels.end}
          onLocate={(p) => da.setPoint('start', p, '📍 현재 위치')}
          onSelect={(kind, place) => da.setPoint(kind, place.lngLat, place.name)}
        />

        <div className="control-bar">
          {da.routeStatus === 'idle' && (
            <div className="control-hint">
              지도를 클릭하거나 검색으로 <strong>출발지와 도착지</strong>를 지정하면
              자동차 경로를 그려드려요.
            </div>
          )}
          {da.routeStatus === 'awaiting-end' && (
            <div className="control-hint">나머지 지점도 지정해 주세요.</div>
          )}
          <div className="control-buttons">
            <button className="btn" onClick={da.swap} disabled={!da.start || !da.end}>
              ⇄ 출발·도착 바꾸기
            </button>
            <button
              className="btn"
              onClick={da.reset}
              disabled={!da.start && !da.end && !da.pending}
            >
              초기화
            </button>
          </div>
        </div>

        {da.routeStatus === 'routing' && (
          <div className="status-loading">
            <div className="spinner" />
            <span>자동차 경로 찾는 중...</span>
          </div>
        )}
        {da.errorMessage && (
          <div className="status-error">
            <span>{da.errorMessage}</span>
          </div>
        )}

        {da.baseRoute && (
          <div className="drive-summary">
            <span className="drive-summary-item">
              🚗 {formatDistance(da.baseRoute.distanceMeters)}
            </span>
            {da.baseRoute.durationSeconds != null && (
              <span className="drive-summary-item">
                ⏱ {formatDuration(da.baseRoute.durationSeconds)}
              </span>
            )}
            {selected?.route && (
              <span className="drive-summary-item via">
                경유 시 {formatDistance(selected.route.distanceMeters)}
                {selected.route.durationSeconds != null &&
                  ` · ${formatDuration(selected.route.durationSeconds)}`}
              </span>
            )}
          </div>
        )}

        <DetourPanel
          keyword={da.keyword}
          detourStatus={da.detourStatus}
          candidates={da.candidates}
          selectedCandidate={da.selectedCandidate}
          disabled={!da.baseRoute}
          onSearch={da.runKeywordSearch}
          onSelect={da.selectCandidate}
        />

        {tmapUrl && (
          <a className="tmap-link-btn" href={tmapUrl}>
            티맵으로 안내 시작
            <span className="tmap-link-sub">
              모바일에서 티맵 앱이 열립니다 (경유: {selected?.place.name})
            </span>
          </a>
        )}

        <footer className="sidebar-footer">
          경로 © T-map (SK open API) · 장소 검색 © Kakao
        </footer>
      </aside>
    </div>
  )
}
