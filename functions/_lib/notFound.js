// 없는 책·프로필·트렌드 주소의 404 응답(2026-12-21). 정적 404.html(사이트 모양의 "찾는 페이지가 없어요")을
// 그대로 404로 내보낸다 — 예전엔 빈 앱 틀이나 "Not found" 글자만 나갔다. 검색엔진에는 noindex.
export async function notFoundPage(context) {
  var html = "";
  try {
    var res = await context.env.ASSETS.fetch(new URL("/404.html", context.request.url));
    // Pages는 .html 주소를 확장자 없는 주소로 넘길 수 있어서 한 번 따라간다.
    if (res.status >= 300 && res.status < 400 && res.headers.get("Location")) {
      res = await context.env.ASSETS.fetch(new URL(res.headers.get("Location"), context.request.url));
    }
    html = await res.text();
  } catch (e) {}
  if (!/찾는 페이지가 없어요/.test(html)) html = "<!DOCTYPE html><meta charset=\"UTF-8\"><title>페이지를 찾을 수 없어요 | 책갈피</title><p>찾는 페이지가 없어요. <a href=\"/\">책갈피 홈으로</a></p>";
  return new Response(html, {
    status: 404,
    headers: { "Content-Type": "text/html; charset=UTF-8", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" }
  });
}
