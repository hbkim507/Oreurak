import type { AnalysisStatus } from '../hooks/useRouteAnalysis'

interface Props {
  status: AnalysisStatus
  errorMessage: string | null
  onRetry(): void
}

const LOADING_TEXT: Partial<Record<AnalysisStatus, string>> = {
  routing: '경로 탐색 중...',
  'fetching-elevation': '고도 분석 중...',
}

export function StatusMessage({ status, errorMessage, onRetry }: Props) {
  const loadingText = LOADING_TEXT[status]
  if (loadingText) {
    return (
      <div className="status-loading">
        <div className="spinner" />
        <span>{loadingText}</span>
      </div>
    )
  }

  if (status === 'error' && errorMessage) {
    return (
      <div className="status-error">
        <span>{errorMessage}</span>
        <button onClick={onRetry}>다시 시도</button>
      </div>
    )
  }

  return null
}
