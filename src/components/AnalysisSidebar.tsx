import { useState, type ReactNode } from 'react'
import type { UseRouteAnalysisResult } from '../hooks/useRouteAnalysis'
import { ControlBar } from './ControlBar'
import { StatusMessage } from './StatusMessage'
import { StatsPanel } from './StatsPanel'
import { ElevationChart } from './ElevationChart'

interface Props {
  ra: UseRouteAnalysisResult
  /** 사이드바 상단에 페이지별 안내(예: T-map 키 경고)를 끼워 넣을 때 사용 */
  banner?: ReactNode
  /** 장소 검색 패널 (페이지별 지오코더 사용) */
  search?: ReactNode
}

/** 지도 위에 떠 있는 플로팅 패널 — 모바일에서는 하단 시트로 변신 */
export function AnalysisSidebar({ ra, banner, search }: Props) {
  // 모바일 바텀시트 접기/펼치기 (데스크톱에서는 핸들이 숨겨져 항상 펼침)
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
      <button
        className="sheet-handle"
        onClick={() => setCollapsed((c) => !c)}
        aria-label="패널 접기/펼치기"
      >
        <span />
      </button>

      <div className="panel-brand">
        <span className="brand-logo">⛰️</span>
        <div>
          <h1>오르락</h1>
          <div className="brand-tagline">걷기 경로 경사 분석</div>
        </div>
      </div>

      {banner}
      {search}
      <ControlBar status={ra.status} onReset={ra.reset} onSwap={ra.swap} />
      <StatusMessage status={ra.status} errorMessage={ra.errorMessage} onRetry={ra.reset} />
      {ra.analysis && (
        <>
          <StatsPanel analysis={ra.analysis} />
          <ElevationChart analysis={ra.analysis} />
        </>
      )}
      <footer className="sidebar-footer">
        지도·검색 데이터 ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>{' '}
        contributors (Nominatim) · Kakao · 고도 데이터 ©{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{' '}
        (Copernicus DEM)
      </footer>
    </aside>
  )
}
