import { useCallback, useEffect, useRef, useState } from 'react'
import type { LngLat, RouteAnalysis, RouteProvider, RouteResult } from '../types'
import { haversineMeters, resamplePolyline } from '../lib/geo'
import { fetchElevations } from '../lib/elevation'
import { analyzeRoute } from '../lib/analysis'

export type AnalysisStatus =
  | 'idle'
  | 'awaiting-end'
  | 'routing'
  | 'fetching-elevation'
  | 'done'
  | 'error'

export interface UseRouteAnalysisResult {
  start: LngLat | null
  end: LngLat | null
  status: AnalysisStatus
  route: RouteResult | null
  analysis: RouteAnalysis | null
  errorMessage: string | null
  handleMapClick(p: LngLat): void
  /** 검색 등으로 출발/도착 지점을 직접 지정. 두 지점이 모두 갖춰지면 자동 분석 */
  setPoint(kind: 'start' | 'end', p: LngLat): void
  reset(): void
  swap(): void
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/**
 * 두 페이지(/osm, /tmap)가 공유하는 경로 분석 상태머신.
 * 클릭 1 = 출발지, 클릭 2 = 도착지 → 자동 분석, 완료/에러 후 클릭 = 새 출발지.
 */
export function useRouteAnalysis(provider: RouteProvider): UseRouteAnalysisResult {
  const [start, setStart] = useState<LngLat | null>(null)
  const [end, setEnd] = useState<LngLat | null>(null)
  const [status, setStatus] = useState<AnalysisStatus>('idle')
  const [route, setRoute] = useState<RouteResult | null>(null)
  const [analysis, setAnalysis] = useState<RouteAnalysis | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  const abortCurrent = () => {
    abortRef.current?.abort()
    abortRef.current = null
  }

  const runPipeline = useCallback(
    async (s: LngLat, e: LngLat) => {
      abortCurrent()
      const controller = new AbortController()
      abortRef.current = controller
      const { signal } = controller

      setRoute(null)
      setAnalysis(null)
      setErrorMessage(null)

      if (haversineMeters(s, e) < 10) {
        setStatus('error')
        setErrorMessage('출발지와 도착지가 너무 가깝습니다. 다른 지점을 선택해 주세요.')
        return
      }

      try {
        setStatus('routing')
        const routeResult = await provider.getRoute(s, e, { signal })
        if (signal.aborted) return
        setRoute(routeResult)

        setStatus('fetching-elevation')
        const { points, cumDists, stepUsed } = resamplePolyline(routeResult.coords)
        const elevations = await fetchElevations(points, { signal })
        if (signal.aborted) return

        setAnalysis(analyzeRoute(points, cumDists, elevations, { stepUsed }))
        setStatus('done')
      } catch (err) {
        if (isAbort(err) || signal.aborted) return
        setStatus('error')
        setErrorMessage(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      }
    },
    [provider],
  )

  const handleMapClick = useCallback(
    (p: LngLat) => {
      if (status === 'routing' || status === 'fetching-elevation') return
      if (status === 'idle') {
        setStart(p)
        // (검색으로) 도착지가 먼저 지정되어 있으면 바로 분석 시작
        if (end) void runPipeline(p, end)
        else setStatus('awaiting-end')
        return
      }
      if (status === 'awaiting-end' && start) {
        setEnd(p)
        void runPipeline(start, p)
        return
      }
      // done / error → 이 클릭을 새 출발지로 삼아 다시 시작
      abortCurrent()
      setStart(p)
      setEnd(null)
      setRoute(null)
      setAnalysis(null)
      setErrorMessage(null)
      setStatus('awaiting-end')
    },
    [status, start, end, runPipeline],
  )

  const setPoint = useCallback(
    (kind: 'start' | 'end', p: LngLat) => {
      abortCurrent()
      setRoute(null)
      setAnalysis(null)
      setErrorMessage(null)

      const nextStart = kind === 'start' ? p : start
      const nextEnd = kind === 'end' ? p : end
      setStart(nextStart)
      setEnd(nextEnd)

      if (nextStart && nextEnd) {
        void runPipeline(nextStart, nextEnd)
      } else {
        setStatus(nextStart ? 'awaiting-end' : 'idle')
      }
    },
    [start, end, runPipeline],
  )

  const reset = useCallback(() => {
    abortCurrent()
    setStart(null)
    setEnd(null)
    setRoute(null)
    setAnalysis(null)
    setErrorMessage(null)
    setStatus('idle')
  }, [])

  const swap = useCallback(() => {
    if (!start || !end) return
    setStart(end)
    setEnd(start)
    void runPipeline(end, start)
  }, [start, end, runPipeline])

  // 언마운트 시 진행 중인 요청 중단
  useEffect(() => abortCurrent, [])

  return { start, end, status, route, analysis, errorMessage, handleMapClick, setPoint, reset, swap }
}
