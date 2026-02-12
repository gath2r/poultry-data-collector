# 🐔 한국 양계산업 데이터 자동 수집기

매월 1일, 최신 양계 데이터를 자동으로 수집하고 Firebase Hosting에 배포합니다.

## 📊 수집 항목

| 항목 | 소스 | 주기 |
|------|------|------|
| 계란 가격 (산지/도매/소비자) | ekapepia, 식용란선별포장업협회 | 매월 |
| 닭 사육마릿수 (산란계/육계) | KOSIS, 통계청 | 매월 |  
| 조류인플루엔자(AI) 현황 | QIA(검역본부) | 매월 |
| 닭고기 생산량/수입량 | KREI, 농림축산식품부 | 매월 |
| 관련 뉴스 | 축산신문, 팜인사이트 RSS | 매월 |

## 🔄 자동화 흐름

```
매월 1일 00:00 UTC (한국시간 09:00)
    ↓
GitHub Actions 자동 실행
    ↓
scripts/collect.js 데이터 수집
    ↓
public/data_10year.html 업데이트
    ↓
Firebase Hosting 자동 배포
    ↓
NotebookLM 소스 자동 반영
```

## 🚀 배포 URL

- **Firebase**: https://money-step-game.web.app/data_10year.html

## 🛠️ 설정 방법

### 1. Firebase Service Account 설정

GitHub 리포지토리 Settings → Secrets → Actions에 추가:

```
FIREBASE_SERVICE_ACCOUNT: Firebase 프로젝트의 서비스 계정 JSON
```

**서비스 계정 생성 방법:**
1. [Firebase Console](https://console.firebase.google.com) → 프로젝트 설정 → 서비스 계정
2. "새 비공개 키 생성" 클릭
3. 다운로드된 JSON 전체를 `FIREBASE_SERVICE_ACCOUNT` secret에 붙여넣기

### 2. 수동 실행

GitHub 리포지토리의 Actions 탭에서 "Run workflow" 버튼으로 수동 실행 가능.

### 3. 로컬 테스트

```bash
npm install
npm run collect
```

## 📁 프로젝트 구조

```
poultry-data-collector/
├── .github/workflows/
│   └── monthly-collect.yml    # GitHub Actions 워크플로우
├── scripts/
│   └── collect.js             # 데이터 수집 스크립트
├── public/
│   └── data_10year.html       # 생성되는 HTML 리포트
├── data/
│   ├── collection_history.json # 수집 이력
│   └── collect_YYYY-MM-DD.json # 일자별 수집 데이터
├── firebase.json
├── .firebaserc
└── package.json
```

## 📝 수집 데이터 범위 (2016-현재)

- 계란 특란 산지가격 월별
- 산란계/육계 사육마릿수 분기별
- 계란 생산량 연도별
- 1인당 계란 소비량
- 닭고기 생산/수입량
- AI 발생 이력 (건수/살처분/바이러스형)
- 축산법/가축전염병예방법 주요 조문
- 동물복지 인증 기준
- 배합사료 생산량
- 계란 등급/난각 코드

## 📜 라이선스

MIT
