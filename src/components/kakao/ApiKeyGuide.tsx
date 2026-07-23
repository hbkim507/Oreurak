interface Props {
  /** true면 Kakao 키 안내 포함 (지도 자체를 못 띄우는 상태) */
  missingKakao: boolean
  /** true면 T-map 키 안내 포함 */
  missingTmap: boolean
}

export function ApiKeyGuide({ missingKakao, missingTmap }: Props) {
  return (
    <div className="api-key-guide">
      <h2>국내 지도 페이지를 사용하려면 API 키가 필요해요</h2>
      <p style={{ fontSize: 14, color: 'var(--color-text-sub)' }}>
        이 페이지는 Kakao 지도와 T-map 보행자 경로 API를 사용합니다. 아래 안내에 따라 무료
        키를 발급받아 설정해 주세요. 키 없이 바로 써보고 싶다면{' '}
        <a href="/osm">무료 지도 (OSM)</a> 페이지를 이용하세요.
      </p>

      {missingKakao && (
        <section>
          <h3>1. Kakao 지도 JavaScript 키</h3>
          <ol>
            <li>
              <a href="https://developers.kakao.com" target="_blank" rel="noreferrer">
                developers.kakao.com
              </a>{' '}
              접속 후 로그인 → <strong>내 애플리케이션 → 애플리케이션 추가</strong>
            </li>
            <li>
              생성한 앱의 <strong>앱 키 → JavaScript 키</strong>를 복사
            </li>
            <li>
              <strong>플랫폼 → Web</strong>에 <code>http://localhost:5173</code> 도메인 등록
            </li>
          </ol>
        </section>
      )}

      {missingTmap && (
        <section>
          <h3>{missingKakao ? '2' : '1'}. T-map 앱 키 (appKey)</h3>
          <ol>
            <li>
              <a href="https://openapi.sk.com" target="_blank" rel="noreferrer">
                openapi.sk.com
              </a>{' '}
              가입 → <strong>앱 생성</strong>
            </li>
            <li>
              <strong>T-map API(보행자 경로 안내) 이용 신청</strong> 후 발급된{' '}
              <strong>appKey</strong> 복사
            </li>
          </ol>
        </section>
      )}

      <section>
        <h3>키 설정 방법</h3>
        <ol>
          <li>
            프로젝트 루트에 <code>.env.local</code> 파일 생성 (<code>.env.example</code> 참고)
          </li>
          <li>아래 내용을 채워 넣기</li>
        </ol>
        <pre>{`VITE_KAKAO_MAP_KEY=여기에_카카오_JavaScript_키
VITE_TMAP_APP_KEY=여기에_티맵_appKey`}</pre>
        <ol start={3}>
          <li>
            dev 서버 재시작: <code>npm run dev</code>
          </li>
        </ol>
      </section>
    </div>
  )
}
