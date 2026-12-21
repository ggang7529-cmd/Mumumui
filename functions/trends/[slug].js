import { edgeCached } from "../_lib/edgeCache.js";
import { notFoundPage } from "../_lib/notFound.js";
import { escapeHtml } from "../_lib/html.js";
import { canonicalOrigin } from "../_lib/origin.js";
import { ogTrendPath } from "../_lib/ogCover.js";
import { loadTrendPost, checkPreviewToken, validMonth, loadSegmentHistory, listPublishedPosts, trendItemKey, isPrevMonth, FIXED_PAGES, loadSegmentLastmod, validSlug, firstSlugOfMonth, rankFlow, loadFlowChains } from "../_lib/trends.js";
import { SEGMENTS, SEGMENT_LABELS, topNOf, isRankList, YES24_AGE_SEGMENTS } from "../../js/trendSegments.js";
import { trendsLayout, coverHtml, titleHtml, monthLabel, lineButton, loanRow, itemListLd, markTies, flowParagraph } from "../_lib/trendsPage.js";

// /trends/2026-11 — 월별 독서 트렌드(2026-11-30, 2단계). 서버가 다 그린다(검색엔진이 읽는 글).
// 3단계의 고정 페이지(/trends/20s-women 등)도 이 라우트로 들어온다(아래 fixedPage).
var LOAN_SEGMENTS = ["f20", "m20", "f30", "m30", "f40", "m40"];
var LIST_LIMIT = 10;
var YES24_LIMIT = 5;

// 없는 주소는 사이트 모양의 404 페이지로(functions/_lib/notFound.js).
var currentContext = null;
function notFound() {
  return notFoundPage(currentContext);
}

function paragraphs(text) {
  return String(text || "").split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean)
    .map(function (p) { return "<p>" + escapeHtml(p).replace(/\n/g, "<br>") + "</p>"; }).join("\n");
}



function yes24Card(it) {
  return '<li class="tr-pick">' + coverHtml(it, 64) +
    '<div class="tr-body">' + titleHtml(it, "yes24") +
    '<span class="tr-meta">' + escapeHtml(it.author || "") + "</span>" +
    (it.change_note ? '<p class="tr-pick-note">' + escapeHtml(it.change_note) + "</p>" : "") +
    lineButton(it, "yes24") + "</div></li>";
}

function sectionHeading(seg) {
  if (seg === "surge" || seg === "yes24") return SEGMENT_LABELS[seg];
  // 예스24 연령·성별(2026-12-05): "30대 여성이 예스24에서 많이 산 책"
  if (YES24_AGE_SEGMENTS.indexOf(seg) !== -1) return SEGMENT_LABELS[seg].replace(/^예스24 /, "") + "이 예스24에서 많이 산 책";
  return SEGMENT_LABELS[seg] + "이 많이 빌린 책";
}


function describe(month, bySeg) {
  var bits = [];
  LOAN_SEGMENTS.forEach(function (s) {
    var top = (bySeg[s] || [])[0];
    if (top) bits.push(SEGMENT_LABELS[s] + " 1위 『" + top.title + "』");
  });
  var surge = (bySeg.surge || [])[0];
  if (surge) bits.push("대출 급상승 『" + surge.title + "』");
  YES24_AGE_SEGMENTS.forEach(function (s) {
    var top = (bySeg[s] || [])[0];
    if (top) bits.push(SEGMENT_LABELS[s] + " 1위 『" + top.title + "』");
  });
  // 실제로 든 구간만 말한다 — 30대만 있는 글에 "20·30대", 예스24가 없는 글에 "예스24와 함께"라고
  // 쓰면 검색 결과 문구가 내용과 어긋난다.
  var ages = ["20", "30", "40"].filter(function (a) {
    return (bySeg["f" + a] || []).length || (bySeg["m" + a] || []).length;
  });
  var hasYes = (bySeg.yes24 || []).length || YES24_AGE_SEGMENTS.some(function (s) { return (bySeg[s] || []).length; });
  // 예스24 연령·성별만 든 글은 도서관 이야기를 하지 않는다.
  if (!ages.length && !(bySeg.surge || []).length && hasYes) {
    return (monthLabel(month) + " 책 추천 — 연령·성별 예스24 베스트셀러. " + bits.join(", ") + " — 예스24 기준.").slice(0, 300);
  }
  // "책 추천"을 앞에(2026-12-05, 사용자 결정 — 제목은 그대로 두고 설명에만).
  var head = monthLabel(month) + " " + (ages.length ? ages.join("·") + "대 " : "") + "남녀 책 추천 — 남녀별 도서관 대출 순위. ";
  var tail = " — 도서관 정보나루 기준" + (hasYes ? ", 예스24 구매 트렌드와 함께." : ".");
  return (head + bits.join(", ") + tail).slice(0, 300);
}

async function monthlyPage(context, slug) {
  var url = new URL(context.request.url);
  var token = url.searchParams.get("preview");
  var preview = token ? await checkPreviewToken(context.env, slug, token) : false;
  var data = await loadTrendPost(context, slug, { allowDraft: preview });
  if (!data) return notFound();
  var post = data.post;
  var month = post.month;
  var origin = canonicalOrigin(context.request);
  var canonical = origin + "/trends/" + slug;
  var label = monthLabel(month);

  var bySeg = {};
  data.items.forEach(function (it) { (bySeg[it.segment] = bySeg[it.segment] || []).push(it); });

  // 공유 그림은 카드를 가로 1200x630으로 맞춘 것(/og/trend/…), 없으면 기본 그림. 둘 다 1200x630.
  var cardAbs = post.card_image_url ? origin + ogTrendPath(slug, post.card_image_url) : origin + "/og-image.png?v=2";
  var sections = [];
  var ld = [];
  // 지난달 대비·연속 개월(2026-12-05): 앞 달 공개 글이 있으면 거기서, 없으면 카드의 지난달 순위로.
  var loanSegs = SEGMENTS.filter(function (s) { return isRankList(s) && bySeg[s] && bySeg[s].length; });
  var older = loanSegs.length ? await loadFlowChains(context.env, post, loanSegs, 6) : {};
  SEGMENTS.forEach(function (seg) {
    var list = bySeg[seg];
    if (!list || !list.length) return;
    if (seg === "yes24") {
      list = list.slice(0, YES24_LIMIT);
      sections.push('<section class="tr-section" id="' + seg + '">' +
        "<h2>" + sectionHeading(seg) + "</h2>" +
        '<ol class="tr-picks">' + list.map(yes24Card).join("") + "</ol>" +
        '<p class="tr-source">출처: 예스24' + (post.yes24_url
          ? ' · <a href="' + escapeHtml(post.yes24_url) + '" rel="nofollow noopener" target="_blank">원문 보기</a>' : "") +
        "</p></section>");
    } else {
      list = markTies(list.filter(function (it) { return it.rank <= LIST_LIMIT; }));
      var isLoan = isRankList(seg);
      var isYes = YES24_AGE_SEGMENTS.indexOf(seg) !== -1;
      var flows = isLoan ? rankFlow([{ month: month, items: bySeg[seg] }].concat(older[seg] || [])) : {};
      sections.push('<section class="tr-section" id="' + seg + '">' +
        "<h2>" + sectionHeading(seg) + "</h2>" +
        '<ol class="tr-list">' + list.map(function (it) {
          var f = flows[trendItemKey(it)];
          var shown = f ? Object.assign({}, it, { prev_rank: f.prev }) : it;
          return loanRow(shown, seg, isLoan, f);
        }).join("") + "</ol>" +
        (isLoan ? flowParagraph(list, flows, trendItemKey) : "") +
        (isYes
          ? '<p class="tr-source">출처: 예스24' + (post.yes24_url
            ? ' · <a href="' + escapeHtml(post.yes24_url) + '" rel="nofollow noopener" target="_blank">원문 보기</a>' : "") + "</p>"
          : '<p class="tr-source">출처: 도서관 정보나루</p>') + "</section>");
    }
    ld.push(itemListLd(seg, list, month, origin));
  });
  if (post.comment) {
    sections.push('<section class="tr-section tr-comment" id="comment"><h2>운영자 코멘트</h2>' + paragraphs(post.comment) + "</section>");
  }

  var title = post.title + " | 책갈피";
  var description = ((post.summary ? post.summary + " " : "") + describe(month, bySeg)).slice(0, 300);

  var jumps = SEGMENTS.filter(function (s) { return bySeg[s] && bySeg[s].length; }).map(function (s) {
    return '<a href="#' + s + '">' + SEGMENT_LABELS[s] + "</a>";
  });
  if (post.comment) jumps.push('<a href="#comment">운영자 코멘트</a>');

  var body =
    (preview && !post.published ? '<p class="tr-draft">비공개 미리보기 — 아직 공개되지 않은 글이에요.</p>' : "") +
    '<article class="trend-article" data-trend-post="' + escapeHtml(post.id) + '">' +
    '<header class="tr-head">' +
    '<p class="tr-kicker"><a href="/trends">독서 트렌드</a> · ' + label + "</p>" +
    "<h1>" + escapeHtml(post.title) + "</h1>" +
    (post.source_note ? '<p class="tr-period">기간·출처: ' + escapeHtml(post.source_note) + "</p>" : "") +
    (post.summary ? '<p class="tr-summary">' + escapeHtml(post.summary) + "</p>" : "") +
    (post.card_image_url ? '<img class="tr-card" src="' + escapeHtml(post.card_image_url) + '" alt="' +
      escapeHtml(post.title + " 카드 이미지") + '" loading="lazy" decoding="async">' : "") +
    (jumps.length > 1 ? '<nav class="tr-jumps" aria-label="이 글의 차례">' + jumps.join("") + "</nav>" : "") +
    "</header>" + sections.join("\n") + "</article>";

  var jsonLd = {
    "@context": "https://schema.org",
    "@graph": [{
      "@type": "Article",
      headline: post.title,
      description: description,
      datePublished: new Date(post.created_at).toISOString(),
      dateModified: new Date(post.updated_at).toISOString(),
      image: post.card_image_url ? [cardAbs, origin + post.card_image_url] : [cardAbs],
      mainEntityOfPage: canonical,
      author: { "@type": "Organization", name: "책갈피", url: origin + "/" },
      publisher: { "@type": "Organization", name: "책갈피", url: origin + "/",
        logo: { "@type": "ImageObject", url: origin + "/img/icons/icon-512.png" } }
    }].concat(ld)
  };

  var html = trendsLayout({
    title: title,
    description: description,
    canonical: canonical,
    ogType: "article",
    ogImage: cardAbs,
    ogImageAlt: post.title,
    jsonLd: jsonLd,
    robots: preview && !post.published ? "noindex, nofollow" : "",
    body: body
  });
  var headers = { "Content-Type": "text/html; charset=UTF-8" };
  if (preview) {
    headers["Cache-Control"] = "no-store";
    headers["X-Robots-Tag"] = "noindex, nofollow";
  } else {
    headers["Cache-Control"] = "public, max-age=300";
  }
  return new Response(html, { headers: headers });
}


// ── 고정 페이지(2026-11-30, 3단계) ────────────────────────────────────────────────
// /trends/20s-women 등 — 늘 가장 최근 달의 그 구간 순위(10위까지). 월별 페이지와 겹치지 않게 여러 달을
// 비교한 값(연속 개월 수, 새로 진입, 가장 많이 오름, 달별 1위)을 서버에서 계산해 붙인다.
var HISTORY_MONTHS = 6;

function miniBook(it, segment) {
  return titleHtml(it, segment) + (it.author ? '<span class="tr-meta"> · ' + escapeHtml(it.author) + "</span>" : "");
}

// 고정 페이지 = "30대 여성 책 추천"(2026-12-05, 사용자 결정): 도서관 대출 순위(여러 달 흐름 포함) +
// 같은 연령·성별의 예스24 베스트셀러. 둘 중 하나만 있어도 열리고, 둘 다 없으면 404.
function yesKey(seg) { return "yes24_" + seg; }

async function fixedPage(context, slug) {
  var conf = FIXED_PAGES[slug];
  var seg = conf.segment;
  var ySeg = yesKey(seg);
  var history = await loadSegmentHistory(context, seg, HISTORY_MONTHS);
  var yHistory = await loadSegmentHistory(context, ySeg, HISTORY_MONTHS);
  if (!history.length && !yHistory.length) return notFound();
  var origin = canonicalOrigin(context.request);
  var canonical = origin + "/trends/" + slug;
  var lead = history[0] || yHistory[0];
  var month = lead.post.month;
  var label = monthLabel(month);
  var sections = [];
  var ld = [];
  var descBits = [];
  var topN = 0;

  // ── 도서관 대출 순위 ──
  if (history.length) {
    var latest = history[0];
    var lLabel = monthLabel(latest.post.month);
    var top = markTies(latest.items.filter(function (it) { return it.rank <= LIST_LIMIT; }));
    // TOP N = 실제로 보이는 마지막 순위 숫자(공동 순위면 그 숫자, 2026-12-05 사용자 결정).
    topN = topNOf(top);
    var flows = rankFlow(history.map(function (m) { return { month: m.post.month, items: m.items }; }));
    var flowOf = function (it) { return flows[trendItemKey(it)] || { months: 1, sameRank: 1, prev: null }; };
    var rows = top.map(function (it) {
      var f = flowOf(it);
      return loanRow(Object.assign({}, it, { prev_rank: f.prev }), seg, true, f);
    }).join("");

    var longest = top.map(function (it) { return { it: it, n: flowOf(it).months }; })
      .filter(function (x) { return x.n >= 2; })
      .sort(function (a, b) { return b.n - a.n || a.it.rank - b.it.rank; });
    var fresh = top.filter(function (it) { return flowOf(it).prev === null; });
    var risers = top.map(function (it) {
      var prev = flowOf(it).prev;
      return { it: it, up: prev ? prev - it.rank : 0, prev: prev };
    }).filter(function (x) { return x.up > 0; }).sort(function (a, b) { return b.up - a.up || a.it.rank - b.it.rank; }).slice(0, 3);
    var flow = [];
    if (longest.length) {
      flow.push('<div class="tr-flow"><h3>몇 달째 순위에 있는 책</h3><ul>' + longest.map(function (x) {
        return "<li>" + miniBook(x.it, seg) + ' <span class="tr-streak">' + x.n + "개월 연속</span></li>";
      }).join("") + "</ul></div>");
    }
    if (fresh.length) {
      flow.push('<div class="tr-flow"><h3>' + lLabel + "에 새로 들어온 책</h3><ul>" + fresh.map(function (it) {
        return "<li>" + miniBook(it, seg) + ' <span class="tr-meta">' + it.rank + "위로 진입</span></li>";
      }).join("") + "</ul></div>");
    }
    if (risers.length) {
      flow.push('<div class="tr-flow"><h3>가장 많이 오른 책</h3><ul>' + risers.map(function (x) {
        return "<li>" + miniBook(x.it, seg) + ' <span class="tr-chg tr-chg--up">' + x.prev + "위 → " + x.it.rank + "위 ▲" + x.up + "</span></li>";
      }).join("") + "</ul></div>");
    }
    if (history.length < 2) {
      flow.push('<p class="tr-flow-note">여러 달 비교는 다음 달 순위부터 쌓여요. 지금은 ' + lLabel + " 순위의 지난달 대비만 보여드려요.</p>");
    }
    var firsts = history.map(function (m) {
      var ones = m.items.filter(function (it) { return it.rank === 1; });
      if (!ones.length) return "";
      return '<li><a class="tr-month" href="/trends/' + m.post.slug + '">' + monthLabel(m.post.month) + "</a>" +
        '<span class="tr-first">' + ones.map(function (one) { return miniBook(one, seg); }).join("<br>") +
        (ones.length > 1 ? ' <span class="tr-meta">(공동 1위)</span>' : "") + "</span></li>";
    }).join("");

    sections.push('<section class="tr-section" id="top10"><h2>' + lLabel + " " + conf.who + " 대출 TOP " + topN + "</h2>" +
      '<ol class="tr-list">' + rows + "</ol>" + flowParagraph(top, flows, trendItemKey) +
      '<p class="tr-source">출처: 도서관 정보나루 · <a href="/trends/' + latest.post.slug + '">' + lLabel + " 글 전체 보기</a></p></section>");
    ld.push(itemListLd(seg, top, latest.post.month, origin));
    descBits.push("도서관에서 많이 빌린 책 TOP " + topN + "(" +
      top.slice(0, 3).map(function (it) { return it.rank + "위 『" + it.title + "』"; }).join(", ") + ")");
    var loanExtra = '<section class="tr-section" id="flow"><h2>여러 달 흐름</h2>' + flow.join("") + "</section>" +
      (firsts && history.length >= 2 ? '<section class="tr-section" id="firsts"><h2>최근 ' + history.length + "개월 " + conf.who + ' 1위</h2><ol class="tr-firsts">' + firsts + "</ol></section>" : "");
  }

  // ── 예스24 베스트셀러(같은 연령·성별) ──
  var yLatest = yHistory[0];
  if (yLatest) {
    var yLabel = monthLabel(yLatest.post.month);
    var yTop = markTies(yLatest.items.filter(function (it) { return it.rank <= LIST_LIMIT; }));
    var yN = topNOf(yTop);
    if (!topN) topN = yN;
    var yFlows = rankFlow(yHistory.map(function (m) { return { month: m.post.month, items: m.items }; }));
    var yRows = yTop.map(function (it) {
      var f = yFlows[trendItemKey(it)] || { months: 1, sameRank: 1, prev: null };
      return loanRow(Object.assign({}, it, { prev_rank: f.prev }), ySeg, true, f);
    }).join("");
    sections.push('<section class="tr-section" id="yes24"><h2>' + yLabel + " " + conf.who + "이 예스24에서 많이 산 책 TOP " + yN + "</h2>" +
      '<ol class="tr-list">' + yRows + "</ol>" + flowParagraph(yTop, yFlows, trendItemKey) +
      '<p class="tr-source">출처: 예스24 · <a href="/trends/' + yLatest.post.slug + '">' + yLabel + " 글 전체 보기</a></p></section>");
    ld.push(itemListLd(ySeg, yTop, yLatest.post.month, origin));
    descBits.push("예스24에서 많이 산 책 TOP " + yN + "(" +
      yTop.slice(0, 2).map(function (it) { return it.rank + "위 『" + it.title + "』"; }).join(", ") + ")");
  }
  if (loanExtra) sections.push(loanExtra);

  // 지난 월별 순위·다른 연령·성별
  var posts = await listPublishedPosts(context.env);
  var archive = posts.map(function (p) {
    return '<li><a href="/trends/' + p.slug + '">' + escapeHtml(p.title) + "</a></li>";
  }).join("");
  var hasSeg = await loadSegmentLastmod(context.env);
  var others = Object.keys(FIXED_PAGES).filter(function (k) {
    return k !== slug && (hasSeg[FIXED_PAGES[k].segment] || hasSeg[yesKey(FIXED_PAGES[k].segment)]);
  }).map(function (k) {
    return '<a href="/trends/' + k + '">' + FIXED_PAGES[k].who + "</a>";
  }).join("");

  var h1 = conf.who + " 책 추천, 요즘 많이 빌리는 책";
  var title = conf.who + " 책 추천 - 요즘 많이 읽는 책 TOP " + topN + " (" + label + ") | 책갈피";
  var description = (conf.who + " 책 추천 — " + label + " 기준 " + descBits.join(", ") +
    ". 몇 달째 순위에 있는 책, 새로 오른 책까지 — 도서관 정보나루" + (yLatest ? "·예스24" : "") + " 기준.").slice(0, 300);
  var sources = [history.length ? "도서관 정보나루" : "", yLatest ? "예스24" : ""].filter(Boolean).join(" · ");

  var body =
    '<article class="trend-article" data-trend-post="' + escapeHtml(lead.post.id) + '" data-trend-segment="' + seg + '">' +
    '<header class="tr-head">' +
    '<p class="tr-kicker"><a href="/trends">독서 트렌드</a> · ' + conf.who + "</p>" +
    "<h1>" + h1 + "</h1>" +
    '<p class="tr-period">' + label + " 순위 기준 · 매달 새 순위로 바뀌어요 · 출처: " + sources + "</p>" +
    "</header>" + sections.join("") +
    '<section class="tr-section" id="archive"><h2>지난 월별 순위</h2><ul class="tr-archive">' + archive + "</ul>" +
    (others ? '<p class="tr-others">다른 연령·성별: ' + others + "</p>" : "") + "</section>" +
    "</article>";

  var cardAbs = lead.post.card_image_url ? origin + ogTrendPath(lead.post.slug, lead.post.card_image_url) : origin + "/og-image.png?v=2";
  var modMs = Math.max(history[0] ? history[0].post.updated_at : 0, yLatest ? yLatest.post.updated_at : 0);
  var jsonLd = {
    "@context": "https://schema.org",
    "@graph": [{
      "@type": "CollectionPage",
      name: h1,
      description: description,
      url: canonical,
      dateModified: new Date(modMs).toISOString(),
      isPartOf: { "@type": "WebSite", name: "책갈피", url: origin + "/" }
    }].concat(ld)
  };
  return new Response(trendsLayout({
    title: title, description: description, canonical: canonical, ogImage: cardAbs, ogImageAlt: h1,
    jsonLd: jsonLd, body: body
  }), { headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=300" } });
}

async function render(context) {
  currentContext = context;
  var slug = String(context.params.slug || "");
  // 옛 주소 /trends/2026-11(한 달에 글 하나이던 때) → 그 달에 처음 올린 글로 영구 이동.
  if (validMonth(slug)) {
    var to = await firstSlugOfMonth(context.env, slug);
    if (!to) return notFound();
    var dest = new URL("/trends/" + to, context.request.url);
    dest.search = new URL(context.request.url).search;
    return Response.redirect(dest.href, 301);
  }
  if (validSlug(slug)) return monthlyPage(context, slug);
  if (Object.prototype.hasOwnProperty.call(FIXED_PAGES, slug)) return fixedPage(context, slug);
  return notFound();
}

// 트렌드 월별·고정 페이지(비공개 미리보기 열쇠는 캐시 안 함) — 엣지에 300초 보관(functions/_lib/edgeCache.js).
export function onRequestGet(context) {
  return edgeCached(context, { ttl: 300, bypass: function (u) { return u.searchParams.has("preview"); } }, function () { return render(context); });
}
