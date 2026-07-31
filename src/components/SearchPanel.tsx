import { useEffect, useRef, useState } from 'react'
import type { LngLat } from '../types'
import type { Geocoder, PlaceResult } from '../lib/geocode'

interface RowProps {
  kind: 'start' | 'end'
  label: string
  geocoder: Geocoder
  disabled?: boolean
  /** 지도 클릭 등 외부에서 지정된 지점의 표시 텍스트 — 바뀌면 입력창에 반영 */
  externalValue: string | null
  /** 현재 위치(GPS) 버튼 — 전달된 행에만 표시 */
  onLocate?: (p: LngLat) => void
  onSelect(kind: 'start' | 'end', place: PlaceResult): void
}

function SearchRow({ kind, label, geocoder, disabled, externalValue, onLocate, onSelect }: RowProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const locate = () => {
    if (!navigator.geolocation) {
      setError('이 브라우저에서는 위치 기능을 사용할 수 없습니다.')
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        onLocate?.({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      },
      (err) => {
        setLocating(false)
        setError(
          err.code === err.PERMISSION_DENIED
            ? '위치 권한이 거부되어 있습니다. 브라우저 설정에서 허용해 주세요.'
            : '현재 위치를 가져오지 못했습니다.',
        )
      },
      // 현위치 상시 추적(useMyLocation)이 돌고 있으면 캐시된 최신 좌표를 즉시 재사용
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 },
    )
  }

  // 지도 클릭·역지오코딩·스왑·초기화로 값이 바뀌면 입력창에 동기화
  useEffect(() => {
    setQuery(externalValue ?? '')
    setResults(null)
    setError(null)
  }, [externalValue])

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
        {onLocate && (
          <button
            className="btn locate-btn"
            title="현재 위치를 출발지로 지정"
            disabled={disabled || locating}
            onClick={locate}
          >
            {locating ? '찾는 중…' : '📍 현위치'}
          </button>
        )}
        <button
          className="btn search-btn"
          title="검색"
          aria-label="검색"
          disabled={disabled || searching || !query.trim()}
          onClick={() => void runSearch()}
        >
          {searching ? '…' : '🔍'}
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
  /** 출발/도착 입력창에 표시할 외부 지정 값 (지도 클릭 주소 등) */
  startValue?: string | null
  endValue?: string | null
  /** 현재 위치(GPS)를 출발지로 지정 */
  onLocate?: (p: LngLat) => void
  onSelect(kind: 'start' | 'end', place: PlaceResult): void
}

/** 장소 이름 검색으로 출발지/도착지를 지정하는 패널 (지도 클릭과 병행 사용 가능) */
export function SearchPanel({ geocoder, disabled, startValue, endValue, onLocate, onSelect }: Props) {
  return (
    <div className="search-panel">
      <SearchRow
        kind="start"
        label="출발지 검색 (예: 명동역)"
        geocoder={geocoder}
        disabled={disabled}
        externalValue={startValue ?? null}
        onLocate={onLocate}
        onSelect={onSelect}
      />
      <SearchRow
        kind="end"
        label="도착지 검색 (예: N서울타워)"
        geocoder={geocoder}
        disabled={disabled}
        externalValue={endValue ?? null}
        onSelect={onSelect}
      />
    </div>
  )
}
