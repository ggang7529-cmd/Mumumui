import { SEGMENTS, SEGMENT_LABELS, autoTrendTitle, isRankList } from "./trendSegments.js";

// /admin/trends — 독서 트렌드 글 쓰기(관리자, 2026-11-30). 비밀번호는 사이트 관리자 모드와 같은
// localStorage 칸(chaekgalpi_admin_key, js/api.js)을 쓴다 — 홈에서 관리자 모드를 켰다면 바로 들어온다.
var KEY_STORAGE = "chaekgalpi_admin_key";
var $ = function (id) { return document.getElementById(id); };
var current = null; // 불러온(또는 방금 저장한) 글의 주소 slug — 없으면 새 글

function getKey() {
  try { return localStorage.getItem(KEY_STORAGE) || ""; } catch (e) { return ""; }
}

async function call(method, path, body, raw) {
  var headers = { "X-Admin-Key": getKey() };
  var opts = { method: method, headers: headers };
  if (raw) {
    headers["Content-Type"] = raw.type;
    opts.body = raw;
  } else if (body) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  var res = await fetch(path, opts);
  var data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    var err = new Error(data.error || "요청에 실패했어요 (" + res.status + ")");
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

function msg(text, isErr) {
  var el = $("atMsg");
  el.hidden = !text;
  el.textContent = text || "";
  el.classList.toggle("err", !!isErr);
}

function showLogin() {
  $("atLogin").hidden = false;
  $("atMain").hidden = true;
  $("atKey").focus();
}

async function login() {
  var key = $("atKey").value.trim();
  if (!key) return;
  var res = await fetch("/api/admin/verify", { method: "POST", headers: { "X-Admin-Key": key } });
  if (!res.ok) {
    var d = {};
    try { d = await res.json(); } catch (e) {}
    alert(d.error || "비밀번호가 틀렸어요.");
    return;
  }
  try { localStorage.setItem(KEY_STORAGE, key); } catch (e) {}
  start();
}

async function loadList() {
  var data = await call("GET", "/api/admin/trends");
  var ul = $("atList");
  ul.innerHTML = "";
  if (!data.posts.length) {
    var empty = document.createElement("li");
    empty.textContent = "아직 글이 없어요.";
    ul.appendChild(empty);
  }
  data.posts.forEach(function (p) {
    var li = document.createElement("li");
    var grow = document.createElement("div");
    grow.className = "grow";
    grow.textContent = p.title + " (" + p.itemCount + "권)";
    var sub = document.createElement("small");
    sub.style.display = "block";
    sub.style.color = "var(--muted)";
    p.segments.sort(function (a, b) { return SEGMENTS.indexOf(a) - SEGMENTS.indexOf(b); });
    sub.textContent = "/trends/" + p.slug + " · " + p.segments.map(function (s) { return SEGMENT_LABELS[s] || s; }).join(", ");
    grow.appendChild(sub);
    var badge = document.createElement("span");
    badge.className = "at-badge" + (p.published ? " on" : "");
    badge.textContent = p.published ? "공개" : "비공개";
    var btn = document.createElement("button");
    btn.className = "at-btn";
    btn.type = "button";
    btn.textContent = "불러오기";
    btn.addEventListener("click", function () { loadPost(p.slug); });
    li.append(grow, badge, btn);
    ul.appendChild(li);
  });
}

function resetForm() {
  current = null;
  $("atForm").reset();
  lastAutoTitle = "";
  setEditing(null);
  $("fImageUrl").value = "";
  $("fImagePreview").innerHTML = "";
  $("atFormTitle").textContent = "새 글";
  $("atDelete").hidden = true;
  $("atOpenPage").hidden = true;
  $("atPrev").hidden = true;
  msg("");
}

function showImage(url) {
  $("fImageUrl").value = url || "";
  var box = $("fImagePreview");
  box.innerHTML = "";
  if (!url) return;
  var img = document.createElement("img");
  img.className = "at-card";
  img.src = url;
  img.alt = "카드 이미지 미리보기";
  var rm = document.createElement("button");
  rm.type = "button";
  rm.className = "at-btn";
  rm.textContent = "이미지 빼기";
  rm.addEventListener("click", function () {
    showImage("");
    $("fImage").value = "";
    attachImage("");
  });
  box.append(img, rm);
}

// 고치는 글이면 월·주소를 잠근다(저장된 글의 월·주소는 바꾸지 않음 — 공유한 링크가 안 깨지게).
function setEditing(post) {
  $("fMonth").readOnly = !!post;
  $("fSlug").readOnly = !!post;
  $("fSlug").value = post ? post.slug : "";
  $("fSlugHint").textContent = post ? "저장된 글의 주소는 바뀌지 않아요." : "비우면 월과 연령으로 자동(예: 2026-11-30s). 같은 달에 글을 여러 개 올릴 수 있어요.";
}

async function loadPost(slug) {
  try {
    var data = await call("GET", "/api/admin/trends?slug=" + encodeURIComponent(slug));
    var p = data.post;
    current = p.slug;
    setEditing(p);
    $("fMonth").value = p.month;
    $("fTitle").value = p.title;
    $("fSummary").value = p.summary;
    $("fComment").value = p.comment;
    $("fSource").value = p.sourceNote;
    $("fYes24").value = p.yes24Url;
    $("fPublished").checked = p.published;
    $("fJson").value = data.json;
    lastAutoTitle = computeAutoTitle();
    showImage(p.cardImageUrl);
    $("atFormTitle").textContent = "고치기 · /trends/" + p.slug;
    $("atDelete").hidden = false;
    $("atOpenPage").hidden = false;
    msg("");
    renderPreview("/trends/" + p.slug, data.items, null);
    $("atFormTitle").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    msg(e.message, true);
  }
}

function formBody(dry) {
  return {
    slug: current || "",
    newSlug: current ? "" : $("fSlug").value.trim(),
    month: $("fMonth").value.trim(),
    title: $("fTitle").value.trim(),
    summary: $("fSummary").value.trim(),
    comment: $("fComment").value,
    sourceNote: $("fSource").value.trim(),
    yes24Url: $("fYes24").value.trim(),
    cardImageUrl: $("fImageUrl").value,
    published: $("fPublished").checked,
    json: $("fJson").value,
    dry: !!dry
  };
}

function summaryText(s) {
  var parts = SEGMENTS.filter(function (k) { return s.bySegment[k]; }).map(function (k) {
    return SEGMENT_LABELS[k] + " " + s.bySegment[k];
  });
  return "책 " + s.total + "권 · 책갈피와 연결 " + s.matched + "권 · 연결 안 됨 " + (s.total - s.matched) + "권\n" + parts.join(" / ");
}

// 미리보기: 구간별 순위와 책갈피 연결 여부. 공개 페이지 모양은 2단계에서 붙는다.
function renderPreview(where, items, summary) {
  var box = $("atPrev");
  box.innerHTML = "";
  box.hidden = false;
  var h = document.createElement("h2");
  h.textContent = "미리보기 · " + where + (summary ? "" : " (저장된 내용)");
  box.appendChild(h);
  SEGMENTS.forEach(function (seg) {
    var list = items.filter(function (it) { return it.segment === seg; });
    if (!list.length) return;
    var h3 = document.createElement("h3");
    h3.textContent = SEGMENT_LABELS[seg] + " (" + list.length + ")";
    var ol = document.createElement("ol");
    list.forEach(function (it) {
      var li = document.createElement("li");
      var rk = document.createElement("span");
      rk.className = "rk";
      var tied = list.filter(function (o) { return o.rank === it.rank; }).length > 1;
      rk.textContent = it.rank + (tied ? "=" : "");
      if (tied) rk.title = "공동 " + it.rank + "위";
      var cover;
      if (it.cover) {
        cover = document.createElement("img");
        cover.src = it.cover;
        cover.alt = "";
        cover.loading = "lazy";
      } else {
        cover = document.createElement("span");
        cover.className = "nocover";
      }
      var body = document.createElement("div");
      body.style.flex = "1";
      body.style.minWidth = "0";
      var t = document.createElement("div");
      t.textContent = it.title;
      var meta = document.createElement("div");
      meta.className = "meta";
      var bits = [it.author || "저자 없음"];
      if (it.count !== null && it.count !== undefined) bits.push("대출 " + it.count);
      if (seg !== "surge" && seg !== "yes24") { // 대출·예스24 연령별 순위
        bits.push(it.prev_rank === 0 ? "지난달 순위 모름(?)" : it.prev_rank ? "지난달 " + it.prev_rank + "위" : "NEW");
      }
      if (it.change_note) bits.push(it.change_note);
      if (it.note) bits.push("소개: " + it.note);
      meta.textContent = bits.join(" · ");
      var st = document.createElement("div");
      if (it.book_id) {
        st.className = "ok";
        var a = document.createElement("a");
        a.href = "/book/" + encodeURIComponent(it.book_id);
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "책갈피 책 페이지와 연결됨 ›";
        st.appendChild(a);
      } else {
        st.className = "no";
        st.textContent = "책갈피에 없는 책 → 페이지에서 \"첫 한 줄 남기기\"로 연결";
      }
      body.append(t, meta, st);
      li.append(rk, cover, body);
      ol.appendChild(li);
    });
    box.append(h3, ol);
  });
}

async function preview() {
  msg("확인하는 중…");
  try {
    var data = await call("POST", "/api/admin/trends", formBody(true));
    if (!$("fSource").value.trim() && data.sourceFromJson) $("fSource").placeholder = data.sourceFromJson;
    msg("미리보기 (아직 저장 안 됨) — " + (data.isNew ? "새 글, 저장하면 주소 /trends/" : "고치는 글 /trends/") + data.slug + "\n" + summaryText(data.summary));
    renderPreview("/trends/" + data.slug, data.items, data.summary);
    $("atPrev").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    msg((e.data && e.data.errors ? e.data.errors.join("\n") : e.message), true);
  }
}

async function save(ev) {
  ev.preventDefault();
  $("atSave").disabled = true;
  msg("저장하는 중… (책갈피에 없는 책은 표지를 받아오느라 몇 초 걸릴 수 있어요)");
  try {
    var data = await call("POST", "/api/admin/trends", formBody(false));
    current = data.slug;
    setEditing({ slug: data.slug });
    $("atFormTitle").textContent = "고치기 · /trends/" + data.slug;
    $("atDelete").hidden = false;
    $("atOpenPage").hidden = false;
    msg("저장했어요" + ($("fPublished").checked ? " (공개)" : " (비공개)") + " — /trends/" + data.slug + "\n" + summaryText(data.summary));
    renderPreview("/trends/" + data.slug, data.items, data.summary);
    loadList();
  } catch (e) {
    msg((e.data && e.data.errors ? e.data.errors.join("\n") : e.message), true);
  } finally {
    $("atSave").disabled = false;
  }
}

// 저장된 글을 실제 공개 페이지 모양으로 새 탭에서 연다. 비공개 글도 보이게 10분짜리 미리보기
// 열쇠를 받아 ?preview=로 넘긴다(공개 글이면 그냥 보여도 같다). 팝업 차단을 피하려고 탭을 먼저 연다.
async function openPage() {
  if (!current) return;
  var win = window.open("about:blank", "_blank");
  try {
    var data = await call("GET", "/api/admin/trends?slug=" + encodeURIComponent(current) + "&token=1");
    var url = "/trends/" + current + "?preview=" + encodeURIComponent(data.token);
    if (win) win.location.href = url;
    else location.href = url;
  } catch (e) {
    if (win) win.close();
    msg(e.message, true);
  }
}

async function remove() {
  if (!current) return;
  if (!confirm(current + " 글을 지울까요? 되돌릴 수 없어요.")) return;
  try {
    await call("DELETE", "/api/admin/trends?slug=" + encodeURIComponent(current));
    resetForm();
    msg("지웠어요.");
    loadList();
  } catch (e) {
    msg(e.message, true);
  }
}

// 이미 저장된 글이면 카드 이미지만 바로 바꾼다(2026-11-30 — 올리고 저장을 잊으면 안 붙던 문제).
// 다른 칸을 고치던 중이어도 그 내용은 건드리지 않는다 — 그건 저장을 눌러야 반영된다.
async function attachImage(url) {
  if (!current) return;
  try {
    await call("PATCH", "/api/admin/trends", { slug: current, cardImageUrl: url });
    msg(url ? "카드 이미지를 " + current + " 글에 바로 붙였어요." : "카드 이미지를 " + current + " 글에서 뺐어요.");
    loadList();
  } catch (e) {
    msg("이미지는 올렸지만 글에 붙이지 못했어요: " + e.message + " — 저장을 눌러주세요.", true);
  }
}

// 긴 변 1440px JPEG로 줄인다(D1 한 행에 넣으므로 작게).
function shrink(file) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var max = 1440;
      var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      var w = Math.round(img.naturalWidth * scale);
      var h = Math.round(img.naturalHeight * scale);
      var c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob(function (b) { b ? resolve(b) : reject(new Error("이미지를 줄이지 못했어요.")); }, "image/jpeg", 0.86);
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("이미지를 읽지 못했어요.")); };
    img.src = url;
  });
}

async function upload() {
  var file = $("fImage").files[0];
  if (!file) return;
  msg("이미지 올리는 중…");
  try {
    var blob = await shrink(file);
    var data = await call("POST", "/api/admin/trend-image", null, blob);
    showImage(data.url);
    if (current) await attachImage(data.url);
    else msg("이미지를 올렸어요. 이 글은 아직 저장 전이라, 저장하면 함께 붙어요.");
  } catch (e) {
    msg(e.message, true);
  }
}

async function start() {
  $("atLogin").hidden = true;
  $("atMain").hidden = false;
  try {
    await loadList();
    loadHomeSeg();
  } catch (e) {
    if (e.status === 403) {
      try { localStorage.removeItem(KEY_STORAGE); } catch (x) {}
      showLogin();
      return;
    }
    msg(e.message, true);
  }
}

$("atLoginBtn").addEventListener("click", login);
$("atKey").addEventListener("keydown", function (e) { if (e.key === "Enter") login(); });
$("atNew").addEventListener("click", resetForm);
$("atForm").addEventListener("submit", save);
$("atPreview").addEventListener("click", preview);
$("atDelete").addEventListener("click", remove);
$("atOpenPage").addEventListener("click", openPage);
$("fImage").addEventListener("change", upload);

setEditing(null);
if (getKey()) start();
else showLogin();

// 제목 자동(2026-12-05): 월과 JSON에 든 연령대로 "2026년 11월 30대 남녀 도서관 대출 순위 TOP 5"를 만든다
// (js/trendSegments.js autoTrendTitle — 서버도 같은 규칙). 제목 칸이 비었거나 직접 고치지 않았으면
// 월·JSON이 바뀔 때마다 따라 바뀌고, 손으로 고치면 그대로 둔다. "형식대로" 버튼은 언제든 다시 맞춘다.
var lastAutoTitle = "";
function computeAutoTitle() {
  var data;
  try { data = JSON.parse($("fJson").value || "{}"); } catch (e) { return ""; }
  var month = $("fMonth").value.trim() || data.month || "";
  var items = [];
  Object.keys((data && data.segments) || {}).forEach(function (seg) {
    (Array.isArray(data.segments[seg]) ? data.segments[seg] : []).forEach(function (it) {
      var r = Number(it && it.rank);
      if (r > 0) items.push({ segment: seg, rank: r });
    });
  });
  return autoTrendTitle(month, items);
}
function syncAutoTitle(force) {
  var t = computeAutoTitle();
  var cur = $("fTitle").value.trim();
  if (t && (force || !cur || cur === lastAutoTitle)) $("fTitle").value = t;
  lastAutoTitle = t;
  if (force && !t) msg("JSON에 20·30·40대 대출 순위가 있어야 제목을 만들 수 있어요. 직접 적어주세요.", true);
}
$("fMonth").addEventListener("input", function () { syncAutoTitle(false); });
$("fJson").addEventListener("input", function () { syncAutoTitle(false); });
$("fTitleAuto").addEventListener("click", function () { syncAutoTitle(true); });

// 홈 "이달의 독서 트렌드" 구간 고르기(2026-12-05). 공개 글에 데이터가 있는 구간만 고를 수 있다.
async function loadHomeSeg() {
  try {
    var data = await call("GET", "/api/admin/trend-home");
    var sel = $("atHomeSeg");
    sel.innerHTML = "";
    SEGMENTS.filter(isRankList).forEach(function (seg) {
      var has = data.available.indexOf(seg) !== -1;
      var o = document.createElement("option");
      o.value = seg;
      o.textContent = (/^yes24_/.test(seg) ? SEGMENT_LABELS[seg] + " 베스트셀러" : SEGMENT_LABELS[seg] + " 도서관 대출") + (has ? "" : " (공개 글 없음)");
      o.disabled = !has && seg !== data.segment;
      if (seg === data.segment) o.selected = true;
      sel.appendChild(o);
    });
    $("atHomeMsg").textContent = "지금 홈: " + (SEGMENT_LABELS[data.segment] || data.segment);
  } catch (e) {
    $("atHomeMsg").textContent = e.message;
  }
}
$("atHomeSave").addEventListener("click", async function () {
  try {
    var seg = $("atHomeSeg").value;
    await call("POST", "/api/admin/trend-home", { segment: seg });
    $("atHomeMsg").textContent = "지금 홈: " + SEGMENT_LABELS[seg] + " — 적용했어요(홈을 새로 열면 보여요).";
  } catch (e) {
    $("atHomeMsg").textContent = e.message;
  }
});
