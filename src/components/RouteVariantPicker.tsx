import type { AnalyzedVariant } from '../hooks/useRouteAnalysis'
import type { Persona } from '../types'
import { DIFFICULTY_COLORS, PERSONA_GRADE_COLORS, PERSONA_ICONS } from '../lib/analysis'
import { formatDistance, formatDuration, formatElevation } from '../lib/format'

interface Props {
  variants: AnalyzedVariant[]
  selected: number
  /** '가장 완만' 배지를 붙일 인덱스 */
  gentlest: number
  onSelect(index: number): void
  /** 선택된 이용 유형 — 있으면 각 카드에 해당 유형 등급을 함께 표시 */
  persona?: Persona | null
}

/**
 * 탐색 전략별 대안 경로 비교 카드.
 * 서로 다른 경로가 2개 이상일 때만 표시 — 카드를 누르면 해당 경로가 지도·통계에 반영된다.
 */
export function RouteVariantPicker({ variants, selected, gentlest, onSelect, persona }: Props) {
  if (variants.length < 2) return null

  return (
    <div className="variant-picker">
      <h2>경로 비교</h2>
      <div className="variant-cards">
        {variants.map((v, i) => (
          <button
            key={v.key}
            className={`variant-card${i === selected ? ' selected' : ''}`}
            onClick={() => onSelect(i)}
          >
            <div className="variant-head">
              <span className="variant-label">{v.label}</span>
              {i === gentlest && <span className="variant-badge">가장 완만</span>}
            </div>
            <div className="variant-stats">
              <span>{formatDistance(v.analysis.totalDistance)}</span>
              <span>↑ {formatElevation(v.analysis.totalAscent)}</span>
              <span>{formatDuration(v.analysis.estimatedSeconds)}</span>
            </div>
            <div
              className="variant-difficulty"
              style={{ color: DIFFICULTY_COLORS[v.analysis.difficulty.level] }}
            >
              난이도 {v.analysis.difficulty.label}
            </div>
            {persona && (
              <div
                className="variant-persona"
                style={{ color: PERSONA_GRADE_COLORS[v.analysis.personaGrades[persona].level] }}
              >
                {PERSONA_ICONS[persona]} {v.analysis.personaGrades[persona].label}
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
