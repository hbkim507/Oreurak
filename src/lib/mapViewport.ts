/**
 * 플로팅 UI(데스크톱: 좌측 카드, 모바일: 하단 바텀시트)에 가리지 않는
 * 실제 지도 가시 영역의 중앙에 지점을 놓기 위한, 컨테이너 중앙 대비 픽셀 오프셋.
 *
 * 시트 높이는 상태(접힘/펼침)와 내용(검색만 vs 분석 결과)에 따라 달라지므로
 * 상수 가정 대신 .sidebar 요소의 화면 위치를 실측한다. 지도 컨테이너는 화면
 * 우측/하단 끝까지 차지하므로 뷰포트 기준으로 계산하면 지도 상단(톱바) 항은
 * 상쇄되어 사라진다.
 *
 * 반환값 (dx, dy)만큼 지도 중심을 지점에서 이동시키면(오른쪽/아래가 +)
 * 지점이 가시 영역의 중앙에 온다.
 */
export function visibleCenterOffset(): { dx: number; dy: number } {
  const panel = document.querySelector('.sidebar')
  if (!panel) return { dx: 0, dy: 0 }
  const rect = panel.getBoundingClientRect()
  if (window.innerWidth > 900) {
    // 좌측 카드 — 카드 오른쪽 끝 ~ 화면 오른쪽 끝 영역의 가로 중앙
    return { dx: -rect.right / 2, dy: 0 }
  }
  // 하단 시트 — 지도 상단 ~ 시트 위쪽 영역의 세로 중앙
  return { dx: 0, dy: Math.max(0, (window.innerHeight - rect.top) / 2) }
}
