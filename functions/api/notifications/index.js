import { json } from "../../_lib/db.js";
import { whoAsks, buildNotifications } from "../../_lib/notify.js";

// GET /api/notifications — 사이트 안 알림(헤더 종). 계산·읽음 규칙은 functions/_lib/notify.js.
// 응답 {notifications: [{key, type, bookId, commentId, text, at, unread}], unread}
export async function onRequestGet(context) {
  var me = await whoAsks(context.env, context.request);
  var data = await buildNotifications(context.env, me);
  return json(data, { headers: { "Cache-Control": "no-store" } });
}
