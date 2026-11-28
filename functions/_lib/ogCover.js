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
