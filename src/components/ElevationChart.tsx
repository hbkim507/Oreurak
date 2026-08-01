import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { RouteAnalysis } from '../types'
import { SLOPE_COLORS } from '../lib/analysis'
import { formatSlope } from '../lib/format'

interface Props {
  analysis: RouteAnalysis
}

interface ChartDatum {
  km: number
  elevation: number
  slopePercent: number
  slopeDegrees: number
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: ChartDatum }[]
}

function ChartTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="chart-tooltip">
      <div>거리: {d.km.toFixed(2)}km</div>
      <div>고도: {Math.round(d.elevation)}m</div>
      <div>경사: {formatSlope(d.slopeDegrees, d.slopePercent)}</div>
    </div>
  )
}

export function ElevationChart({ analysis }: Props) {
  const data = useMemo<ChartDatum[]>(
    () =>
      analysis.samples.map((s, i) => {
        // 해당 표본에서 시작하는 세그먼트의 경사 (마지막 표본은 직전 세그먼트)
        const seg = analysis.segments[Math.min(i, analysis.segments.length - 1)]
        return {
          km: s.cumDist / 1000,
          elevation: s.elevation,
          slopePercent: seg?.slopePercent ?? 0,
          slopeDegrees: seg?.slopeDegrees ?? 0,
        }
      }),
    [analysis],
  )

  // 지도 폴리라인과 같은 경사 색상을 가로 gradient 하드 스톱으로 재현
  // (X축이 거리 기반 숫자축이므로 offset = cumDist / totalDistance 가 화면 위치와 일치)
  const gradientStops = useMemo<{ offset: number; color: string }[]>(() => {
    const { segments, totalDistance } = analysis
    if (!segments.length || totalDistance <= 0) {
      return [{ offset: 0, color: '#2563eb' }]
    }
    const stops: { offset: number; color: string }[] = [
      { offset: 0, color: SLOPE_COLORS[segments[0].bucket] },
    ]
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i]
      if (seg.bucket === segments[i - 1].bucket) continue
      const o = seg.from.cumDist / totalDistance
      stops.push({ offset: o, color: SLOPE_COLORS[segments[i - 1].bucket] })
      stops.push({ offset: o, color: SLOPE_COLORS[seg.bucket] })
    }
    stops.push({ offset: 1, color: SLOPE_COLORS[segments[segments.length - 1].bucket] })
    return stops
  }, [analysis])

  // Y축 범위에 여유를 줘서 평지 경로가 바닥에 붙어 보이지 않게 함
  const pad = Math.max(5, (analysis.maxElevation - analysis.minElevation) * 0.15)
  const yDomain: [number, number] = [
    Math.floor(analysis.minElevation - pad),
    Math.ceil(analysis.maxElevation + pad),
  ]

  return (
    <div className="chart-section">
      <h2>고도 프로필</h2>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="elevStroke" x1="0" y1="0" x2="1" y2="0">
              {gradientStops.map((s, i) => (
                <stop key={i} offset={`${(s.offset * 100).toFixed(3)}%`} stopColor={s.color} />
              ))}
            </linearGradient>
            <linearGradient id="elevFill" x1="0" y1="0" x2="1" y2="0">
              {gradientStops.map((s, i) => (
                <stop
                  key={i}
                  offset={`${(s.offset * 100).toFixed(3)}%`}
                  stopColor={s.color}
                  stopOpacity={0.25}
                />
              ))}
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis
            dataKey="km"
            type="number"
            domain={[0, 'dataMax']}
            tickFormatter={(v: number) => `${v.toFixed(1)}km`}
            fontSize={11}
            stroke="#9ca3af"
          />
          <YAxis
            domain={yDomain}
            tickFormatter={(v: number) => `${Math.round(v)}m`}
            fontSize={11}
            stroke="#9ca3af"
          />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="elevation"
            stroke="url(#elevStroke)"
            strokeWidth={2}
            fill="url(#elevFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
