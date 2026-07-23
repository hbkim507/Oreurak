/**
 * Cloudflare Pages Function — T-map 보행자 경로 프록시.
 * appKey를 서버 환경변수(TMAP_APP_KEY)에만 보관해 프론트 번들에 노출되지 않게 한다.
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

  const body = await context.request.text()
  const upstream = await fetch(
    'https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', appKey: key },
      body,
    },
  )

  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'Content-Type': 'application/json' },
  })
}
