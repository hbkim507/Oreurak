/**
 * 플로팅 UI(데스크톱 좌측 사이드바 / 모바일 바텀시트)에 가리지 않는
 * 가시 영역의 중앙에 지점이 오도록 지도 중심에 더할 픽셀 오프셋.
 *
 * 규약: 새 중심 = 대상 지점 + (dx, dy)px — Kakao는 setCenter 후 panBy(dx, dy),
 * Leaflet은 project(target).add([dx, dy])를 unproject해 사용한다.
 * 수치는 경로 fit 패딩(사이드바 456px, 시트 높이 + 16px)과 동일 기준.
 */
export function visibleCenterOffset(sheetCollapsed: boolean): { dx: number; dy: number } {
  if (window.innerWidth > 900) {
    // 사이드바가 좌측 456px을 차지 → 가시 중앙은 그 절반만큼 오른쪽
    return { dx: -228, dy: 0 }
  }
  const sheetPx = sheetCollapsed ? 200 : Math.round(window.innerHeight * 0.62)
  return { dx: 0, dy: Math.round((sheetPx + 16) / 2) }
}
