import { escapeHtml } from "../_lib/html.js";
import { canonicalOrigin } from "../_lib/origin.js";
import { loadTrendPost, checkPreviewToken, validMonth } from "../_lib/trends.js";
import { SEGMENTS, SEGMENT_LABELS } from "../../js/trendSegments.js";
import { extractIsbn13 } from "../_lib/bookClass.js";
import { trendsLayout, changeHtml, lineHref, coverHtml, titleHtml, monthLabel } from "../_lib/trendsPage.js";

// /trends/2026-11 — 월별 독서 트렌드(2026-11-30, 2단계). 서버가 다 그린다(검색엔진이 읽는 글).
// 3단계의 고정 페이지(/trends/20s-women 등)도 이 라우트로 들어온다.
var LOAN_SEGMENTS = ["f20", "m20", "f30", "m30"];
var LIST_LIMIT = 10;
var YES24_LIMIT = 5;

function notFound() {
  return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=UTF-8" } });
}

function paragraphs(text) {
  return String(text || "").split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean)
    .map(function (p) { return "<p>" + escapeHtml(p).replace(/\n/g, "<br>") + "</p>"; }).join("\n");
}

function lineButton(it, segment) {
  return '<a class="tr-line-btn" href="' + escapeHtml(lineHref(it)) + '" data-line-book="' + escapeHtml(it.book_id || "") +
    '" data-segment="' + segment + '">' + (it.book_id ? "읽어봤다면 한 줄 남기기" : "읽어봤다면 첫 한 줄 남기기") + "</a>";
}

function loanRow(it, segment, showChange) {
  var meta = [escapeHtml(it.author || "")];
  if (it.count !== null && it.count !== undefined) meta.push("대출 " + Number(it.count).toLocaleString("ko-KR") + "회");
  return '<li class="tr-row">' +
    '<span class="tr-rank" aria-label="' + it.rank + '위">' + it.rank + "</span>" +
    coverHtml(it, 44) +
    '<div class="tr-body">' + titleHtml(it, segment) +
    '<span class="tr-meta">' + meta.filter(Boolean).join(" · ") + "</span>" +
    (it.change_note ? '<span class="tr-note">' + escapeHtml(it.change_note) + "</span>" : "") +
    lineButton(it, segment) + "</div>" +
    (showChange ? changeHtml(it.rank, it.prev_rank) : "") +
    "</li>";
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
  return SEGMENT_LABELS[seg] + "이 많이 빌린 책";
}

function itemListLd(seg, list, month, origin) {
  return {
    "@type": "ItemList",
    name: monthLabel(month) + " " + SEGMENT_LABELS[seg] + (seg === "yes24" ? "" : " 도서관 대출 순위"),
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    numberOfItems: list.length,
    itemListElement: list.map(function (it, i) {
      var book = { "@type": "Book", name: it.title };
      if (it.author) book.author = { "@type": "Person", name: it.author };
      var isbn = extractIsbn13(it.isbn);
      if (isbn) book.isbn = isbn;
      if (it.book_id) book.url = origin + "/book/" + encodeURIComponent(it.book_id);
      return { "@type": "ListItem", position: seg === "yes24" ? i + 1 : it.rank, item: book };
    })
  };
}

function describe(month, bySeg) {
  var bits = [];
  LOAN_SEGMENTS.forEach(function (s) {
    var top = (bySeg[s] || [])[0];
    if (top) bits.push(SEGMENT_LABELS[s] + " 1위 『" + top.title + "』");
  });
  var surge = (bySeg.surge || [])[0];
  if (surge) bits.push("대출 급상승 『" + surge.title + "』");
  var head = monthLabel(month) + " 20·30대 남녀별 도서관 대출 순위. ";
  return (head + bits.join(", ") + " — 도서관 정보나루 기준, 예스24 구매 트렌드와 함께.").slice(0, 300);
}

async function monthlyPage(context, month) {
  var url = new URL(context.request.url);
  var token = url.searchParams.get("preview");
  var preview = token ? await checkPreviewToken(context.env, month, token) : false;
  var data = await loadTrendPost(context, month, { allowDraft: preview });
  if (!data) return notFound();
  var post = data.post;
  var origin = canonicalOrigin(context.request);
  var canonical = origin + "/trends/" + month;
  var label = monthLabel(month);

  var bySeg = {};
  data.items.forEach(function (it) { (bySeg[it.segment] = bySeg[it.segment] || []).push(it); });

  var cardAbs = post.card_image_url ? origin + post.card_image_url : origin + "/og-image.png?v=2";
  var sections = [];
  var ld = [];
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
      list = list.slice(0, LIST_LIMIT);
      sections.push('<section class="tr-section" id="' + seg + '">' +
        "<h2>" + sectionHeading(seg) + "</h2>" +
        '<ol class="tr-list">' + list.map(function (it) { return loanRow(it, seg, seg !== "surge"); }).join("") + "</ol>" +
        '<p class="tr-source">출처: 도서관 정보나루</p></section>');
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
    '<p class="tr-kicker">' + label + " 독서 트렌드</p>" +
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
      image: [cardAbs],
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

export async function onRequestGet(context) {
  var slug = String(context.params.slug || "");
  if (validMonth(slug)) return monthlyPage(context, slug);
  return notFound();
}
