import { escapeHtml } from "./html.js";
import { extractIsbn13 } from "./bookClass.js";
import { SEGMENT_LABELS } from "../../js/trendSegments.js";

// 독서 트렌드 페이지(/trends…)의 HTML 틀(2026-11-30). index.html을 재활용하지 않는다 — 거기엔
// 시트·대화상자가 여럿 들어 있어 "모달·숨김 UI를 첫 HTML에 넣지 않는다"를 지킬 수 없고, 앱 js가
// 뜨면 홈 화면이 덮일 수 있다. 사이트 CSS·헤더 모양·GA만 같이 쓰고 내용은 서버가 다 그린다.
// opts: {title, description, canonical, ogImage, ogImageAlt, ogType, jsonLd, body, robots}
export function trendsLayout(opts) {
  var e = escapeHtml;
  return '<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="UTF-8">\n' +
    '<script>try{if(localStorage.getItem("chaekgalpi_theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}</script>\n' +
    '<script async src="https://www.googletagmanager.com/gtag/js?id=G-8RHWXWZ59J"></script>\n' +
    "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-8RHWXWZ59J');</script>\n" +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' +
    "<title>" + e(opts.title) + "</title>\n" +
    '<meta name="description" content="' + e(opts.description) + '">\n' +
    (opts.robots ? '<meta name="robots" content="' + e(opts.robots) + '">\n' : "") +
    '<link rel="canonical" href="' + e(opts.canonical) + '">\n' +
    '<meta property="og:type" content="' + e(opts.ogType || "website") + '">\n' +
    '<meta property="og:site_name" content="책갈피">\n' +
    '<meta property="og:title" content="' + e(opts.title) + '">\n' +
    '<meta property="og:description" content="' + e(opts.description) + '">\n' +
    '<meta property="og:url" content="' + e(opts.canonical) + '">\n' +
    '<meta property="og:image" content="' + e(opts.ogImage) + '">\n' +
    // 공유 그림은 늘 1200x630이다(카드를 가로로 맞춘 /og/trend/… 또는 기본 og-image.png).
    '<meta property="og:image:width" content="1200">\n' +
    '<meta property="og:image:height" content="630">\n' +
    (opts.ogImageAlt ? '<meta property="og:image:alt" content="' + e(opts.ogImageAlt) + '">\n' : "") +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    '<meta name="twitter:image" content="' + e(opts.ogImage) + '">\n' +
    '<meta name="theme-color" content="#ECECE6">\n' +
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n' +
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n' +
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=IBM+Plex+Sans+KR:wght@400;500;700&display=swap">\n' +
    '<link rel="stylesheet" href="/css/style.css">\n' +
    (opts.jsonLd ? '<script type="application/ld+json">' + JSON.stringify(opts.jsonLd).replace(/</g, "\\u003c") + "</script>\n" : "") +
    "</head>\n<body>\n" +
    '<div class="wrap">\n' +
    '  <div class="sticky-header">\n' +
    '    <header class="site-header">\n' +
    '      <a class="brand" href="/">\n' +
    '        <span class="logo-symbol" aria-hidden="true"><span class="logo-bar logo-bar--front"></span><span class="logo-bar logo-bar--back"></span></span>\n' +
    '        <span class="brand-name">책갈피<span class="brand-dot" aria-hidden="true">.</span></span>\n' +
    "      </a>\n" +
    "    </header>\n" +
    "  </div>\n" +
    '  <main class="trend-page">\n' + opts.body + "\n  </main>\n" +
    "</div>\n" +
    '<script type="module" src="/js/trends.js"></script>\n' +
    "</body>\n</html>\n";
}

// 지난달 대비: ▲3 / ▼2 / – / NEW. 글자로도 읽히게 aria-label을 단다. prev 0("?")은 지난달에도
// 있었지만 순위를 모르는 책이라 아무것도 그리지 않는다.
export function changeHtml(rank, prev) {
  if (prev === null || prev === undefined) return '<span class="tr-chg tr-chg--new">NEW</span>';
  if (prev === 0) return '<span class="tr-chg"></span>';
  if (prev > rank) return '<span class="tr-chg tr-chg--up" aria-label="지난달보다 ' + (prev - rank) + '계단 올라감">▲' + (prev - rank) + "</span>";
  if (prev < rank) return '<span class="tr-chg tr-chg--down" aria-label="지난달보다 ' + (rank - prev) + '계단 내려감">▼' + (rank - prev) + "</span>";
  return '<span class="tr-chg" aria-label="지난달과 같음">–</span>';
}

// "읽어봤다면 한 줄 남기기" — 책갈피에 있는 책은 책 페이지의 별점 카드로, 없는 책은 한 줄 남기기
// 시트를 그 제목으로 검색한 채 연다(js/main.js가 ?rate=1 / ?write=를 받는다).
export function lineHref(it) {
  return it.book_id ? "/book/" + encodeURIComponent(it.book_id) + "?rate=1" : "/?write=" + encodeURIComponent(it.title);
}

export function coverHtml(it, size) {
  var src = it.book_cover || it.cover;
  if (src) {
    return '<img class="tr-cover" src="' + escapeHtml(src) + '" alt="" width="' + size + '" height="' + Math.round(size * 1.45) +
      '" loading="lazy" decoding="async">';
  }
  return '<span class="tr-cover tr-cover--none" aria-hidden="true"></span>';
}

// 책 제목: 책갈피 책 페이지가 있으면 링크, 없으면 글자만.
export function titleHtml(it, segment) {
  var t = escapeHtml(it.title);
  if (!it.book_id) return '<span class="tr-title">' + t + "</span>";
  return '<a class="tr-title" href="/book/' + encodeURIComponent(it.book_id) + '" data-book="' + escapeHtml(it.book_id) +
    '" data-segment="' + segment + '">' + t + "</a>";
}

// 2026-11 → "2026년 11월"
export function monthLabel(month) {
  var m = String(month).match(/^(\d{4})-(\d{2})$/);
  return m ? m[1] + "년 " + Number(m[2]) + "월" : month;
}

// 순위 한 줄·"읽어봤다면 한 줄 남기기"·구간 ItemList — 월별 페이지와 고정 페이지가 같이 쓴다.
export function lineButton(it, segment) {
  return '<a class="tr-line-btn" href="' + escapeHtml(lineHref(it)) + '" data-line-book="' + escapeHtml(it.book_id || "") +
    '" data-segment="' + segment + '">' + (it.book_id ? "읽어봤다면 한 줄 남기기" : "읽어봤다면 첫 한 줄 남기기") + "</a>";
}
export function loanRow(it, segment, showChange, extra) {
  var meta = [escapeHtml(it.author || "")];
  if (it.count !== null && it.count !== undefined) meta.push("대출 " + Number(it.count).toLocaleString("ko-KR") + "회");
  return '<li class="tr-row">' +
    '<span class="tr-rank" aria-label="' + (it.tie ? "공동 " : "") + it.rank + '위">' + it.rank +
    (it.tie ? '<small class="tr-tie" aria-hidden="true">공동</small>' : "") + "</span>" +
    coverHtml(it, 44) +
    '<div class="tr-body">' + titleHtml(it, segment) +
    '<span class="tr-meta">' + meta.filter(Boolean).join(" · ") + "</span>" +
    (it.change_note ? '<span class="tr-note">' + escapeHtml(it.change_note) + "</span>" : "") +
    (extra || "") +
    lineButton(it, segment) + "</div>" +
    (showChange ? changeHtml(it.rank, it.prev_rank) : "") +
    "</li>";
}
export function itemListLd(seg, list, month, origin) {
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
      // position은 목록 안 순서(공동 순위가 있어도 겹치지 않게).
      return { "@type": "ListItem", position: i + 1, item: book };
    })
  };
}

// 같은 rank가 둘 이상이면 공동 순위 표시(it.tie). 목록을 받은 그대로 고친다.
export function markTies(list) {
  var n = {};
  list.forEach(function (it) { n[it.rank] = (n[it.rank] || 0) + 1; });
  list.forEach(function (it) { it.tie = n[it.rank] > 1; });
  return list;
}
