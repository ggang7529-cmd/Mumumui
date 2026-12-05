-- 독서 트렌드 책마다 한 문장 소개(2026-12-05). functions/_lib/trends.js의 migrateItemsNote가
-- 처음 쓸 때 스스로 더하므로 이 파일은 기록용이다(이미 칸이 있으면 실행하지 말 것 — 오류남).
ALTER TABLE trend_items ADD COLUMN note TEXT;
