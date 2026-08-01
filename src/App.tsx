import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { BottomNav } from './components/BottomNav'

// 라우트별 코드 분할 — /osm 방문자는 Kakao 코드를, /walk 방문자는 Leaflet을 받지 않게 함
const OsmPage = lazy(() =>
  import('./pages/OsmPage').then((m) => ({ default: m.OsmPage })),
)
const TmapPage = lazy(() =>
  import('./pages/TmapPage').then((m) => ({ default: m.TmapPage })),
)
const DrivePage = lazy(() =>
  import('./pages/DrivePage').then((m) => ({ default: m.DrivePage })),
)

function PageLoading() {
  return (
    <div className="status-loading" style={{ margin: 24 }}>
      <div className="spinner" />
      <span>페이지 불러오는 중...</span>
    </div>
  )
}

/** 구 공유 링크(/tmap?s=..&e=..) 호환 — <Navigate>는 search를 버리므로 직접 보존 */
function RedirectKeepQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={{ pathname: to, search }} replace />
}

export function App() {
  return (
    <div className="app-shell">
      <header className="top-bar">
        <span className="brand-logo">⛰️</span>
        <div className="top-bar-title">
          <h1>미리길</h1>
          <span className="brand-tagline">걷기·차량 경로 도우미</span>
        </div>
      </header>
      <main className="app-main">
        <ErrorBoundary>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<Navigate to="/walk" replace />} />
              {/* OSM 버전은 내비게이션에서 제외 — 주소 직접 입력 시에만 접근 가능 */}
              <Route path="/osm" element={<OsmPage />} />
              <Route path="/walk" element={<TmapPage />} />
              <Route path="/drive" element={<DrivePage />} />
              {/* 구 경로 호환: 공유 URL 쿼리를 유지한 채 /walk로 */}
              <Route path="/tmap" element={<RedirectKeepQuery to="/walk" />} />
              <Route path="*" element={<Navigate to="/walk" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <BottomNav />
    </div>
  )
}
