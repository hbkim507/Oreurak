#!/usr/bin/env bash
# Kakao Maps SDK 연동 진단 스크립트
# 사용법: dev 서버(npm run dev)가 켜진 상태에서  bash scripts/check-kakao.sh
# 앱이 실제로 사용 중인 키를 dev 번들에서 추출해(화면에 출력하지 않음)
# 브라우저와 동일한 조건(Referer)으로 Kakao SDK를 호출해본다.

set -u
PORT="${1:-5173}"
BASE="http://localhost:$PORT"

echo "== 1. dev 서버 확인 ($BASE) =="
CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$BASE/" || true)
if [ "$CODE" != "200" ]; then
  echo "  dev 서버 응답 없음(HTTP $CODE). npm run dev 실행 후 다시 시도하세요."
  exit 1
fi
echo "  OK (HTTP 200)"

echo "== 2. 번들에서 앱이 사용 중인 키 추출 =="
SRC=$(curl -s --max-time 5 "$BASE/src/hooks/useKakaoLoader.ts")
KEY=$(printf '%s' "$SRC" | grep -oE '[0-9a-f]{32}' | head -1)
if [ -z "$KEY" ]; then
  echo "  키를 찾지 못했습니다. .env.local의 VITE_KAKAO_MAP_KEY 설정 후 dev 서버를 재시작하세요."
  exit 1
fi
echo "  OK (키는 표시하지 않음)"

echo "== 3. Kakao SDK 호출 테스트 =="
SDK_URL="https://dapi.kakao.com/v2/maps/sdk.js?appkey=$KEY&autoload=false&libraries=services"
for REF in "$BASE/" "http://127.0.0.1:$PORT/" NONE; do
  if [ "$REF" = NONE ]; then
    CODE=$(curl -s -o /tmp/kakao_check_body -w "%{http_code}" --max-time 8 "$SDK_URL")
  else
    CODE=$(curl -s -o /tmp/kakao_check_body -w "%{http_code}" --max-time 8 -e "$REF" "$SDK_URL")
  fi
  BODY=$(head -c 200 /tmp/kakao_check_body | tr '\n' ' ' | sed -E 's/[0-9a-f]{32}/[KEY]/g')
  echo "  referer=$REF -> HTTP $CODE"
  [ "$CODE" != "200" ] && echo "    body: $BODY"
done

echo ""
echo "== 해석 =="
echo "  referer=$BASE/ 가 200         : 정상. 브라우저에서 새로고침하면 지도가 떠야 합니다."
echo "  localhost만 401 (NONE은 200)  : 도메인 미등록 — 콘솔의 Web 도메인 목록에 $BASE 등록 필요."
echo "  전부 401                      : 키 자체 문제 — JavaScript 키인지, 공백 없는지 확인."
