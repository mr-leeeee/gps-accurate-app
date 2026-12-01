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
GET https://gps-apt-trades.gps-apt-trades-api.workers.dev/api/apt-trades?lawdCd=11110&ym=202511
```

- `lawdCd`: 법정동 코드 5자리
- `ym`: 거래 연월 `YYYYMM`
- 응답: `{ regionCode, yearMonth, count, items: [{ name, district, amount, date, area, floor }] }`
- CORS 허용, 지역·월별 24시간 메모리 캐시

## 테스트

```powershell
node --test worker/src/index.test.mjs
```
