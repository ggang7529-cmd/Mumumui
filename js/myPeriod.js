// 내 책장 "평가한 책"의 기간 — "all" | "2026"(그 해) | "2026-12"(그 달). 기준 날짜는 그 책에
// 별점·한 줄을 처음 남긴 시각(/api/my-shelf의 first_at), 연·월은 한국 시간(KST)으로 자른다.
// 계산만 하는 파일(화면·네트워크 없음).

import { genreOfBook, GENRE_ORDER } from "./kdc.js";

var KST = 9 * 3600 * 1000;

export function kstYearMonth(ms) {
  var d = new Date(Number(ms) + KST);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
}

function pad(m) { return m < 10 ? "0" + m : String(m); }

export function monthPeriod(y, m) { return y + "-" + pad(m); }

export function thisMonthPeriod(now) {
  var t = kstYearMonth(now == null ? Date.now() : now);
  return monthPeriod(t.y, t.m);
}

export function thisYearPeriod(now) {
  return String(kstYearMonth(now == null ? Date.now() : now).y);
}

// 주소의 ?period= 값을 확인한다. 이상하면 null.
export function parsePeriod(raw) {
  var s = String(raw || "").trim();
  if (s === "all") return "all";
  if (/^20\d\d$/.test(s)) return s;
  var m = /^(20\d\d)-(\d\d)$/.exec(s);
  if (m && +m[2] >= 1 && +m[2] <= 12) return s;
  return null;
}

export function periodParts(period) {
  if (!period || period === "all") return { y: null, m: null };
  var p = period.split("-");
  return { y: +p[0], m: p[1] ? +p[1] : null };
}

function itemTime(b) { return Number(b.first_at || b.at || 0); }

export function inPeriod(b, period) {
  if (!period || period === "all") return true;
  var t = kstYearMonth(itemTime(b));
  var p = periodParts(period);
  return t.y === p.y && (p.m == null || t.m === p.m);
}

export function filterByPeriod(items, period) {
  return (items || []).filter(function (b) { return inPeriod(b, period); });
}

// 기록이 있는 연·월 — [{y, months:[12, 11, …]}], 최신순.
export function recordMonths(items) {
  var map = {};
  (items || []).forEach(function (b) {
    var t = kstYearMonth(itemTime(b));
    (map[t.y] = map[t.y] || {})[t.m] = true;
  });
  return Object.keys(map).map(Number).sort(function (a, b) { return b - a; }).map(function (y) {
    return { y: y, months: Object.keys(map[y]).map(Number).sort(function (a, b) { return b - a; }) };
  });
}

// 처음 열 때: 이번 달, 이번 달 기록이 없으면 전체.
export function defaultPeriod(items, now) {
  var p = thisMonthPeriod(now);
  return filterByPeriod(items, p).length ? p : "all";
}

// 기간 이름(화면 글자) — "2026년 12월" / "2026년" / "전체 기간".
export function periodLabel(period) {
  if (!period || period === "all") return "전체 기간";
  var p = periodParts(period);
  return p.m ? p.y + "년 " + p.m + "월" : p.y + "년";
}

// 기간 요약 — 기록한 책 수, 평균 별점(소수점 1자리 글자), 많이 고른 태그(많은 순 최대 2개,
// 같으면 최근에 고른 쪽), 가장 높게 준 책(별점이 같으면 최근에 남긴 책). items는 그 기간에
// 든 평가한 책(/api/my-shelf rated를 filterByPeriod로 거른 것).
export function summarizePeriod(items) {
  items = items || [];
  var rated = items.filter(function (b) { return Number(b.rating) > 0; });
  var sum = rated.reduce(function (s, b) { return s + Number(b.rating); }, 0);
  var tagMap = {};
  items.forEach(function (b) {
    if (!b.mood) return;
    var t = tagMap[b.mood] || (tagMap[b.mood] = { id: b.mood, count: 0, last: 0 });
    t.count++;
    t.last = Math.max(t.last, itemTime(b));
  });
  var tags = Object.keys(tagMap).map(function (k) { return tagMap[k]; })
    .sort(function (a, b) { return b.count - a.count || b.last - a.last; })
    .slice(0, 2);
  var best = null;
  rated.forEach(function (b) {
    if (!best || Number(b.rating) > Number(best.rating) ||
      (Number(b.rating) === Number(best.rating) && itemTime(b) > itemTime(best))) best = b;
  });
  // 갈래별 권수(홈 분류 칩과 같은 서점식 갈래) — 많은 순, 같으면 홈 칩 순서(기타는 맨 뒤).
  var genreMap = {};
  items.forEach(function (b) {
    var g = genreOfBook(b.class_no, b.category);
    genreMap[g] = (genreMap[g] || 0) + 1;
  });
  var genres = Object.keys(genreMap).map(function (g) { return { name: g, count: genreMap[g] }; })
    .sort(function (a, b) {
      if ((a.name === "기타") !== (b.name === "기타")) return a.name === "기타" ? 1 : -1;
      return b.count - a.count || GENRE_ORDER.indexOf(a.name) - GENRE_ORDER.indexOf(b.name);
    });
  return {
    count: items.length,
    genres: genres,
    avg: rated.length ? (Math.round((sum / rated.length) * 10) / 10).toFixed(1) : null,
    tags: tags,
    best: best
  };
}
