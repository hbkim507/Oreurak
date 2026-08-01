import type { Persona, RouteAnalysis } from '../types'
import {
  PERSONAS,
  PERSONA_GRADE_COLORS,
  PERSONA_ICONS,
  PERSONA_LABELS,
} from '../lib/analysis'

interface Props {
  analysis: RouteAnalysis
  selected: Persona | null
  onSelect(p: Persona | null): void
}

/**
 * 휠체어/유모차/러닝 이용 유형별 난이도 비교 카드.
 * 카드를 누르면 해당 유형이 선택되어 지도 컨트롤과 동기화된다.
 */
export function PersonaGradePanel({ analysis, selected, onSelect }: Props) {
  return (
    <div className="persona-panel">
      <h2>이용 유형별 난이도</h2>
      <div className="persona-cards">
        {PERSONAS.map((p) => {
          const grade = analysis.personaGrades[p]
          return (
            <button
              key={p}
              className={`persona-card${p === selected ? ' selected' : ''}`}
              aria-pressed={p === selected}
              onClick={() => onSelect(p === selected ? null : p)}
            >
              <div className="persona-card-head">
                <span>{PERSONA_ICONS[p]}</span>
                <span>{PERSONA_LABELS[p]}</span>
              </div>
              <span
                className="persona-grade-badge"
                style={{ background: PERSONA_GRADE_COLORS[grade.level] }}
              >
                {grade.label}
              </span>
              <div className="persona-basis">{grade.reason}</div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
