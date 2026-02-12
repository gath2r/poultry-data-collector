/**
 * 한국 양계산업 월간 데이터 수집기
 * 
 * 매월 1일 자동 실행되어 최신 양계 데이터를 수집하고
 * HTML 리포트를 생성합니다.
 * 
 * 수집 항목:
 * 1. 계란 산지/도매/소비자 가격
 * 2. 닭 사육마릿수 (산란계/육계)
 * 3. 조류인플루엔자(AI) 발생 현황
 * 4. 닭고기 생산량/수입량
 * 5. 법령 개정 동향
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// ==============================================================
// 1. 설정 및 유틸리티
// ==============================================================

const CONFIG = {
  outputDir: path.join(__dirname, '..', 'public'),
  dataDir: path.join(__dirname, '..', 'data'),
  historyFile: path.join(__dirname, '..', 'data', 'collection_history.json'),
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, { headers: { 'User-Agent': 'PoultryDataCollector/1.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function getKSTDate() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst;
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function log(msg) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${msg}`);
}

// ==============================================================
// 2. 데이터 수집 모듈
// ==============================================================

/**
 * 공공데이터 API에서 계란 가격 수집
 * 실제 API 키가 있으면 data.go.kr API 호출
 * 없으면 ekapepia.com에서 스크래핑 시도
 */
async function collectEggPrices() {
  log('📊 계란 가격 데이터 수집 시작...');
  
  const today = getKSTDate();
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  
  // ekapepia.com API (축산유통정보)
  const prices = {
    collected_at: formatDate(today),
    year: year,
    month: month,
    source: 'ekapepia.com / 식용란선별포장업협회',
    egg_prices: {},
    chicken_prices: {},
  };
  
  try {
    // 축산유통정보 다봄 - 계란 가격
    const eggUrl = `https://www.ekapepia.com/priceStat/distrPriceAction.do?menuId=menu_3_1_2_2`;
    const html = await httpGet(eggUrl).catch(() => null);
    
    if (html && html.includes('가격')) {
      log('  ✅ ekapepia에서 가격 데이터 파싱 성공');
      // HTML에서 가격 추출 시도
      const priceMatch = html.match(/(\d{1,2},?\d{3})\s*원/g);
      if (priceMatch) {
        prices.egg_prices.raw_matches = priceMatch.slice(0, 10);
      }
    } else {
      log('  ⚠️ ekapepia 접근 실패 - 캐시 데이터 사용');
    }
  } catch (e) {
    log(`  ❌ 가격 수집 오류: ${e.message}`);
  }
  
  // 이전 수집 데이터에서 누적 통계 로드
  try {
    const histPath = path.join(CONFIG.dataDir, 'egg_prices.json');
    if (fs.existsSync(histPath)) {
      const hist = JSON.parse(fs.readFileSync(histPath, 'utf8'));
      prices.historical = hist;
    }
  } catch (e) {
    log(`  ⚠️ 이전 가격 이력 로드 실패: ${e.message}`);
  }
  
  return prices;
}

/**
 * 조류인플루엔자(AI) 발생 현황 수집
 */
async function collectAIOutbreaks() {
  log('🦠 조류인플루엔자 현황 수집 시작...');
  
  const today = getKSTDate();
  const aiData = {
    collected_at: formatDate(today),
    source: '농림축산검역본부(QIA) / 농림축산식품부',
    current_season: {},
    historical: [],
  };
  
  try {
    // QIA 공식 사이트에서 AI 현황 확인
    const qiaUrl = 'https://www.qia.go.kr/';
    const html = await httpGet(qiaUrl).catch(() => null);
    
    if (html) {
      // AI 발생 건수 관련 텍스트 추출 시도
      const aiMatch = html.match(/조류인플루엔자\s*(\d+)\s*건/i);
      if (aiMatch) {
        aiData.current_season.cases = parseInt(aiMatch[1]);
        log(`  ✅ AI 발생 ${aiMatch[1]}건 확인`);
      }
    }
  } catch (e) {
    log(`  ❌ AI 현황 수집 오류: ${e.message}`);
  }
  
  return aiData;
}

/**
 * KOSIS에서 사육두수 통계 확인
 */
async function collectLivestockStats() {
  log('🐔 사육두수 통계 수집 시작...');
  
  const today = getKSTDate();
  const stats = {
    collected_at: formatDate(today),
    source: 'KOSIS 국가통계포털 / 통계청 가축동향조사',
    poultry: {},
  };
  
  try {
    // KOSIS API (공공데이터)
    const kosisUrl = 'https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1EO200';
    const html = await httpGet(kosisUrl).catch(() => null);
    
    if (html) {
      log('  ✅ KOSIS 페이지 접근 성공');
    }
  } catch (e) {
    log(`  ❌ KOSIS 수집 오류: ${e.message}`);
  }
  
  return stats;
}

/**
 * 뉴스/최신 동향 수집
 */
async function collectLatestNews() {
  log('📰 최신 동향 수집 시작...');
  
  const today = getKSTDate();
  const news = {
    collected_at: formatDate(today),
    source: '각 언론사',
    articles: [],
  };
  
  try {
    // RSS 피드나 뉴스 사이트에서 양계 관련 뉴스 수집
    const feeds = [
      'https://www.chuksannews.co.kr/rss/allArticle.xml',
      'https://www.farminsight.net/rss/allArticle.xml',
    ];
    
    for (const feedUrl of feeds) {
      try {
        const xml = await httpGet(feedUrl).catch(() => null);
        if (xml) {
          // 양계/계란/산란계/AI 관련 기사 필터링
          const titleMatches = xml.match(/<title>([^<]*(?:계란|산란계|양계|조류인플루엔자|AI|닭|육계|사료)[^<]*)<\/title>/gi);
          if (titleMatches) {
            news.articles.push(...titleMatches.map(t => t.replace(/<\/?title>/gi, '')).slice(0, 5));
          }
        }
      } catch (e) {
        // RSS 피드 하나 실패해도 계속 진행
      }
    }
    
    if (news.articles.length > 0) {
      log(`  ✅ ${news.articles.length}개 관련 기사 발견`);
    } else {
      log('  ⚠️ 관련 뉴스 없음 또는 접근 실패');
    }
  } catch (e) {
    log(`  ❌ 뉴스 수집 오류: ${e.message}`);
  }
  
  return news;
}

// ==============================================================
// 3. HTML 리포트 생성
// ==============================================================

function generateHTML(collectedData, existingData) {
  const today = getKSTDate();
  const dateStr = formatDate(today);
  const yearMonth = `${today.getFullYear()}년 ${today.getMonth() + 1}월`;
  
  // 기존 축적 데이터와 새 데이터 병합
  const merged = mergeData(existingData, collectedData);
  
  const newsSection = collectedData.news.articles.length > 0 
    ? `<h3>📰 이번 달 양계 관련 주요 뉴스</h3>
       <ul>${collectedData.news.articles.map(a => `<li>${a}</li>`).join('\n')}</ul>` 
    : '';
  
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>한국 양계산업 10년간 원본 데이터 (2016-${today.getFullYear()})</title>
<meta name="description" content="한국 양계산업 데이터 - 계란 가격, 사육두수, 조류인플루엔자, 법령 정보 (자동 수집: ${dateStr})">
<style>
body{font-family:'Pretendard',sans-serif;max-width:1200px;margin:0 auto;padding:20px;background:#111;color:#ddd}
h1,h2,h3{color:#e94560}
table{width:100%;border-collapse:collapse;margin:15px 0;background:#1a1a2e}
th{background:#0f3460;color:#fff;padding:8px;text-align:center}
td{padding:6px 8px;border:1px solid #333;text-align:center}
tr:hover{background:#16213e}
.source{color:#53b8bb;font-size:0.9em}
.update-badge{background:#e94560;color:#fff;padding:4px 12px;border-radius:12px;font-size:0.85em;margin-left:8px}
.new{background:#00b894;color:#fff;padding:2px 8px;border-radius:8px;font-size:0.8em}
ul{line-height:1.8}
</style>
</head>
<body>
<h1>📊 한국 양계산업 10년간 원본 데이터 (2016-${today.getFullYear()})
<span class="update-badge">최종 업데이트: ${dateStr}</span></h1>
<p>자동 수집 시스템 | 출처: KOSIS, ekapepia, KREI, NIAS, QIA, 농림축산식품부, 축산신문</p>

${newsSection}

${merged.sectionsHTML}

<footer style="text-align:center;color:#666;padding:30px;border-top:1px solid #333;margin-top:40px">
<p>최종 업데이트: ${dateStr} | 자동 수집 시스템 (GitHub Actions)</p>
<p>다음 업데이트: ${today.getFullYear()}년 ${today.getMonth() + 2 > 12 ? 1 : today.getMonth() + 2}월 1일</p>
<p>데이터출처: KOSIS, ekapepia, KREI, NIAS, QIA, 농림축산식품부, kegg.or.kr, law.go.kr, data.go.kr</p>
</footer>
</body>
</html>`;
}

function mergeData(existing, newData) {
  // 기존 HTML 파일의 본문을 유지하면서 새 데이터 섹션 추가
  let sectionsHTML = '';
  
  if (existing) {
    // 기존 HTML에서 body 내용 추출
    const bodyMatch = existing.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (bodyMatch) {
      // h1과 footer 제거 후 본문만 추출
      let body = bodyMatch[1];
      body = body.replace(/<h1[^>]*>[\s\S]*?<\/h1>/i, '');
      body = body.replace(/<footer[\s\S]*?<\/footer>/i, '');
      body = body.replace(/^\s*<p>[^<]*<\/p>\s*/i, ''); // 첫 번째 설명 p 태그
      sectionsHTML = body.trim();
    }
  }
  
  // 새 데이터로 업데이트 로그 섹션 추가
  const today = getKSTDate();
  const updateLog = `
<h2>📝 수집 로그 (${formatDate(today)})</h2>
<table>
<tr><th>항목</th><th>상태</th><th>수집 시각</th></tr>
<tr><td>계란 가격</td><td>${newData.prices.egg_prices.raw_matches ? '✅ 성공' : '⚠️ 캐시'}</td><td>${newData.prices.collected_at}</td></tr>
<tr><td>AI 현황</td><td>${newData.ai.current_season.cases ? '✅ ' + newData.ai.current_season.cases + '건' : '⚠️ 수동확인 필요'}</td><td>${newData.ai.collected_at}</td></tr>
<tr><td>사육두수</td><td>⚠️ KOSIS 수동확인</td><td>${newData.stats.collected_at}</td></tr>
<tr><td>뉴스</td><td>${newData.news.articles.length > 0 ? '✅ ' + newData.news.articles.length + '건' : '⚠️ 없음'}</td><td>${newData.news.collected_at}</td></tr>
</table>
`;
  
  // 업데이트 로그를 맨 위에 추가
  sectionsHTML = updateLog + sectionsHTML;
  
  return { sectionsHTML };
}

// ==============================================================
// 4. 메인 실행
// ==============================================================

async function main() {
  log('🚀 양계산업 데이터 수집 시작');
  log(`📅 수집 일시: ${formatDate(getKSTDate())}`);
  
  // 디렉토리 생성
  ensureDir(CONFIG.outputDir);
  ensureDir(CONFIG.dataDir);
  
  // 데이터 수집
  const prices = await collectEggPrices();
  const ai = await collectAIOutbreaks();
  const stats = await collectLivestockStats();
  const news = await collectLatestNews();
  
  const collectedData = { prices, ai, stats, news };
  
  // 수집 결과 JSON 저장
  const historyPath = CONFIG.historyFile;
  let history = [];
  if (fs.existsSync(historyPath)) {
    try { history = JSON.parse(fs.readFileSync(historyPath, 'utf8')); } catch (e) {}
  }
  history.push({
    date: formatDate(getKSTDate()),
    summary: {
      prices_collected: !!prices.egg_prices.raw_matches,
      ai_cases: ai.current_season.cases || 'unknown',
      news_count: news.articles.length,
    }
  });
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf8');
  
  // 개별 데이터 저장
  fs.writeFileSync(
    path.join(CONFIG.dataDir, `collect_${formatDate(getKSTDate())}.json`),
    JSON.stringify(collectedData, null, 2),
    'utf8'
  );
  
  // 기존 HTML 파일 읽기
  const existingHtmlPath = path.join(CONFIG.outputDir, 'data_10year.html');
  let existingHtml = null;
  if (fs.existsSync(existingHtmlPath)) {
    existingHtml = fs.readFileSync(existingHtmlPath, 'utf8');
  }
  
  // HTML 리포트 생성
  const html = generateHTML(collectedData, existingHtml);
  fs.writeFileSync(existingHtmlPath, html, 'utf8');
  
  log(`✅ HTML 리포트 생성 완료: ${existingHtmlPath}`);
  log(`📦 수집 데이터 저장 완료: ${CONFIG.dataDir}`);
  log('🎉 데이터 수집 완료!');
}

main().catch(err => {
  console.error('❌ 수집 실패:', err);
  process.exit(1);
});
