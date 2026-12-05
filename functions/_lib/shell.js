// 페이지 틀 조립(2026-12-05). index.html은 머리·헤더·빈 <main>만 있는 틀이고, 화면 마크업은
// js/views.js 조각이다. 라우트마다 그 페이지에 필요한 조각만 끼운다 — 예전엔 모든 화면·시트·
// 관리자 영역이 hidden으로 다 실려서 책 페이지 85개가 거의 같은 글로 보였다(색인 누락).
//
// 조립(composePage)은 다른 치환보다 먼저 한다 — 라우트들이 조각 안의 여는 태그 문자열을 찾아
// 바꾸기 때문이다. 마지막에 finishPage가 HTML 주석(설명용, 조각 자리 표시 포함)을 지운다.
import { VIEWS, viewHtml } from "../../js/views.js";

var MARKS = { intro: "<!--@intro-->", main: "<!--@views-->", body: "<!--@sheets-->" };

export function composePage(html, names) {
  var byPlace = { intro: [], main: [], body: [] };
  (names || [])
    .slice()
    .sort(function (a, b) { return VIEWS[a].order - VIEWS[b].order; })
    .forEach(function (name) { byPlace[VIEWS[name].place].push(viewHtml(name)); });
  Object.keys(MARKS).forEach(function (place) {
    html = html.replace(MARKS[place], byPlace[place].join("\n"));
  });
  return html;
}

// 설명용 HTML 주석을 지운다(검색엔진이 받는 글을 그 페이지 내용만으로). <script> 안에는 주석
// 모양 문자열이 없다(JSON-LD는 <를 <로 적는다).
export function finishPage(html) {
  return html.replace(/[ \t]*<!--[\s\S]*?-->[ \t]*\n?/g, "");
}

export async function loadShell(env, reqUrl, names) {
  var res = await env.ASSETS.fetch(new URL("/", reqUrl));
  return composePage(await res.text(), names);
}
