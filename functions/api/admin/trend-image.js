import { json, newId } from "../../_lib/db.js";
import { checkRateLimit } from "../../_lib/rateLimit.js";
import { ensureTrends } from "../../_lib/trends.js";

// 관리자: 트렌드 카드 이미지 올리기(2026-11-30). 본문이 이미지 그대로(Content-Type: image/jpeg 등).
// D1에 BLOB으로 저장(사용자 결정 — R2 대신). 화면이 올리기 전에 긴 변 1440px JPEG로 줄여서
// 보통 수백 KB이고, D1 한 행 한도(약 2MB) 안전하게 1.5MB에서 자른다.
var MAX_BYTES = 1500000;
var TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function onRequestPost(context) {
  var env = context.env;
  if (!env.ADMIN_KEY) return json({ error: "관리자 비밀번호가 설정되지 않았어요." }, { status: 500 });
  var ok = await checkRateLimit(env, context.request, "admin-trend-image", 10, 60000);
  if (!ok) return json({ error: "너무 많이 시도했어요. 잠시 후 다시 시도해주세요." }, { status: 429 });
  if ((context.request.headers.get("X-Admin-Key") || "") !== env.ADMIN_KEY) return json({ error: "권한이 없어요." }, { status: 403 });

  var type = (context.request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  var ext = TYPES[type];
  if (!ext) return json({ error: "JPG·PNG·WEBP 이미지만 올릴 수 있어요." }, { status: 400 });
  var buf = new Uint8Array(await context.request.arrayBuffer());
  if (!buf.length) return json({ error: "이미지가 비어 있어요." }, { status: 400 });
  if (buf.length > MAX_BYTES) return json({ error: "이미지가 너무 커요(1.5MB까지)." }, { status: 413 });

  await ensureTrends(env);
  var id = newId();
  await env.DB.prepare("INSERT INTO trend_images (id, mime, data, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(id, type, buf, Date.now()).run();
  return json({ ok: true, url: "/media/trends/" + id + "." + ext });
}
