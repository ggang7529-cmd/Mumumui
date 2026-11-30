// 독서 트렌드 페이지(/trends/…) GA(2026-11-30). 페이지 자체는 서버가 다 그리고, 여기서는 이벤트만.
//   view_trend(post_id, segment)          글이 보일 때 한 번 — 월별 글은 segment "all", 고정 페이지는 f20 등
//   click_trend_book(book_id, segment)     책갈피 책 페이지로 가는 제목 링크
//   click_trend_line(book_id, segment)     "읽어봤다면 한 줄 남기기"(책갈피에 없는 책이면 book_id "")
function send(name, params) {
  if (typeof window.gtag === "function") window.gtag("event", name, params);
}

var article = document.querySelector("[data-trend-post]");
if (article) {
  send("view_trend", { post_id: article.dataset.trendPost, segment: article.dataset.trendSegment || "all" });
}

document.addEventListener("click", function (ev) {
  var line = ev.target.closest(".tr-line-btn");
  if (line) {
    send("click_trend_line", { book_id: line.dataset.lineBook || "", segment: line.dataset.segment || "" });
    return;
  }
  var book = ev.target.closest("a[data-book]");
  if (book) send("click_trend_book", { book_id: book.dataset.book, segment: book.dataset.segment || "" });
});
