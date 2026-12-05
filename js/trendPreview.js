// 홈 "이달의 독서 트렌드" 미리보기(2026-12-05). 관리자가 고른 구간(기본 30대 여성 대출)의 최근 TOP 3 —
// 서버(functions/index.js)가 첫 HTML에 채우고, 책 페이지 등에서 앱 안으로 홈에 왔을 때는
// js/render.js renderTrendPreview가 /api/trends/preview로 같은 모양을 그린다. 브라우저·Functions 공용.
// data: {label: "2026년 11월", who: "30대 여성", slug, items: [{title, author, cover, href}]}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

export function trendPreviewSub(data) {
  return data.label + " " + data.who + (data.kind === "yes24" ? "이 예스24에서 많이 산 책" : "이 도서관에서 많이 빌린 책");
}

export function trendPreviewItemsHtml(data) {
  return data.items.map(function (it, i) {
    var cover = it.cover
      ? '<img class="tp-cover" src="' + esc(it.cover) + '" alt="" width="40" height="58" loading="lazy" decoding="async">'
      : '<span class="tp-cover tp-cover--none" aria-hidden="true"></span>';
    return '<li class="tp-item"><a class="tp-link" href="' + esc(it.href) + '">' +
      '<span class="tp-rank">' + (it.rank || i + 1) + "</span>" + cover +
      '<span class="tp-text"><span class="tp-title">' + esc(it.title) + "</span>" +
      '<span class="tp-author">' + esc(it.author || "") + "</span></span></a></li>";
  }).join("");
}
