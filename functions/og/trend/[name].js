import { serveOgImage } from "../../_lib/ogCover.js";
import { validMonth, validSlug, firstSlugOfMonth } from "../../_lib/trends.js";

// /og/trend/2026-11-30s.jpg — 트렌드 글 카드(인스타용 세로 1080x1350 등)를 1200x630 가로 공유 그림으로
// (2026-11-30). 세로 카드를 og:image로 그대로 쓰면 카카오톡·스레드의 가로 미리보기 칸이 위아래를
// 잘라서, 책 표지와 같은 방식(종이색 바탕 가운데에 통째로)으로 바꾼다. 공개 글만, 카드가 없으면 기본 그림.
export async function onRequestGet(context) {
  // 이름은 글 주소(2026-11-30s). 옛 공유 그림 주소(2026-11.jpg)는 그 달 첫 글로 본다.
  var name = String(context.params.name || "").replace(/\.jpe?g$/i, "");
  return serveOgImage(context, async function () {
    var slug = validMonth(name) ? await firstSlugOfMonth(context.env, name) : name;
    if (!slug || !validSlug(slug)) return { fail: "bad-slug" };
    var post = await context.env.DB.prepare("SELECT card_image_url FROM trend_posts WHERE slug = ?1 AND published = 1")
      .bind(slug).first();
    if (!post) return { fail: "no-post" };
    var card = post.card_image_url;
    if (!card || !/^\/media\/trends\/[0-9a-f-]+\.(jpg|png|webp)$/.test(card)) return { fail: "no-card" };
    return [new URL(card, context.request.url).href];
  });
}

export const onRequestHead = async function (context) {
  var res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
};
