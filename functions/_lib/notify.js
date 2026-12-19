import { getAnonUid } from "./identity.js";
import { sessionKey } from "./nickname.js";
import { hasLineSql } from "./lines.js";
import { displayTitle } from "../../js/displayTitle.js";

// 사이트 안 알림(헤더 종, 2026-12-19). 알림을 따로 저장하지 않고 조회할 때마다 comments·comment_likes에서
// 계산한다(예전과 같은 방식). 읽음 상태만 서버에 둔다 — 예전엔 브라우저 localStorage라 기기마다 달랐다.
//
// "나" = 이 기기(X-Anon-Id)가 쓴 글 + PIN을 맞춘 기기라면(X-Nick-Token → sessionKey) 그 닉네임으로 쓴 글.
// 닉네임은 누구나 적을 수 있어서, PIN 없이 닉네임만으로는 넓히지 않는다(내 책장 "내 평가"와 같은 기준).
// 내 활동(같은 기기 또는 같은 인증 닉네임)은 알림에서 뺀다.
//
// 종류(type)
//   reply  — 내 한 줄에 달린 답글(답글마다)
//   like   — 내 글(한 줄·답글)에 눌린 공감(글마다 묶음, "OO님 외 2명")
//   thread — 내가 답글을 단 남의 글에 새로 달린 답글(답글마다, "대화가 이어졌어요")
//   legacy — 내가 등록한 책에 남이 남긴 새 한 줄·답글(책마다 묶음) — 예전부터 있던 알림
// 한 글이 여러 종류에 걸리면 reply > thread > legacy 순으로 하나만.
var DAY = 86400000;
export var NOTIFY_DAYS = 30;
var LIMIT = 50;

var checked = false;
export async function ensureNotify(env) {
  if (checked) return;
  var cols = (await env.DB.prepare("PRAGMA table_info(comment_likes)").all()).results || [];
  var names = cols.map(function (c) { return c.name; });
  var stmts = [];
  if (names.indexOf("created_at") === -1) stmts.push(env.DB.prepare("ALTER TABLE comment_likes ADD COLUMN created_at INTEGER"));
  if (names.indexOf("liker_name") === -1) stmts.push(env.DB.prepare("ALTER TABLE comment_likes ADD COLUMN liker_name TEXT"));
  stmts.push(
    env.DB.prepare("CREATE TABLE IF NOT EXISTS notification_reads (owner_key TEXT NOT NULL, notif_key TEXT NOT NULL, " +
      "read_at INTEGER NOT NULL, PRIMARY KEY (owner_key, notif_key))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS notification_marks (owner_key TEXT PRIMARY KEY, all_read_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_comments_author_uid ON comments (author_uid)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_comments_created_at ON comments (created_at)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_comments_author_key ON comments (lower(trim(author_name)))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_books_owner_uid ON books (owner_uid)")
  );
  await env.DB.batch(stmts);
  checked = true;
}

// 요청한 사람: {uid, nickKey, keys: 읽음 기록을 찾을 열쇠들}
export async function whoAsks(env, request) {
  var uid = getAnonUid(request) || "";
  var nickKey = await sessionKey(env, request);
  var keys = [];
  if (nickKey) keys.push("n:" + nickKey);
  if (uid) keys.push("d:" + uid);
  return { uid: uid, nickKey: nickKey || "", keys: keys };
}

function keyOf(name) { return String(name || "").trim().toLowerCase(); }

function nameOrSomeone(name) {
  var n = String(name || "").trim();
  return n ? n + "님" : "누군가";
}
// 주어: "OO님이" / "누군가가"
function subj(name) {
  var n = nameOrSomeone(name);
  return n + (n === "누군가" ? "가" : "이");
}
function newestFirst(a, b) { return b.created_at - a.created_at; }

export async function buildNotifications(env, me) {
  await ensureNotify(env);
  if (!me.uid && !me.nickKey) return { notifications: [], unread: 0 };
  var since = Date.now() - NOTIFY_DAYS * DAY;
  var uid = me.uid, nick = me.nickKey;
  function isMe(authorUid, authorName) {
    return (uid && authorUid === uid) || (nick && keyOf(authorName) === nick);
  }

  // 내가 쓴 글(한 줄·답글 모두)
  var mine = (await env.DB.prepare(
    "SELECT c.id, c.book_id, c.parent_id, c.created_at, b.title AS book_title FROM comments c JOIN books b ON b.id = c.book_id " +
    "WHERE c.author_uid = ?1 OR (?2 != '' AND lower(trim(c.author_name)) = ?2)"
  ).bind(uid, nick).all()).results || [];
  var myIds = {}, myTop = {}, myThreads = {};
  mine.forEach(function (c) {
    myIds[c.id] = c;
    if (!c.parent_id) myTop[c.id] = c;
    else if (!myThreads[c.parent_id] || c.created_at < myThreads[c.parent_id]) myThreads[c.parent_id] = c.created_at; // 그 글에 처음 답글 단 때
  });

  var out = [];
  var claimed = {}; // 이미 reply/thread로 알린 답글 id

  // reply·thread: 최근 30일 답글 중 내 한 줄 아래이거나 내가 답글 단 글 아래인 것(내 것 제외)
  var parentIds = Object.keys(myTop).concat(Object.keys(myThreads));
  if (parentIds.length) {
    var replies = await queryIn(env,
      "SELECT r.id, r.parent_id, r.book_id, r.author_uid, r.author_name, r.created_at, b.title AS book_title " +
      "FROM comments r JOIN books b ON b.id = r.book_id WHERE r.created_at >= ?1 AND r.parent_id IN (#)", [since], parentIds);
    replies.forEach(function (r) {
      if (isMe(r.author_uid, r.author_name)) return;
      var title = displayTitle(r.book_title);
      if (myTop[r.parent_id]) {
        claimed[r.id] = true;
        out.push({ key: "reply:" + r.id, type: "reply", bookId: r.book_id, commentId: r.id, at: r.created_at,
          text: "『" + title + "』의 내 한 줄에 " + subj(r.author_name) + " 답글을 남겼어요" });
      } else if (myThreads[r.parent_id] && r.created_at > myThreads[r.parent_id]) {
        claimed[r.id] = true;
        out.push({ key: "thread:" + r.id, type: "thread", bookId: r.book_id, commentId: r.id, at: r.created_at,
          text: "『" + title + "』에서 대화가 이어졌어요 · " + nameOrSomeone(r.author_name) + "의 답글" });
      }
    });
  }

  // like: 내 글에 최근 30일 눌린 공감, 글마다 묶음(시각이 없는 옛 공감은 대상 아님)
  var myIdList = Object.keys(myIds);
  if (myIdList.length) {
    var likes = await queryIn(env,
      "SELECT comment_id, user_id, liker_name, created_at FROM comment_likes WHERE created_at >= ?1 AND comment_id IN (#) " +
      "ORDER BY created_at DESC", [since], myIdList);
    var byComment = {};
    likes.forEach(function (l) {
      if ((uid && l.user_id === uid) || (nick && keyOf(l.liker_name) === nick)) return;
      (byComment[l.comment_id] = byComment[l.comment_id] || []).push(l);
    });
    Object.keys(byComment).forEach(function (cid) {
      var list = byComment[cid].sort(newestFirst);
      var c = myIds[cid];
      // 이름은 가장 최근에 누른 사람 중 닉네임이 있는 사람으로(없으면 "누군가"), 시각은 가장 최근 것.
      var first = list.filter(function (l) { return String(l.liker_name || "").trim(); })[0] || list[0];
      var who = list.length > 1 ? nameOrSomeone(first.liker_name) + " 외 " + (list.length - 1) + "명이" : subj(first.liker_name);
      out.push({ key: "like:" + cid, type: "like", bookId: c.book_id, commentId: cid, at: list[0].created_at, count: list.length,
        text: "『" + displayTitle(c.book_title) + "』의 내 " + (c.parent_id ? "답글" : "한 줄") + "에 " + who + " 공감했어요" });
    });
  }

  // legacy: 내가 등록한 책에 남이 남긴 새 한 줄(본문·태그)·답글, 책마다 묶음
  var myBooks = (await env.DB.prepare(
    "SELECT id, title FROM books WHERE owner_uid = ?1 OR (?2 != '' AND lower(trim(owner_name)) = ?2)"
  ).bind(uid, nick).all()).results || [];
  if (myBooks.length) {
    var titles = {};
    myBooks.forEach(function (b) { titles[b.id] = b.title; });
    var news = await queryIn(env,
      "SELECT c.id, c.book_id, c.parent_id, c.author_uid, c.author_name, c.created_at FROM comments c " +
      "WHERE c.created_at >= ?1 AND c.book_id IN (#) AND (c.parent_id IS NOT NULL OR " + hasLineSql("c") + ") ORDER BY c.created_at DESC",
      [since], Object.keys(titles));
    var byBook = {};
    news.forEach(function (c) {
      if (isMe(c.author_uid, c.author_name) || claimed[c.id]) return;
      (byBook[c.book_id] = byBook[c.book_id] || []).push(c);
    });
    Object.keys(byBook).forEach(function (bid) {
      var list = byBook[bid].sort(newestFirst);
      var last = list[0];
      out.push({ key: "legacy:" + bid, type: "legacy", bookId: bid, commentId: last.id, at: last.created_at, count: list.length,
        text: "내가 등록한 『" + displayTitle(titles[bid]) + "』에 " + (list.length > 1 ? "새 책갈피 " + list.length + "개가" : nameOrSomeone(last.author_name) + "의 새 책갈피가") + " 꽂혔어요" });
    });
  }

  // 읽음: 알림마다 읽은 시각 / "모두 읽음" 시각 중 늦은 쪽보다 새 활동이면 안 읽음(묶음은 새 공감이 오면 다시 안 읽음).
  var reads = {}, allReadAt = 0, hasMark = false;
  if (me.keys.length) {
    var marks = me.keys.map(function (_, i) { return "?" + (i + 1); }).join(", ");
    var r1 = env.DB.prepare("SELECT notif_key, MAX(read_at) AS read_at FROM notification_reads WHERE owner_key IN (" + marks + ") GROUP BY notif_key");
    (await r1.bind.apply(r1, me.keys).all()).results.forEach(function (r) { reads[r.notif_key] = r.read_at; });
    var r2 = env.DB.prepare("SELECT MAX(all_read_at) AS t, COUNT(*) AS n FROM notification_marks WHERE owner_key IN (" + marks + ")");
    var m = await r2.bind.apply(r2, me.keys).first();
    hasMark = m && m.n > 0;
    allReadAt = (m && m.t) || 0;
    if (!hasMark) {
      // 처음 보는 사람: 배포 전·처음 오기 전 활동이 한꺼번에 뜨지 않게 지금을 기준선으로.
      allReadAt = Date.now();
      await setAllRead(env, me, allReadAt);
    }
  }
  out.forEach(function (n) {
    n.unread = n.at > Math.max(allReadAt, reads[n.key] || 0);
  });
  out.sort(function (a, b) { return b.at - a.at; });
  out = out.slice(0, LIMIT);
  return { notifications: out, unread: out.filter(function (n) { return n.unread; }).length };
}

export async function markRead(env, me, key) {
  await ensureNotify(env);
  var now = Date.now();
  var stmts = me.keys.map(function (k) {
    return env.DB.prepare("INSERT INTO notification_reads (owner_key, notif_key, read_at) VALUES (?1, ?2, ?3) " +
      "ON CONFLICT(owner_key, notif_key) DO UPDATE SET read_at = ?3").bind(k, key, now);
  });
  if (stmts.length) await env.DB.batch(stmts);
}

export async function setAllRead(env, me, at) {
  await ensureNotify(env);
  var stmts = me.keys.map(function (k) {
    return env.DB.prepare("INSERT INTO notification_marks (owner_key, all_read_at) VALUES (?1, ?2) " +
      "ON CONFLICT(owner_key) DO UPDATE SET all_read_at = MAX(all_read_at, ?2)").bind(k, at);
  });
  if (stmts.length) await env.DB.batch(stmts);
}

// IN (#) 자리에 목록을 넣어 나눠 묻는다(SQLite 변수 개수 한도 때문에 80개씩).
async function queryIn(env, sql, head, list) {
  var rows = [];
  for (var i = 0; i < list.length; i += 80) {
    var part = list.slice(i, i + 80);
    var marks = part.map(function (_, j) { return "?" + (head.length + j + 1); }).join(", ");
    var stmt = env.DB.prepare(sql.replace("#", marks));
    rows = rows.concat((await stmt.bind.apply(stmt, head.concat(part)).all()).results || []);
  }
  return rows;
}
