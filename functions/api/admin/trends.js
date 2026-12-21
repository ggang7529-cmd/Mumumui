import { purgeEdge } from "../../_lib/edgeCache.js";
import { json, newId } from "../../_lib/db.js";
import { bookKey } from "../../../js/bookIdentity.js";
import { checkRateLimit } from "../../_lib/rateLimit.js";
import { ensureTrends, parseTrendJson, matchBooks, fillCovers, validMonth, validSlug, autoSlug, SEGMENTS, SEGMENT_LABELS, makePreviewToken, FIXED_PAGES } from "../../_lib/trends.js";

// 관리자: 독서 트렌드 글 쓰기(2026-11-30). X-Admin-Key 필요. 화면은 /admin/trends.
// 글의 열쇠는 주소 slug(2026-11-30s 등) — 한 달에 글이 여럿일 수 있다(2026-11-30 사용자 결정).
//   GET                      글 목록(월 최신순, 같은 달은 나중 것부터)
//   GET ?slug=…              글 하나 + 순위 행
//   GET ?slug=…&token=1      공개 전 미리보기 열쇠(10분)
//   POST {slug?, newSlug?, month, title, summary, comment, sourceNote, cardImageUrl, yes24Url, published, json, dry}
//        slug가 있으면 그 글을 고치고, 없으면 새 글(주소는 newSlug, 비면 월+연령으로 자동).
//        json은 순위 JSON 원문. dry=true면 검사·책 매칭만 해서 돌려주고 저장하지 않는다(미리보기).
//        같은 달의 다른 글과 구간이 겹치면 막는다(고정 페이지가 어느 글을 볼지 정해져야 해서).
//   PATCH {slug, cardImageUrl}  저장된 글의 카드 이미지만 바로 바꾼다(올리자마자 붙이기, 빈 값이면 빼기)
//   DELETE ?slug=…
async function guard(context) {
  var env = context.env;
  if (!env.ADMIN_KEY) return json({ error: "관리자 비밀번호가 설정되지 않았어요." }, { status: 500 });
  var ok = await checkRateLimit(env, context.request, "admin-trends", 30, 60000);
  if (!ok) return json({ error: "너무 많이 시도했어요. 잠시 후 다시 시도해주세요." }, { status: 429 });
  if ((context.request.headers.get("X-Admin-Key") || "") !== env.ADMIN_KEY) {
    return json({ error: "권한이 없어요." }, { status: 403 });
  }
  await ensureTrends(env);
  return null;
}

function postShape(p) {
  return {
    id: p.id, slug: p.slug, month: p.month, title: p.title, summary: p.summary || "", comment: p.comment || "",
    sourceNote: p.source_note || "", cardImageUrl: p.card_image_url || "", yes24Url: p.yes24_url || "",
    published: !!p.published, createdAt: p.created_at, updatedAt: p.updated_at
  };
}

function itemShape(it) {
  return {
    segment: it.segment, pos: it.pos, rank: it.rank, title: it.title, author: it.author, isbn: it.isbn, count: it.count,
    prev_rank: it.prev_rank, change_note: it.change_note, note: it.note || null, book_id: it.book_id || null,
    book_title: it.book_title || null, cover: it.book_cover || it.cover || null
  };
}

// 저장된 행을 붙여넣기 칸에 다시 넣을 수 있는 JSON으로 되돌린다(글을 불러와 고칠 때).
function itemsToJson(post, items) {
  var segs = {};
  items.forEach(function (it) {
    var o = { rank: it.rank, title: it.title };
    if (it.author) o.author = it.author;
    if (it.isbn) o.isbn = it.isbn;
    if (it.count !== null) o.count = it.count;
    if (it.prev_rank !== null) o.prev_rank = it.prev_rank === 0 ? "?" : it.prev_rank;
    if (it.change_note) o.change_note = it.change_note;
    if (it.note) o.note = it.note;
    (segs[it.segment] = segs[it.segment] || []).push(o);
  });
  return JSON.stringify({ month: post.month, source: post.source_note || "", segments: segs }, null, 2);
}

export async function onRequestGet(context) {
  var denied = await guard(context);
  if (denied) return denied;
  var env = context.env;
  var params = new URL(context.request.url).searchParams;
  var slug = params.get("slug");
  // 미리보기 열쇠: 새 탭으로 여는 /trends/<slug>?preview=… 가 비공개 글을 그릴 수 있게(10분).
  if (slug && params.get("token")) {
    if (!validSlug(slug)) return json({ error: "주소 형식이 올바르지 않아요." }, { status: 400 });
    return json({ token: await makePreviewToken(env, slug) });
  }
  if (!slug) {
    var list = await env.DB.prepare(
      "SELECT p.*, (SELECT count(*) FROM trend_items i WHERE i.post_id = p.id) AS item_count, " +
      "(SELECT group_concat(DISTINCT i.segment) FROM trend_items i WHERE i.post_id = p.id) AS segs " +
      "FROM trend_posts p ORDER BY month DESC, created_at DESC"
    ).all();
    return json({ posts: (list.results || []).map(function (p) {
      var o = postShape(p);
      o.itemCount = p.item_count;
      o.segments = String(p.segs || "").split(",").filter(Boolean);
      return o;
    }) });
  }
  var post = await env.DB.prepare("SELECT * FROM trend_posts WHERE slug = ?1").bind(slug).first();
  if (!post) return json({ error: "그 주소의 글이 없어요." }, { status: 404 });
  var items = (await env.DB.prepare(
    "SELECT i.*, b.title AS book_title, b.cover AS book_cover FROM trend_items i LEFT JOIN books b ON b.id = i.book_id " +
    "WHERE i.post_id = ?1 ORDER BY i.segment, i.pos"
  ).bind(post.id).all()).results || [];
  items.sort(function (a, b) { return SEGMENTS.indexOf(a.segment) - SEGMENTS.indexOf(b.segment) || a.pos - b.pos; });
  return json({ post: postShape(post), items: items.map(itemShape), json: itemsToJson(post, items) });
}

export async function onRequestPost(context) {
  var denied = await guard(context);
  if (denied) return denied;
  var env = context.env;
  var body;
  try {
    body = await context.request.json();
  } catch (e) {
    return json({ error: "요청 형식이 올바르지 않아요." }, { status: 400 });
  }

  var parsed = parseTrendJson(body.json || "");
  var month = String(body.month || parsed.month || "").trim();
  var errors = parsed.errors.slice();
  if (!validMonth(month)) errors.unshift("월은 YYYY-MM 형식이어야 해요.");
  if (parsed.month && body.month && parsed.month !== body.month) {
    errors.unshift("입력한 월(" + body.month + ")과 JSON의 month(" + parsed.month + ")가 달라요.");
  }
  var title = String(body.title || "").trim().slice(0, 200);
  if (!title) errors.unshift("제목을 적어주세요.");
  var yes24Url = String(body.yes24Url || "").trim().slice(0, 500);
  if (yes24Url && !/^https:\/\/([a-z0-9-]+\.)*yes24\.com\//i.test(yes24Url)) errors.push("예스24 링크는 https://…yes24.com/ 주소여야 해요.");
  var cardImageUrl = String(body.cardImageUrl || "").trim().slice(0, 300);
  if (cardImageUrl && !/^\/media\/trends\/[0-9a-f-]+\.(jpg|png|webp)$/.test(cardImageUrl)) errors.push("카드 이미지 주소가 올바르지 않아요. 다시 올려주세요.");
  if (errors.length) return json({ error: errors[0], errors: errors }, { status: 400 });

  // 고치는 글이면 그 글, 새 글이면 주소를 정한다(직접 적은 것 > 월+연령 자동). 처음 정한 주소는 바꾸지 않는다.
  var existing = null;
  var slug;
  if (body.slug) {
    existing = await env.DB.prepare("SELECT id, slug, month FROM trend_posts WHERE slug = ?1").bind(String(body.slug)).first();
    if (!existing) return json({ error: "고치려던 글(" + body.slug + ")이 없어요. 목록을 새로 불러와 주세요." }, { status: 404 });
    if (existing.month !== month) {
      return json({ error: "저장된 글의 월(" + existing.month + ")은 바꿀 수 없어요. 다른 달이면 새 글로 올려주세요." }, { status: 400 });
    }
    slug = existing.slug;
  } else {
    var custom = String(body.newSlug || "").trim().toLowerCase();
    if (custom && !validSlug(custom)) {
      return json({ error: "주소는 " + month + "-로 시작하고 소문자·숫자·하이픈만 쓸 수 있어요(예: " + month + "-30s)." }, { status: 400 });
    }
    if (custom && custom.indexOf(month + "-") !== 0) return json({ error: "주소는 " + month + "-로 시작해야 해요." }, { status: 400 });
    slug = custom || autoSlug(month, parsed.items.map(function (it) { return it.segment; }));
    var taken = await env.DB.prepare("SELECT title FROM trend_posts WHERE slug = ?1").bind(slug).first();
    // 자동 주소가 이미 있으면 -2, -3…을 붙여 비어 있는 주소를 쓴다(직접 적은 주소는 그대로 막음).
    if (taken && !custom) {
      for (var n = 2; n < 20 && taken; n++) {
        var trySlug = autoSlug(month, parsed.items.map(function (it) { return it.segment; })) + "-" + n;
        taken = await env.DB.prepare("SELECT title FROM trend_posts WHERE slug = ?1").bind(trySlug).first();
        if (!taken) slug = trySlug;
      }
    }
    if (taken) {
      return json({ error: "이미 같은 주소(/trends/" + slug + ")의 글 \u201C" + taken.title + "\u201D이 있어요. 목록에서 불러와 고치거나, 다른 주소를 적어주세요." }, { status: 409 });
    }
  }

  // 같은 달의 다른 글과 구간이 겹치면 막는다.
  var mine = {};
  parsed.items.forEach(function (it) { mine[it.segment] = true; });
  var others = (await env.DB.prepare(
    "SELECT p.slug, p.title, i.segment FROM trend_items i JOIN trend_posts p ON p.id = i.post_id " +
    "WHERE p.month = ?1 AND p.slug != ?2 GROUP BY p.slug, i.segment"
  ).bind(month, slug).all()).results || [];
  var clash = others.filter(function (r) { return mine[r.segment]; });
  if (clash.length) {
    return json({ error: clash.map(function (r) {
      return SEGMENT_LABELS[r.segment] + "은(는) 같은 달 다른 글(/trends/" + r.slug + ")에 이미 있어요";
    }).join(" · ") + ". 한 달에 같은 구간은 한 글에만 넣을 수 있어요." }, { status: 409 });
  }

  var items = await matchBooks(env, parsed.items);

  // 이미 받아 둔 표지(같은 ISBN, 또는 같은 제목+저자)는 다시 받지 않는다.
  var known = {};
  var prev = (await env.DB.prepare("SELECT title, author, isbn, cover FROM trend_items WHERE cover IS NOT NULL").all()).results || [];
  prev.forEach(function (r) {
    var hit = { cover: r.cover, isbn: r.isbn || null };
    var m = String(r.isbn || "").match(/\d{13}/);
    if (m) known["i:" + m[0]] = hit;
    if (r.author) known["k:" + bookKey(r.title, r.author)] = hit;
  });
  if (!body.dry) {
    await fillCovers(env, items, known, 30);
  } else {
    items.forEach(function (it) {
      if (it.book_id) return;
      var m = String(it.isbn || "").match(/\d{13}/);
      var hit = (m && known["i:" + m[0]]) || (it.author && known["k:" + bookKey(it.title, it.author)]);
      if (hit) it.cover = hit.cover;
    });
  }

  var summary = {
    total: items.length,
    matched: items.filter(function (it) { return it.book_id; }).length,
    bySegment: {}
  };
  SEGMENTS.forEach(function (s) {
    var n = items.filter(function (it) { return it.segment === s; }).length;
    if (n) summary.bySegment[s] = n;
  });

  if (body.dry) return json({ ok: true, dry: true, month: month, slug: slug, isNew: !existing, summary: summary, items: items.map(itemShape), sourceFromJson: parsed.source });

  var now = Date.now();
  var id = existing ? existing.id : newId();
  var sourceNote = String(body.sourceNote || parsed.source || "").trim().slice(0, 200);
  var stmts = [
    env.DB.prepare(
      "INSERT INTO trend_posts (id, slug, month, title, summary, comment, source_note, card_image_url, yes24_url, published, created_at, updated_at) " +
      "VALUES (?1, ?11, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10) " +
      "ON CONFLICT(slug) DO UPDATE SET title = ?3, summary = ?4, comment = ?5, source_note = ?6, card_image_url = ?7, " +
      "yes24_url = ?8, published = ?9, updated_at = ?10"
    ).bind(
      id, month, title, String(body.summary || "").trim().slice(0, 300) || null,
      String(body.comment || "").trim().slice(0, 5000) || null, sourceNote || null,
      cardImageUrl || null, yes24Url || null, body.published ? 1 : 0, now, slug
    ),
    env.DB.prepare("DELETE FROM trend_items WHERE post_id = ?1").bind(id)
  ];
  items.forEach(function (it) {
    stmts.push(env.DB.prepare(
      "INSERT INTO trend_items (post_id, segment, pos, rank, title, author, isbn, count, prev_rank, change_note, book_id, cover, note) " +
      "VALUES (?1, ?2, ?12, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?13)"
    ).bind(id, it.segment, it.rank, it.title, it.author, it.isbn, it.count, it.prev_rank, it.change_note, it.book_id, it.cover || null, it.pos, it.note || null));
  });
  await env.DB.batch(stmts);
  // 엣지 사본을 바로 지워 고친 내용이 곧장 보이게(functions/_lib/edgeCache.js).
  await purgeEdge(context, ["/trends/" + slug].concat(["/", "/trends", "/api/trends/preview", "/sitemap.xml"].concat(Object.keys(FIXED_PAGES).map(function (k) { return "/trends/" + k; }))));
  return json({ ok: true, id: id, slug: slug, month: month, summary: summary, items: items.map(itemShape) });
}

export async function onRequestPatch(context) {
  var denied = await guard(context);
  if (denied) return denied;
  var env = context.env;
  var body;
  try {
    body = await context.request.json();
  } catch (e) {
    return json({ error: "요청 형식이 올바르지 않아요." }, { status: 400 });
  }
  var slug = String(body.slug || "");
  var url = String(body.cardImageUrl || "").trim();
  if (!validSlug(slug)) return json({ error: "주소 형식이 올바르지 않아요." }, { status: 400 });
  if (url && !/^\/media\/trends\/[0-9a-f-]+\.(jpg|png|webp)$/.test(url)) {
    return json({ error: "카드 이미지 주소가 올바르지 않아요." }, { status: 400 });
  }
  var res = await env.DB.prepare("UPDATE trend_posts SET card_image_url = ?1, updated_at = ?2 WHERE slug = ?3")
    .bind(url || null, Date.now(), slug).run();
  if (!res.meta || !res.meta.changes) return json({ error: "그 글이 없어요. 먼저 저장해주세요." }, { status: 404 });
  await purgeEdge(context, ["/trends/" + slug, "/trends"].concat(Object.keys(FIXED_PAGES).map(function (k) { return "/trends/" + k; })));
  return json({ ok: true, cardImageUrl: url || null });
}

export async function onRequestDelete(context) {
  var denied = await guard(context);
  if (denied) return denied;
  var env = context.env;
  var slug = new URL(context.request.url).searchParams.get("slug");
  var post = await env.DB.prepare("SELECT id FROM trend_posts WHERE slug = ?1").bind(slug || "").first();
  if (!post) return json({ error: "그 글이 없어요." }, { status: 404 });
  await env.DB.batch([
    env.DB.prepare("DELETE FROM trend_items WHERE post_id = ?1").bind(post.id),
    env.DB.prepare("DELETE FROM trend_posts WHERE id = ?1").bind(post.id)
  ]);
  await purgeEdge(context, ["/trends/" + slug].concat(["/", "/trends", "/api/trends/preview", "/sitemap.xml"].concat(Object.keys(FIXED_PAGES).map(function (k) { return "/trends/" + k; }))));
  return json({ ok: true });
}
