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
            <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#2563eb" stopOpacity={0.05} />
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
            stroke="#2563eb"
            strokeWidth={2}
            fill="url(#elevFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
