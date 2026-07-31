import type { PointKind } from '../../types'

/* Kakao SDK는 전역 객체로 제공되어 타입 정의가 없으므로 any로 다룬다. */
/* eslint-disable @typescript-eslint/no-explicit-any */

export const SEOUL_CENTER = { lat: 37.5665, lng: 126.978 }

// 핀 구조: 라벨(24px) + 스템(5px) + 위치 점(12px) = 총 41px.
// 점의 중심(y=35)이 실제 좌표에 오도록 yAnchor를 잡는다.
export const PIN_Y_ANCHOR = 35 / 41

/**
 * 오버레이 내부에서 시작된 이벤트가 지도 click으로 이어지지 않게 한다.
 * Kakao 지도는 click을 mousedown/mouseup으로 자체 합성하므로 DOM
 * stopPropagation만으로는 막히지 않고, preventMap() 호출이 필요하다.
 * (막지 않으면 팝업 버튼을 눌러도 지도 click이 먼저 발생해 pending이
 *  갱신되고, 그 리렌더로 버튼이 제거되어 선택이 무시된다.)
 */
export function swallowMapEvents(el: HTMLElement) {
  for (const type of ['mousedown', 'touchstart']) {
    el.addEventListener(type, (e) => {
      e.stopPropagation()
      ;(window as any).kakao?.maps?.event?.preventMap?.()
    })
  }
}

export function pinEl(
  kind: string,
  label: string,
  onClick?: () => void,
  title?: string,
): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'map-pin-wrap'
  swallowMapEvents(wrap)
  wrap.innerHTML =
    `<div class="map-pin ${kind}">${label}</div>` +
    `<div class="map-pin-stem ${kind}"></div>` +
    `<div class="map-pin-dot ${kind}"></div>`
  if (onClick) {
    wrap.style.cursor = 'pointer'
    if (title) wrap.title = title
    wrap.onclick = (e) => {
      e.stopPropagation()
      onClick()
    }
  }
  return wrap
}

/** 지도 클릭 지점의 출발/경유/도착 선택 팝업 — 페이지별로 항목 구성이 다르다 */
export function chooserEl(
  items: Array<[PointKind, string]>,
  onChoose: (kind: PointKind) => void,
  onCancel: () => void,
  opts?: { disabled?: PointKind[]; disabledTitle?: string },
): HTMLElement {
  const el = document.createElement('div')
  el.className = 'point-chooser kakao-chooser'
  el.onclick = (e) => e.stopPropagation()
  swallowMapEvents(el)

  for (const [kind, label] of items) {
    const btn = document.createElement('button')
    btn.className = `chooser-btn ${kind}`
    btn.textContent = label
    if (opts?.disabled?.includes(kind)) {
      btn.disabled = true
      if (opts.disabledTitle) btn.title = opts.disabledTitle
    }
    btn.onclick = (e) => {
      e.stopPropagation()
      onChoose(kind)
    }
    el.appendChild(btn)
  }

  const close = document.createElement('button')
  close.className = 'chooser-close'
  close.textContent = '✕'
  close.onclick = (e) => {
    e.stopPropagation()
    onCancel()
  }
  el.appendChild(close)
  return el
}
