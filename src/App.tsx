import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { OsmPage } from './pages/OsmPage'
import { TmapPage } from './pages/TmapPage'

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
      <Routes>
        <Route path="/" element={<Navigate to="/osm" replace />} />
        <Route path="/osm" element={<OsmPage />} />
        <Route path="/tmap" element={<TmapPage />} />
        <Route path="*" element={<Navigate to="/osm" replace />} />
      </Routes>
    </>
  )
}
