# study
my learning

## 터미널 날씨 알림

터미널을 열 때마다 오늘 날씨를 자동으로 보여줍니다.

### 설치

```bash
./install.sh install
```

### 제거

```bash
./install.sh uninstall
```

### 도시 변경

기본값은 `Seoul`입니다. 다른 도시로 변경하려면:

```bash
export WEATHER_CITY="Busan"
```

위 줄을 `~/.bashrc` 또는 `~/.zshrc`에 추가하면 영구 적용됩니다.

### 수동 실행

```bash
./weather.sh
```
