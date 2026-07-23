import { useRef, useState } from 'react'
import type { Geocoder, PlaceResult } from '../lib/geocode'

interface RowProps {
  kind: 'start' | 'end'
  label: string
  geocoder: Geocoder
  disabled?: boolean
  onSelect(kind: 'start' | 'end', place: PlaceResult): void
}

function SearchRow({ kind, label, geocoder, disabled, onSelect }: RowProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const runSearch = async () => {
    const q = query.trim()
    if (!q || searching) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setSearching(true)
    setError(null)
    setResults(null)
    try {
      const found = await geocoder(q, { signal: controller.signal })
      if (controller.signal.aborted) return
      setResults(found)
      if (found.length === 0) setError('검색 결과가 없습니다.')
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(e instanceof Error ? e.message : '검색에 실패했습니다.')
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }

  const pick = (place: PlaceResult) => {
    setQuery(place.name)
    setResults(null)
    setError(null)
    onSelect(kind, place)
  }

  return (
    <div className="search-row">
      <div className="search-input-wrap">
        <span className={`search-dot ${kind}`} />
        <input
          className="search-input"
          value={query}
          placeholder={label}
          disabled={disabled}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void runSearch()
          }}
        />
        <button
          className="btn search-btn"
          disabled={disabled || searching || !query.trim()}
          onClick={() => void runSearch()}
        >
          {searching ? '검색중' : '검색'}
        </button>
      </div>

      {error && <div className="search-error">{error}</div>}

      {results && results.length > 0 && (
        <ul className="search-results">
          {results.map((r, i) => (
            <li key={i}>
              <button onClick={() => pick(r)}>
                <span className="search-result-name">{r.name}</span>
                {r.address && <span className="search-result-addr">{r.address}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface Props {
  geocoder: Geocoder
  disabled?: boolean
  onSelect(kind: 'start' | 'end', place: PlaceResult): void
}

/** 장소 이름 검색으로 출발지/도착지를 지정하는 패널 (지도 클릭과 병행 사용 가능) */
export function SearchPanel({ geocoder, disabled, onSelect }: Props) {
  return (
    <div className="search-panel">
      <SearchRow
        kind="start"
        label="출발지 검색 (예: 명동역)"
        geocoder={geocoder}
        disabled={disabled}
        onSelect={onSelect}
      />
      <SearchRow
        kind="end"
        label="도착지 검색 (예: N서울타워)"
        geocoder={geocoder}
        disabled={disabled}
        onSelect={onSelect}
      />
    </div>
  )
}
