-- 사이트 안 알림(2026-12-19). functions/_lib/notify.js의 ensureNotify가 처음 쓸 때 스스로 만들므로 기록용이다
-- (이미 칸이 있으면 ALTER는 오류가 나니 실행하지 말 것).
ALTER TABLE comment_likes ADD COLUMN created_at INTEGER;   -- 공감 누른 시각(예전 공감은 NULL → 알림 대상 아님)
ALTER TABLE comment_likes ADD COLUMN liker_name TEXT;      -- PIN을 맞춘 기기면 그 닉네임
CREATE TABLE IF NOT EXISTS notification_reads (owner_key TEXT NOT NULL, notif_key TEXT NOT NULL, read_at INTEGER NOT NULL, PRIMARY KEY (owner_key, notif_key));
CREATE TABLE IF NOT EXISTS notification_marks (owner_key TEXT PRIMARY KEY, all_read_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_comments_author_uid ON comments (author_uid);
CREATE INDEX IF NOT EXISTS idx_comments_created_at ON comments (created_at);
CREATE INDEX IF NOT EXISTS idx_comments_author_key ON comments (lower(trim(author_name)));
CREATE INDEX IF NOT EXISTS idx_books_owner_uid ON books (owner_uid);
