// 공개 페이지 엣지 캐시(2026-12-21, 사이트 점검 — 서버가 그리는 페이지가 1.5~2.8초 걸렸음).
// 누구에게나 똑같은 페이지(홈·책·프로필·트렌드·사이트맵·RSS·홈 트렌드 미리보기)를 Cloudflare 엣지의
// Cache API에 짧게 둔다. Pages Functions 응답은 Cache-Control만으로는 엣지에 저장되지 않아서 직접 넣는다.
//
// - 열쇠는 주소의 경로만(쿼리 무시: ?rate=1·?write=·광고 꼬리 등이 같은 페이지를 여러 벌 만들지 않게).
//   쿼리가 내용을 바꾸는 라우트는 bypass로 캐시를 건너뛴다(트렌드 ?preview= 등).
// - 200만 저장한다(404·301은 매번 새로). 오래된 사본은 바로 주고 뒤에서 새로 만든다(아래 KEEP).
// - 브라우저에는 원래 응답의 Cache-Control을 그대로 돌려준다(엣지 보관 시간과 따로).
// - 화면은 js가 뜬 뒤 API로 최신 내용을 다시 그리므로(한 줄 목록·내 평가 등), 엣지 사본이 TTL만큼
//   늦어도 사람에게는 보이지 않는다. 늦는 건 첫 HTML(검색엔진이 읽는 글)뿐이다.
// - 구조를 바꾼 배포 직후 옛 사본이 섞이지 않게 하려면 GEN을 올린다(그러면 열쇠가 모두 바뀐다).
var GEN = "1";

// 보관은 길게(KEEP), 새로 만들기는 TTL마다: 사본이 TTL보다 오래됐으면 일단 그 사본을 바로 주고 뒤에서
// 새로 그려 바꿔 둔다(stale-while-revalidate). 방문이 드문 사이트라 TTL만큼만 두면 대부분의 방문이
// 빈 캐시를 만나 느렸을 것이다. 사람에게 보이는 내용은 js가 API로 다시 그리므로 오래된 사본의 영향은
// 첫 HTML(검색엔진이 읽는 글)뿐이다.
var KEEP = 86400;

export async function edgeCached(context, opts, build) {
  var url = new URL(context.request.url);
  if (context.request.method !== "GET" || (opts.bypass && opts.bypass(url))) return build();
  var cache = typeof caches !== "undefined" && caches.default;
  if (!cache) return build();
  var key = new Request(url.origin + "/__edge/" + GEN + url.pathname, { method: "GET" });

  function store(res) {
    // 200만 저장. 본문을 한 번 읽어 사본과 응답에 같이 쓴다.
    return res.arrayBuffer().then(function (body) {
      var browserCc = res.headers.get("Cache-Control") || "no-cache";
      var stored = new Headers(res.headers);
      stored.set("Cache-Control", "public, max-age=" + KEEP);
      stored.set("X-Browser-Cache-Control", browserCc);
      stored.set("X-Edge-Stored-At", String(Date.now()));
      stored.delete("Set-Cookie");
      var put = cache.put(key, new Response(body, { status: 200, headers: stored })).catch(function () {});
      if (context.waitUntil) context.waitUntil(put);
      var fresh = new Response(body, { status: 200, headers: res.headers });
      fresh.headers.set("Cache-Control", browserCc);
      return fresh;
    });
  }

  var hit = null;
  try { hit = await cache.match(key); } catch (e) {}
  if (hit) {
    var age = (Date.now() - Number(hit.headers.get("X-Edge-Stored-At") || 0)) / 1000;
    var stale = age > opts.ttl;
    if (stale && context.waitUntil) {
      // 뒤에서 새로 그려 바꿔 둔다(실패하면 옛 사본 그대로).
      context.waitUntil(Promise.resolve().then(build).then(function (r) {
        if (r.status === 200) return store(r);
        // 지워진 책·기록이 사라진 프로필 등은 사본도 지운다(안 그러면 옛 200이 계속 나감).
        if (r.status === 404 || r.status === 410 || r.status === 301) return cache.delete(key);
      }).catch(function () {}));
    }
    var out = new Response(hit.body, hit);
    out.headers.set("Cache-Control", hit.headers.get("X-Browser-Cache-Control") || "no-cache");
    out.headers.delete("X-Browser-Cache-Control");
    out.headers.delete("X-Edge-Stored-At");
    out.headers.set("X-Edge-Cache", stale ? "STALE" : "HIT");
    return out;
  }

  var res = await build();
  if (res.status !== 200) return res;
  var fresh = await store(res);
  fresh.headers.set("X-Edge-Cache", "MISS");
  return fresh;
}

// 관리자가 책을 지우거나 트렌드 글을 고쳤을 때 그 주소들의 사본을 바로 지운다. Cache API는 데이터센터마다
// 따로라 지금 요청이 들어온 곳의 사본만 지워진다 — 다른 곳은 다음 방문에 한 번 옛 사본이 나간 뒤
// 뒤에서 새로 그려지며(404면 지움) 맞춰진다.
export async function purgeEdge(context, paths) {
  var cache = typeof caches !== "undefined" && caches.default;
  if (!cache) return;
  var origin = new URL(context.request.url).origin;
  await Promise.all(paths.map(function (p) {
    return cache.delete(new Request(origin + "/__edge/" + GEN + p, { method: "GET" })).catch(function () {});
  }));
}
