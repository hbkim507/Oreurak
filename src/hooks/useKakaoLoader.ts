import { useEffect, useState } from 'react'

export type KakaoLoaderStatus = 'loading' | 'ready' | 'failed' | 'no-key'

declare global {
  interface Window {
    kakao?: {
      maps: {
        load(cb: () => void): void
        [key: string]: unknown
      }
    }
  }
}

const SCRIPT_ID = 'kakao-maps-sdk'

/** Kakao Maps JS SDK를 동적으로 로드한다 (autoload=false + kakao.maps.load). */
export function useKakaoLoader(): KakaoLoaderStatus {
  const appKey = import.meta.env.VITE_KAKAO_MAP_KEY as string | undefined
  const [status, setStatus] = useState<KakaoLoaderStatus>(appKey ? 'loading' : 'no-key')

  useEffect(() => {
    if (!appKey) return

    // 이미 로드 완료된 경우
    if (window.kakao?.maps) {
      window.kakao.maps.load(() => setStatus('ready'))
      return
    }

    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.id = SCRIPT_ID
      // services: 장소 키워드 검색(Places)용 라이브러리
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${appKey}&autoload=false&libraries=services`
      script.async = true
      document.head.appendChild(script)
    }

    const onLoad = () => {
      if (window.kakao?.maps) window.kakao.maps.load(() => setStatus('ready'))
      else setStatus('failed')
    }
    const onError = () => {
      // 실패한 스크립트를 제거해, 키/도메인 수정 후 페이지 재진입 시 재시도되게 함
      script?.remove()
      setStatus('failed')
    }

    script.addEventListener('load', onLoad)
    script.addEventListener('error', onError)
    return () => {
      script?.removeEventListener('load', onLoad)
      script?.removeEventListener('error', onError)
    }
  }, [appKey])

  return status
}
