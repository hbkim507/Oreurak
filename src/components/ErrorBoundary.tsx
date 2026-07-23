import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

/** 예기치 못한 런타임 에러 시 백지 대신 한국어 안내 화면을 보여준다. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="api-key-guide">
          <h2>문제가 발생했습니다</h2>
          <section>
            <p style={{ fontSize: 14, color: 'var(--color-text-sub)', marginBottom: 12 }}>
              예기치 못한 오류로 화면을 표시할 수 없습니다. 새로고침하면 대부분
              해결됩니다.
            </p>
            <button className="btn" onClick={() => window.location.reload()}>
              새로고침
            </button>
          </section>
        </div>
      )
    }
    return this.props.children
  }
}
