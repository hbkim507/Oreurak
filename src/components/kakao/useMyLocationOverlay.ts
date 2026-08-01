import { useEffect, useRef, type RefObject } from 'react'
import { useMyLocation } from '../../hooks/useMyLocation'
import { visibleCenterOffset } from '../../lib/mapViewport'

/* Kakao SDK는 전역 객체로 제공되어 타입 정의가 없으므로 any로 다룬다. */
/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Kakao 지도에 현위치 파란 점(+정확도 원)을 상시 표시한다.
 * 지도 컴포넌트의 overlaysRef 일괄 재생성 루프에 넣지 않고 전용 ref로 관리해,
 * 위치가 갱신될 때 setPosition만 호출한다 (깜빡임 방지).
 *
 * centerOnFirstFix: 첫 위치가 잡힌 순간 지도를 현위치로 센터링할지.
 * 경로·지점이 이미 표시 중일 땐 false를 넘겨 화면을 뺏지 않는다.
 * 판단은 첫 fix 시점 한 번만 — 이후 위치 갱신은 카메라를 건드리지 않는다.
 * 센터링 기준은 컨테이너 전체가 아니라 플로팅 UI(좌측 카드/바텀시트)를
 * 제외한 가시 영역의 중앙 (visibleCenterOffset).
 */
export function useMyLocationOverlay(
  mapRef: RefObject<any>,
  centerOnFirstFix = false,
  sheetCollapsed = false,
) {
  const myLoc = useMyLocation()
  const dotRef = useRef<any>(null)
  const circleRef = useRef<any>(null)
  const allowCenterRef = useRef(centerOnFirstFix)
  allowCenterRef.current = centerOnFirstFix
  const sheetCollapsedRef = useRef(sheetCollapsed)
  sheetCollapsedRef.current = sheetCollapsed
  const centerDecidedRef = useRef(false)

  useEffect(() => {
    const kakao = (window as any).kakao
    const map = mapRef.current
    if (!map || !kakao?.maps) return // 다음 위치 갱신 때 재시도

    if (!myLoc) {
      dotRef.current?.setMap(null)
      circleRef.current?.setMap(null)
      dotRef.current = circleRef.current = null
      return
    }

    const pos = new kakao.maps.LatLng(myLoc.point.lat, myLoc.point.lng)
    const radius = Math.min(myLoc.accuracy, 150) // 정확도 원이 화면을 덮지 않게 상한

    if (!dotRef.current) {
      const el = document.createElement('div')
      el.className = 'my-location-dot'
      circleRef.current = new kakao.maps.Circle({
        center: pos,
        radius,
        strokeWeight: 1,
        strokeColor: '#1a73e8',
        strokeOpacity: 0.35,
        fillColor: '#1a73e8',
        fillOpacity: 0.12,
        zIndex: 1,
      })
      circleRef.current.setMap(map)
      dotRef.current = new kakao.maps.CustomOverlay({
        position: pos,
        content: el,
        xAnchor: 0.5,
        yAnchor: 0.5,
        zIndex: 2, // 출발/도착 핀·선택 팝업보다 아래
      })
      dotRef.current.setMap(map)
    } else {
      dotRef.current.setPosition(pos)
      circleRef.current.setPosition(pos)
      circleRef.current.setRadius(radius)
    }

    if (!centerDecidedRef.current) {
      centerDecidedRef.current = true
      if (allowCenterRef.current) {
        map.setCenter(pos)
        const { dx, dy } = visibleCenterOffset(sheetCollapsedRef.current)
        if (dx || dy) map.panBy(dx, dy)
      }
    }
  }, [myLoc, mapRef])

  useEffect(
    () => () => {
      dotRef.current?.setMap(null)
      circleRef.current?.setMap(null)
    },
    [],
  )
}
