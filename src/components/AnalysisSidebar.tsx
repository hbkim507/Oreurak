import type { ReactNode } from 'react'
import type { UseRouteAnalysisResult } from '../hooks/useRouteAnalysis'
import { ControlBar } from './ControlBar'
import { StatusMessage } from './StatusMessage'
import { RouteVariantPicker } from './RouteVariantPicker'
import { PersonaGradePanel } from './PersonaGradePanel'
import { StatsPanel } from './StatsPanel'
import { ElevationChart } from './ElevationChart'

interface Props {
  ra: UseRouteAnalysisResult
  /** 모바일 바텀시트 접힘 상태 — 지도 fit 패딩과 연동하기 위해 페이지가 소유 */
  collapsed: boolean
  onToggleCollapsed(): void
  /** 사이드바 상단에 페이지별 안내(예: T-map 키 경고)를 끼워 넣을 때 사용 */
  banner?: ReactNode
  /** 장소 검색 패널 (페이지별 지오코더 사용) */
  search?: ReactNode
}

/** 지도 위에 떠 있는 플로팅 패널 — 모바일에서는 하단 시트로 변신 */
export function AnalysisSidebar({ ra, collapsed, onToggleCollapsed, banner, search }: Props) {
  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
      <button
        className="sheet-handle"
        onClick={onToggleCollapsed}
        aria-label="패널 접기/펼치기"
      >
        <span />
      </button>

      {banner}
      {search}
      <ControlBar status={ra.status} onReset={ra.reset} onSwap={ra.swap} />
      <StatusMessage status={ra.status} errorMessage={ra.errorMessage} onRetry={ra.reset} />
      <RouteVariantPicker
        variants={ra.variants}
        selected={ra.selectedVariant}
        gentlest={ra.gentlestVariant}
        onSelect={ra.selectVariant}
        persona={ra.persona}
      />
      {ra.analysis && (
        <>
          <PersonaGradePanel
            analysis={ra.analysis}
            selected={ra.persona}
            onSelect={ra.setPersona}
          />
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
