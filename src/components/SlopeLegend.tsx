import { SLOPE_BUCKET_LABELS, SLOPE_COLORS } from '../lib/analysis'
import type { SlopeBucket } from '../types'

const BUCKETS: SlopeBucket[] = ['flat', 'moderate', 'steep', 'verySteep']

export function SlopeLegend() {
  return (
    <div className="legend-section">
      <h2>경사 색상 범례</h2>
      <div className="legend-list">
        {BUCKETS.map((b) => (
          <div key={b} className="legend-item">
            <span className="legend-chip" style={{ background: SLOPE_COLORS[b] }} />
            <span>{SLOPE_BUCKET_LABELS[b]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
