import { bookKey, sameIsbn, titleKey, firstAuthorKey } from "../../js/bookIdentity.js";
import { extractIsbn13 } from "./bookClass.js";
import { SEGMENTS, SEGMENT_LABELS } from "../../js/trendSegments.js";

// 독서 트렌드(2026-11-30). 표 구조는 .internal/migrations/0012_add_trends.sql과 같다 — 처음 쓸 때
// 스스로 만들어서 마이그레이션 순서와 무관하게 안 깨진다.
var CREATE = [
  "CREATE TABLE IF NOT EXISTS trend_posts (id TEXT PRIMARY KEY, month TEXT NOT NULL UNIQUE, title TEXT NOT NULL, " +
    "summary TEXT, comment TEXT, source_note TEXT, card_image_url TEXT, yes24_url TEXT, " +
    "published INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS trend_items (post_id TEXT NOT NULL, segment TEXT NOT NULL, pos INTEGER NOT NULL, " +
    "rank INTEGER NOT NULL, title TEXT NOT NULL, author TEXT, isbn TEXT, count INTEGER, prev_rank INTEGER, change_note TEXT, " +
    "book_id TEXT, cover TEXT, PRIMARY KEY (post_id, segment, pos))",
  "CREATE INDEX IF NOT EXISTS idx_trend_items_book ON trend_items (book_id)",
  "CREATE INDEX IF NOT EXISTS idx_trend_items_isbn ON trend_items (isbn)",
  "CREATE TABLE IF NOT EXISTS trend_images (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL)"
];

export async function ensureTrends(env) {
  await env.DB.batch(CREATE.map(function (s) { return env.DB.prepare(s); }));
  await migrateItemsPos(env);
}

// 공동 순위(2026-11-30): 처음 만든 trend_items는 PK가 (post, segment, rank)라 같은 순위를 둘 넣을 수
// 없었다. 순서 칸 pos를 따로 두고 PK를 (post, segment, pos)로 바꾼다 — SQLite는 PK를 고칠 수 없어
// 새 표로 옮긴다. 이미 바뀐 표면 PRAGMA 한 번으로 끝난다.
var posChecked = false;
async function migrateItemsPos(env) {
  if (posChecked) return;
  var cols = (await env.DB.prepare("PRAGMA table_info(trend_items)").all()).results || [];
  if (cols.some(function (c) { return c.name === "pos"; })) { posChecked = true; return; }
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE trend_items_v2 (post_id TEXT NOT NULL, segment TEXT NOT NULL, pos INTEGER NOT NULL, " +
      "rank INTEGER NOT NULL, title TEXT NOT NULL, author TEXT, isbn TEXT, count INTEGER, prev_rank INTEGER, change_note TEXT, " +
      "book_id TEXT, cover TEXT, PRIMARY KEY (post_id, segment, pos))"),
    env.DB.prepare("INSERT INTO trend_items_v2 (post_id, segment, pos, rank, title, author, isbn, count, prev_rank, change_note, book_id, cover) " +
      "SELECT post_id, segment, rank, rank, title, author, isbn, count, prev_rank, change_note, book_id, cover FROM trend_items"),
    env.DB.prepare("DROP TABLE trend_items"),
    env.DB.prepare("ALTER TABLE trend_items_v2 RENAME TO trend_items"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_trend_items_book ON trend_items (book_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_trend_items_isbn ON trend_items (isbn)")
  ]);
  posChecked = true;
}

// prev_rank의 뜻: null = 지난달 순위에 없던 책(NEW), 0 = 지난달에도 있었지만 몇 위였는지 모름
// (JSON에 "?"), 1 이상 = 지난달 순위.
export var PREV_UNKNOWN = 0;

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
    list.slice(0, MAX_PER_SEGMENT).forEach(function (it, i) {
      var where = seg + " " + (i + 1) + "번째";
      if (!it || typeof it !== "object") { errors.push(where + ": 항목이 비어 있어요."); return; }
      var rank = intOrNull(it.rank);
      if (rank === null || rank < 1 || rank > 100) { errors.push(where + ": rank가 1~100 숫자가 아니에요."); return; }
      // 같은 rank는 공동 순위로 받는다(2026-11-30).
      var prev = null;
      if (typeof it.prev_rank === "string" && it.prev_rank.trim() === "?") prev = PREV_UNKNOWN;
      else if (it.prev_rank !== undefined && it.prev_rank !== null && it.prev_rank !== "") {
        prev = intOrNull(it.prev_rank);
        if (prev === null || prev < 1) { errors.push(where + ": prev_rank는 1 이상 숫자나 \"?\"여야 해요."); return; }
      }
      var title = str(it.title, 200);
      if (!title) { errors.push(where + ": title이 비어 있어요."); return; }
      items.push({
        segment: seg,
        rank: rank,
        title: title,
        author: str(it.author, 200) || null,
        isbn: str(it.isbn, 40).replace(/[^0-9Xx ]/g, "") || null,
        count: intOrNull(it.count),
        prev_rank: prev,
        order: i,
        change_note: str(it.change_note, 300) || null
      });
    });
  });
  if (!items.length && !errors.length) errors.push("segments에 책이 하나도 없어요.");
  items.sort(function (a, b) {
    return SEGMENTS.indexOf(a.segment) - SEGMENTS.indexOf(b.segment) || a.rank - b.rank || a.order - b.order;
  });
  // pos = 구간 안의 순서(1부터). 공동 순위도 줄마다 다른 pos를 갖는다.
  var count = {};
  items.forEach(function (it) {
    count[it.segment] = (count[it.segment] || 0) + 1;
    it.pos = count[it.segment];
    delete it.order;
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

// 책갈피에 없는 책의 표지 썸네일 — 카카오 책 검색. ISBN이 있으면 ISBN으로, 없으면 제목으로 찾되
// 정규화 제목(titleKey)과 첫 저자(firstAuthorKey)가 둘 다 같은 결과만 받는다(2026-11-30 — 엉뚱한
// 책 표지가 붙는 것보다 회색 칸이 낫다). 제목으로 찾은 책은 ISBN도 채워 둔다(다음 달과 같은 책인지
// 가리고 JSON-LD에 싣는 데 쓰임). 무료 요금제는 요청당 하위 요청이 50개까지라 한 번 저장에 최대
// limit번만 묻고, 이미 받아 둔 표지(같은 ISBN, 또는 같은 제목+저자)는 다시 받지 않는다.
// known: { "i:<isbn13>": {cover, isbn}, "k:<bookKey>": {cover, isbn} }
async function kakaoSearch(env, query, target) {
  var ctrl = new AbortController();
  var t = setTimeout(function () { ctrl.abort(); }, 3000);
  try {
    var res = await fetch("https://dapi.kakao.com/v3/search/book?target=" + target + "&size=10&query=" + encodeURIComponent(query), {
      headers: { Authorization: "KakaoAK " + env.KAKAO_REST_API_KEY },
      signal: ctrl.signal
    });
    return res.ok ? ((await res.json()).documents || []) : [];
  } catch (e) {
    return [];
  } finally {
    clearTimeout(t);
  }
}

export async function fillCovers(env, items, known, limit) {
  if (!env.KAKAO_REST_API_KEY) return 0;
  var asked = 0;
  var cache = {};
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (it.book_id || it.cover) continue;
    var isbn13 = extractIsbn13(it.isbn) || (/^\d{10}$/.test(it.isbn || "") ? it.isbn : null);
    var key = isbn13 ? "i:" + isbn13 : (it.author ? "k:" + bookKey(it.title, it.author) : null);
    if (!key) continue;
    var hit = known[key] || cache[key];
    if (hit === undefined && asked < limit) {
      asked++;
      hit = null;
      if (isbn13) {
        var doc = (await kakaoSearch(env, isbn13, "isbn"))[0];
        if (doc && doc.thumbnail) hit = { cover: doc.thumbnail, isbn: null };
      } else {
        var tk = titleKey(it.title);
        var ak = firstAuthorKey(it.author);
        var docs = (await kakaoSearch(env, it.title, "title")).filter(function (d) {
          return d.thumbnail && titleKey(d.title) === tk && firstAuthorKey((d.authors || []).join(", ")) === ak;
        });
        if (docs.length) hit = { cover: docs[0].thumbnail, isbn: docs[0].isbn || null };
      }
      cache[key] = hit;
    }
    if (!hit) continue;
    it.cover = hit.cover;
    if (!it.isbn && hit.isbn) it.isbn = hit.isbn;
  }
  return asked;
}

// ── 공개 페이지용 읽기 ─────────────────────────────────────────────────────────────

// 글 하나 + 순위 행(책갈피 책 정보 붙여서). 저장 뒤에 책갈피에 새로 등록된 책도 이어지도록
// book_id가 빈 행은 그릴 때 한 번 더 매칭하고, 이어진 것은 표에도 써 둔다(waitUntil).
export async function loadTrendPost(context, month, opts) {
  var env = context.env;
  await ensureTrends(env);
  var post = await env.DB.prepare("SELECT * FROM trend_posts WHERE month = ?1").bind(month).first();
  if (!post) return null;
  if (!post.published && !(opts && opts.allowDraft)) return null;
  var items = (await env.DB.prepare(
    "SELECT i.*, b.title AS book_title, b.cover AS book_cover FROM trend_items i LEFT JOIN books b ON b.id = i.book_id " +
    "WHERE i.post_id = ?1"
  ).bind(post.id).all()).results || [];
  await attachMissingBooks(context, items);
  items.sort(function (a, b) { return SEGMENTS.indexOf(a.segment) - SEGMENTS.indexOf(b.segment) || a.pos - b.pos; });
  return { post: post, items: items };
}


// book_id가 빈 행을 지금의 books와 다시 맞춰 보고, 이어진 것은 표에도 써 둔다(waitUntil).
// 행마다 post_id·segment·pos가 있어야 한다.
async function attachMissingBooks(context, items) {
  var env = context.env;
  var loose = items.filter(function (it) { return !it.book_id; });
  if (!loose.length) return;
  var probe = loose.map(function (it) { return { title: it.title, author: it.author, isbn: it.isbn, ref: it }; });
  await matchBooks(env, probe);
  var updates = [];
  probe.forEach(function (p) {
    if (!p.book_id) return;
    p.ref.book_id = p.book_id;
    p.ref.book_cover = p.book_cover;
    p.ref.book_title = p.book_title;
    updates.push(env.DB.prepare("UPDATE trend_items SET book_id = ?1 WHERE post_id = ?2 AND segment = ?3 AND pos = ?4")
      .bind(p.book_id, p.ref.post_id, p.ref.segment, p.ref.pos));
  });
  if (updates.length && context.waitUntil) context.waitUntil(env.DB.batch(updates));
}

// 공개된 글 목록(월 최신순) — 목록 페이지·고정 페이지의 "지난 월별 순위"·사이트맵이 쓴다.
export async function listPublishedPosts(env) {
  await ensureTrends(env);
  return (await env.DB.prepare(
    "SELECT id, month, title, summary, card_image_url, created_at, updated_at FROM trend_posts WHERE published = 1 ORDER BY month DESC"
  ).all()).results || [];
}

// 고정 페이지용: 한 구간의 최근 몇 달(공개 글만, 최신순) 순위.
// 반환 [{post, items}] — items는 rank 순, 책갈피 책 정보 포함.
export async function loadSegmentHistory(context, segment, months) {
  var env = context.env;
  var posts = (await listPublishedPosts(env)).slice(0, months);
  if (!posts.length) return [];
  var ids = posts.map(function (p) { return p.id; });
  var marks = ids.map(function (_, i) { return "?" + (i + 2); }).join(", ");
  var stmt = env.DB.prepare(
    "SELECT i.*, b.title AS book_title, b.cover AS book_cover FROM trend_items i LEFT JOIN books b ON b.id = i.book_id " +
    "WHERE i.segment = ?1 AND i.post_id IN (" + marks + ") ORDER BY i.pos"
  );
  var rows = (await stmt.bind.apply(stmt, [segment].concat(ids)).all()).results || [];
  // 최신 달 것만 다시 매칭한다(화면 링크가 걸리는 건 그 달 TOP 10과 1위 목록뿐이라).
  await attachMissingBooks(context, rows.filter(function (r) { return r.post_id === ids[0]; }));
  return posts.map(function (p) {
    return { post: p, items: rows.filter(function (r) { return r.post_id === p.id; }) };
  }).filter(function (m) { return m.items.length; });
}

// 고정 페이지(/trends/20s-women 등) — 주소 → 구간.
export var FIXED_PAGES = {
  "20s-women": { segment: "f20", who: "20대 여성" },
  "20s-men": { segment: "m20", who: "20대 남성" },
  "30s-women": { segment: "f30", who: "30대 여성" },
  "30s-men": { segment: "m30", who: "30대 남성" },
  "40s-women": { segment: "f40", who: "40대 여성" },
  "40s-men": { segment: "m40", who: "40대 남성" }
};

// 같은 책인지 가리는 열쇠: 책갈피 책 → ISBN13 → 정규화 제목+첫 저자.
export function trendItemKey(it) {
  if (it.book_id) return "b:" + it.book_id;
  var isbn = extractIsbn13(it.isbn);
  if (isbn) return "i:" + isbn;
  return "k:" + bookKey(it.title, it.author);
}

// "2026-11"과 "2026-10"처럼 바로 앞 달인지.
export function isPrevMonth(prev, cur) {
  var a = prev.split("-").map(Number);
  var b = cur.split("-").map(Number);
  return (b[0] * 12 + b[1]) - (a[0] * 12 + a[1]) === 1;
}

// ── 공개 전 미리보기 열쇠 ─────────────────────────────────────────────────────────
// 미리보기는 새 탭으로 여는 보통 페이지라 X-Admin-Key 헤더를 실을 수 없다. 그래서 관리자
// API가 ADMIN_KEY로 서명한 10분짜리 열쇠를 주고, 페이지는 ?preview=<열쇠>로 비공개 글을 그린다.
async function hmacHex(secret, text) {
  var key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  var sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(sig)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
}

export async function makePreviewToken(env, month) {
  var exp = Date.now() + 10 * 60 * 1000;
  return exp + "." + (await hmacHex(env.ADMIN_KEY, "trend-preview|" + month + "|" + exp));
}

export async function checkPreviewToken(env, month, token) {
  if (!env.ADMIN_KEY || !token) return false;
  var parts = String(token).split(".");
  var exp = Number(parts[0]);
  if (parts.length !== 2 || !Number.isFinite(exp) || exp < Date.now()) return false;
  return (await hmacHex(env.ADMIN_KEY, "trend-preview|" + month + "|" + exp)) === parts[1];
}

// 책 상세 맨 아래 "이 책이 나온 독서 트렌드"(4단계): 이 책이 들어 있는 공개 글, 최근 달부터 6개.
// 달마다 "2026년 11월 · 30대 여성 2위 · 20대 여성 공동 4위". 표가 아직 없으면 빈 목록.
export async function bookTrendLinks(env, bookId) {
  var rows;
  try {
    rows = (await env.DB.prepare(
      "SELECT p.month, i.segment, i.rank, (SELECT count(*) FROM trend_items j WHERE j.post_id = i.post_id " +
      "AND j.segment = i.segment AND j.rank = i.rank) AS same FROM trend_items i JOIN trend_posts p ON p.id = i.post_id " +
      "WHERE i.book_id = ?1 AND p.published = 1 ORDER BY p.month DESC, i.pos"
    ).bind(bookId).all()).results || [];
  } catch (e) {
    return [];
  }
  var byMonth = [];
  var seen = {};
  rows.forEach(function (r) {
    if (!seen[r.month]) {
      if (byMonth.length >= 6) return;
      seen[r.month] = { month: r.month, href: "/trends/" + r.month + "#" + r.segment, parts: [] };
      byMonth.push(seen[r.month]);
    }
    var label = SEGMENT_LABELS[r.segment];
    var where = r.segment === "yes24" ? "예스24에서 눈에 띈 책" : r.segment === "surge" ? "대출 급상승 " + r.rank + "위"
      : label + " " + (r.same > 1 ? "공동 " : "") + r.rank + "위";
    if (seen[r.month].parts.indexOf(where) === -1) seen[r.month].parts.push(where);
  });
  return byMonth.map(function (m) {
    var mm = m.month.split("-");
    return { month: m.month, href: m.href, label: mm[0] + "년 " + Number(mm[1]) + "월 독서 트렌드", detail: m.parts.join(" · ") };
  });
}

// 사이트맵: 구간마다 그 구간이 든 공개 글 중 가장 최근에 고친 시각 — 고정 페이지 lastmod.
export async function loadSegmentLastmod(env) {
  var rows = (await env.DB.prepare(
    "SELECT i.segment, max(p.updated_at) AS mod FROM trend_items i JOIN trend_posts p ON p.id = i.post_id " +
    "WHERE p.published = 1 GROUP BY i.segment"
  ).all()).results || [];
  var out = {};
  rows.forEach(function (r) { out[r.segment] = r.mod; });
  return out;
}
