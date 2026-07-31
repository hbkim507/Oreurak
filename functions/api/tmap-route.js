/**
 * Cloudflare Pages Function — T-map 경로 프록시 (보행자 / 자동차).
 * appKey를 서버 환경변수(TMAP_APP_KEY)에만 보관해 프론트 번들에 노출되지 않게 한다.
 * 요청 URL에 ?mode=car가 있으면 자동차 경로 API로, 아니면 보행자 API로 중계한다.
 *
 * 설정: Cloudflare 대시보드 > Pages 프로젝트 > Settings > Environment variables
 *       에 TMAP_APP_KEY (Secret) 추가 후 재배포.
 */
export async function onRequestPost(context) {
  const key = context.env.TMAP_APP_KEY
  if (!key) {
    return Response.json(
      { error: { message: 'TMAP_APP_KEY가 서버에 설정되지 않았습니다.' } },
      { status: 500 },
    )
  }

  const mode = new URL(context.request.url).searchParams.get('mode')
  const upstreamUrl =
    mode === 'car'
      ? 'https://apis.openapi.sk.com/tmap/routes?version=1'
      : 'https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1'

  const body = await context.request.text()
  const upstream = await fetch(upstreamUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', appKey: key },
    body,
  })

  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'Content-Type': 'application/json' },
  })
}
