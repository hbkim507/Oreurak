import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  LngLat,
  Persona,
  PointKind,
  RouteAnalysis,
  RouteProvider,
  RouteResult,
  RouteVariant,
} from '../types'
import type { ReverseGeocoder } from '../lib/geocode'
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

/** 검색 필드에 표시할 출발/도착 텍스트 (검색 선택 이름 또는 지도 클릭 주소) */
export interface PointLabels {
  start: string | null
  end: string | null
}

/** 탐색 전략별 대안 경로 + 고도 분석 결과 */
export interface AnalyzedVariant extends RouteVariant {
  analysis: RouteAnalysis
}

/** '가장 완만' 판정: 총 오르막 최소, 동률(±1m)이면 평균 |경사| 낮은 쪽 */
export function gentlestVariantIndex(variants: AnalyzedVariant[]): number {
  let best = 0
  for (let i = 1; i < variants.length; i++) {
    const a = variants[i].analysis
    const b = variants[best].analysis
    if (a.totalAscent < b.totalAscent - 1) best = i
    else if (Math.abs(a.totalAscent - b.totalAscent) <= 1 && a.avgSlopePercent < b.avgSlopePercent)
      best = i
  }
  return best
}

export interface UseRouteAnalysisResult {
  start: LngLat | null
  end: LngLat | null
  waypoints: LngLat[]
  /** 지도 클릭 후 출발/경유/도착 선택을 기다리는 지점 */
  pending: LngLat | null
  status: AnalysisStatus
  /** 현재 선택된 대안 경로 (variants[selectedVariant]) */
  route: RouteResult | null
  analysis: RouteAnalysis | null
  /** 탐색 전략별 대안 경로 (동일 geometry는 라벨 병합됨) */
  variants: AnalyzedVariant[]
  selectedVariant: number
  /** variants 중 '가장 완만' 인덱스 (비교 배지용) */
  gentlestVariant: number
  selectVariant(index: number): void
  /** 강조 중인 이용 유형 (휠체어/유모차/러닝) — null이면 선택 없음 */
  persona: Persona | null
  setPersona(p: Persona | null): void
  errorMessage: string | null
  pointLabels: PointLabels
  handleMapClick(p: LngLat): void
  /** pending 지점을 출발/경유/도착으로 확정 */
  choosePending(kind: PointKind): void
  cancelPending(): void
  removeWaypoint(index: number): void
  /** 검색 등으로 지점을 직접 지정. 출발·도착이 모두 갖춰지면 자동 분석 */
  setPoint(kind: PointKind, p: LngLat, label?: string): void
  /** 공유 URL 등에서 지점 일괄 복원 */
  restorePoints(s: LngLat | null, e: LngLat | null, wps: LngLat[]): void
  reset(): void
  swap(): void
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** 역지오코딩 전/실패 시 검색 필드에 보여줄 좌표 텍스트 (~1m 정밀도) */
const coordText = (p: LngLat) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`

/** 라벨을 좌표 객체와 함께 저장해, 비동기 역지오코딩 결과가 옛 지점에 덮어쓰이지 않게 함 */
type LabeledPoint = { p: LngLat; text: string }

/**
 * 두 페이지(/osm, /tmap)가 공유하는 경로 분석 상태머신.
 * 지도 클릭 → pending 지점 → 출발/경유/도착 선택 → 출발·도착이 모두 있으면 자동 분석.
 */
export function useRouteAnalysis(
  provider: RouteProvider,
  opts?: { reverseGeocode?: ReverseGeocoder },
): UseRouteAnalysisResult {
  const reverseGeocode = opts?.reverseGeocode
  const [start, setStart] = useState<LngLat | null>(null)
  const [end, setEnd] = useState<LngLat | null>(null)
  const [waypoints, setWaypoints] = useState<LngLat[]>([])
  const [pending, setPending] = useState<LngLat | null>(null)
  const [labels, setLabels] = useState<{ start: LabeledPoint | null; end: LabeledPoint | null }>({
    start: null,
    end: null,
  })
  const [status, setStatus] = useState<AnalysisStatus>('idle')
  const [variants, setVariants] = useState<AnalyzedVariant[]>([])
  const [selectedVariant, setSelectedVariant] = useState(0)
  // 이용 유형 선택 — 경로 상태가 아니라 이용자 특성이므로 reset()에서 초기화하지 않음
  const [persona, setPersona] = useState<Persona | null>(null)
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

      setVariants([])
      setSelectedVariant(0)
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
        // 지원 시 여러 탐색 전략(추천/최단/계단 회피 등)으로 대안 경로를 함께 구한다
        const rawVariants: RouteVariant[] = provider.getRouteVariants
          ? await provider.getRouteVariants(points, { signal })
          : [{ key: 'default', label: '기본', route: await provider.getRoute(points, { signal }) }]
        if (signal.aborted) return

        // 동일 geometry는 하나로 합치고 라벨만 병합 (예: '추천·최단')
        const byGeometry = new Map<string, RouteVariant>()
        for (const v of rawVariants) {
          const key = v.route.coords
            .map((c) => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`)
            .join(';')
          const existing = byGeometry.get(key)
          if (existing) existing.label += `·${v.label}`
          else byGeometry.set(key, { ...v })
        }

        setStatus('fetching-elevation')
        const settled = await Promise.allSettled(
          [...byGeometry.values()].map(async (v): Promise<AnalyzedVariant> => {
            const { points: samples, cumDists, stepUsed } = resamplePolyline(v.route.coords)
            const elevations = await fetchElevations(samples, { signal })
            return { ...v, analysis: analyzeRoute(samples, cumDists, elevations, { stepUsed }) }
          }),
        )
        if (signal.aborted) return

        const analyzed = settled
          .filter((s): s is PromiseFulfilledResult<AnalyzedVariant> => s.status === 'fulfilled')
          .map((s) => s.value)
        if (analyzed.length === 0) {
          throw (settled[0] as PromiseRejectedResult).reason
        }

        setVariants(analyzed)
        // 앱 목적(평지길 찾기)에 맞게 가장 완만한 경로를 기본 선택
        setSelectedVariant(gentlestVariantIndex(analyzed))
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
      setVariants([])
      setSelectedVariant(0)
      setErrorMessage(null)

      if (s && e) {
        void runPipeline([s, ...wps, e])
      } else {
        setStatus(s || e || wps.length ? 'awaiting-end' : 'idle')
      }
    },
    [runPipeline],
  )

  /**
   * 출발/도착 라벨 지정 — 이름이 없으면 좌표를 즉시 표시하고 역지오코딩으로 주소 갱신.
   * 비동기 완료 시점에 같은 좌표 객체가 여전히 그 자리에 있을 때만 반영(스왑·교체와 경합 방지).
   */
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
    (kind: PointKind, p: LngLat, label?: string) => {
      if (kind === 'start') {
        applyPoints(p, end, waypoints)
        setPointLabel('start', p, label)
      } else if (kind === 'end') {
        applyPoints(start, p, waypoints)
        setPointLabel('end', p, label)
      } else {
        if (waypoints.length >= MAX_WAYPOINTS) return
        applyPoints(start, end, [...waypoints, p])
      }
    },
    [start, end, waypoints, applyPoints, setPointLabel],
  )

  const restorePoints = useCallback(
    (s: LngLat | null, e: LngLat | null, wps: LngLat[]) => {
      applyPoints(s, e, wps.slice(0, MAX_WAYPOINTS))
      if (s) setPointLabel('start', s)
      if (e) setPointLabel('end', e)
    },
    [applyPoints, setPointLabel],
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
    setLabels({ start: null, end: null })
    setVariants([])
    setSelectedVariant(0)
    setErrorMessage(null)
    setStatus('idle')
  }, [])

  const selectVariant = useCallback((index: number) => setSelectedVariant(index), [])

  const swap = useCallback(() => {
    if (!start || !end) return
    applyPoints(end, start, [...waypoints].reverse())
    setLabels((prev) => ({ start: prev.end, end: prev.start }))
  }, [start, end, waypoints, applyPoints])

  // 언마운트 시 진행 중인 요청 중단
  useEffect(() => abortCurrent, [])

  const current = variants[selectedVariant] ?? null

  return {
    start,
    end,
    waypoints,
    pending,
    status,
    route: current?.route ?? null,
    analysis: current?.analysis ?? null,
    variants,
    selectedVariant,
    gentlestVariant: variants.length ? gentlestVariantIndex(variants) : 0,
    selectVariant,
    persona,
    setPersona,
    errorMessage,
    pointLabels: { start: labels.start?.text ?? null, end: labels.end?.text ?? null },
    handleMapClick,
    choosePending,
    cancelPending,
    removeWaypoint,
    setPoint,
    restorePoints,
    reset,
    swap,
  }
}
