import type { ReactNode } from 'react'
import type { UseRouteAnalysisResult } from '../hooks/useRouteAnalysis'
import { ControlBar } from './ControlBar'
import { StatusMessage } from './StatusMessage'
import { StatsPanel } from './StatsPanel'
import { ElevationChart } from './ElevationChart'
import { SlopeLegend } from './SlopeLegend'

interface Props {
  ra: UseRouteAnalysisResult
  /** 사이드바 상단에 페이지별 안내(예: T-map 키 경고)를 끼워 넣을 때 사용 */
  banner?: ReactNode
  /** 장소 검색 패널 (페이지별 지오코더 사용) */
  search?: ReactNode
}

/** 두 페이지(/osm, /tmap)가 공유하는 사이드바 구성 */
export function AnalysisSidebar({ ra, banner, search }: Props) {
  return (
    <aside className="sidebar">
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
      <SlopeLegend />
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
