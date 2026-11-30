// /media/trends/:id.jpg — 트렌드 카드 이미지(D1 trend_images, functions/api/admin/trend-image.js).
// 올릴 때마다 새 id라 같은 주소의 내용은 바뀌지 않는다 — 1년 캐시.
export async function onRequestGet(context) {
  var name = String(context.params.name || "");
  var m = name.match(/^([0-9a-f-]{36})\.(jpg|png|webp)$/);
  if (!m) return new Response("Not found", { status: 404 });
  var row;
  try {
    row = await context.env.DB.prepare("SELECT mime, data FROM trend_images WHERE id = ?1").bind(m[1]).first();
  } catch (e) {
    row = null;
  }
  if (!row) return new Response("Not found", { status: 404 });
  var data = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : new Uint8Array(row.data);
  return new Response(data, {
    headers: { "Content-Type": row.mime, "Cache-Control": "public, max-age=31536000, immutable" }
  });
}
