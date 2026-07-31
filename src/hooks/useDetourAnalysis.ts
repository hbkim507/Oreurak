import { useCallback, useEffect, useRef, useState } from 'react'
import type { LngLat, RouteResult } from '../types'
import type { CandidatePlace, ReverseGeocoder } from '../lib/geocode'
import { haversineMeters } from '../lib/geo'
import { getCarRoute } from '../providers/tmapCarProvider'
import { searchAlongRoute } from '../lib/corridorSearch'
import type { PointLabels } from './useRouteAnalysis'

export type DriveRouteStatus = 'idle' | 'awaiting-end' | 'routing' | 'done' | 'error'
export type DetourStatus = 'idle' | 'searching' | 'ranking' | 'done' | 'empty' | 'error'

/** 기하 필터 통과 후보 중 실제 T-map 경유 경로를 계산할 상한 */
export const MAX_ROUTED_CANDIDATES = 4
/** 지도 마커로 보여줄 후보 총수 상한 (순위권 + 회색 점) */
const MAX_SHOWN_CANDIDATES = 10

export interface RankedCandidate {
  place: CandidatePlace
  /** 기준 경로 폴리라인까지의 최단거리 (m) */
  distToRouteM: number
  /** 경유 경로 — 순위권(MAX_ROUTED_CANDIDATES) 후보만 보유 */
  route: RouteResult | null
  /** 경유 시 추가 소요 시간 (초) — totalTime 결측 시 null */
  extraSeconds: number | null
  /** 경유 시 추가 거리 (m) */
  extraMeters: number | null
}

export interface UseDetourAnalysisResult {
  start: LngLat | null
  end: LngLat | null
  /** useRouteUrlSync 호환용 — 차량 페이지는 경유지 입력이 없어 항상 [] */
  waypoints: LngLat[]
  pending: LngLat | null
  pointLabels: PointLabels
  routeStatus: DriveRouteStatus
  baseRoute: RouteResult | null
  keyword: string
  detourStatus: DetourStatus
  /** 순위권(경유 경로 보유, 추가 시간 오름차순) 뒤에 마커용 나머지 후보 */
  candidates: RankedCandidate[]
  /** candidates 인덱스, -1 = 미선택 */
  selectedCandidate: number
  selectCandidate(index: number): void
  runKeywordSearch(keyword: string): void
  errorMessage: string | null
  handleMapClick(p: LngLat): void
  choosePending(kind: 'start' | 'end'): void
  cancelPending(): void
  setPoint(kind: 'start' | 'end', p: LngLat, label?: string): void
  restorePoints(s: LngLat | null, e: LngLat | null, wps: LngLat[]): void
  reset(): void
  swap(): void
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** useRouteUrlSync 의존성 배열이 매 렌더 재실행되지 않도록 참조 고정 */
const EMPTY_WAYPOINTS: LngLat[] = []

const coordText = (p: LngLat) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`

/** 라벨을 좌표 객체와 함께 저장해, 비동기 역지오코딩 결과가 옛 지점에 덮어쓰이지 않게 함 */
type LabeledPoint = { p: LngLat; text: string }

/** 순위 비교: 추가 시간(결측 시 추가 거리) 오름차순, 경유 경로 없는 후보는 뒤 */
function compareRanked(a: RankedCandidate, b: RankedCandidate): number {
  if (!!a.route !== !!b.route) return a.route ? -1 : 1
  if (!a.route) return a.distToRouteM - b.distToRouteM
  if (a.extraSeconds != null && b.extraSeconds != null && a.extraSeconds !== b.extraSeconds)
    return a.extraSeconds - b.extraSeconds
  return (a.extraMeters ?? Infinity) - (b.extraMeters ?? Infinity)
}

/**
 * 차량 페이지 상태머신 — 자동차 기준 경로를 구한 뒤, 키워드로 경로 주변
 * 후보 지점을 찾아 '경유했을 때 가장 덜 돌아가는' 순서로 순위를 매긴다.
 */
export function useDetourAnalysis(opts?: {
  reverseGeocode?: ReverseGeocoder
}): UseDetourAnalysisResult {
  const reverseGeocode = opts?.reverseGeocode
  const [start, setStart] = useState<LngLat | null>(null)
  const [end, setEnd] = useState<LngLat | null>(null)
  const [pending, setPending] = useState<LngLat | null>(null)
  const [labels, setLabels] = useState<{ start: LabeledPoint | null; end: LabeledPoint | null }>({
    start: null,
    end: null,
  })
  const [routeStatus, setRouteStatus] = useState<DriveRouteStatus>('idle')
  const [baseRoute, setBaseRoute] = useState<RouteResult | null>(null)
  const [keyword, setKeyword] = useState('')
  const [detourStatus, setDetourStatus] = useState<DetourStatus>('idle')
  const [candidates, setCandidates] = useState<RankedCandidate[]>([])
  const [selectedCandidate, setSelectedCandidate] = useState(-1)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // 기준 경로가 바뀌면 진행 중인 우회 계산도 무의미하므로 abort는 하나로 관리
  const abortRef = useRef<AbortController | null>(null)
  // 기준 경로 완료 시 이전 키워드로 자동 재검색하기 위한 최신값
  const keywordRef = useRef('')

  const abortCurrent = () => {
    abortRef.current?.abort()
    abortRef.current = null
  }

  const clearDetour = () => {
    setCandidates([])
    setSelectedCandidate(-1)
    setDetourStatus('idle')
  }

  const runDetour = useCallback(
    async (kw: string, base: RouteResult, s: LngLat, e: LngLat, signal: AbortSignal) => {
      setCandidates([])
      setSelectedCandidate(-1)
      setErrorMessage(null)
      try {
        setDetourStatus('searching')
        const corridor = await searchAlongRoute(kw, base.coords, { signal })
        if (signal.aborted) return
        if (corridor.length === 0) {
          setDetourStatus('empty')
          return
        }

        setDetourStatus('ranking')
        const toRoute = corridor.slice(0, MAX_ROUTED_CANDIDATES)
        const rest = corridor.slice(MAX_ROUTED_CANDIDATES, MAX_SHOWN_CANDIDATES)
        const settled = await Promise.allSettled(
          toRoute.map((c) => getCarRoute([s, c.place.lngLat, e], { signal })),
        )
        if (signal.aborted) return

        const routed: RankedCandidate[] = toRoute.map((c, i) => {
          const r = settled[i]
          const route = r.status === 'fulfilled' ? r.value : null
          return {
            place: c.place,
            distToRouteM: c.distToRouteM,
            route,
            extraSeconds:
              route?.durationSeconds != null && base.durationSeconds != null
                ? route.durationSeconds - base.durationSeconds
                : null,
            extraMeters: route ? route.distanceMeters - base.distanceMeters : null,
          }
        })
        if (routed.every((c) => c.route === null)) {
          const firstFail = settled.find(
            (r): r is PromiseRejectedResult => r.status === 'rejected',
          )
          throw firstFail?.reason ?? new Error('경유 경로 계산에 실패했습니다.')
        }

        routed.sort(compareRanked)
        setCandidates([
          ...routed,
          ...rest.map((c) => ({
            place: c.place,
            distToRouteM: c.distToRouteM,
            route: null,
            extraSeconds: null,
            extraMeters: null,
          })),
        ])
        setDetourStatus('done')
      } catch (err) {
        if (isAbort(err) || signal.aborted) return
        setDetourStatus('error')
        setErrorMessage(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      }
    },
    [],
  )

  const runRoutePipeline = useCallback(
    async (s: LngLat, e: LngLat) => {
      abortCurrent()
      const controller = new AbortController()
      abortRef.current = controller
      const { signal } = controller

      setErrorMessage(null)
      if (haversineMeters(s, e) < 10) {
        setRouteStatus('error')
        setErrorMessage('출발지와 도착지가 너무 가깝습니다(10m 미만). 다른 지점을 선택해 주세요.')
        return
      }

      try {
        setRouteStatus('routing')
        const base = await getCarRoute([s, e], { signal })
        if (signal.aborted) return
        setBaseRoute(base)
        setRouteStatus('done')
        // 키워드가 이미 있으면 새 경로 기준으로 자동 재검색
        if (keywordRef.current) void runDetour(keywordRef.current, base, s, e, signal)
      } catch (err) {
        if (isAbort(err) || signal.aborted) return
        setRouteStatus('error')
        setErrorMessage(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      }
    },
    [runDetour],
  )

  /** 지점 구성을 갱신하고, 출발·도착이 모두 있으면 기준 경로 탐색 시작 */
  const applyPoints = useCallback(
    (s: LngLat | null, e: LngLat | null) => {
      abortCurrent()
      setStart(s)
      setEnd(e)
      setBaseRoute(null)
      clearDetour()
      setErrorMessage(null)

      if (s && e) {
        void runRoutePipeline(s, e)
      } else {
        setRouteStatus(s || e ? 'awaiting-end' : 'idle')
      }
    },
    [runRoutePipeline],
  )

  const runKeywordSearch = useCallback(
    (kw: string) => {
      const trimmed = kw.trim()
      setKeyword(trimmed)
      keywordRef.current = trimmed
      if (!trimmed || !baseRoute || !start || !end) return
      // 기준 경로는 유지한 채 우회 계산만 다시 시작
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      void runDetour(trimmed, baseRoute, start, end, controller.signal)
    },
    [baseRoute, start, end, runDetour],
  )

  const setPointLabel = useCallback(
    (kind: 'start' | 'end', p: LngLat, text?: string) => {
      setLabels((prev) => ({ ...prev, [kind]: { p, text: text ?? coordText(p) } }))
      if (text || !reverseGeocode) return
      void reverseGeocode(p).then(
        (name) => {
          if (!name) return
          setLabels((prev) => {
            if (prev.start?.p === p) return { ...prev, start: { p, text: name } }
            if (prev.end?.p === p) return { ...prev, end: { p, text: name } }
            return prev
          })
        },
        () => {},
      )
    },
    [reverseGeocode],
  )

  const setPoint = useCallback(
    (kind: 'start' | 'end', p: LngLat, label?: string) => {
      if (kind === 'start') {
        applyPoints(p, end)
        setPointLabel('start', p, label)
      } else {
        applyPoints(start, p)
        setPointLabel('end', p, label)
      }
    },
    [start, end, applyPoints, setPointLabel],
  )

  const restorePoints = useCallback(
    (s: LngLat | null, e: LngLat | null, _wps: LngLat[]) => {
      applyPoints(s, e)
      if (s) setPointLabel('start', s)
      if (e) setPointLabel('end', e)
    },
    [applyPoints, setPointLabel],
  )

  const handleMapClick = useCallback(
    (p: LngLat) => {
      if (routeStatus === 'routing') return
      setPending(p)
    },
    [routeStatus],
  )

  const choosePending = useCallback(
    (kind: 'start' | 'end') => {
      if (!pending) return
      setPending(null)
      setPoint(kind, pending)
    },
    [pending, setPoint],
  )

  const cancelPending = useCallback(() => setPending(null), [])

  const selectCandidate = useCallback((index: number) => {
    setSelectedCandidate((prev) => (prev === index ? -1 : index))
  }, [])

  const reset = useCallback(() => {
    abortCurrent()
    setStart(null)
    setEnd(null)
    setPending(null)
    setLabels({ start: null, end: null })
    setBaseRoute(null)
    setKeyword('')
    keywordRef.current = ''
    clearDetour()
    setErrorMessage(null)
    setRouteStatus('idle')
  }, [])

  const swap = useCallback(() => {
    if (!start || !end) return
    applyPoints(end, start)
    setLabels((prev) => ({ start: prev.end, end: prev.start }))
  }, [start, end, applyPoints])

  // 언마운트 시 진행 중인 요청 중단
  useEffect(() => abortCurrent, [])

  return {
    start,
    end,
    waypoints: EMPTY_WAYPOINTS,
    pending,
    pointLabels: { start: labels.start?.text ?? null, end: labels.end?.text ?? null },
    routeStatus,
    baseRoute,
    keyword,
    detourStatus,
    candidates,
    selectedCandidate,
    selectCandidate,
    runKeywordSearch,
    errorMessage,
    handleMapClick,
    choosePending,
    cancelPending,
    setPoint,
    restorePoints,
    reset,
    swap,
  }
}
