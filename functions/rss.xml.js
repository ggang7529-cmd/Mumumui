import { edgeCached } from "./_lib/edgeCache.js";
import { displayTitle } from "../js/displayTitle.js";
import { canonicalOrigin } from "./_lib/origin.js";
function escapeXml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c];
  });
}

// 최근 등록된 책은 네이버가 sitemap.xml 전체 크롤 주기를 기다리지 않고 RSS로 더 빨리
// 발견하도록, 신간 20권만 담는다 (전체 목록은 sitemap.xml이 이미 담당).
var ITEM_LIMIT = 20;

// GET/HEAD 둘 다 이 함수가 받는다 — 이유는 functions/sitemap.xml.js 주석 참고.
async function handle(context) {
  var env = context.env;
  var origin = canonicalOrigin(context.request);

  var books = [];
  try {
    var rows = await env.DB.prepare(
      "SELECT id, title, author, contents, text, rating_sum, rating_count, owner_name, created_at " +
      "FROM books ORDER BY created_at DESC LIMIT ?1"
    )
      .bind(ITEM_LIMIT)
      .all();
    books = rows.results || [];
  } catch (err) {
    // D1 조회가 실패해도 피드 리더/크롤러에는 최소한 빈 채널이라도 유효한 XML을
    // 돌려준다 — 에러 스택트레이스를 그대로 내려보내면 "가져올 수 없음"으로 처리된다.
  }

  var items = books.map(function (b) {
    var link = origin + "/book/" + encodeURIComponent(b.id);
    var avgRating = b.rating_count > 0 ? Math.round((b.rating_sum / b.rating_count) * 10) / 10 : null;
    // 상세 페이지 메타 설명과 같은 우선순위: 책 소개가 있으면 그걸, 없으면 등록자의
    // 한 줄 감상을 보여준다 — 둘 다 RSS 리더에서 클릭 전에 내용을 가늠하는 용도.
    var descSource = b.contents ? b.contents.trim() : b.text ? b.text.trim() : "";
    var desc = descSource.length > 200 ? descSource.slice(0, 200).trim() + "…" : descSource;
    if (avgRating !== null) desc = "★" + avgRating.toFixed(1) + " · " + desc;

    return (
      "<item>" +
      "<title>" + escapeXml(displayTitle(b.title) + " - " + b.author) + "</title>" +
      "<link>" + escapeXml(link) + "</link>" +
      '<guid isPermaLink="true">' + escapeXml(link) + "</guid>" +
      "<pubDate>" + new Date(b.created_at).toUTCString() + "</pubDate>" +
      "<description>" + escapeXml(desc) + "</description>" +
      "</item>"
    );
  });

  var xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n' +
    "<channel>\n" +
    "<title>책갈피 - 최근 등록된 책 리뷰</title>\n" +
    "<link>" + origin + "/</link>\n" +
    "<description>읽은 책마다 별점과 한 줄 감상을 남겨두는 개인 서재</description>\n" +
    "<language>ko-kr</language>\n" +
    '<atom:link href="' + origin + '/rss.xml" rel="self" type="application/rss+xml" />\n' +
    "<lastBuildDate>" + new Date().toUTCString() + "</lastBuildDate>\n" +
    items.join("\n") +
    "\n</channel>\n</rss>";

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=UTF-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

// 엣지에 10분 보관(functions/_lib/edgeCache.js) — 크롤러가 몰려도 매번 D1을 읽지 않게.
export function onRequestGet(context) {
  return edgeCached(context, { ttl: 600 }, function () { return handle(context); });
}
export const onRequestHead = handle;
