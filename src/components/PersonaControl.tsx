import type { Persona } from '../types'
import { PERSONAS, PERSONA_ICONS, PERSONA_LABELS } from '../lib/analysis'

interface Props {
  selected: Persona | null
  onSelect(p: Persona | null): void
}

/**
 * 지도 위 이용 유형(휠체어/유모차/러닝) 선택 컨트롤 — 줌 컨트롤처럼
 * 흰 박스에 아이콘 버튼을 세로로 쌓은 형태. 재클릭하면 해제된다.
 */
export function PersonaControl({ selected, onSelect }: Props) {
  return (
    <div className="persona-control" role="group" aria-label="이용 유형 선택">
      {PERSONAS.map((p) => (
        <button
          key={p}
          className={`persona-control-btn${p === selected ? ' active' : ''}`}
          aria-pressed={p === selected}
          onClick={() => onSelect(p === selected ? null : p)}
        >
          <span className="persona-control-icon">{PERSONA_ICONS[p]}</span>
          <span className="persona-control-name">{PERSONA_LABELS[p]}</span>
        </button>
      ))}
    </div>
  )
}
