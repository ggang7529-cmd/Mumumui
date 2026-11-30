import { json } from "../../../_lib/db.js";
import { bookTrendLinks } from "../../../_lib/trends.js";

// 책 상세 맨 아래 "이 책이 나온 독서 트렌드"(2026-11-30) — 공개된 트렌드 글 중 이 책이 든 달.
export async function onRequestGet(context) {
  return json({ links: await bookTrendLinks(context.env, context.params.id) });
}
