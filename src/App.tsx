import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'

// 라우트별 코드 분할 — /osm 방문자는 Kakao 코드를, /tmap 방문자는 Leaflet을 받지 않게 함
const OsmPage = lazy(() =>
  import('./pages/OsmPage').then((m) => ({ default: m.OsmPage })),
)
const TmapPage = lazy(() =>
  import('./pages/TmapPage').then((m) => ({ default: m.TmapPage })),
)

function PageLoading() {
  return (
    <div className="status-loading" style={{ margin: 24 }}>
      <div className="spinner" />
      <span>페이지 불러오는 중...</span>
    </div>
  )
}

export function App() {
  return (
    <div className="app-shell">
      <header className="top-bar">
        <span className="brand-logo">⛰️</span>
        <div className="top-bar-title">
          <h1>오르락</h1>
          <span className="brand-tagline">걷기 경로 경사 분석</span>
        </div>
      </header>
      <main className="app-main">
        <ErrorBoundary>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<Navigate to="/tmap" replace />} />
              {/* OSM 버전은 내비게이션에서 제외 — 주소 직접 입력 시에만 접근 가능 */}
              <Route path="/osm" element={<OsmPage />} />
              <Route path="/tmap" element={<TmapPage />} />
              <Route path="*" element={<Navigate to="/tmap" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  )
}
