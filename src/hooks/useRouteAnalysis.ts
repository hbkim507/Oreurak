import { useCallback, useEffect, useRef, useState } from 'react'
import type { LngLat, PointKind, RouteAnalysis, RouteProvider, RouteResult } from '../types'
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

/** T-map passList가 최대 5개까지만 지원하므로 공통 상한으로 사용 */
export const MAX_WAYPOINTS = 5

export interface UseRouteAnalysisResult {
  start: LngLat | null
  end: LngLat | null
  waypoints: LngLat[]
  /** 지도 클릭 후 출발/경유/도착 선택을 기다리는 지점 */
  pending: LngLat | null
  status: AnalysisStatus
  route: RouteResult | null
  analysis: RouteAnalysis | null
  errorMessage: string | null
  handleMapClick(p: LngLat): void
  /** pending 지점을 출발/경유/도착으로 확정 */
  choosePending(kind: PointKind): void
  cancelPending(): void
  removeWaypoint(index: number): void
  /** 검색 등으로 지점을 직접 지정. 출발·도착이 모두 갖춰지면 자동 분석 */
  setPoint(kind: PointKind, p: LngLat): void
  reset(): void
  swap(): void
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/**
 * 두 페이지(/osm, /tmap)가 공유하는 경로 분석 상태머신.
 * 지도 클릭 → pending 지점 → 출발/경유/도착 선택 → 출발·도착이 모두 있으면 자동 분석.
 */
export function useRouteAnalysis(provider: RouteProvider): UseRouteAnalysisResult {
  const [start, setStart] = useState<LngLat | null>(null)
  const [end, setEnd] = useState<LngLat | null>(null)
  const [waypoints, setWaypoints] = useState<LngLat[]>([])
  const [pending, setPending] = useState<LngLat | null>(null)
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
    async (points: LngLat[]) => {
      abortCurrent()
      const controller = new AbortController()
      abortRef.current = controller
      const { signal } = controller

      setRoute(null)
      setAnalysis(null)
      setErrorMessage(null)

      for (let i = 1; i < points.length; i++) {
        if (haversineMeters(points[i - 1], points[i]) < 10) {
          setStatus('error')
          setErrorMessage('지점끼리 너무 가깝습니다(10m 미만). 다른 지점을 선택해 주세요.')
          return
        }
      }

      try {
        setStatus('routing')
        const routeResult = await provider.getRoute(points, { signal })
        if (signal.aborted) return
        setRoute(routeResult)

        setStatus('fetching-elevation')
        const { points: samples, cumDists, stepUsed } = resamplePolyline(routeResult.coords)
        const elevations = await fetchElevations(samples, { signal })
        if (signal.aborted) return

        setAnalysis(analyzeRoute(samples, cumDists, elevations, { stepUsed }))
        setStatus('done')
      } catch (err) {
        if (isAbort(err) || signal.aborted) return
        setStatus('error')
        setErrorMessage(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      }
    },
    [provider],
  )

  /** 지점 구성을 갱신하고, 출발·도착이 모두 있으면 분석 시작 */
  const applyPoints = useCallback(
    (s: LngLat | null, e: LngLat | null, wps: LngLat[]) => {
      abortCurrent()
      setStart(s)
      setEnd(e)
      setWaypoints(wps)
      setRoute(null)
      setAnalysis(null)
      setErrorMessage(null)

      if (s && e) {
        void runPipeline([s, ...wps, e])
      } else {
        setStatus(s || e || wps.length ? 'awaiting-end' : 'idle')
      }
    },
    [runPipeline],
  )

  const setPoint = useCallback(
    (kind: PointKind, p: LngLat) => {
      if (kind === 'start') applyPoints(p, end, waypoints)
      else if (kind === 'end') applyPoints(start, p, waypoints)
      else {
        if (waypoints.length >= MAX_WAYPOINTS) return
        applyPoints(start, end, [...waypoints, p])
      }
    },
    [start, end, waypoints, applyPoints],
  )

  const handleMapClick = useCallback(
    (p: LngLat) => {
      if (status === 'routing' || status === 'fetching-elevation') return
      setPending(p)
    },
    [status],
  )

  const choosePending = useCallback(
    (kind: PointKind) => {
      if (!pending) return
      setPending(null)
      setPoint(kind, pending)
    },
    [pending, setPoint],
  )

  const cancelPending = useCallback(() => setPending(null), [])

  const removeWaypoint = useCallback(
    (index: number) => {
      applyPoints(
        start,
        end,
        waypoints.filter((_, i) => i !== index),
      )
    },
    [start, end, waypoints, applyPoints],
  )

  const reset = useCallback(() => {
    abortCurrent()
    setStart(null)
    setEnd(null)
    setWaypoints([])
    setPending(null)
    setRoute(null)
    setAnalysis(null)
    setErrorMessage(null)
    setStatus('idle')
  }, [])

  const swap = useCallback(() => {
    if (!start || !end) return
    applyPoints(end, start, [...waypoints].reverse())
  }, [start, end, waypoints, applyPoints])

  // 언마운트 시 진행 중인 요청 중단
  useEffect(() => abortCurrent, [])

  return {
    start,
    end,
    waypoints,
    pending,
    status,
    route,
    analysis,
    errorMessage,
    handleMapClick,
    choosePending,
    cancelPending,
    removeWaypoint,
    setPoint,
    reset,
    swap,
  }
}
