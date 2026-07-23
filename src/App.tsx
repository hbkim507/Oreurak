import { lazy, Suspense } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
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
    <>
      <header className="app-header">
        <h1>오르락</h1>
        <span className="app-tagline">걷기 경로 경사 분석</span>
        <nav className="app-nav">
          <NavLink to="/osm">무료 지도 (OSM)</NavLink>
          <NavLink to="/tmap">국내 지도 (Kakao + T-map)</NavLink>
        </nav>
      </header>
      <ErrorBoundary>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Navigate to="/osm" replace />} />
            <Route path="/osm" element={<OsmPage />} />
            <Route path="/tmap" element={<TmapPage />} />
            <Route path="*" element={<Navigate to="/osm" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </>
  )
}
