#!/bin/bash
# ===========================================
#  날씨 스크립트 자동 실행 설치/제거 스크립트
# ===========================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
WEATHER_SCRIPT="${SCRIPT_DIR}/weather.sh"
SHELL_RC=""

# 사용 중인 셸 확인
if [ -n "$ZSH_VERSION" ]; then
    SHELL_RC="$HOME/.zshrc"
elif [ -n "$BASH_VERSION" ]; then
    SHELL_RC="$HOME/.bashrc"
else
    SHELL_RC="$HOME/.bashrc"
fi

MARKER="# [weather-startup] 터미널 시작 시 날씨 표시"

install() {
    if grep -q "\[weather-startup\]" "$SHELL_RC" 2>/dev/null; then
        echo "이미 설치되어 있습니다. ($SHELL_RC)"
        echo "재설치하려면 먼저 제거해 주세요: $0 uninstall"
        return 1
    fi

    echo "" >> "$SHELL_RC"
    echo "$MARKER" >> "$SHELL_RC"
    echo "bash ${WEATHER_SCRIPT}" >> "$SHELL_RC"

    echo "설치 완료!"
    echo "  설정 파일: $SHELL_RC"
    echo "  날씨 스크립트: $WEATHER_SCRIPT"
    echo ""
    echo "새 터미널을 열면 날씨가 자동으로 표시됩니다."
    echo ""
    echo "도시를 변경하려면 환경 변수를 설정하세요:"
    echo "  export WEATHER_CITY=\"Busan\""
    echo "  위 줄을 $SHELL_RC 에 추가하면 영구 적용됩니다."
}

uninstall() {
    if ! grep -q "\[weather-startup\]" "$SHELL_RC" 2>/dev/null; then
        echo "설치된 내용이 없습니다."
        return 1
    fi

    # [weather-startup] 마커가 있는 줄과 그 다음 줄 제거
    sed -i '/\[weather-startup\]/,+1d' "$SHELL_RC"
    # 빈 줄 정리
    sed -i '/^$/N;/^\n$/d' "$SHELL_RC"

    echo "제거 완료! ($SHELL_RC 에서 날씨 스크립트 항목을 삭제했습니다)"
}

case "${1}" in
    install)
        install
        ;;
    uninstall)
        uninstall
        ;;
    *)
        echo "사용법: $0 {install|uninstall}"
        echo ""
        echo "  install   - 터미널 시작 시 날씨를 자동으로 표시하도록 설정"
        echo "  uninstall - 자동 표시 설정 제거"
        ;;
esac
