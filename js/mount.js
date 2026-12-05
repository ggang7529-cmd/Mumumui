// 화면 조각 붙이기(2026-12-05). 조각 마크업은 js/views.js에 있다.
//
// 서버가 첫 HTML에 넣어 준 조각(책 페이지의 상세, 홈의 인트로·책장…)은 그대로 쓰고, 나머지는
// 이 모듈이 처음 불릴 때 문서 밖(떠 있는 div)에 만들어 둔다. 그래서 다른 모듈이 시작할 때
// $id()로 요소를 잡고 이벤트를 붙이는 예전 방식이 그대로 통한다 — 요소는 문서에 붙어도 같은
// 객체라 잡아 둔 참조와 이벤트가 살아 있다. 문서에 붙이는 건 그 화면·시트를 처음 열 때(mount)다.
//
// 주의: 문서 밖 요소는 document.getElementById/querySelector로 안 잡힌다. 조각 안의 요소는
// 반드시 $id()로 찾고, 보여주기 전에 mount()할 것(<dialog>.showModal()은 문서 밖이면 오류).
import { VIEWS, viewHtml } from "./views.js";

var holders = {};

Object.keys(VIEWS).forEach(function (name) {
  if (document.getElementById(VIEWS[name].root)) return;
  var holder = document.createElement("div");
  holder.innerHTML = viewHtml(name);
  holders[name] = holder;
});

export function $id(id) {
  var el = document.getElementById(id);
  if (el) return el;
  for (var name in holders) {
    var found = holders[name].querySelector('[id="' + id + '"]');
    if (found) return found;
  }
  return null;
}

export function isMounted(name) {
  return !holders[name];
}

function container(place) {
  if (place === "intro" || place === "main") return document.querySelector(".wrap > main");
  if (place === "body") return document.body;
  if (place === "detailCard") return $id("detailView").querySelector(".detail-card");
  if (place === "footerLinks") return $id("headerIntro").querySelector(".home-footer-links");
  return null;
}

// 같은 자리 안에서 순서(order)대로 — 예전 index.html의 순서를 지킨다(같은 z-index 시트끼리 겹치는 순서).
function anchorFor(name, parent) {
  var place = VIEWS[name].place;
  if (place === "intro") return null; // <main> 앞
  var best = null;
  Object.keys(VIEWS).forEach(function (other) {
    var v = VIEWS[other];
    if (other === name || v.place !== place || v.order < VIEWS[name].order || holders[other]) return;
    var el = document.getElementById(v.root);
    if (!el || el.parentNode !== parent) return;
    if (!best || v.order < VIEWS[best.name].order) best = { name: other, el: el };
  });
  if (best) return best.el;
  if (place === "body") return document.getElementById("scoreToast");
  return null;
}

export function mount(name) {
  var holder = holders[name];
  if (!holder) return;
  var place = VIEWS[name].place;
  var parent = container(place);
  if (!parent) return;
  if (place === "intro") parent = parent.parentNode;
  delete holders[name];
  var before = place === "intro" ? document.querySelector(".wrap > main") : anchorFor(name, parent);
  while (holder.firstChild) parent.insertBefore(holder.firstChild, before);
}

// 관리자 영역처럼 조건이 꺼지면 다시 문서 밖으로 뺀다(요소·이벤트는 그대로 보관).
export function unmount(name) {
  if (holders[name]) return;
  var v = VIEWS[name];
  var holder = document.createElement("div");
  if (name === "adminLinks") {
    ["adminNickSep", "adminNickLink"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) holder.appendChild(el);
    });
  } else {
    var root = document.getElementById(v.root);
    if (!root) return;
    holder.appendChild(root);
  }
  holders[name] = holder;
}
