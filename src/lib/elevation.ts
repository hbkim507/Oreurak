import type { LngLat } from '../types'

const BATCH_SIZE = 100 // Open-Meteo 요청당 최대 좌표 수
const API_URL = 'https://api.open-meteo.com/v1/elevation'

async function fetchChunk(points: LngLat[], signal?: AbortSignal): Promise<number[]> {
  const lats = points.map((p) => p.lat.toFixed(6)).join(',')
  const lngs = points.map((p) => p.lng.toFixed(6)).join(',')
  const res = await fetch(`${API_URL}?latitude=${lats}&longitude=${lngs}`, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  if (data.error) throw new Error(String(data.reason ?? 'unknown'))
  if (!Array.isArray(data.elevation) || data.elevation.length !== points.length) {
    throw new Error('elevation length mismatch')
  }
  return data.elevation as number[]
}

/**
 * Open-Meteo 고도 API로 좌표별 고도(m)를 조회한다.
 * 100개 단위로 청크 분할, 청크당 1회 재시도.
 */
export async function fetchElevations(
  points: LngLat[],
  opts?: { signal?: AbortSignal },
): Promise<number[]> {
  const chunks: LngLat[][] = []
  for (let i = 0; i < points.length; i += BATCH_SIZE) {
    chunks.push(points.slice(i, i + BATCH_SIZE))
  }

  try {
    const results = await Promise.all(
      chunks.map(async (chunk) => {
        try {
          return await fetchChunk(chunk, opts?.signal)
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') throw e
          // 1회 재시도
          return await fetchChunk(chunk, opts?.signal)
        }
      }),
    )
    return results.flat()
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new Error('고도 데이터를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
}
