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
      </div>
    </div>
  )
}
