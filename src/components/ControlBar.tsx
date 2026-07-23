import type { AnalysisStatus } from '../hooks/useRouteAnalysis'

interface Props {
  status: AnalysisStatus
  onReset(): void
  onSwap(): void
}

const HINTS: Record<AnalysisStatus, string> = {
  idle: '지도를 클릭하거나 장소를 검색해 출발지를 선택하세요.',
  'awaiting-end': '도착지를 클릭하거나 검색으로 선택하세요.',
  routing: '경로를 탐색하고 있습니다...',
  'fetching-elevation': '고도 데이터를 분석하고 있습니다...',
  done: '분석 완료! 지도를 다시 클릭하면 새 출발지가 됩니다.',
  error: '지도를 클릭하면 새 출발지로 다시 시작합니다.',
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
