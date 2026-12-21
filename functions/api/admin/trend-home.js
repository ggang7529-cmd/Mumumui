import { purgeEdge } from "../../_lib/edgeCache.js";
import { json } from "../../_lib/db.js";
import { checkRateLimit } from "../../_lib/rateLimit.js";
import { getHomeTrendSegment, setHomeTrendSegment, listPublishedPosts } from "../../_lib/trends.js";
import { isRankList } from "../../../js/trendSegments.js";

// 관리자: 홈 "이달의 독서 트렌드"에 보여줄 구간(2026-12-05). X-Admin-Key 필요. 화면은 /admin/trends 맨 위.
//   GET            {segment, available: [구간…]}  — available = 공개 글에 든 순위 구간(고를 수 있는 것)
//   POST {segment} 저장(대출 f20…m40 또는 예스24 yes24_f20…yes24_m40)
async function guard(context) {
  var env = context.env;
  if (!env.ADMIN_KEY) return json({ error: "관리자 비밀번호가 설정되지 않았어요." }, { status: 500 });
  var ok = await checkRateLimit(env, context.request, "admin-trends", 30, 60000);
  if (!ok) return json({ error: "너무 많이 시도했어요. 잠시 후 다시 시도해주세요." }, { status: 429 });
  if ((context.request.headers.get("X-Admin-Key") || "") !== env.ADMIN_KEY) {
    return json({ error: "권한이 없어요." }, { status: 403 });
  }
  return null;
}

export async function onRequestGet(context) {
  var bad = await guard(context);
  if (bad) return bad;
  await listPublishedPosts(context.env); // 트렌드 표가 없으면 만든다
  var rows = (await context.env.DB.prepare(
    "SELECT DISTINCT i.segment FROM trend_items i JOIN trend_posts p ON p.id = i.post_id WHERE p.published = 1"
  ).all()).results || [];
  return json({
    segment: await getHomeTrendSegment(context.env),
    available: rows.map(function (r) { return r.segment; }).filter(isRankList)
  });
}

export async function onRequestPost(context) {
  var bad = await guard(context);
  if (bad) return bad;
  var body = {};
  try { body = await context.request.json(); } catch (e) {}
  var seg = String(body.segment || "");
  if (!isRankList(seg)) return json({ error: "대출이나 예스24 연령·성별 구간만 고를 수 있어요." }, { status: 400 });
  await setHomeTrendSegment(context.env, seg);
  await purgeEdge(context, ["/", "/api/trends/preview"]);
  return json({ ok: true, segment: seg });
}
