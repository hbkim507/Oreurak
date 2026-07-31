import { NavLink } from 'react-router-dom'

/** 걷기/차량 메뉴 전환용 하단 탭바 — 모든 화면 폭에서 표시 */
export function BottomNav() {
  const itemClass = ({ isActive }: { isActive: boolean }) =>
    `bottom-nav-item${isActive ? ' active' : ''}`

  return (
    <nav className="bottom-nav">
      <NavLink to="/walk" className={itemClass}>
        <span className="bottom-nav-icon" aria-hidden>
          🚶
        </span>
        걷기
      </NavLink>
      <NavLink to="/drive" className={itemClass}>
        <span className="bottom-nav-icon" aria-hidden>
          🚗
        </span>
        차량
      </NavLink>
    </nav>
  )
}
