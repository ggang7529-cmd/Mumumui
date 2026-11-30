// 책 페이지 미리보기 이미지(og:image)용 표지 도우미 — functions/book/[id].js와
// functions/og/book/[id].js가 같이 쓴다.

// 주소의 ?v= 값. 그림에 들어가는 것은 표지뿐이라 표지 주소가 바뀔 때만 바뀌면 된다
// (한 줄·별점이 바뀔 때마다 바꾸면 메신저 캐시만 괜히 버려진다). FNV-1a 32비트.
export function coverVersion(cover) {
  var h = 0x811c9dc5;
  var s = String(cover || "");
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function ogImagePath(id, cover) {
  return "/og/book/" + encodeURIComponent(id) + ".jpg?v=" + coverVersion(cover);
}

function onHost(host, domain) {
  // "evilkakaocdn.net" 같은 이름이 끼어들지 못하도록 점까지 포함해서 본다.
  return host === domain || host.endsWith("." + domain);
}

function kakaoHttps(raw) {
  var u;
  try {
    u = new URL(raw);
  } catch (e) {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  var host = u.hostname.toLowerCase();
  if (!onHost(host, "kakaocdn.net") && !onHost(host, "daumcdn.net")) return null;
  u.protocol = "https:";
  return u;
}

// 변환에 넘길 표지 주소 후보. 저장된 값은 120x174 썸네일이라 1200x630에 넣으면 흐려서,
// 썸네일 주소 안의 fname(원본)을 먼저 쓴다. 카카오 소유 호스트(kakaocdn.net·daumcdn.net)만
// 허용한다 — 이 경로가 아무 주소나 받아다 변환해 주는 서버가 되면 안 된다
// (functions/api/cover-image.js와 같은 자물쇠).
export function coverSources(cover) {
  var u = kakaoHttps(cover || "");
  if (!u) return [];
  var list = [];
  var fname = u.searchParams.get("fname");
  var original = fname ? kakaoHttps(fname) : null;
  if (original) list.push(original.href);
  list.push(u.href);
  return list;
}

// PNG/JPEG 헤더 바이트만 보고 실제 가로/세로 픽셀을 읽는다. 변환이 정말 1200x630으로
// 나왔는지 확인하는 데 쓴다(변환이 꺼져 있으면 원본 세로 표지가 그대로 돌아온다).
export function readImageDimensions(buf) {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    var view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    var i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      var marker = buf[i + 1];
      var isSofMarker = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSofMarker) {
        var d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
        return { height: d.getUint16(i + 5), width: d.getUint16(i + 7) };
      }
      var segLen = (buf[i + 2] << 8) | buf[i + 3];
      i += 2 + segLen;
    }
  }
  return null;
}

// ── 1200x630 가로 미리보기 그림 내보내기(책 표지·트렌드 카드 공용, 2026-11-30에 책 라우트에서 옮김) ──
// 세로 그림을 1200x630 종이색(#ECECE6) 바탕 가운데에 통째로 넣는다 — Cloudflare 이미지 변환(cf.image,
// fit: "pad"). 변환이 꺼져 있거나(미리보기 배포·로컬 포함) 원본을 못 받으면 결과가 1200x630이 아니므로
// 기본 og-image.png를 낸다. 응답 헤더 X-Og-Source(transformed / fallback-이유)로 어느 쪽인지 보인다.
var OG_W = 1200;
var OG_H = 630;

async function ogFallback(context, reason) {
  var res = await context.env.ASSETS.fetch(new URL("/og-image.png", context.request.url));
  return new Response(res.body, {
    status: res.ok ? 200 : res.status,
    headers: {
      "Content-Type": "image/png",
      // 변환을 켠 뒤 금방 제 그림으로 바뀌도록 짧게만 캐시하고, Cache API에도 넣지 않는다.
      "Cache-Control": "public, max-age=300",
      "X-Og-Source": "fallback-" + reason
    }
  });
}

async function padToOg(src) {
  var res = await fetch(src, {
    cf: { image: { width: OG_W, height: OG_H, fit: "pad", background: "#ECECE6", format: "jpeg", quality: 85 } }
  });
  var type = res.headers.get("Content-Type") || "";
  if (!res.ok || type.indexOf("image/") !== 0) return null;
  var buf = new Uint8Array(await res.arrayBuffer());
  var dims = readImageDimensions(buf);
  if (!dims || dims.width !== OG_W || dims.height !== OG_H) return null;
  return { buf: buf, type: type };
}

// resolve(): 원본 후보 주소 목록을 돌려주는 async 함수. 빈 목록이나 {fail: "이유"}면 기본 그림.
export async function serveOgImage(context, resolve) {
  var cache = caches.default;
  var cacheKey = new Request(new URL(context.request.url).href, { method: "GET" });
  var hit = await cache.match(cacheKey);
  if (hit) {
    var h = new Headers(hit.headers);
    h.set("X-Og-Cache", "HIT");
    return new Response(hit.body, { status: 200, headers: h });
  }
  var sources;
  try {
    sources = await resolve();
  } catch (e) {
    return ogFallback(context, "db");
  }
  if (!sources || sources.fail) return ogFallback(context, (sources && sources.fail) || "no-source");
  if (!sources.length) return ogFallback(context, "no-source");

  var out = null;
  for (var i = 0; i < sources.length && !out; i++) {
    try {
      out = await padToOg(sources[i]);
    } catch (e) {
      out = null;
    }
  }
  if (!out) return ogFallback(context, "transform");

  var response = new Response(out.buf, {
    headers: { "Content-Type": out.type, "Cache-Control": "public, max-age=86400", "X-Og-Source": "transformed" }
  });
  context.waitUntil(cache.put(cacheKey, response.clone()));
  var first = new Headers(response.headers);
  first.set("X-Og-Cache", "MISS");
  return new Response(out.buf, { headers: first });
}

// 트렌드 글 카드(세로 1080x1350 등)의 가로 공유 그림 주소(글 주소 slug 기준). v는 카드 주소 해시 — 카드를 바꾸면 바뀐다.
export function ogTrendPath(slug, card) {
  return "/og/trend/" + slug + ".jpg?v=" + coverVersion(card);
}
