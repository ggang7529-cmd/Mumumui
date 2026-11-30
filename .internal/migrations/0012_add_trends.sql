-- 독서 트렌드(2026-11-30). 매달 도서관 대출 트렌드(20·30대 남녀별, 대출 급상승)와 예스24 구매
-- 트렌드를 글 하나로. functions/_lib/trends.js가 처음 쓸 때 같은 문장으로 스스로 만들므로 이
-- 파일을 먼저 실행하지 않아도 깨지지 않는다. 기존 표는 건드리지 않는다.
CREATE TABLE IF NOT EXISTS trend_posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,         -- 글 주소(/trends/2026-11-30s). 한 달에 글이 여럿일 수 있음
  month TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  comment TEXT,
  source_note TEXT,
  card_image_url TEXT,
  yes24_url TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS trend_items (
  post_id TEXT NOT NULL,
  segment TEXT NOT NULL,
  pos INTEGER NOT NULL,              -- 구간 안 순서. 공동 순위(같은 rank)도 줄마다 다름
  rank INTEGER NOT NULL,
  title TEXT NOT NULL,
  author TEXT,
  isbn TEXT,
  count INTEGER,
  prev_rank INTEGER,                 -- NULL = NEW, 0 = 지난달에도 있었지만 순위 모름(JSON "?")
  change_note TEXT,
  book_id TEXT,
  cover TEXT,
  PRIMARY KEY (post_id, segment, pos)
);
CREATE INDEX IF NOT EXISTS idx_trend_posts_month ON trend_posts (month);
CREATE INDEX IF NOT EXISTS idx_trend_items_book ON trend_items (book_id);
CREATE INDEX IF NOT EXISTS idx_trend_items_isbn ON trend_items (isbn);
-- 카드 이미지(D1에 그대로, 사용자 결정 — R2 대신). /media/trends/:id.jpg로 나간다.
CREATE TABLE IF NOT EXISTS trend_images (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
