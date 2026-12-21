import { edgeCached } from "../_lib/edgeCache.js";
import { escapeHtml } from "../_lib/html.js";
import { canonicalOrigin } from "../_lib/origin.js";
import { listPublishedPosts, FIXED_PAGES, loadSegmentLastmod } from "../_lib/trends.js";
import { trendsLayout, monthLabel } from "../_lib/trendsPage.js";
import { ogTrendPath } from "../_lib/ogCover.js";

// /trends — 독서 트렌드 목록(2026-11-30, 4단계): 고정 페이지 4개 바로가기 + 월별 글(최신순).
async function render(context) {
  var origin = canonicalOrigin(context.request);
  var canonical = origin + "/trends";
  var posts = [];
  try {
    posts = await listPublishedPosts(context.env);
  } catch (e) {
    posts = [];
  }

  // 바로가기는 데이터가 있는 연령·성별만 — 없는 쪽 고정 페이지는 404라 링크를 걸지 않는다.
  var hasSeg = {};
  try {
    hasSeg = await loadSegmentLastmod(context.env);
  } catch (e) {
    hasSeg = {};
  }
  var fixed = Object.keys(FIXED_PAGES).filter(function (k) {
    var sg = FIXED_PAGES[k].segment;
    return hasSeg[sg] || hasSeg["yes24_" + sg];
  }).map(function (k) {
    return '<a class="tr-fixed-tile" href="/trends/' + k + '"><strong>' + FIXED_PAGES[k].who + "</strong>" +
      "<span>책 추천 보기 ›</span></a>";
  }).join("");
  var list = posts.map(function (p) {
    return '<li class="tr-post"><a href="/trends/' + p.slug + '">' +
      (p.card_image_url ? '<img class="tr-post-card" src="' + escapeHtml(p.card_image_url) + '" alt="" loading="lazy" decoding="async">' : "") +
      '<span class="tr-post-text">' +
      '<span class="tr-post-month">' + monthLabel(p.month) + "</span>" +
      '<strong class="tr-post-title">' + escapeHtml(p.title) + "</strong>" +
      (p.summary ? '<span class="tr-post-summary">' + escapeHtml(p.summary) + "</span>" : "") +
      "</span></a></li>";
  }).join("");

  var body =
    '<article class="trend-article">' +
    '<header class="tr-head"><p class="tr-kicker">독서 트렌드</p>' +
    "<h1>연령별 책 추천 — 20·30·40대 남녀가 많이 읽는 책</h1>" +
    '<p class="tr-summary">매달 도서관 정보나루의 공공도서관 대출 데이터로 20·30·40대 남녀가 많이 빌린 책과 대출이 급상승한 책을, ' +
    "예스24 구매 트렌드와 함께 정리해요. 책을 누르면 그 책에 남긴 사람들의 한 줄을 볼 수 있어요.</p></header>" +
    (fixed ? '<section class="tr-section"><h2>연령·성별로 보기</h2><div class="tr-fixed">' + fixed + "</div></section>" : "") +
    '<section class="tr-section"><h2>월별 독서 트렌드</h2>' +
    (list ? '<ol class="tr-posts">' + list + "</ol>" : '<p class="tr-flow-note">첫 글을 준비하고 있어요.</p>') +
    "</section></article>";

  var description = "연령별 책 추천 — 20·30·40대 남녀가 도서관에서 많이 빌린 책, 대출 급상승 도서, 예스24에서 많이 산 책을 매달 정리한 독서 트렌드 모음" +
    (posts[0] ? " — 최신 " + monthLabel(posts[0].month) + "." : ".");
  var jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "연령별 책 추천 — 20·30·40대 남녀가 많이 읽는 책",
    description: description,
    url: canonical,
    isPartOf: { "@type": "WebSite", name: "책갈피", url: origin + "/" },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: posts.map(function (p, i) {
        return { "@type": "ListItem", position: i + 1, url: origin + "/trends/" + p.slug, name: p.title };
      })
    }
  };
  var latestCard = posts[0] && posts[0].card_image_url ? origin + ogTrendPath(posts[0].slug, posts[0].card_image_url) : origin + "/og-image.png?v=2";
  return new Response(trendsLayout({
    title: "연령별 책 추천 — 20·30·40대 남녀가 많이 읽는 책 | 책갈피",
    description: description,
    canonical: canonical,
    ogImage: latestCard,
    jsonLd: jsonLd,
    // 글이 하나도 없을 때는 색인할 내용이 없다.
    robots: posts.length ? "" : "noindex, follow",
    body: body
  }), { headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=300" } });
}

// 트렌드 목록 — 엣지에 300초 보관(functions/_lib/edgeCache.js).
export function onRequestGet(context) {
  return edgeCached(context, { ttl: 300 }, function () { return render(context); });
}
