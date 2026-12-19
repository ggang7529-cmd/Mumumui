import { getAnonUid } from "../../../_lib/identity.js";
import { json } from "../../../_lib/db.js";
import { checkRateLimit } from "../../../_lib/rateLimit.js";
import { sessionKey } from "../../../_lib/nickname.js";
import { ensureNotify } from "../../../_lib/notify.js";

export async function onRequestPost(context) {
  var env = context.env;
  var id = context.params.id;
  var uid = getAnonUid(context.request);
  if (!uid) return json({ error: "권한이 없어요." }, { status: 401 });

  var rateOk = await checkRateLimit(env, context.request, "comment-like", 30, 60000);
  if (!rateOk) return json({ error: "너무 많이 시도했어요. 잠시 후 다시 시도해주세요." }, { status: 429 });

  var comment = await env.DB.prepare("SELECT id FROM comments WHERE id = ?1").bind(id).first();
  if (!comment) return json({ error: "존재하지 않는 댓글이에요." }, { status: 404 });

  var existing = await env.DB.prepare(
    "SELECT 1 FROM comment_likes WHERE comment_id = ?1 AND user_id = ?2"
  ).bind(id, uid).first();

  if (existing) {
    await env.DB.prepare("DELETE FROM comment_likes WHERE comment_id = ?1 AND user_id = ?2").bind(id, uid).run();
  } else {
    // 알림용(2026-12-19): 누른 시각과, PIN을 맞춘 기기면 그 닉네임("OO님 외 2명이 공감했어요").
    await ensureNotify(env);
    var likerName = null;
    var nk = await sessionKey(env, context.request);
    if (nk) {
      var nrow = await env.DB.prepare("SELECT nickname FROM nicknames WHERE nickname_key = ?1").bind(nk).first().catch(function () { return null; });
      likerName = nrow ? nrow.nickname : null;
    }
    await env.DB.prepare("INSERT INTO comment_likes (comment_id, user_id, created_at, liker_name) VALUES (?1, ?2, ?3, ?4)")
      .bind(id, uid, Date.now(), likerName).run();
  }

  var count = await env.DB.prepare("SELECT COUNT(*) AS n FROM comment_likes WHERE comment_id = ?1").bind(id).first();
  return json({ likes: count.n, likedByMe: !existing });
}
