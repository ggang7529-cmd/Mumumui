import { edgeCached } from "./_lib/edgeCache.js";
import { displayTitle } from "../js/displayTitle.js";
import { loadHomeTrendPreview } from "./_lib/trends.js";
import { trendPreviewSub, trendPreviewItemsHtml } from "../js/trendPreview.js";
import { loadShell, finishPage } from "./_lib/shell.js";

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

// SSR로 미리 채워 넣는 카드 개수. 검색봇용 최소 콘텐츠가 목적이라 전체 목록을 다
// 가져올 필요는 없고, JS가 로드되면 곧바로 dom.shelf.innerHTML = "" 후 전체
// 목록으로 다시 그려지므로 화면에는 순간적으로만 존재한다.
var SSR_BOOK_LIMIT = 100;

var EMPTY_SHELF = '<div class="shelf" id="shelfGrid"></div>';

// 카드 모양은 js/render.js buildBookCard와 맞춘다(표지 + 아래 제목·별점). JS가 뜨면 바로
// 다시 그리므로 대표 한 줄·NEW 표시 같은 곁가지는 넣지 않는다.
function renderShelfHtml(books) {
  var cards = books.map(function (b) {
    var rating = b.rating_count > 0 ? b.rating_sum / b.rating_count : null;
    var metaText = rating !== null ? "★" + rating.toFixed(1) + " · 책갈피 " + b.comment_count : "아직 책갈피가 없어요";
    var title = escapeHtml(displayTitle(b.title));
    var cover = b.cover
      ? '<img class="b-cover-img" src="' + escapeHtml(b.cover) + '" alt="' + title + ' 표지" loading="lazy">'
      : "";
    return (
      '<a class="book-card' + (b.cover ? "" : " book-card--typo") + '" href="/book/' + encodeURIComponent(b.id) + '">' +
      '<div class="b-cover" data-title="' + title + '">' + cover + "</div>" +
      '<div class="b-info">' +
      '<div class="b-title">' + title + "</div>" +
      '<div class="b-meta">' + escapeHtml(metaText) + "</div>" +
      "</div>" +
      "</a>"
    );
  }).join("");
  return '<div class="shelf" id="shelfGrid">' + cards + "</div>";
}

async function render(context) {
  var env = context.env;
  var reqUrl = new URL(context.request.url);

  // 홈 조각(인트로 + 모두의 책장)만 끼운다 — 시트·다른 화면·관리자 영역은 브라우저가 필요할 때 붙인다.
  var html = await loadShell(env, reqUrl, ["intro", "library"]);

  // 홈은 사이트에서 가장 많이 요청되는 경로라, D1 조회가 실패하거나 느려져도 절대
  // 페이지 자체가 깨지면 안 된다 — 실패 시 그냥 정적 index.html을 그대로 내려주면
  // 클라이언트 JS(refreshBooks → renderLibrary)가 평소처럼 전체 목록을 불러와 채운다.
  try {
    var rows = await env.DB.prepare(
      "SELECT id, title, author, cover, rating_sum, rating_count, comment_count FROM books ORDER BY updated_at DESC LIMIT ?1"
    )
      .bind(SSR_BOOK_LIMIT)
      .all();
    var books = rows.results || [];
    if (books.length > 0) {
      html = html.replace(EMPTY_SHELF, renderShelfHtml(books));
    }
  } catch (e) {
    // 아래에서 원본 html(정적 셸)을 그대로 반환한다.
  }

  // 이달의 독서 트렌드 미리보기 — 검색엔진이 따라갈 수 있게 링크까지 첫 HTML에(실패하면 숨긴 채로 둠).
  try {
    var tp = await loadHomeTrendPreview(context);
    if (tp) {
      html = html
        .replace('<section class="trend-preview" id="trendPreview" hidden aria-labelledby="trendPreviewTitle">',
          '<section class="trend-preview" id="trendPreview" aria-labelledby="trendPreviewTitle" data-filled="1">')
        .replace('<p class="trend-preview-sub" id="trendPreviewSub"></p>',
          '<p class="trend-preview-sub" id="trendPreviewSub">' + escapeHtml(trendPreviewSub(tp)) + "</p>")
        .replace('<ol class="trend-preview-list" id="trendPreviewList"></ol>',
          '<ol class="trend-preview-list" id="trendPreviewList">' + trendPreviewItemsHtml(tp) + "</ol>");
    }
  } catch (e) {}

  return new Response(finishPage(html), { headers: { "Content-Type": "text/html; charset=UTF-8" } });
}

// 홈(모두의 책장·트렌드 미리보기) — 엣지에 60초 보관(functions/_lib/edgeCache.js).
export function onRequestGet(context) {
  return edgeCached(context, { ttl: 60 }, function () { return render(context); });
}
