import type { RouteAnalysis } from '../types'
import { DIFFICULTY_COLORS } from '../lib/analysis'
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatSlope,
} from '../lib/format'

interface Props {
  analysis: RouteAnalysis
}

export function StatsPanel({ analysis }: Props) {
  return (
    <div className="stats-panel">
      <h2>경로 분석 결과</h2>

      <div>
        <span
          className="difficulty-badge"
          style={{ background: DIFFICULTY_COLORS[analysis.difficulty.level] }}
        >
          난이도: {analysis.difficulty.label}
        </span>
      </div>

      <div className="stats-grid">
        <div className="stat-item">
          <div className="stat-label">총 거리</div>
          <div className="stat-value">{formatDistance(analysis.totalDistance)}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">예상 소요 시간</div>
          <div className="stat-value">{formatDuration(analysis.estimatedSeconds)}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">총 오르막 ↑</div>
          <div className="stat-value">{formatElevation(analysis.totalAscent)}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">총 내리막 ↓</div>
          <div className="stat-value">{formatElevation(analysis.totalDescent)}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">최대 경사</div>
          <div className="stat-value">
            {formatSlope(analysis.maxSlopeDegrees, analysis.maxSlopePercent)}
          </div>
        </div>
        <div className="stat-item">
          <div className="stat-label">평균 경사</div>
          <div className="stat-value">
            {formatSlope(analysis.avgSlopeDegrees, analysis.avgSlopePercent)}
          </div>
        </div>
        <div className="stat-item">
          <div className="stat-label">최고 고도</div>
          <div className="stat-value">{formatElevation(analysis.maxElevation)}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">최저 고도</div>
          <div className="stat-value">{formatElevation(analysis.minElevation)}</div>
        </div>
      </div>

      {analysis.warnings.map((w) => (
        <div key={w} className="stats-warning">
          ⚠️ {w}
        </div>
      ))}
    </div>
  )
}
