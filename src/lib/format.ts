/** 1234 → "1.2km", 850 → "850m" */
export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)}km`
  return `${Math.round(meters)}m`
}

/** 4321초 → "1시간 12분", 250초 → "4분" */
export function formatDuration(seconds: number): string {
  const totalMin = Math.round(seconds / 60)
  if (totalMin < 1) return '1분 미만'
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m}분`
  if (m === 0) return `${h}시간`
  return `${h}시간 ${m}분`
}

/** 도·퍼센트 병기: "4.6° (8.0%)" */
export function formatSlope(degrees: number, percent: number): string {
  return `${degrees.toFixed(1)}° (${percent.toFixed(1)}%)`
}

/** 123.456 → "123m" */
export function formatElevation(meters: number): string {
  return `${Math.round(meters)}m`
}
