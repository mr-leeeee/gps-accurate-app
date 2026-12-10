# 아파트 실거래가 프록시 (Cloudflare Workers 무료)

data.go.kr 인증키를 앱에 넣지 않고 서버에만 두고, 앱은 이 Worker만 호출합니다.

## 배포

```powershell
cd worker
npx wrangler login
npx wrangler deploy
npx wrangler secret put DATA_GO_KR_KEY
```

`wrangler secret put`은 값 입력을 프롬프트로 받습니다. 키를 채팅이나 파일에 넣지 마세요.

## 호출

```text
GET https://gps-apt-trades.gps-apt-trades-api.workers.dev/api/apt-trades?lat=37.566535&lng=126.977969&ym=202511
```

- `lat`, `lng`: 좌표. Worker가 Nominatim 역지오코딩 + 법정동 코드표로 `lawdCd`를 자동 변환한다
- `lawdCd`: 좌표 대신 법정동 코드 5자리를 직접 넘겨도 된다
- `ym`: 거래 연월 `YYYYMM`
- 응답: `{ regionCode, regionName, yearMonth, count, items: [{ name, district, amount, date, area, floor }] }`
- CORS 허용, 지역·월별 24시간 메모리 캐시

## 테스트

```powershell
node --test worker/src/index.test.mjs
```
