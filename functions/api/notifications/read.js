import { json } from "../../_lib/db.js";
import { whoAsks, markRead, setAllRead } from "../../_lib/notify.js";

// POST /api/notifications/read {key} — 알림 하나 읽음, {all: true} — 모두 읽음(지금까지의 활동 전부).
export async function onRequestPost(context) {
  var me = await whoAsks(context.env, context.request);
  if (!me.keys.length) return json({ error: "잘못된 요청이에요." }, { status: 401 });
  var body = {};
  try { body = await context.request.json(); } catch (e) {}
  if (body.all) {
    await setAllRead(context.env, me, Date.now());
  } else {
    var key = String(body.key || "");
    if (!/^(reply|like|thread|legacy):[\w-]{1,80}$/.test(key)) return json({ error: "알림을 찾지 못했어요." }, { status: 400 });
    await markRead(context.env, me, key);
  }
  return json({ ok: true });
}
