// 독서 트렌드 구간(2026-11-30). 브라우저(관리자 화면·트렌드 페이지)와 Functions가 같이 쓴다.
// 화면 순서도 이 순서다.
export var SEGMENTS = ["f20", "m20", "f30", "m30", "f40", "m40", "surge", "yes24"];

export var SEGMENT_LABELS = {
  f20: "20대 여성",
  m20: "20대 남성",
  f30: "30대 여성",
  m30: "30대 남성",
  f40: "40대 여성",
  m40: "40대 남성",
  surge: "이번 달 대출 급상승",
  yes24: "예스24에서 눈에 띈 책"
};

// 월별 글 제목 형식(2026-12-05, 사용자 결정): "2026년 11월 30대 남녀 도서관 대출 순위 TOP 5".
// 든 연령대("20·30대"), 성별(둘 다 "남녀", 한쪽만 "여성"/"남성"), TOP N = 보이는 대출 순위(10위까지)의
// 마지막 순위 숫자(공동 순위면 그 숫자 — 1·2·3·4·4위면 4)를 구간마다 구해 가장 큰 값.
// 대출 구간이 없으면(급상승·예스24만) "" — 제목을 직접 적는다. 관리자 화면과 서버가 같이 쓴다.
export var TREND_LIST_LIMIT = 10;
var LOAN = ["f20", "m20", "f30", "m30", "f40", "m40"];

export function topNOf(items) {
  var n = 0;
  items.forEach(function (it) { if (it.rank <= TREND_LIST_LIMIT && it.rank > n) n = it.rank; });
  return n;
}

export function autoTrendTitle(month, items) {
  var m = String(month || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return "";
  var loan = (items || []).filter(function (it) { return LOAN.indexOf(it.segment) !== -1 && it.rank <= TREND_LIST_LIMIT; });
  if (!loan.length) return "";
  var has = {};
  loan.forEach(function (it) { has[it.segment] = true; });
  var ages = ["20", "30", "40"].filter(function (a) { return has["f" + a] || has["m" + a]; });
  var f = ages.some(function (a) { return has["f" + a]; });
  var male = ages.some(function (a) { return has["m" + a]; });
  var who = f && male ? "남녀" : f ? "여성" : "남성";
  var n = 0;
  LOAN.forEach(function (s) {
    var t = topNOf(loan.filter(function (it) { return it.segment === s; }));
    if (t > n) n = t;
  });
  return m[1] + "년 " + Number(m[2]) + "월 " + ages.join("·") + "대 " + who + " 도서관 대출 순위 TOP " + n;
}

// 예전에 손으로 적은 같은 뜻의 제목("26년 11월 30대 남녀 대출 순위 TOP 5", "2026 11월 … TOP5")인지 —
// 이런 제목만 위 형식으로 바꾼다(전혀 다른 제목을 직접 적은 글은 그대로 둔다).
export function isAutoStyleTrendTitle(title) {
  return /^(\d{2,4}\s*년?\s*)?\d{1,2}\s*월\s*[\d·,\s]+대\s*(남녀|여성|남성)\s*(도서관\s*)?대출\s*순위\s*TOP\s*\d+$/i.test(String(title || "").trim());
}
