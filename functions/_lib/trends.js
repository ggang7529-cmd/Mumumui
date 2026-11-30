import { bookKey, sameIsbn } from "../../js/bookIdentity.js";
import { extractIsbn13 } from "./bookClass.js";
import { SEGMENTS, SEGMENT_LABELS } from "../../js/trendSegments.js";

// 독서 트렌드(2026-11-30). 표 구조는 .internal/migrations/0012_add_trends.sql과 같다 — 처음 쓸 때
// 스스로 만들어서 마이그레이션 순서와 무관하게 안 깨진다.
var CREATE = [
  "CREATE TABLE IF NOT EXISTS trend_posts (id TEXT PRIMARY KEY, month TEXT NOT NULL UNIQUE, title TEXT NOT NULL, " +
    "summary TEXT, comment TEXT, source_note TEXT, card_image_url TEXT, yes24_url TEXT, " +
    "published INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS trend_items (post_id TEXT NOT NULL, segment TEXT NOT NULL, rank INTEGER NOT NULL, " +
    "title TEXT NOT NULL, author TEXT, isbn TEXT, count INTEGER, prev_rank INTEGER, change_note TEXT, book_id TEXT, " +
    "cover TEXT, PRIMARY KEY (post_id, segment, rank))",
  "CREATE INDEX IF NOT EXISTS idx_trend_items_book ON trend_items (book_id)",
  "CREATE INDEX IF NOT EXISTS idx_trend_items_isbn ON trend_items (isbn)",
  "CREATE TABLE IF NOT EXISTS trend_images (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL)"
];

export async function ensureTrends(env) {
  await env.DB.batch(CREATE.map(function (s) { return env.DB.prepare(s); }));
}

export { SEGMENTS, SEGMENT_LABELS };
var MAX_PER_SEGMENT = 30;

export function validMonth(m) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ""));
}

function str(v, max) {
  return String(v == null ? "" : v).trim().slice(0, max);
}

function intOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  var n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

// 붙여넣은 순위 JSON을 검사해 trend_items 행 목록으로. 틀린 곳은 errors에 사람이 읽을 문장으로.
export function parseTrendJson(raw) {
  var errors = [];
  var data;
  try {
    data = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (e) {
    return { errors: ["JSON 형식이 올바르지 않아요: " + e.message], items: [] };
  }
  if (!data || typeof data !== "object") return { errors: ["JSON이 비어 있어요."], items: [] };
  var segs = data.segments || {};
  var items = [];
  Object.keys(segs).forEach(function (seg) {
    if (SEGMENTS.indexOf(seg) === -1) { errors.push("알 수 없는 segment: " + seg); return; }
    var list = segs[seg];
    if (!Array.isArray(list)) { errors.push(seg + "는 배열이어야 해요."); return; }
    if (list.length > MAX_PER_SEGMENT) errors.push(seg + ": " + MAX_PER_SEGMENT + "권까지만 넣을 수 있어요.");
    var seen = {};
    list.slice(0, MAX_PER_SEGMENT).forEach(function (it, i) {
      var where = seg + " " + (i + 1) + "번째";
      if (!it || typeof it !== "object") { errors.push(where + ": 항목이 비어 있어요."); return; }
      var rank = intOrNull(it.rank);
      if (rank === null || rank < 1 || rank > 100) { errors.push(where + ": rank가 1~100 숫자가 아니에요."); return; }
      if (seen[rank]) { errors.push(where + ": rank " + rank + "가 겹쳐요."); return; }
      seen[rank] = true;
      var title = str(it.title, 200);
      if (!title) { errors.push(where + ": title이 비어 있어요."); return; }
      items.push({
        segment: seg,
        rank: rank,
        title: title,
        author: str(it.author, 200) || null,
        isbn: str(it.isbn, 40).replace(/[^0-9Xx ]/g, "") || null,
        count: intOrNull(it.count),
        prev_rank: intOrNull(it.prev_rank),
        change_note: str(it.change_note, 300) || null
      });
    });
  });
  if (!items.length && !errors.length) errors.push("segments에 책이 하나도 없어요.");
  items.sort(function (a, b) {
    return SEGMENTS.indexOf(a.segment) - SEGMENTS.indexOf(b.segment) || a.rank - b.rank;
  });
  return {
    errors: errors,
    items: items,
    month: data.month ? String(data.month) : null,
    source: data.source ? str(data.source, 200) : null
  };
}

// 책갈피 books와 잇기: ISBN(카카오가 "isbn10 isbn13"을 한 칸에 주므로 낱낱으로 비교) → 정규화
// 제목 + 첫 저자(js/bookIdentity.js의 bookKey, 판본 통합과 같은 기준). 없으면 null.
export async function matchBooks(env, items) {
  var rows = (await env.DB.prepare("SELECT id, title, author, isbn, cover FROM books").all()).results || [];
  var byKey = {};
  rows.forEach(function (b) {
    var k = bookKey(b.title, b.author);
    if (!byKey[k]) byKey[k] = b;
  });
  items.forEach(function (it) {
    var hit = null;
    if (it.isbn) {
      for (var i = 0; i < rows.length && !hit; i++) {
        if (rows[i].isbn && sameIsbn(rows[i].isbn, it.isbn)) hit = rows[i];
      }
    }
    if (!hit && it.author) hit = byKey[bookKey(it.title, it.author)] || null;
    it.book_id = hit ? hit.id : null;
    it.book_cover = hit ? hit.cover : null;
    it.book_title = hit ? hit.title : null;
  });
  return items;
}

// 책갈피에 없는 책의 표지 썸네일 — 카카오 책 검색을 ISBN으로. 무료 요금제는 요청당 하위 요청이
// 50개까지라 한 번 저장에 최대 limit권만, 이미 받아 둔 표지(같은 ISBN)는 다시 받지 않는다.
export async function fillCovers(env, items, known, limit) {
  if (!env.KAKAO_REST_API_KEY) return 0;
  var fetched = 0;
  var cache = {};
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (it.book_id || it.cover) continue;
    var isbn13 = extractIsbn13(it.isbn) || (/^\d{10}$/.test(it.isbn || "") ? it.isbn : null);
    if (!isbn13) continue;
    if (known[isbn13]) { it.cover = known[isbn13]; continue; }
    if (cache[isbn13] !== undefined) { it.cover = cache[isbn13]; continue; }
    if (fetched >= limit) continue;
    fetched++;
    try {
      var ctrl = new AbortController();
      var t = setTimeout(function () { ctrl.abort(); }, 3000);
      var res = await fetch("https://dapi.kakao.com/v3/search/book?target=isbn&size=1&query=" + isbn13, {
        headers: { Authorization: "KakaoAK " + env.KAKAO_REST_API_KEY },
        signal: ctrl.signal
      });
      clearTimeout(t);
      var doc = res.ok ? ((await res.json()).documents || [])[0] : null;
      cache[isbn13] = (doc && doc.thumbnail) || null;
    } catch (e) {
      cache[isbn13] = null;
    }
    it.cover = cache[isbn13];
  }
  return fetched;
}
