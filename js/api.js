import { $id } from "./mount.js";
import { AUTH_MODE, GOOGLE_CLIENT_ID, state, dom, showScoreToast } from "./main.js";
import { renderBookResults, renderAuthBox, renderLibrary, renderDetail, renderNotifBadge, renderFeatured, renderBookOfMonth, renderDetailBom } from "./render.js";
import { renderCollage } from "./collage.js";
import { getLevel, levelParticle } from "./levels.js";
import { nicknameKey } from "./pinRules.js";

export function googleConfigured() {
  return AUTH_MODE === "google" && GOOGLE_CLIENT_ID.indexOf("YOUR_GOOGLE_CLIENT_ID") !== 0;
}

var ANON_ID_KEY = "chaekgalpi_anon_id";
var NICKNAME_KEY = "chaekgalpi_nickname";
var ADMIN_KEY_STORAGE = "chaekgalpi_admin_key";
var NOTIF_SEEN_KEY = "chaekgalpi_notif_seen";
var LAST_LEVEL_KEY = "chaekgalpi_last_level";
// 닉네임 PIN을 맞춘 기기의 토큰 { key, name, token }(js/nickAuth.js, functions/api/nickname/pin.js).
// 모든 요청에 X-Nick-Token으로 실어, 서버가 이 기기가 그 닉네임으로 써도 되는지 안다.
var NICK_TOKEN_KEY = "chaekgalpi_nick_token";

export function getAnonId() {
  try {
    var id = localStorage.getItem(ANON_ID_KEY);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2));
      localStorage.setItem(ANON_ID_KEY, id);
    }
    return id;
  } catch (e) {
    return "anon-" + Date.now().toString(36);
  }
}

export function getSavedNickname() {
  try { return localStorage.getItem(NICKNAME_KEY) || ""; } catch (e) { return ""; }
}

export function saveNickname(name) {
  var before = getSavedNickname();
  try { localStorage.setItem(NICKNAME_KEY, name); } catch (e) {}
  // 다른 닉네임으로 바꾸면 예전 닉네임의 이 기기 세션은 끝낸다("변경").
  var tok = getNickToken();
  if (tok && tok.key !== nicknameKey(name)) endNickSession();
  if (name && name !== before) linkMyRecords(name);
}

export function getNickToken() {
  try {
    var v = JSON.parse(localStorage.getItem(NICK_TOKEN_KEY) || "null");
    return v && v.token && v.key ? v : null;
  } catch (e) { return null; }
}

export function setNickToken(name, token) {
  try { localStorage.setItem(NICK_TOKEN_KEY, JSON.stringify({ key: nicknameKey(name), name: name, token: token })); } catch (e) {}
}

export function clearNickToken() {
  try { localStorage.removeItem(NICK_TOKEN_KEY); } catch (e) {}
}

// 서버의 세션 행을 지우고 이 기기의 토큰도 버린다. 토큰은 먼저 버린다 — 응답을 기다리는 사이
// 나가는 다른 요청이 옛 토큰을 싣지 않게.
export function endNickSession() {
  var tok = getNickToken();
  clearNickToken();
  if (!tok) return Promise.resolve();
  return api("/api/nickname/logout", { method: "POST", headers: { "X-Nick-Token": tok.token } }).catch(function () {});
}

// 이 기기가 닉네임 없이 남긴 별점·읽고 싶어요를 그 닉네임으로 잇는다(functions/api/my-shelf.js).
// 닉네임을 처음 정하거나 바꿀 때, 그리고 페이지를 열 때 한 번 — 다른 탭에서 닉네임 없이 남긴
// 별점도 따라오게. 이어진 게 있으면 점수가 달라졌으니 다시 받는다(토스트 없이).
export function linkMyRecords(name) {
  if (AUTH_MODE !== "nickname" || !name) return Promise.resolve();
  // 서버는 이 닉네임의 PIN을 맞춘 기기(X-Nick-Token)만 잇게 해 준다(functions/_lib/nickname.js
  // resolveNickname). 토큰이 없으면 401만 돌아와 콘솔에 오류가 남아서 부르지 않는다(2026-12-05) —
  // PIN을 맞추는 순간 서버가 따로 잇고(linkDeviceRecords), 내 책장은 그동안 이 기기 기록으로 보인다.
  var tok = getNickToken();
  if (!tok || tok.key !== nicknameKey(name)) return Promise.resolve();
  return api("/api/my-shelf", { method: "POST", body: { name: name } })
    .then(function (res) {
      if (res && res.linked) refreshMyScore();
    })
    .catch(function () {});
}

export function myUid() {
  return AUTH_MODE === "nickname" ? getAnonId() : (state.currentUser ? state.currentUser.uid : null);
}

// 이 브라우저가 관리자 비밀번호를 확인받은 적 있는지 여부. 로그인이 없는 사이트라 "나"를
// 서버가 알지는 못하고, 비밀번호를 맞춰 저장해둔 브라우저인지만 구분한다.
export function isAdminMode() {
  try { return !!localStorage.getItem(ADMIN_KEY_STORAGE); } catch (e) { return false; }
}

export function getAdminKey() {
  try { return localStorage.getItem(ADMIN_KEY_STORAGE) || ""; } catch (e) { return ""; }
}

export function clearAdminKey() {
  try { localStorage.removeItem(ADMIN_KEY_STORAGE); } catch (e) {}
}

export function verifyAdminKey(key) {
  return fetch("/api/admin/verify", { method: "POST", headers: { "X-Admin-Key": key } })
    .then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (res.ok) {
          try { localStorage.setItem(ADMIN_KEY_STORAGE, key); } catch (e) {}
          return { ok: true };
        }
        return { ok: false, error: (data && data.error) || "비밀번호가 틀렸어요." };
      });
    })
    .catch(function () { return { ok: false, error: "요청이 실패했어요." }; });
}

// 책별로 "마지막으로 확인한 활동 시각(updated_at)"을 기억해서, 그 이후에 갱신된 책만
// 안 읽은 알림으로 취급한다. 계정이 없으니 이것도 로컬스토리지에만 저장된다.
export function getNotifSeenMap() {
  try { return JSON.parse(localStorage.getItem(NOTIF_SEEN_KEY) || "{}"); } catch (e) { return {}; }
}

export function saveNotifSeenMap(map) {
  try { localStorage.setItem(NOTIF_SEEN_KEY, JSON.stringify(map)); } catch (e) {}
}

export function normalizeBook(row) {
  return {
    id: row.id, title: row.title, author: row.author, cover: row.cover, isbn: row.isbn, contents: row.contents || "",
    category: row.category || "", classNo: row.class_no || "", text: row.text, mood: row.mood || null,
    ratingSum: row.rating_sum, ratingCount: row.rating_count, commentCount: row.comment_count,
    // 카드의 "대표 한 줄"(좋아요 많은 한줄평). 목록 API만 주고, 프로필·추천 응답에는 없어서
    // 그때는 첫 한줄평(text)으로 대신한다.
    topText: row.top_text || "",
    // ownerUid는 더 이상 서버가 내려주지 않는다(남의 uid를 알면 그 사람 한줄평을 지울 수
    // 있어서). 화면에서도 쓰지 않던 값이라 함께 뺐다.
    ownerName: row.owner_name, ownerPhoto: row.owner_photo,
    createdAt: row.created_at, updatedAt: row.updated_at || row.created_at
  };
}

export function normalizeComment(row) {
  return {
    id: row.id, text: row.text, rating: row.rating, mood: row.mood || null,
    // 예전에는 authorUid를 받아와 내 uid와 직접 비교했는데, 그러려면 서버가 모든 사람의
    // uid를 내려줘야 했고 그게 곧 삭제 권한을 통째로 넘겨주는 꼴이었다. 이제 비교는
    // 서버가 하고 결과(mine)만 받는다.
    mine: !!row.mine,
    authorName: row.author_name, authorPhoto: row.author_photo,
    authorScore: row.score || 0,
    createdAt: row.created_at, likes: row.likes, likedByMe: !!row.liked_by_me,
    parentId: row.parent_id || null,
    color: row.color || null
  };
}

export function api(path, opts) {
  opts = opts || {};
  var headers = Object.assign({}, opts.headers);
  if (opts.body) headers["Content-Type"] = "application/json";
  if (AUTH_MODE === "nickname") {
    headers["X-Anon-Id"] = getAnonId();
    var tok = getNickToken();
    if (tok && !headers["X-Nick-Token"]) headers["X-Nick-Token"] = tok.token;
  }
  return fetch(path, {
    method: opts.method || "GET",
    headers: headers,
    credentials: "same-origin",
    body: opts.body ? JSON.stringify(opts.body) : undefined
  }).then(function (res) {
    return res.json().catch(function () { return null; }).then(function (data) {
      if (!res.ok) {
        var err = new Error((data && data.error) || ("요청이 실패했어요 (" + res.status + ")"));
        // 409처럼 응답에 다음 행동에 필요한 값(이미 있는 책의 bookId 등)이 실려 오는 경우가
        // 있어서, 메시지만 남기지 않고 상태와 본문도 같이 넘긴다.
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    });
  });
}

export function searchBooks(q) {
  if (!q) { renderBookResults(); return; }
  gtag("event", "search_book");
  api("/api/search-books?q=" + encodeURIComponent(q)).then(function (data) {
    // 기다리는 동안 검색창을 고쳤다면 늦게 온 결과로 덮지 않는다.
    if (dom.bookSearchInput.value.trim() !== q) return;
    state.bookSearch = { query: q, results: data.books || [] };
    renderBookResults();
  }).catch(function (e) {
    if (dom.bookSearchInput.value.trim() !== q) return;
    state.bookSearch = { query: q, results: [], error: e.message };
    renderBookResults();
  });
}

// 홈 "오늘의 한 줄". 서버는 후보 5개(관리자 고정 + 최근 7일 좋아요 순, functions/api/
// featured.js)를 주고, 여기서 접속할 때마다 하나를 고른다. 고른 문장은 이 페이지에 머무는
// 동안은 바꾸지 않는다 — 관리자가 고정을 바꿔 다시 받아와도 그 문장이 후보에 남아 있으면
// 그대로 둔다(보던 문장이 갑자기 바뀌면 이상하다). 실패해도 홈은 멀쩡해야 하므로 조용히
// 칸만 숨긴다.
// 이달의 책(functions/api/book-of-month). 홈 카드와 책 상세 맨 위 질문이 같이 쓴다.
export function refreshBookOfMonth() {
  return api("/api/book-of-month").then(function (data) {
    state.bom = data.current || null;
    state.bomHasPast = !!data.hasPast;
    renderBookOfMonth();
    if (state.view === "detail") renderDetailBom();
  }).catch(function () {});
}

export function refreshFeatured() {
  return api("/api/featured").then(function (data) {
    var reviews = data.reviews || [];
    var keep = state.featured && state.featured.pickId;
    var stillThere = reviews.some(function (r) { return r.id === keep; });
    state.featured = {
      reviews: reviews,
      pinnedIds: data.pinnedIds || [],
      pickId: stillThere ? keep : (reviews.length ? reviews[Math.floor(Math.random() * reviews.length)].id : null)
    };
    renderFeatured();
    if (state.view === "detail") renderDetail();
  }).catch(function () {
    state.featured = { reviews: [], pinnedIds: [], pickId: null };
    renderFeatured();
  });
}

export function refreshBooks() {
  return api("/api/books").then(function (data) {
    state.books = (data.books || []).map(normalizeBook);
    state.booksLoaded = true;
    if (state.view === "library") renderLibrary();
    else if (state.view === "detail") renderDetail();
    // 책이 다 불러와지기 전에 표지 모음 화면을 열면 고를 칸이 비어 있다. 도착하면 채운다.
    else if (state.view === "collage") renderCollage();
  }).catch(function (e) {
    state.booksLoaded = true;
    if (state.view === "library") dom.countLabel.textContent = "불러오지 못했어요: " + e.message;
  });
}

export function refreshComments() {
  if (!state.currentId) return Promise.resolve();
  var bookId = state.currentId;
  // 별·읽고 싶어요를 누른 직후에 출발한 요청이 누르기 전 상태를 들고 늦게 도착하면 화면이
  // 잠깐 되돌아간다. 그 사이 누른 적이 있으면(mySeq가 바뀌었으면) 내 평가 쪽 값은 버린다.
  var seq = state.mySeq;
  var nickname = AUTH_MODE === "nickname" ? getSavedNickname() : "";
  return api("/api/books/" + bookId + "/comments" + (nickname ? "?name=" + encodeURIComponent(nickname) : "")).then(function (data) {
    if (state.currentId !== bookId) return;
    state.comments = (data.comments || []).map(normalizeComment);
    state.ratingDist = data.ratingDist || null;
    if (seq === state.mySeq) {
      state.my = data.my || null;
      state.wanted = !!data.wanted;
      state.wantCount = data.wantCount || 0;
    }
    if (state.view === "detail") renderDetail();
  }).catch(function () {});
}

// 이 브라우저에서 마지막으로 확인했던 내 레벨을 닉네임과 함께 기억해둔다 — 닉네임을
// 바꾸면(다른 사람 취급이므로) 축하 없이 그 닉네임의 레벨을 새로 기준삼는다.
function getLastKnownLevel(nickname) {
  try {
    var saved = JSON.parse(localStorage.getItem(LAST_LEVEL_KEY) || "null");
    if (saved && saved.name === nickname) return saved.level;
  } catch (e) {}
  return null;
}

function saveLastKnownLevel(nickname, level) {
  try { localStorage.setItem(LAST_LEVEL_KEY, JSON.stringify({ name: nickname, level: level })); } catch (e) {}
}

// 헤더의 "아이콘 레벨 [등급명] 닉네임" 표시(js/render.js renderAuthBox)용으로 내 현재
// 점수를 가져와 state.myScore에 채우고 다시 그린다. 책/리뷰/답글을 새로 남길 때마다,
// 그리고 페이지를 열 때마다 불러서, 방금(또는 그 사이에 좋아요를 받아) 오른 점수가
// 곧바로 헤더에 반영되게 한다.
//
// gainedPoints는 방금 그 동작으로 얻은 점수(책 등록 10, 한줄평 3 — 배점은
// functions/_lib/scores.js)로, 넘겨주면 "+10점!" 토스트를 띄운다. 페이지를 열 때처럼
// 방금 한 일이 없는 호출은 비워두면 된다.
//
// 승급했을 때는 점수 대신 승급을 알린다. 예전엔 여기서 화면 가운데 축하 모달을 띄웠는데,
// 점수 토스트가 생기면서 같은 순간에 두 가지가 겹치게 됐다 — 같은 자리·같은 모양으로
// 이어 읽히도록 토스트 하나로 합쳤다(2026-09-26).
export function refreshMyScore(gainedPoints) {
  if (AUTH_MODE !== "nickname") return Promise.resolve();
  var nickname = getSavedNickname();
  if (!nickname) return Promise.resolve();
  return api("/api/nickname-score?name=" + encodeURIComponent(nickname)).then(function (data) {
    state.myScore = data.score || 0;
    state.myRank = data.rank || null;
    state.myTotal = data.total || 0;
    renderAuthBox();

    var level = getLevel(state.myScore);
    var prevLevel = getLastKnownLevel(nickname);
    saveLastKnownLevel(nickname, level.level);

    if (prevLevel !== null && level.level > prevLevel) {
      showScoreToast(" [" + level.name + "]" + levelParticle(level.name) + " 승급했어요!", level.icon);
    } else if (gainedPoints) {
      showScoreToast("+" + gainedPoints + "점!");
    }
  }).catch(function () {});
}

export function refreshNotifications() {
  var uid = myUid();
  if (!uid) { state.notifications = []; renderNotifBadge(); return Promise.resolve(); }

  return api("/api/notifications").then(function (data) {
    var seen = getNotifSeenMap();
    var changed = false;

    // 항목마다 metric의 의미가 다르다(새 리뷰/답글은 시각, 좋아요는 개수) — 여기서는
    // "이전에 본 값보다 커졌는지"만 보면 되므로 종류를 몰라도 똑같이 비교할 수 있다.
    var unread = (data.notifications || []).filter(function (n) {
      if (seen[n.key] === undefined) {
        // 이 기능이 배포되기 전부터 있던 활동까지 한꺼번에 알림으로 뜨지 않도록,
        // 처음 보는 항목은 지금 값을 기준선으로 저장만 해두고 알림으로는 띄우지 않는다.
        seen[n.key] = n.metric;
        changed = true;
        return false;
      }
      return n.metric > seen[n.key];
    });

    if (changed) saveNotifSeenMap(seen);
    state.notifications = unread;
    renderNotifBadge();
  }).catch(function () {});
}

export function renderGoogleButtons() {
  if (!googleConfigured()) return;
  if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
  ["googleBtnHeader", "googleBtnComment"].forEach(function (slotId) {
    var slot = $id(slotId);
    if (!slot) return;
    slot.innerHTML = "";
    google.accounts.id.renderButton(slot, { theme: "outline", size: "medium", shape: "pill", text: "signin_with", locale: "ko" });
  });
}

export function handleGoogleCredential(response) {
  api("/api/auth/google", { method: "POST", body: { credential: response.credential } })
    .then(function (data) {
      state.currentUser = data.user;
      renderAuthBox();
      if (state.view === "detail") renderDetail();
    })
    .catch(function (e) {
      alert("로그인에 실패했어요: " + e.message);
    });
}

export function initGoogleSignIn() {
  if (!googleConfigured()) return;
  if (!window.google || !window.google.accounts || !window.google.accounts.id) {
    setTimeout(initGoogleSignIn, 200);
    return;
  }
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleGoogleCredential });
  renderAuthBox();
}
