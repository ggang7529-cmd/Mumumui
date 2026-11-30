import { coverSources, serveOgImage } from "../../_lib/ogCover.js";

// /og/book/:id.jpg — 책 페이지 미리보기 이미지(1200x630).
//
// 책 표지(세로 약 2:3)를 그대로 og:image로 쓰면 카카오톡·스레드·인스타 DM의 가로 미리보기
// 칸이 위아래를 잘랐다. 그래서 표지를 1200x630 종이색(#ECECE6) 바탕 가운데에 통째로 넣은
// 가로 그림을 내보낸다(2026-11-28). 제목·별점은 그림에 넣지 않고 미리보기 카드의 글자로 둔다.
//
// 그림은 우리가 그리지 않고 Cloudflare 이미지 변환(fetch의 cf.image, fit=pad)에 맡긴다 —
// 무료 요금제의 요청당 CPU 10ms로는 satori+resvg 같은 직접 렌더링(실측 약 0.5초)이 끊긴다.
// 변환은 대시보드에서 book-galpi.com 영역의 Images → Transformations를 켜야 동작하고,
// 꺼져 있거나(미리보기 배포·로컬 포함) 표지를 못 받으면 원본 세로 표지가 그대로 오거나 오류가
// 나므로, 결과가 정말 1200x630인지 확인해서 아니면 기본 og-image.png를 내보낸다 — 깨진
// 이미지나 다시 잘리는 세로 표지가 나가지 않게. 어느 쪽이었는지는 X-Og-Source 헤더로 보인다.

export async function onRequestGet(context) {
  var id = String(context.params.id || "").replace(/\.jpe?g$/i, "");
  if (!id) return serveOgImage(context, async function () { return { fail: "no-id" }; });
  return serveOgImage(context, async function () {
    var book = await context.env.DB.prepare("SELECT cover FROM books WHERE id = ?1").bind(id).first();
    if (!book) return { fail: "no-book" };
    var sources = coverSources(book.cover);
    return sources.length ? sources : { fail: "no-cover" };
  });
}

export const onRequestHead = async function (context) {
  var res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
};
