import { useEffect, useState } from 'react'
import type { DetourStatus, RankedCandidate } from '../hooks/useDetourAnalysis'
import { CORRIDOR_MAX_DIST_M } from '../lib/corridorSearch'
import { formatDistance, formatDuration } from '../lib/format'

const QUICK_KEYWORDS = ['스타벅스', '편의점', '주유소', '맥도날드']

interface Props {
  keyword: string
  detourStatus: DetourStatus
  candidates: RankedCandidate[]
  selectedCandidate: number
  /** 기준 경로가 아직 없으면 비활성화 */
  disabled: boolean
  onSearch(keyword: string): void
  onSelect(index: number): void
}

/** 경유 시 추가 소요 배지 텍스트: "+4분 · +1.2km" */
function detourBadge(c: RankedCandidate): string {
  const parts: string[] = []
  if (c.extraSeconds != null)
    parts.push(c.extraSeconds < 30 ? '+0분' : `+${formatDuration(Math.max(c.extraSeconds, 60))}`)
  if (c.extraMeters != null) parts.push(`+${formatDistance(Math.max(c.extraMeters, 0))}`)
  return parts.join(' · ')
}

/** 경로 주변 키워드 검색 + '덜 돌아가는' 순위 리스트 */
export function DetourPanel({
  keyword,
  detourStatus,
  candidates,
  selectedCandidate,
  disabled,
  onSearch,
  onSelect,
}: Props) {
  const [input, setInput] = useState(keyword)
  useEffect(() => setInput(keyword), [keyword])

  const busy = detourStatus === 'searching' || detourStatus === 'ranking'
  const ranked = candidates.filter((c) => c.route)

  const submit = () => {
    const q = input.trim()
    if (q && !disabled && !busy) onSearch(q)
  }

  return (
    <section className="detour-panel">
      <h2>들를 곳 찾기</h2>
      <p className="detour-hint">
        프랜차이즈 등을 검색하면 경로에서 가장 덜 돌아가는 지점을 알려드려요.
      </p>
      <div className="search-input-wrap">
        <span className="search-dot waypoint" />
        <input
          className="search-input"
          value={input}
          placeholder="예: 스타벅스"
          disabled={disabled}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
        />
        <button
          className="btn search-btn"
          title="검색"
          aria-label="검색"
          disabled={disabled || busy || !input.trim()}
          onClick={submit}
        >
          {busy ? '…' : '🔍'}
        </button>
      </div>
      <div className="keyword-chips">
        {QUICK_KEYWORDS.map((k) => (
          <button
            key={k}
            className="keyword-chip"
            disabled={disabled || busy}
            onClick={() => {
              setInput(k)
              onSearch(k)
            }}
          >
            {k}
          </button>
        ))}
      </div>

      {disabled && (
        <p className="detour-hint sub">출발지와 도착지를 먼저 지정해 주세요.</p>
      )}

      {detourStatus === 'searching' && (
        <div className="status-loading">
          <div className="spinner" />
          <span>경로 주변에서 &lsquo;{keyword}&rsquo; 찾는 중...</span>
        </div>
      )}
      {detourStatus === 'ranking' && (
        <div className="status-loading">
          <div className="spinner" />
          <span>경유 경로를 비교하는 중...</span>
        </div>
      )}
      {detourStatus === 'empty' && (
        <p className="detour-hint sub">
          경로 주변 {formatDistance(CORRIDOR_MAX_DIST_M)} 이내에 결과가 없습니다.
        </p>
      )}

      {detourStatus === 'done' && ranked.length > 0 && (
        <ul className="candidate-list">
          {ranked.map((c, i) => (
            <li key={c.place.id}>
              <button
                className={`candidate-card${i === selectedCandidate ? ' selected' : ''}`}
                onClick={() => onSelect(i)}
              >
                <span className="candidate-rank">{i + 1}</span>
                <span className="candidate-body">
                  <span className="candidate-head">
                    <span className="candidate-name">{c.place.name}</span>
                    {i === 0 && <span className="variant-badge">최소 우회</span>}
                  </span>
                  {c.place.address && (
                    <span className="candidate-addr">{c.place.address}</span>
                  )}
                  <span className="candidate-meta">
                    경로에서 {formatDistance(c.distToRouteM)}
                  </span>
                </span>
                <span className="detour-badge">{detourBadge(c)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
