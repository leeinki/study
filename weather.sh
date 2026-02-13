#!/bin/bash
# ===========================================
#  터미널 시작 시 오늘 날씨를 보여주는 스크립트
#  wttr.in API를 사용 (설치 불필요, curl만 있으면 동작)
# ===========================================

# 도시 설정 (원하는 도시로 변경 가능)
# 예: "Seoul", "Busan", "Incheon", "Daegu" 등
CITY="${WEATHER_CITY:-Seoul}"

# 언어 설정
LANG_OPTION="lang=ko"

# 타임아웃 (초) - 네트워크 느릴 때 터미널이 오래 멈추지 않도록
TIMEOUT=3

echo ""
echo "================================================"
echo "  오늘의 날씨 (${CITY})"
echo "================================================"

# wttr.in에서 간단한 날씨 정보 가져오기
# format 옵션: %C=날씨상태, %t=기온, %h=습도, %w=바람, %p=강수량
weather_info=$(curl -s --max-time "$TIMEOUT" "wttr.in/${CITY}?format=%C+%t&${LANG_OPTION}" 2>/dev/null)

if [ $? -eq 0 ] && [ -n "$weather_info" ] && [[ ! "$weather_info" =~ "Unknown" ]] && [[ ! "$weather_info" =~ "not allowed" ]]; then
    # 상세 날씨 정보를 한 번의 요청으로 가져오기
    details=$(curl -s --max-time "$TIMEOUT" "wttr.in/${CITY}?format=%C|%t|%h|%w&${LANG_OPTION}" 2>/dev/null)

    condition=$(echo "$details" | cut -d'|' -f1)
    temp=$(echo "$details" | cut -d'|' -f2)
    humidity=$(echo "$details" | cut -d'|' -f3)
    wind=$(echo "$details" | cut -d'|' -f4)

    echo ""
    echo "  날씨 상태 : ${condition}"
    echo "  현재 기온 : ${temp}"
    echo "  습    도 : ${humidity}"
    echo "  바    람 : ${wind}"
else
    echo ""
    echo "  날씨 정보를 가져올 수 없습니다."
    echo "  (인터넷 연결을 확인해 주세요)"
fi

echo ""
echo "================================================"
echo "  $(date '+%Y년 %m월 %d일 %A %H:%M')"
echo "================================================"
echo ""
