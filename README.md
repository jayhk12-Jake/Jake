# 투자 대시보드

관심 종목 시세·차트·공시, 미국 경제지표, 국내·미국 거래량 순위, 글로벌 유동성을
6개 탭으로 보여주는 대시보드입니다. 화면의 전문 용어 옆 **ⓘ**를 누르면 쉬운 설명이 나옵니다.

| 탭 | 내용 | 데이터 출처 |
|---|---|---|
| 관심 종목 | 종목별 현재가, 일간·1개월·1년 수익률, 52주 범위, 3개월 추이. 종목을 누르면 가격 차트(1개월~5년)와 최근 SEC 공시 | Yahoo Finance, SEC |
| 경제지표 | 미 기준금리, 국채 2년·10년, 장단기 금리차, CPI·근원 CPI(전년비), 실업률, VIX + 간단한 해석, 금리 추이 차트 | FRED |
| 거래량 순위 | 미국 거래량 상위 100 (기술주 / 경기방어주 / 기타 필터), 국내(코스피+코스닥) 거래량 상위 30 | Yahoo Finance + SEC 업종코드, 공공데이터포털 |
| 유동성 | Fed 순유동성, 중앙은행(미국·유럽·일본) 대차대조표, 글로벌 M2, 달러 인덱스·환율 | FRED |
| 연결 상태 | 위 데이터 출처가 지금 연결되는지 실제로 요청해 보고 결과·응답 시간·해결 방법 표시 | — |
| 용어 사전 | 대시보드의 모든 용어 설명을 검색 | — |

- `server/` — Express API 서버. 외부 데이터를 받아 가공해 화면에 전달합니다.
- `client/` — Vite + React 화면. 아이폰 홈 화면에 앱처럼 설치할 수 있습니다(PWA).

## 처음 실행하기 (맥북)

### 0. Node.js 설치 (한 번만)

https://nodejs.org 에서 **LTS** 버전을 받아 설치합니다. 터미널에서 `node -v`를 입력해 버전이 나오면 됩니다.

### 1. 키 3개 준비

| 키 | 쓰이는 곳 | 받는 곳 | 비용 |
|---|---|---|---|
| `FRED_API_KEY` | 경제지표·유동성 탭 | https://fred.stlouisfed.org/docs/api/api_key.html | 무료 |
| `SEC_USER_AGENT` | 공시, 미국 업종 분류 | 발급 없음. `MyDashboard 본인이메일` 형식으로 직접 입력 (SEC 규칙) | 무료 |
| `DATA_GO_KR_API_KEY` | 국내 거래량 순위 | https://www.data.go.kr/data/15094808/openapi.do 에서 "활용신청" | 무료 |

```bash
cd server
cp .env.example .env
```

`.env` 파일을 열어 위 3개 값을 채웁니다. **키는 비밀번호와 같으니 채팅이나 다른 사람에게 보여주지 마세요.**
(`.env`는 `.gitignore`에 들어 있어 GitHub에 올라가지 않습니다.)

### 2. 서버 실행

```bash
cd server
npm install
npm run dev   # http://localhost:4000
```

### 3. 화면 실행 (새 터미널 창에서)

```bash
cd client
npm install
npm run dev   # http://localhost:5173
```

브라우저에서 http://localhost:5173 접속.

## 연결이 잘 되는지 확인하기

세 가지 방법이 있습니다.

1. **화면**: "연결 상태" 탭 → "지금 다시 점검"
2. **터미널**: 서버를 켜지 않아도 됩니다.
   ```bash
   cd server
   npm run check
   ```
   모두 연결되면 ✅, 키가 없으면 ⚠️, 실패하면 ❌와 이유가 나옵니다.
3. **주소**: 서버 실행 중 http://localhost:4000/api/status

계산 로직(수익률, 업종 분류, 물가 상승률 등) 자동 테스트:

```bash
cd server
npm test
```

## 데이터 출처와 알아둘 점

| 출처 | 공식 여부 | 갱신 | 주의 |
|---|---|---|---|
| FRED | 공식 | 6시간 캐시 (원 데이터는 일·주·월간) | 키 필요 |
| SEC EDGAR | 공식 | 공시 30분, 업종코드 7일 캐시 | 초당 10건 제한 → 서버가 초당 8건 이하로 조절 |
| 공공데이터포털 주식시세 | 공식 | 1시간 캐시 | **전날 장 마감 기준** (다음 영업일 오후 갱신, 실시간 아님) |
| Yahoo Finance | **비공식** | 시세 10분, 거래량 순위 30분 캐시 | 사이트 사정으로 예고 없이 막힐 수 있음 |

- **업종 분류(기술주/경기방어주)**: SEC에 등록된 SIC 업종코드로 자동 분류합니다.
  기준은 `server/src/services/sec.js`의 `isTechSic`, `isDefensiveSic`에 있습니다.
  - 기술주: 컴퓨터·반도체·통신장비·소프트웨어·인터넷
  - 경기방어주: 음식료·생활용품·대형마트, 제약·의료기기·의료서비스·건강보험, 전기·가스·수도, 통신서비스
  - 작은 바이오 회사도 "제약"이라 경기방어주로 분류되는 한계가 있습니다.
  - 미국 100개를 처음 불러올 때는 업종 조회 때문에 10~20초 걸리고, 이후에는 바로 나옵니다.
- **국내 거래량**: 예전에는 네이버 금융 거래량 페이지를 읽었으나, 네이버가 해당 페이지를 새 사이트로
  옮기면서 동작하지 않게 되어 공식 API(공공데이터포털)로 바꿨습니다. 실시간 순위는 3단계에서
  증권사 API(예: 한국투자증권 KIS)를 연결할 때 추가할 수 있습니다.
- **DXY**: ICE 달러 인덱스는 FRED에 없어 무역가중 달러지수(`DTWEXBGS`)로 대신합니다(방향은 거의 같음).
- **색상**: 한국 증권사 앱과 같이 **상승 빨강 ▲ / 하락 파랑 ▼** 입니다.

## 용어 설명 추가하기

`client/src/glossary.js`에 한 줄을 추가하면 "용어 사전" 탭과 화면의 ⓘ 설명에 함께 나타납니다.

```js
myTerm: { term: "화면에 보일 이름", category: "주식 기본", desc: "쉬운 설명" },
```

화면에서 쓸 때는 `<Term k="myTerm">표시할 글자</Term>`.

## 관심 종목 바꾸기

"관심 종목" 탭의 입력창에 티커(예: `TSLA`, 한국 종목은 `005930.KS`)를 넣고 "추가". 최대 20개.
목록은 그 기기의 브라우저에 저장됩니다. 서버의 기본 목록은 `.env`의 `WATCHLIST`로 바꿀 수 있습니다.

## 아이폰에 앱처럼 설치하기 (PWA)

1. 대시보드를 **HTTPS 주소**에 배포합니다(아래 "배포" 참고).
2. 아이폰 **Safari**로 그 주소에 접속합니다.
3. 하단 공유 버튼 → **"홈 화면에 추가"**.
4. 홈 화면 아이콘을 누르면 주소창 없이 앱처럼 열립니다.

같은 Wi-Fi에서 테스트만 하려면 `npm run dev -- --host`로 화면을 띄우고 맥북의 내부 IP
(예: `http://192.168.0.10:5173`)로 접속하면 됩니다(이 경우 오프라인 캐시는 동작하지 않음).

## 배포

- 화면(`client/`): Vercel, Netlify, Cloudflare Pages 등에 `npm run build` 결과(`dist/`)를 올립니다.
  빌드할 때 `VITE_API_BASE=https://서버주소`를 지정하면 그 서버의 API를 사용합니다.
- 서버(`server/`): `render.yaml`로 Render에 배포할 수 있습니다. 환경변수 `FRED_API_KEY`,
  `SEC_USER_AGENT`, `DATA_GO_KR_API_KEY`를 Render 화면에서 입력하세요.
- 프록시를 거쳐야 하는 환경(회사망, 일부 클라우드)에서는 서버 실행 시 `NODE_USE_ENV_PROXY=1`을
  붙이면 `HTTPS_PROXY` 설정을 따릅니다. 일반 가정·맥북에서는 필요 없습니다.

## 폴더 구조

```
server/
  src/config/      시리즈 ID(series.js), 기본 관심 종목(watchlist.js)
  src/services/    외부 데이터 연결: fred.js, sec.js, yahoo.js, krx.js(공공데이터포털), cache.js
  src/routes/      API: watchlist, macro, stocks(거래량), status(연결 점검), liquidity, m2, dxy
  scripts/         check-apis.js (npm run check)
  test/            logic.test.js (npm test)
client/
  src/pages/       탭 화면 6개
  src/components/  Term(ⓘ 용어 설명), Delta(등락 표시), StockDetail(차트·공시) 등
  src/glossary.js  용어 사전
```

## 다음 단계

- 2단계: Claude가 매일 지표·공시·시세 변화를 읽고 "오늘 주목할 점" 요약 (의견만, 주문 없음)
- 3단계: 증권사 모의투자 계좌 연결
- 4단계: 사람이 승인해야만 주문이 나가는 실전 매매 + 손실 한도 안전장치
