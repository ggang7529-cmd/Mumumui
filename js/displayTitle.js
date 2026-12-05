// 책 제목 표시용 정리(2026-12-05, 사용자 확인). 카카오가 주는 제목 끝에 붙은 판매용 괄호 문구 —
// "(교보문고 랜선 팬사인회 전용 상품)", "(큰글자도서)", "(30만부 기념 한정판)", "(리커버:K)" — 를 화면·
// <title>·og에서만 뗀다. DB 원본(books.title)은 그대로 두고, 같은 책 판단(js/bookIdentity.js)과
// 표지 책등 색(coverFor)도 원본으로 한다. 원제·권차 괄호("슈독(Shoe Dog)", "서울편(3)")와 괄호가
// 아닌 부제("삼체 1: 삼체문제")는 남긴다. 브라우저와 Functions가 같이 쓴다.
var SALES_WORDS = /전용|상품|한정판|기념|큰글자|리커버|특별판|개정판|양장|에디션|사인본|증정|굿즈|단독/;
var TAIL = /\s*[(\[（]([^()\[\]（）]*)[)\]）]\s*$/;

export function displayTitle(title) {
  var t = String(title == null ? "" : title);
  for (var i = 0; i < 3; i++) {
    var m = t.match(TAIL);
    if (!m || !SALES_WORDS.test(m[1])) break;
    var cut = t.slice(0, m.index).trim();
    if (!cut) break;
    t = cut;
  }
  return t;
}
