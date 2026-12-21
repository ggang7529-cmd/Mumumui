import { edgeCached } from "../../_lib/edgeCache.js";
import { json } from "../../_lib/db.js";
import { loadHomeTrendPreview } from "../../_lib/trends.js";

// GET /api/trends/preview — 홈 "이달의 독서 트렌드" 미리보기 데이터(functions/_lib/trends.js).
// 첫 HTML에는 서버가 이미 채우므로, 앱 안에서 다른 화면에서 홈으로 왔을 때만 부른다.
async function render(context) {
  try {
    var data = await loadHomeTrendPreview(context);
    return json({ preview: data }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (e) {
    return json({ preview: null });
  }
}

// 홈 트렌드 미리보기 API — 엣지에 300초 보관(functions/_lib/edgeCache.js).
export function onRequestGet(context) {
  return edgeCached(context, { ttl: 300 }, function () { return render(context); });
}
