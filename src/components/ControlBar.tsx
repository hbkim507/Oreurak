import { useState } from 'react'
import type { AnalysisStatus } from '../hooks/useRouteAnalysis'

interface Props {
  status: AnalysisStatus
  onReset(): void
  onSwap(): void
}

const HINTS: Record<AnalysisStatus, string> = {
  idle: '지도를 클릭한 뒤 출발·경유·도착 중 선택하거나, 장소를 검색하세요.',
  'awaiting-end': '출발지와 도착지가 모두 지정되면 분석이 시작됩니다.',
  routing: '경로를 탐색하고 있습니다...',
  'fetching-elevation': '고도 데이터를 분석하고 있습니다...',
  done: '분석 완료! 지도를 클릭해 지점을 바꾸거나 경유지를 추가해 보세요.',
  error: '지도를 클릭해 지점을 다시 지정해 보세요.',
}

export function ControlBar({ status, onReset, onSwap }: Props) {
  const [copied, setCopied] = useState(false)

  // 지점 구성은 useRouteUrlSync가 URL 쿼리에 반영해 두므로 현재 주소가 곧 공유 링크
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard 미지원/권한 거부 — 직접 복사하도록 표시
      window.prompt('아래 주소를 복사하세요', window.location.href)
    }
  }

  return (
    <div className="control-bar">
      <div className="control-hint">{HINTS[status]}</div>
      <div className="control-buttons">
        <button className="btn" onClick={onReset} disabled={status === 'idle'}>
          초기화
        </button>
        <button className="btn" onClick={onSwap} disabled={status !== 'done'}>
          출발 ↔ 도착 바꾸기
        </button>
        <button
          className="btn"
          onClick={() => void copyLink()}
          disabled={status === 'idle'}
          title="현재 경로를 URL로 공유"
        >
          {copied ? '복사됨!' : '🔗 링크 복사'}
        </button>
      </div>
    </div>
  )
}
